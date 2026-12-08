package daemon

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

func TestFailureDiagnosticReportIsAdditiveAndPrivate(t *testing.T) {
	secret := "sk-" + strings.Repeat("s", 40)
	var bodies []map[string]json.RawMessage
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]json.RawMessage
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
		bodies = append(bodies, body)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	client := NewClient(srv.URL)
	diag := taskfailure.BasicDiagnostic("authentication_error: "+secret, "fixture", "old-model")
	for _, private := range []bool{false, true} {
		var fence *protocol.TaskKnowledgeFence
		if private {
			fence = &protocol.TaskKnowledgeFence{}
		}
		if err := client.FailTaskWithDiagnostic(context.Background(), "task", "original control error", "session", "workdir", "branch", "agent_error.unknown", false, "", "", diag, fence); err != nil {
			t.Fatal(err)
		}
	}
	if err := client.FailTask(context.Background(), "task", "original control error", "session", "workdir", "branch", "agent_error.unknown", false, "", ""); err != nil {
		t.Fatal(err)
	}
	for _, body := range bodies {
		if string(body["error"]) != `"original control error"` || string(body["failure_reason"]) != `"agent_error.unknown"` || string(body["session_id"]) != `"session"` {
			t.Fatal(body)
		}
	}
	if strings.Contains(string(bodies[0]["failure_diagnostic"]), secret) || !strings.Contains(string(bodies[0]["failure_diagnostic"]), "old-model") {
		t.Fatal(string(bodies[0]["failure_diagnostic"]))
	}
	if strings.Contains(string(bodies[1]["failure_diagnostic"]), "old-model") || strings.Contains(string(bodies[1]["failure_diagnostic"]), "raw_message") {
		t.Fatal(string(bodies[1]["failure_diagnostic"]))
	}
	if _, ok := bodies[2]["failure_diagnostic"]; ok {
		t.Fatal("legacy call unexpectedly added diagnostics")
	}
}

func TestFailureDiagnosticExecuteAndDrainPreservesControl(t *testing.T) {
	d := newTestDaemon(t)
	base := agent.Result{Status: "failed", Error: "HTTP 404", SessionID: "session", ResumeRejected: true}
	var outputs []agent.Result
	for _, enabled := range []bool{false, true} {
		result := base
		if enabled {
			result.FailureDiagnostic = taskfailure.BasicDiagnostic(result.Error, "other", "launch-model")
		}
		backend := &fakeBackend{results: []agent.Result{result}}
		var seq atomic.Int32
		got, tools, err := d.executeAndDrain(context.Background(), backend, "prompt", agent.ExecOptions{}, slog.New(slog.NewTextHandler(io.Discard, nil)), "task", "", &seq)
		if err != nil || tools != 0 {
			t.Fatalf("%v %d", err, tools)
		}
		outputs = append(outputs, got)
	}
	if outputs[0].Status != outputs[1].Status || outputs[0].Error != outputs[1].Error || outputs[0].SessionID != outputs[1].SessionID || outputs[0].ResumeRejected != outputs[1].ResumeRejected {
		t.Fatal(outputs)
	}
	if outputs[1].FailureDiagnostic == nil || outputs[1].FailureDiagnostic.Reason != string(taskfailure.ReasonAgentUnknown) {
		t.Fatal(outputs[1].FailureDiagnostic)
	}
}

func TestFailureDiagnosticNonFailureCallbacksOmitSnapshot(t *testing.T) {
	for _, status := range []string{"completed", "cancelled"} {
		t.Run(status, func(t *testing.T) {
			var body map[string]json.RawMessage
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Error(err)
				}
				w.WriteHeader(200)
			}))
			defer srv.Close()
			d := &Daemon{client: NewClient(srv.URL)}
			d.reportTaskResult(context.Background(), "task", TaskResult{Status: status, Comment: "original", FailureDiagnostic: taskfailure.BasicDiagnostic("unknown", "fixture", "")}, slog.Default())
			if _, ok := body["failure_diagnostic"]; ok {
				t.Fatal("nonfailure sent diagnostic")
			}
		})
	}
}
