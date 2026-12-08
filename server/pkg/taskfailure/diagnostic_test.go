package taskfailure

import (
	"encoding/json"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestFailureDiagnosticBoundaries(t *testing.T) {
	secret := "sk-" + strings.Repeat("s", 40)
	d := NormalizeDiagnostic(&protocol.FailureDiagnostic{Version: 1, Reason: "future", RuntimeTool: strings.Repeat("界", 100), RuntimeVersion: secret, ConfiguredModel: secret, ResolvedModel: secret, ModelProvider: secret, UpstreamCode: secret, UpstreamRequestID: secret, RawMessage: secret + strings.Repeat("界", 3000) + "\x00", Stage: "future", DetailCode: "secret", EvidenceSource: "future", Probe: &protocol.FailureDiagnosticProbe{Status: "timeout", Finding: "provider_not_found"}}, false)
	raw, _ := json.Marshal(d)
	if strings.Contains(string(raw), secret) || strings.Contains(d.RawMessage, "\x00") || !utf8.ValidString(d.RawMessage) || len(d.RawMessage) > 4096 || len(d.RuntimeTool) > 64 || len(raw) > MaxDiagnosticBytes {
		t.Fatalf("unsafe diagnostic: %s", raw)
	}
	if d.Reason != string(ReasonAgentUnknown) || d.Stage != "unknown" || d.DetailCode != "" || d.Probe.Finding != "" {
		t.Fatal(d)
	}
	for _, bad := range []string{`null`, `{}`, `{"version":2}`, `{"version":1,"raw_message":[]}`, strings.Repeat("x", MaxDiagnosticBytes+1)} {
		if ParseDiagnostic([]byte(bad), false) != nil {
			t.Fatalf("accepted %s", bad[:min(60, len(bad))])
		}
	}
}

func TestFailureDiagnosticEvidenceAndControlIndependence(t *testing.T) {
	for _, tc := range []struct{ message, code, reason string }{
		{"HTTP 404", "", string(ReasonAgentUnknown)},
		{"Unexpected server error. Check server logs for details.", "", string(ReasonAgentUnknown)},
		{"Provider not found: anthropic", "", string(ReasonAgentMissingConfig)},
		{"Model not found: example", "", string(ReasonAgentModelNotFoundOrUnavailable)},
		{"generic", "ProviderModelNotFoundError", string(ReasonAgentModelNotFoundOrUnavailable)},
		{"generic", "ProviderAuthError", string(ReasonAgentProviderAuthOrAccess)},
		{"authentication_error", "model_not_found", string(ReasonAgentUnknown)},
	} {
		t.Run(tc.message+tc.code, func(t *testing.T) {
			before := Classify(tc.message)
			d := StructuredDiagnostic(tc.message, "opencode", "", tc.code)
			if d.Reason != tc.reason {
				t.Fatalf("got %#v", d)
			}
			if Classify(tc.message) != before {
				t.Fatal("control changed")
			}
			if d.ResolvedModel != "" {
				t.Fatal("invented model")
			}
		})
	}
}

func TestFailureDiagnosticPrivateProjectionAndSummary(t *testing.T) {
	d := BasicDiagnostic("Provider not found: secret-provider", "runtime-secret", "model-secret")
	p := NormalizeDiagnostic(d, true)
	raw, _ := json.Marshal(p)
	if strings.Contains(string(raw), "secret") || p.RawMessage != "" || p.ConfiguredModel != "" {
		t.Fatal(string(raw))
	}
	summary, _ := json.Marshal(DiagnosticSummary(d))
	if strings.Contains(string(summary), "secret") {
		t.Fatal(string(summary))
	}
	if d.RawMessage == "" {
		t.Fatal("normalization mutated caller")
	}
}

func TestFailureDiagnosticEveryTextFieldIsBounded(t *testing.T) {
	oversized := strings.Repeat("界", 300)
	d := NormalizeDiagnostic(&protocol.FailureDiagnostic{Version: 1, RuntimeTool: oversized, RuntimeVersion: oversized, ConfiguredModel: oversized, ResolvedModel: oversized, ModelProvider: oversized, UpstreamCode: oversized, UpstreamRequestID: oversized}, false)
	if len(d.RuntimeTool) > 64 {
		t.Fatal("runtime limit")
	}
	for _, field := range []string{d.RuntimeVersion, d.ConfiguredModel, d.ResolvedModel, d.ModelProvider, d.UpstreamCode, d.UpstreamRequestID} {
		if len(field) > 256 || !utf8.ValidString(field) || !strings.HasSuffix(field, "[truncated]") {
			t.Fatalf("invalid bounded field %q", field)
		}
	}
}
