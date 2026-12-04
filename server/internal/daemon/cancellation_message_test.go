package daemon

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestRunTask_CancellationMessageDoesNotInventServerCause(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("shell-script agent fixture is POSIX-only")
	}
	root := t.TempDir()
	fakeBin := filepath.Join(root, "fake-claude")
	script := `#!/bin/sh
IFS= read -r _
printf '%s\n' '{"type":"assistant","message":{"content":[{"type":"text","text":"cancellation fixture started"}]}}'
exec sleep 30
`
	if err := os.WriteFile(fakeBin, []byte(script), 0o700); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	var cancelledAfterLaunch atomic.Bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/messages") {
			cancelledAfterLaunch.Store(true)
			cancel()
		}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(srv.Close)
	d := &Daemon{
		client:       NewClient(srv.URL),
		logger:       slog.New(slog.NewTextHandler(io.Discard, nil)),
		workspaces:   make(map[string]*workspaceState),
		runtimeIndex: map[string]Runtime{"rt-cancel": {ID: "rt-cancel", Provider: "claude"}},
		cfg: Config{
			WorkspacesRoot: filepath.Join(root, "workspaces"),
			ServerBaseURL:  srv.URL,
			AgentTimeout:   5 * time.Second,
			Agents:         map[string]AgentEntry{"claude": {Path: fakeBin}},
		},
	}
	task := Task{
		ID: "task-cancellation-message", WorkspaceID: "ws-cancellation-message",
		RuntimeID: "rt-cancel", IssueID: "issue-cancel", AgentID: "agent-cancel",
		AuthToken: "mat_test_cancellation",
		Agent:     &AgentData{ID: "agent-cancel", Name: "Test agent"},
	}

	result, err := d.runTask(ctx, task, "claude", 0, d.logger)
	if err != nil {
		t.Fatalf("runTask: %v", err)
	}
	if !cancelledAfterLaunch.Load() {
		t.Fatal("fixture did not reach the running agent before cancellation")
	}
	if result.Status != "cancelled" {
		t.Fatalf("status = %q, want cancelled (comment=%q)", result.Status, result.Comment)
	}
	if want := "Task execution was interrupted. The cancellation source could not be determined."; result.Comment != want {
		t.Fatalf("comment = %q, want %q", result.Comment, want)
	}
	if result.WorkDir == "" || result.EnvRoot == "" {
		t.Fatal("cancelled run lost its execution environment")
	}
}
