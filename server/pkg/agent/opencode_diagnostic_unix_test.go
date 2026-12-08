//go:build unix

package agent

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestOpencodeFailureDiagnosticReapsDescendants(t *testing.T) {
	dir := t.TempDir()
	pidFile := filepath.Join(dir, "pid")
	path := filepath.Join(dir, "probe")
	writeTestExecutable(t, path, []byte("#!/bin/sh\nsleep 30 >/dev/null 2>&1 &\necho $! > \"$PROBE_PID\"\nsleep 30\n"))
	b := &opencodeBackend{cfg: Config{Logger: slog.Default()}}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	done := make(chan string, 1)
	go func() {
		_, status := b.diagnosticCommand(ctx, NewCommand(path, nil), append(os.Environ(), "PROBE_PID="+pidFile), dir, "models", "fixture")
		done <- status
	}()
	var raw []byte
	var err error
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		raw, err = os.ReadFile(pidFile)
		if err == nil && len(strings.TrimSpace(string(raw))) > 0 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err != nil || len(raw) == 0 {
		t.Fatal("fake descendant did not start", err)
	}
	started := time.Now()
	cancel()
	status := <-done
	if status != "timeout" {
		t.Fatalf("cleanup was not confirmed: %s", status)
	}
	if time.Since(started) > time.Second {
		t.Fatal("cleanup budget exceeded")
	}
	pid, err := strconv.Atoi(strings.TrimSpace(string(raw)))
	if err != nil {
		t.Fatal(err)
	}
	waitProcessGone(t, pid)
}
