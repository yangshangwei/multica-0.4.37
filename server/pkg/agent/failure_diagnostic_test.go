package agent

import (
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

func TestClaudeFailureDiagnostic(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX fake CLI")
	}
	for _, tc := range []struct{ message, code, reason string }{
		{"Model not found: fixture", "", "agent_error.model_not_found_or_unavailable"},
		{"authentication_error: login required", "", "agent_error.provider_auth_or_access"},
		{"insufficient_balance", "", "agent_error.provider_quota_limit"},
		{"Prompt is too long", "prompt_too_long", "agent_error.context_overflow"},
		{"Unexpected server error", "future", "agent_error.unknown"},
	} {
		t.Run(tc.reason, func(t *testing.T) {
			frame, _ := json.Marshal(map[string]any{"type": "result", "is_error": true, "result": tc.message, "terminal_reason": tc.code, "session_id": "fixture-session", "model": "fixture-model"})
			r := runClaudeFixture(t, string(frame)+"\n", "")
			d := r.FailureDiagnostic
			if r.Status != "failed" || d == nil || d.Reason != tc.reason || d.ResolvedModel != "fixture-model" {
				t.Fatalf("result %#v diagnostic %#v", r, d)
			}
		})
	}
	r := runClaudeFixture(t, "{\"type\":\"result\",\"result\":\"ok\",\"session_id\":\"fixture\"}\n", "")
	if r.FailureDiagnostic != nil {
		t.Fatal("success has diagnostic")
	}
}

func TestCodexFailureDiagnosticTerminalEvidence(t *testing.T) {
	for _, tc := range []struct{ code, reason string }{{"model_not_found", "agent_error.model_not_found_or_unavailable"}, {"permission_denied", "agent_error.provider_auth_or_access"}, {"future", "agent_error.unknown"}} {
		t.Run(tc.code, func(t *testing.T) {
			c, _, _ := newTestCodexClient(t)
			c.handleRawNotification("error", map[string]any{"willRetry": true, "error": map[string]any{"message": "retry", "code": "authentication_error"}})
			if c.failureDiagnostic != nil {
				t.Fatal("retry produced terminal diagnostic")
			}
			c.handleRawNotification("error", map[string]any{"error": map[string]any{"message": "early", "code": "authentication_error"}})
			c.handleRawNotification("turn/completed", map[string]any{"turn": map[string]any{"status": "failed", "error": map[string]any{"message": "final", "code": tc.code}}})
			if c.failureDiagnostic == nil || c.failureDiagnostic.Reason != tc.reason || c.failureDiagnostic.RawMessage != "final" {
				t.Fatal(c.failureDiagnostic)
			}
			if c.getTurnError() != "early" {
				t.Fatal("diagnostic changed legacy first-error policy")
			}
		})
	}
}

func TestOpencodeFailureDiagnosticStructuredEvents(t *testing.T) {
	b := &opencodeBackend{cfg: Config{Logger: slog.Default()}}
	for _, tc := range []struct{ code, reason string }{{"ProviderModelNotFoundError", "agent_error.model_not_found_or_unavailable"}, {"ProviderAuthError", "agent_error.provider_auth_or_access"}, {"future", "agent_error.unknown"}} {
		raw, _ := json.Marshal(map[string]any{"type": "error", "error": map[string]any{"name": tc.code, "data": map[string]any{"message": "generic", "providerID": "fixture", "modelID": "model"}}})
		r := b.processEvents(strings.NewReader(string(raw)), make(chan Message, 10))
		if r.diagnostic == nil || r.diagnostic.Reason != tc.reason || r.diagnostic.ResolvedModel != "fixture/model" {
			t.Fatal(r.diagnostic)
		}
	}
}

func TestOpencodeFailureDiagnosticExportBinding(t *testing.T) {
	good := `{"info":{"id":"ses-fixture"},"messages":[{"info":{"role":"user","sessionID":"ses-fixture","model":{"providerID":"fixture","modelID":"model"}},"parts":[{"type":"text","text":"prompt"}]}]}`
	if p, m, ok := currentOpenCodeModel([]byte(good), "ses-fixture", "prompt"); !ok || p != "fixture" || m != "model" {
		t.Fatal(p, m, ok)
	}
	for _, bad := range []string{strings.ReplaceAll(good, "ses-fixture", "old"), strings.ReplaceAll(good, "prompt", "old-input"), strings.ReplaceAll(good, `"sessionID":"ses-fixture",`, ""), strings.ReplaceAll(good, `"providerID":"fixture"`, `"providerID":"--evil"`), good[:len(good)-2] + "," + good[strings.Index(good, `[{`)+1:]} {
		if _, _, ok := currentOpenCodeModel([]byte(bad), "ses-fixture", "prompt"); ok {
			t.Fatalf("accepted unrelated export %s", bad)
		}
	}
}

func TestOpencodeFailureDiagnosticProbe(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX fake CLI")
	}
	for _, tc := range []struct{ name, output, status string }{{"missing", "Provider not found: fixture", "confirmed"}, {"empty", "", "inconclusive"}, {"unrelated", "Provider not found: other", "inconclusive"}} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			path := filepath.Join(dir, "fake-cli")
			script := `#!/bin/sh
[ "$1" = "prefix" ] || exit 91
shift
[ "$PWD" = "$EXPECTED_CWD" ] || exit 92
[ "$SAME_ENV_MARKER" = "fixture" ] || exit 93
printf '%s\n' "$1" >> "$CALLS"
case "$1" in
run) cat >/dev/null; echo '{"type":"error","sessionID":"ses-fixture","error":{"name":"UnknownError","data":{"message":"Unexpected server error"}}}' ;;
export) echo '{"info":{"id":"ses-fixture"},"messages":[{"info":{"role":"user","sessionID":"ses-fixture","model":{"providerID":"fixture","modelID":"model"}},"parts":[{"type":"text","text":"prompt"}]}]}' ;;
models) printf '%s' "$PROBE_OUTPUT" ;;
*) exit 94 ;;
esac
`
			writeTestExecutable(t, path, []byte(script))
			b, err := New("opencode", Config{ExecutablePath: path, LaunchPrefix: []string{"prefix"}, Logger: slog.Default(), Env: map[string]string{"EXPECTED_CWD": dir, "SAME_ENV_MARKER": "fixture", "CALLS": filepath.Join(dir, "calls"), "PROBE_OUTPUT": tc.output}})
			if err != nil {
				t.Fatal(err)
			}
			session, err := b.Execute(context.Background(), "prompt", ExecOptions{Cwd: dir, Timeout: 10 * time.Second})
			if err != nil {
				t.Fatal(err)
			}
			for range session.Messages {
			}
			r := <-session.Result
			if r.Error != "Unexpected server error" || r.Status != "failed" || r.FailureDiagnostic == nil || r.FailureDiagnostic.Probe == nil || r.FailureDiagnostic.Probe.Status != tc.status {
				t.Fatalf("%#v %#v", r, r.FailureDiagnostic)
			}
			calls, err := os.ReadFile(filepath.Join(dir, "calls"))
			if err != nil {
				t.Fatal(err)
			}
			if string(calls) != "run\nexport\nmodels\n" {
				t.Fatalf("unexpected commands %q", calls)
			}
			if tc.status == "confirmed" && r.FailureDiagnostic.Reason != string(taskfailure.ReasonAgentMissingConfig) {
				t.Fatal(r.FailureDiagnostic)
			}
			if tc.status != "confirmed" && r.FailureDiagnostic.Reason != string(taskfailure.ReasonAgentUnknown) {
				t.Fatal("absence became certainty")
			}
		})
	}
}

func TestOpencodeFailureDiagnosticProbeBudgetAndSkips(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX fake CLI")
	}
	dir := t.TempDir()
	path := filepath.Join(dir, "fake-probe")
	writeTestExecutable(t, path, []byte("#!/bin/sh\ncase \"$1\" in\nmodels) sleep 10 ;;\n*) exit 1;;\nesac\n"))
	b := &opencodeBackend{cfg: Config{ExecutablePath: path, Logger: slog.Default()}}
	opts := ExecOptions{Cwd: dir, Model: "fixture/model"}
	r := eventResult{status: "failed", sawErrorEvent: true, processReaped: true}
	start := time.Now()
	d := b.supplementFailureDiagnostic(context.Background(), NewCommand(path, nil), os.Environ(), "prompt", opts, r, taskfailure.BasicDiagnostic("unknown", "opencode", opts.Model))
	if elapsed := time.Since(start); elapsed > 5*time.Second+250*time.Millisecond {
		t.Fatalf("budget exceeded: %s", elapsed)
	}
	if d.Probe == nil || d.Probe.Status != "timeout" || d.Reason != string(taskfailure.ReasonAgentUnknown) {
		t.Fatal(d)
	}
	// No eligible path below may try to execute this deliberately missing file.
	command := NewCommand(filepath.Join(dir, "missing"), nil)
	for _, tc := range []struct {
		status                  string
		tools                   int
		private, cancel, reaped bool
	}{{"completed", 0, false, false, true}, {"failed", 1, false, false, true}, {"failed", 0, true, false, true}, {"failed", 0, false, true, true}, {"failed", 0, false, false, false}} {
		ctx, cancel := context.WithCancel(context.Background())
		if tc.cancel {
			cancel()
		}
		b.cfg.PrivateInput = tc.private
		r.status = tc.status
		r.toolCalls = tc.tools
		r.processReaped = tc.reaped
		d = b.supplementFailureDiagnostic(ctx, command, nil, "prompt", opts, r, taskfailure.BasicDiagnostic("unknown", "opencode", opts.Model))
		cancel()
		if d.Probe != nil {
			t.Fatalf("ineligible execution probed: %#v", tc)
		}
	}
}

func TestOpencodeFailureDiagnosticProbeOutputBound(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX fake CLI")
	}
	path := filepath.Join(t.TempDir(), "fake-probe")
	writeTestExecutable(t, path, []byte("#!/bin/sh\nyes x\n"))
	b := &opencodeBackend{cfg: Config{Logger: slog.Default()}}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	start := time.Now()
	raw, status := b.diagnosticCommand(ctx, NewCommand(path, nil), os.Environ(), "", "export", "fixture")
	if len(raw) != 0 || status != "inconclusive" || time.Since(start) > 5*time.Second {
		t.Fatalf("overflow: %d %s %s", len(raw), status, time.Since(start))
	}
}

func TestOpencodeFailureDiagnosticUnreplicableConfiguration(t *testing.T) {
	b := &opencodeBackend{cfg: Config{Logger: slog.Default()}}
	for _, opts := range []ExecOptions{{Model: "fixture/model", ResumeSessionID: "old"}, {ExtraArgs: []string{"--config", "other"}}, {CustomArgs: []string{"--model", "other/model"}}} {
		d := b.supplementFailureDiagnostic(context.Background(), NewCommand(filepath.Join(t.TempDir(), "missing"), nil), nil, "prompt", opts, eventResult{status: "failed", sawErrorEvent: true, processReaped: true}, taskfailure.BasicDiagnostic("unknown", "opencode", opts.Model))
		if d.Probe == nil || d.Probe.Status != "unsupported" || d.Reason != string(taskfailure.ReasonAgentUnknown) {
			t.Fatal(d)
		}
	}
}

func TestCodexFailureDiagnosticModelUsesFreshHandshakeOnly(t *testing.T) {
	c, _, _ := newTestCodexClient(t)
	c.observeDiagnosticThreadModel(json.RawMessage(`{"model":"current","modelProvider":"provider","thread":{"id":"fixture"}}`))
	if c.diagnosticResolvedModel != "current" || c.diagnosticModelProvider != "provider" {
		t.Fatal("fresh handshake model missing")
	}
	c.observeDiagnosticThreadModel(json.RawMessage(`{"thread":{"id":"fixture","model":"historical"},"modelUsage":{"other":{}}}`))
	if c.diagnosticResolvedModel != "" || c.diagnosticModelProvider != "" {
		t.Fatal("historical model invented")
	}
}
