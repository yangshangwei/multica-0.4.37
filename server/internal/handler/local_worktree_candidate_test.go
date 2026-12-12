package handler

import (
	"net/http"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
)

// Submit the daemon wire format, then read the persisted result through the
// normal task projection. A replay cannot replace the original delivery.
func TestCompleteTaskLocalWorktreeCandidate(t *testing.T) {
	for _, mode := range []string{"sha1", "sha256", "legacy", "no branch", "partial", "nul", "mixed formats", "unchanged", "zero", "non-hex"} {
		t.Run(mode, func(t *testing.T) {
			_, id := seedNULTask(t, "candidate "+mode)
			length := 40
			if mode == "sha256" {
				length = 64
			}
			base, commit, tree := strings.Repeat("a", length), strings.Repeat("b", length), strings.Repeat("c", length)
			candidate := map[string]string{"base_commit": base, "commit": commit, "tree": tree}
			body := map[string]any{"branch_name": "agent/retry", "output": "test result", "local_worktree_candidate": candidate}
			switch mode {
			case "legacy":
				delete(body, "local_worktree_candidate")
			case "no branch":
				delete(body, "branch_name")
			case "partial":
				delete(candidate, "tree")
			case "nul":
				candidate["commit"] = commit + "\x00"
			case "mixed formats":
				candidate["tree"] = strings.Repeat("a", 64)
			case "unchanged":
				candidate["commit"] = base
			case "zero":
				candidate["tree"] = strings.Repeat("0", 40)
			case "non-hex":
				candidate["base_commit"] = strings.Repeat("z", 40)
			}
			post := func() {
				req := daemonTaskRequest(t, "/api/daemon/tasks/"+id+"/complete", id, body)
				testutil.Call(t, testHandler.CompleteTask, req).Want(http.StatusOK)
			}
			post()
			candidate["commit"] = strings.Repeat("d", length)
			post()
			task, err := testHandler.Queries.GetAgentTask(t.Context(), parseUUID(id))
			if err != nil {
				t.Fatal(err)
			}
			projection := taskToResponse(task, testWorkspaceID)
			result, ok := projection.Result.(map[string]any)
			if !ok || projection.Status != "completed" || result["output"] != "test result" {
				t.Fatal("completion lost")
			}
			raw, present := result["local_worktree_candidate"]
			if mode != "sha1" && mode != "sha256" {
				if present {
					t.Fatalf("unexpected candidate: %v", raw)
				}
				return
			}
			got, ok := raw.(map[string]any)
			if !ok || got["commit"] != commit || got["tree"] != tree || got["base_commit"] != base {
				t.Fatalf("candidate not preserved: %v", raw)
			}
		})
	}
}
