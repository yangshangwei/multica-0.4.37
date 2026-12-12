package daemon

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestDeliveryVerificationClaim(t *testing.T) {
	if !strings.Contains(","+daemonClientCapabilities()+",", ",delivery-verification-v1,") {
		t.Error("daemon does not advertise delivery verification support")
	}
	for _, mode := range []string{"pinned", "dirty", "resource mismatch", "missing resource", "in place", "missing commit", "tree mismatch", "invalid target"} {
		t.Run(mode, func(t *testing.T) {
			d, _, cleanup := newLeaderReuseTestDaemon(t)
			defer cleanup()
			d.cfg.DaemonID = "verification-daemon"
			d.localPathLocks = NewLocalPathLocker()
			repo := createDaemonTestRepo(t)
			base := runGitForGC(t, repo, "rev-parse", "HEAD")
			runGitForGC(t, repo, "checkout", "-b", "candidate")
			if err := os.WriteFile(filepath.Join(repo, "retry.go"), []byte("candidate\n"), 0644); err != nil {
				t.Fatal(err)
			}
			runGitForGC(t, repo, "add", "retry.go")
			runGitForGC(t, repo, "commit", "-m", "Candidate under test")
			commit := runGitForGC(t, repo, "rev-parse", "HEAD")
			tree := runGitForGC(t, repo, "rev-parse", "HEAD^{tree}")
			runGitForGC(t, repo, "checkout", "--detach", base)
			if err := os.WriteFile(filepath.Join(repo, "retry.go"), []byte("user edits\n"), 0644); err != nil {
				t.Fatal(err)
			}
			const resource = "33333333-3333-4333-8333-333333333333"
			candidate := map[string]string{"base_commit": base, "commit": commit, "tree": tree}
			target := map[string]any{"source_task_id": "22222222-2222-4222-8222-222222222222", "resource_id": resource, "candidate": candidate}
			ref := localDirectoryRef{LocalPath: repo, DaemonID: d.cfg.DaemonID, ExecutionMode: localDirectoryModeWorktree}
			switch mode {
			case "resource mismatch":
				target["resource_id"] = "44444444-4444-4444-8444-444444444444"
			case "in place":
				ref.ExecutionMode = localDirectoryModeInPlace
			case "missing commit":
				candidate["commit"] = strings.Repeat("d", 40)
			case "tree mismatch":
				candidate["tree"] = runGitForGC(t, repo, "rev-parse", "HEAD^{tree}")
			case "invalid target":
				delete(target, "source_task_id")
			}
			refJSON, err := json.Marshal(ref)
			if err != nil {
				t.Fatal(err)
			}
			task := leaderReuseTestTask("11112222-3333-4444-5555-666677778888")
			task.IsLeaderTask = false
			if mode != "missing resource" {
				task.ProjectResources = []ProjectResourceData{{ID: resource, ResourceType: localDirectoryResourceType, ResourceRef: refJSON}}
			}
			descriptor, err := json.Marshal(map[string]any{"delivery_verification_target": target})
			if err != nil {
				t.Fatal(err)
			}
			if err = json.Unmarshal(descriptor, &task); err != nil {
				t.Fatal(err)
			}
			seen := filepath.Join(t.TempDir(), "seen")
			script := "#!/bin/sh\nIFS= read -r _\n{ git rev-parse HEAD; cat retry.go; } > \"" + seen + "\"\n"
			if mode == "dirty" {
				script += "echo modified > retry.go\n"
			}
			script += "echo '{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":false,\"result\":\"done\"}'\n"
			if err := os.WriteFile(d.cfg.Agents["claude"].Path, []byte(script), 0755); err != nil {
				t.Fatal(err)
			}
			result, err := d.runTask(t.Context(), task, "claude", 0, d.logger)
			output, readErr := os.ReadFile(seen)
			if mode != "pinned" && mode != "dirty" {
				if err == nil || !os.IsNotExist(readErr) {
					t.Fatalf("invalid verification started: err=%v launched=%v", err, readErr == nil)
				}
				return
			}
			if readErr != nil || string(output) != commit+"\ncandidate\n" {
				t.Fatalf("provider read wrong tree: %q read=%v run=%v", output, readErr, err)
			}
			if b, read := os.ReadFile(filepath.Join(repo, "retry.go")); read != nil || string(b) != "user edits\n" {
				t.Fatal("user edits changed")
			}
			if mode == "dirty" {
				if err == nil || result.BranchName != "" {
					t.Fatalf("dirty result reported: %v %q", err, result.BranchName)
				}
				if b, read := os.ReadFile(filepath.Join(result.WorkDir, "retry.go")); read != nil || string(b) != "modified\n" {
					t.Fatal("uncommitted edits lost")
				}
				return
			}
			if err != nil || result.Status != "completed" || result.BranchName != "" || result.LocalWorktreeCandidate != nil {
				t.Fatalf("unexpected verification outcome: %v, %+v", err, result)
			}
			if _, err := os.Stat(result.WorkDir); !os.IsNotExist(err) {
				t.Fatal("clean verification worktree was left behind")
			}
			defer noSleepRetry(t)()
			var calls atomic.Int32
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var body map[string]any
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
					t.Error(err)
				}
				got, _ := json.Marshal(body["local_worktree_verified"])
				want, _ := json.Marshal(target)
				if string(got) != string(want) || body["local_worktree_candidate"] != nil || body["branch_name"] != nil {
					t.Errorf("wrong verification callback: %s, want %s", got, want)
				}
				if calls.Add(1) == 1 {
					w.WriteHeader(http.StatusBadGateway)
					return
				}
				w.WriteHeader(http.StatusOK)
			}))
			defer srv.Close()
			d.client = NewClient(srv.URL)
			d.reportTaskResult(t.Context(), task.ID, result, slog.Default())
			if calls.Load() != 2 {
				t.Fatalf("expected verification replay, got %d requests", calls.Load())
			}
		})
	}
}

func TestDeliveryVerificationPrompt(t *testing.T) {
	task := leaderReuseTestTask("11112222-3333-4444-5555-666677778888")
	task.IsLeaderTask = false
	if strings.Contains(BuildPrompt(task, "claude"), "## Delivery verification target") {
		t.Fatal("ordinary run received verification instructions")
	}
	target := &protocol.DeliveryVerificationTarget{SourceTaskID: "22222222-2222-4222-8222-222222222222", ResourceID: "33333333-3333-4333-8333-333333333333", Candidate: protocol.LocalWorktreeCandidate{BaseCommit: strings.Repeat("a", 40), Commit: strings.Repeat("b", 40), Tree: strings.Repeat("c", 40)}}
	task.DeliveryVerificationTarget = target
	prompt := BuildPrompt(task, "claude")
	for _, want := range []string{"## Delivery verification target\n", "source_task_id=" + target.SourceTaskID + "\n", "resource_id=" + target.ResourceID + "\n", "base_commit=" + target.Candidate.BaseCommit + "\n", "commit=" + target.Candidate.Commit + "\n", "tree=" + target.Candidate.Tree + "\n", "multica-working-on-issues", "multica-delivery"} {
		if !strings.Contains(prompt, want) {
			t.Errorf("missing %q", want)
		}
	}
}

func TestDeliveryVerificationMalformedTargetDoesNotFallBack(t *testing.T) {
	for _, raw := range []string{`null`, `"broken"`, `{"candidate":"not an object"}`} {
		var batch []Task
		if err := json.Unmarshal([]byte(`[{"id":"invalid","delivery_verification_target":`+raw+`},{"id":"ordinary"}]`), &batch); err != nil {
			t.Fatalf("one invalid target rejected the whole batch: %v", err)
		}
		if batch[0].DeliveryVerificationTarget == nil || batch[0].DeliveryVerificationTarget.Valid() || batch[1].DeliveryVerificationTarget != nil {
			t.Fatalf("invalid target lost during claim decoding: %s", raw)
		}
	}
}
