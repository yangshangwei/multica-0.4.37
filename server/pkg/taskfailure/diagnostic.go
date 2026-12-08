package taskfailure

import (
	"encoding/json"
	"strings"
	"unicode/utf8"

	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/redact"
)

const MaxDiagnosticBytes = 16 * 1024

func diagnosticText(s string, limit int) string {
	s = strings.ReplaceAll(strings.ToValidUTF8(redact.Text(s), "�"), "\x00", "")
	if len(s) <= limit {
		return s
	}
	const marker = "…[truncated]"
	s = s[:limit-len(marker)]
	for !utf8.ValidString(s) {
		s = s[:len(s)-1]
	}
	return s + marker
}

func diagnosticEnum(value, fallback string, allowed ...string) string {
	for _, candidate := range allowed {
		if value == candidate {
			return value
		}
	}
	return fallback
}

// NormalizeDiagnostic copies and sanitizes a DTO at each trust boundary.
// Private executions expose fixed codes only, never metadata or free text.
func NormalizeDiagnostic(in *protocol.FailureDiagnostic, private bool) *protocol.FailureDiagnostic {
	if in == nil || in.Version != 1 {
		return nil
	}
	d := *in
	known := false
	for _, r := range AllReasons() {
		if d.Reason == string(r) {
			known = true
			break
		}
	}
	if !known {
		d.Reason = string(ReasonAgentUnknown)
	}
	d.Stage = diagnosticEnum(d.Stage, "unknown", "prepare", "launch", "initialize", "model_resolution", "inference", "transport")
	d.EvidenceSource = diagnosticEnum(d.EvidenceSource, "fallback", "structured_error", "known_error_text", "configuration_probe")
	d.DetailCode = diagnosticEnum(d.DetailCode, "", "provider_not_configured", "model_not_available", "authentication_required", "access_denied", "quota_exceeded", "rate_limited", "network_error", "context_exceeded", "runtime_missing", "runtime_unsupported")
	d.ModelSource = diagnosticEnum(d.ModelSource, "unknown", "explicit", "runtime_default")
	if d.EvidenceSource == "fallback" {
		d.DetailCode = ""
		if d.Reason == string(ReasonAgentModelNotFoundOrUnavailable) {
			d.Reason = string(ReasonAgentUnknown)
		}
	}
	if private {
		return &protocol.FailureDiagnostic{Version: 1, Reason: d.Reason, Stage: "unknown", EvidenceSource: "fallback", ModelSource: "unknown"}
	}
	d.RuntimeTool = diagnosticText(d.RuntimeTool, 64)
	for _, field := range []*string{&d.RuntimeVersion, &d.ConfiguredModel, &d.ResolvedModel, &d.ModelProvider, &d.UpstreamCode, &d.UpstreamRequestID} {
		*field = diagnosticText(*field, 256)
	}
	d.RawMessage = diagnosticText(d.RawMessage, 4096)
	if d.HTTPStatus < 100 || d.HTTPStatus > 599 {
		d.HTTPStatus = 0
	}
	if d.Probe != nil {
		p := *d.Probe
		p.Status = diagnosticEnum(p.Status, "inconclusive", "not_run", "confirmed", "inconclusive", "timeout", "unsupported")
		p.Finding = diagnosticEnum(p.Finding, "", "provider_not_found", "model_not_found")
		if p.Status != "confirmed" {
			p.Finding = ""
		}
		d.Probe = &p
	}
	raw, err := json.Marshal(d)
	if err != nil || len(raw) > MaxDiagnosticBytes {
		return nil
	}
	return &d
}

// ParseDiagnostic isolates optional malformed/unknown objects from the host request.
func ParseDiagnostic(raw []byte, private bool) *protocol.FailureDiagnostic {
	if len(raw) == 0 || len(raw) > MaxDiagnosticBytes {
		return nil
	}
	var d protocol.FailureDiagnostic
	if json.Unmarshal(raw, &d) != nil {
		return nil
	}
	return NormalizeDiagnostic(&d, private)
}

func DiagnosticSummary(d *protocol.FailureDiagnostic) *protocol.FailureDiagnosticSummary {
	d = NormalizeDiagnostic(d, false)
	if d == nil {
		return nil
	}
	return &protocol.FailureDiagnosticSummary{Version: d.Version, Reason: d.Reason, DetailCode: d.DetailCode, EvidenceSource: d.EvidenceSource}
}

// BasicDiagnostic uses only observed error text and the launch snapshot.
// In particular, the historical Classify HTTP-404 rule is not model evidence.
func BasicDiagnostic(message, runtimeTool, configuredModel string) *protocol.FailureDiagnostic {
	d := &protocol.FailureDiagnostic{Version: 1, Reason: string(ReasonAgentUnknown), Stage: "unknown", EvidenceSource: "fallback", RuntimeTool: runtimeTool, ConfiguredModel: configuredModel, ModelSource: "unknown", RawMessage: message}
	if configuredModel != "" {
		d.ModelSource = "explicit"
	}
	lower := strings.ToLower(message)
	switch {
	case strings.Contains(lower, "provider not found:") || ProviderUnconfigured(message):
		d.Reason, d.DetailCode = string(ReasonAgentMissingConfig), "provider_not_configured"
	case strings.Contains(lower, "model not found") || strings.Contains(lower, "model_not_found") || strings.Contains(lower, "model is not available"):
		d.Reason, d.DetailCode = string(ReasonAgentModelNotFoundOrUnavailable), "model_not_available"
	case strings.Contains(lower, "not logged in") || strings.Contains(lower, "authentication_error") || strings.Contains(lower, "invalid api key") || strings.Contains(lower, "authentication required"):
		d.Reason, d.DetailCode = string(ReasonAgentProviderAuthOrAccess), "authentication_required"
	case strings.Contains(lower, "access denied") || strings.Contains(lower, "permission denied") || strings.Contains(lower, "do not have access"):
		d.Reason, d.DetailCode = string(ReasonAgentProviderAuthOrAccess), "access_denied"
	default:
		r := Classify(message)
		if r != ReasonAgentModelNotFoundOrUnavailable && r != ReasonAgentProviderAuthOrAccess {
			d.Reason = string(r)
		}
	}
	if d.Reason != string(ReasonAgentUnknown) {
		d.EvidenceSource = "known_error_text"
	}
	return NormalizeDiagnostic(d, false)
}

// StructuredDiagnostic recognizes only explicit provider error codes. Conflicting
// terminal text is preserved, but cannot be promoted to a more specific cause.
func StructuredDiagnostic(message, runtimeTool, model, code string) *protocol.FailureDiagnostic {
	d := BasicDiagnostic(message, runtimeTool, model)
	var reason Reason
	detail := ""
	switch strings.ToLower(code) {
	case "providermodelnotfounderror", "model_not_found", "model_not_available":
		reason, detail = ReasonAgentModelNotFoundOrUnavailable, "model_not_available"
	case "providernotfounderror", "provider_not_found":
		reason, detail = ReasonAgentMissingConfig, "provider_not_configured"
	case "authentication_error", "authenticationrequired", "providerautherror", "unauthorized":
		reason, detail = ReasonAgentProviderAuthOrAccess, "authentication_required"
	case "permission_denied", "access_denied", "forbidden":
		reason, detail = ReasonAgentProviderAuthOrAccess, "access_denied"
	case "insufficient_quota", "insufficient_balance":
		reason, detail = ReasonAgentProviderQuotaLimit, "quota_exceeded"
	case "rate_limit_exceeded", "rate_limit_error":
		reason, detail = ReasonAgentProviderCapacityOrRateLimit, "rate_limited"
	case "context_length_exceeded", "prompt_too_long":
		reason, detail = ReasonAgentContextOverflow, "context_exceeded"
	}
	d.UpstreamCode = code
	if reason != "" {
		if d.Reason != string(ReasonAgentUnknown) && d.Reason != string(reason) {
			d.Reason, d.DetailCode, d.EvidenceSource = string(ReasonAgentUnknown), "", "fallback"
		} else {
			d.Reason, d.DetailCode, d.EvidenceSource = string(reason), detail, "structured_error"
		}
	}
	return NormalizeDiagnostic(d, false)
}
