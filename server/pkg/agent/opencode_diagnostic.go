package agent

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

const openCodeDiagnosticOutputLimit = 256 * 1024

// diagnosticOutput bounds both streams together before retaining any bytes.
// Oversized exports are unusable; cancellation kills the owned process tree.
type diagnosticOutput struct {
	mu       sync.Mutex
	data     []byte
	overflow bool
	cancel   context.CancelFunc
}

func (b *diagnosticOutput) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if len(b.data)+len(p) > openCodeDiagnosticOutputLimit {
		b.overflow = true
		b.cancel()
		return 0, errors.New("diagnostic output limit")
	}
	b.data = append(b.data, p...)
	return len(p), nil
}

func (b *opencodeBackend) diagnosticCommand(ctx context.Context, command Command, env []string, cwd string, args ...string) ([]byte, string) {
	child, cancel := context.WithCancel(ctx)
	defer cancel()
	out := &diagnosticOutput{cancel: cancel}
	cmd := command.exec(child, args...)
	cmd.Env = append([]string(nil), env...)
	cmd.Dir = cwd
	cmd.Stdout = out
	cmd.Stderr = out
	cmd.WaitDelay = 250 * time.Millisecond
	if err := startOwnedProcessTree(cmd, b.cfg.Logger); err != nil {
		return nil, "inconclusive"
	}
	err := waitOwnedProcessTree(cmd)
	// A successful leader exit is insufficient if a descendant outlives it.
	signalProcessGroup(cmd, syscall.SIGKILL)
	reaped := cmd.ProcessState != nil && waitProcessGroupGone(cmd, 500*time.Millisecond)
	releaseProcessGroup(cmd)
	if !reaped {
		b.cfg.Logger.Warn("opencode diagnostic cleanup unconfirmed")
		return nil, "inconclusive"
	}
	if ctx.Err() != nil {
		return nil, "timeout"
	}
	if out.overflow {
		return nil, "inconclusive"
	}
	if err != nil && len(out.data) == 0 {
		return nil, "inconclusive"
	}
	return out.data, "collected"
}

// currentOpenCodeModel only accepts a fresh session with exactly one user
// input, exact session identity, and one exact prompt match. Resume, timestamps,
// latest-message heuristics and model usage totals cannot establish ownership.
func currentOpenCodeModel(raw []byte, sessionID, prompt string) (provider, model string, ok bool) {
	var exported struct {
		Info struct {
			ID string `json:"id"`
		} `json:"info"`
		Messages []struct {
			Info struct {
				Role      string `json:"role"`
				SessionID string `json:"sessionID"`
				Model     struct {
					ProviderID string `json:"providerID"`
					ModelID    string `json:"modelID"`
				} `json:"model"`
			} `json:"info"`
			Parts []struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"parts"`
		} `json:"messages"`
	}
	if len(raw) > openCodeDiagnosticOutputLimit || sessionID == "" || json.Unmarshal(raw, &exported) != nil || exported.Info.ID != sessionID {
		return "", "", false
	}
	users := 0
	for _, m := range exported.Messages {
		if m.Info.Role != "user" {
			continue
		}
		users++
		if m.Info.SessionID != sessionID || len(m.Parts) != 1 || m.Parts[0].Type != "text" || m.Parts[0].Text != prompt {
			return "", "", false
		}
		provider, model = m.Info.Model.ProviderID, m.Info.Model.ModelID
	}
	return provider, model, users == 1 && validOpenCodeDiagnosticID(provider) && validOpenCodeDiagnosticID(model)
}
func validOpenCodeDiagnosticID(value string) bool {
	return value != "" && len(value) <= 256 && !strings.HasPrefix(value, "-") && !strings.ContainsAny(value, "\x00\r\n\t ")
}

func (b *opencodeBackend) supplementFailureDiagnostic(ctx context.Context, command Command, env []string, prompt string, opts ExecOptions, result eventResult, d *protocol.FailureDiagnostic) *protocol.FailureDiagnostic {
	if result.status != "failed" || !result.sawErrorEvent || !result.processReaped || result.toolCalls != 0 || b.cfg.PrivateInput || opts.Knowledge != nil || ctx.Err() != nil || d.Reason != string(taskfailure.ReasonAgentUnknown) {
		return d
	}
	d.Probe = &protocol.FailureDiagnosticProbe{Status: "inconclusive"}
	if len(opts.CustomArgs) > 0 || len(opts.ExtraArgs) > 0 || opts.ResumeSessionID != "" {
		d.Probe.Status = "unsupported"
		return d
	}
	// Four seconds for work leaves one second for termination and collection.
	probeCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	provider, model := "", ""
	if opts.Model != "" {
		provider, model, _ = strings.Cut(opts.Model, "/")
	} else {
		if opts.ResumeSessionID != "" || !validOpenCodeDiagnosticID(result.sessionID) {
			d.Probe.Status = "unsupported"
			return d
		}
		raw, status := b.diagnosticCommand(probeCtx, command, env, opts.Cwd, "export", result.sessionID)
		if status != "collected" {
			d.Probe.Status = status
			return d
		}
		var ok bool
		provider, model, ok = currentOpenCodeModel(raw, result.sessionID, prompt)
		if !ok {
			return d
		}
		d.ResolvedModel = provider + "/" + model
		d.ModelProvider = provider
		d.ModelSource = "runtime_default"
	}
	if !validOpenCodeDiagnosticID(provider) || !validOpenCodeDiagnosticID(model) || probeCtx.Err() != nil {
		return d
	}
	raw, status := b.diagnosticCommand(probeCtx, command, env, opts.Cwd, "models", provider)
	if status != "collected" {
		d.Probe.Status = status
		return d
	}
	// An empty/stale directory never proves absence. Only an explicit provider
	// rejection for this exact selected provider is accepted.
	message := strings.TrimSpace(string(raw))
	if message == "Provider not found: "+provider {
		d.Reason = string(taskfailure.ReasonAgentMissingConfig)
		d.DetailCode = "provider_not_configured"
		d.Stage = "model_resolution"
		d.EvidenceSource = "configuration_probe"
		d.ModelProvider = provider
		d.Probe = &protocol.FailureDiagnosticProbe{Status: "confirmed", Finding: "provider_not_found"}
	}
	return taskfailure.NormalizeDiagnostic(d, false)
}

var _ io.Writer = (*diagnosticOutput)(nil)
