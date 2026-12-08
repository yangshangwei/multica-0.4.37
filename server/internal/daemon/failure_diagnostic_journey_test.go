package daemon

import (
	"context"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

// TestFailureDiagnosticBrowserReporter is the opt-in transport half of the
// Playwright journey. It never discovers an installed CLI or reads its account.
func TestFailureDiagnosticBrowserReporter(t *testing.T) {
	if os.Getenv("MULTICA_DIAGNOSTIC_BROWSER_REPORTER") != "1" {
		t.Skip("requires the isolated synthetic browser journey")
	}
	u, err := url.Parse(os.Getenv("NEXT_PUBLIC_API_URL"))
	if err != nil || u.Scheme != "http" || (u.Hostname() != "127.0.0.1" && u.Hostname() != "localhost") || !strings.HasPrefix(os.Getenv("TASK_DATABASE_NAME"), "diagnostics_browser_") {
		t.Fatal("reporter requires the owned loopback browser environment")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	dir := t.TempDir()
	cli := filepath.Join(dir, "synthetic-opencode")
	provider := "opencode"
	wantReason := "agent_error.missing_config"
	script := `#!/bin/sh
case "$1" in
run) cat >/dev/null; echo '{"type":"error","sessionID":"synthetic-session","error":{"name":"UnknownError","data":{"message":"Unexpected server error. Check server logs for details."}}}' ;;
export) echo '{"info":{"id":"synthetic-session"},"messages":[{"info":{"role":"user","sessionID":"synthetic-session","model":{"providerID":"synthetic-provider","modelID":"model-at-failure"}},"parts":[{"type":"text","text":"synthetic diagnostic journey"}]}]}' ;;
models) echo 'Provider not found: synthetic-provider' ;;
*) exit 2 ;;
esac
`
	if os.Getenv("DIAGNOSTIC_REPORTER_KIND") == "claude" {
		provider, wantReason = "claude", "agent_error.provider_auth_or_access"
		script = `#!/bin/sh
echo '{"type":"result","is_error":true,"result":"authentication_error: login required","session_id":"synthetic-claude-session","model":"synthetic-claude-model"}'
`
	}
	if strings.HasPrefix(os.Getenv("DIAGNOSTIC_REPORTER_KIND"), "codex") {
		provider, wantReason = "codex", "agent_error.model_not_found_or_unavailable"
		script = `#!/bin/sh
read line
echo '{"jsonrpc":"2.0","id":1,"result":{}}'
read line
read line
echo '{"jsonrpc":"2.0","id":2,"result":{"thread":{"id":"synthetic-thread"},"model":"synthetic-codex-model"}}'
read line
echo '{"jsonrpc":"2.0","id":3,"result":{}}'
echo '{"jsonrpc":"2.0","method":"turn/started","params":{"threadId":"synthetic-thread","turn":{"id":"synthetic-turn"}}}'
echo '{"jsonrpc":"2.0","method":"error","params":{"threadId":"synthetic-thread","willRetry":true,"error":{"message":"Transient retry","code":"rate_limit_error"}}}'
`
		if os.Getenv("DIAGNOSTIC_REPORTER_KIND") == "codex-success" {
			script += `echo '{"jsonrpc":"2.0","method":"item/completed","params":{"threadId":"synthetic-thread","item":{"type":"agentMessage","id":"synthetic-message","text":"Synthetic retry recovered"}}}'
echo '{"jsonrpc":"2.0","method":"turn/completed","params":{"threadId":"synthetic-thread","turn":{"id":"synthetic-turn","status":"completed"}}}'
`
		} else {
			script += `echo '{"jsonrpc":"2.0","method":"turn/completed","params":{"threadId":"synthetic-thread","turn":{"id":"synthetic-turn","status":"failed","error":{"message":"Model not found: synthetic-codex-model","code":"model_not_found"}}}}'
`
		}
	}
	if os.Getenv("DIAGNOSTIC_REPORTER_KIND") == "codebuddy" {
		provider, wantReason = "codebuddy", "agent_error.unknown"
		script = `#!/bin/sh
read line
echo '{"type":"result","is_error":true,"result":"Synthetic unknown runtime failure","session_id":"synthetic-codebuddy-session"}'
`
	}
	if err := os.WriteFile(cli, []byte(script), 0700); err != nil {
		t.Fatal(err)
	}
	backend, err := agent.New(provider, agent.Config{ExecutablePath: cli})
	if err != nil {
		t.Fatal(err)
	}
	session, err := backend.Execute(ctx, "synthetic diagnostic journey", agent.ExecOptions{Cwd: dir})
	if err != nil {
		t.Fatal(err)
	}
	for range session.Messages {
	}
	result := <-session.Result
	if provider == "codebuddy" {
		if result.Status != "failed" || result.FailureDiagnostic != nil {
			t.Fatal("generic adapter fixture did not fail through the base path")
		}
		result.FailureDiagnostic = taskfailure.BasicDiagnostic(result.Error, provider, "")
	}
	client := NewClient(u.String())
	client.SetToken(os.Getenv("DIAGNOSTIC_REPORTER_TOKEN"))
	if os.Getenv("DIAGNOSTIC_REPORTER_KIND") == "codex-success" {
		if result.Status != "completed" || result.FailureDiagnostic != nil {
			t.Fatal("recovered Codex retry produced a terminal failure")
		}
		if err := client.CompleteTask(ctx, os.Getenv("DIAGNOSTIC_REPORTER_TASK"), result.Output, "", "", "", false, "", ""); err != nil {
			t.Fatal(err)
		}
		return
	}
	if result.FailureDiagnostic == nil || result.FailureDiagnostic.Reason != wantReason {
		t.Fatal("fake CLI did not produce provider diagnostic")
	}
	if provider == "opencode" && (result.FailureDiagnostic.EvidenceSource != "configuration_probe" || result.FailureDiagnostic.ResolvedModel != "synthetic-provider/model-at-failure") {
		t.Fatal("generic error was not resolved by current-input probe evidence")
	}
	if err := client.FailTaskWithDiagnostic(ctx, os.Getenv("DIAGNOSTIC_REPORTER_TASK"), result.Error, "", "", "", taskfailure.Classify(result.Error).String(), false, "", "", result.FailureDiagnostic); err != nil {
		t.Fatal(err)
	}
}
