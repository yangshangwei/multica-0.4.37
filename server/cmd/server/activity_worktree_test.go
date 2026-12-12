package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/events"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/featureflag"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestTaskCompletionActivityWorktreeCandidate(t *testing.T) {
	fx := testutil.New(testPool, testWorkspaceID, testUserID)
	project := fx.Project(t, "Delivery pilot")
	rt := fx.Runtime(t, "Worktree test")
	agent := fx.Agent(t, "Worktree implementer", rt)
	hashes := protocol.LocalWorktreeCandidate{BaseCommit: strings.Repeat("a", 40), Commit: strings.Repeat("b", 40), Tree: strings.Repeat("c", 40)}
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", project)
	for _, mode := range []string{"selected", "other project", "missing", "invalid"} {
		t.Run(mode, func(t *testing.T) {
			pid := project
			if mode == "other project" {
				pid = fx.Project(t, "Other project")
			}
			issue := fx.Issue(t, "Worktree delivery", testutil.Cols{"project_id": pid, "status": "in_progress"})
			task := fx.Task(t, agent, testutil.Cols{"runtime_id": rt, "issue_id": issue, "status": "running", "started_at": testutil.Raw("now()")})
			t.Cleanup(func() { cleanupActivities(t, issue) })
			fx.Cleanup(t, "DELETE FROM comment WHERE issue_id=$1", issue)
			q := db.New(testPool)
			bus := events.New()
			svc := service.NewTaskService(q, testPool, nil, bus)
			svc.FeatureFlags = featureflag.NewService(featureflag.NewEnvProvider("FF_"))
			registerActivityListeners(bus, q, svc.FeatureFlags)
			result := map[string]any{"work_dir": "/private/example", "branch_name": "local/private", "local_worktree_candidate": hashes}
			if mode == "missing" {
				delete(result, "local_worktree_candidate")
			}
			if mode == "invalid" {
				result["local_worktree_candidate"] = map[string]string{"commit": "not a commit"}
			}
			raw, err := json.Marshal(result)
			if err != nil {
				t.Fatal(err)
			}
			if _, err = svc.CompleteTask(t.Context(), util.MustParseUUID(task), raw, "", "/private/example", "local/private", false, "", ""); err != nil {
				t.Fatal(err)
			}
			entries := listActivitiesForIssue(t, q, issue)
			if len(entries) != 1 || entries[0].Action != "task_completed" {
				t.Fatalf("got %d activities, want one completion", len(entries))
			}
			var details map[string]json.RawMessage
			if err = json.Unmarshal(entries[0].Details, &details); err != nil {
				t.Fatal(err)
			}
			if mode != "selected" {
				if len(details) != 0 {
					t.Fatal("unexpected metadata on unrelated or unverified completion")
				}
				return
			}
			var got protocol.LocalWorktreeCandidate
			if len(details) != 2 || string(details["task_id"]) != "\""+task+"\"" || json.Unmarshal(details["local_worktree_candidate"], &got) != nil || got != hashes {
				t.Fatalf("unexpected activity details: %s", entries[0].Details)
			}
		})
	}
}
