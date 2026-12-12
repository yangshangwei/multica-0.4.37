package handler

import (
	"net/http"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/pkg/featureflag"
)

// The script chooses the next role and supplies the verdicts. The handlers
// must return control to the original leader without human intervention.
func TestFeatureDeliveryFlow_ReviewRejectionAndRepairReturnToLeader(t *testing.T) {
	runFeatureReviewFlow(t, true)
}

func TestFeatureDeliveryFlow_FirstReviewReturnsToLeader(t *testing.T) {
	runFeatureReviewFlow(t, false)
}

func runFeatureReviewFlow(t *testing.T, repair bool) {
	t.Helper()
	projectID := dbfx.Project(t, "Feature review pilot")
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", projectID)
	original := testHandler.TaskService.FeatureFlags
	testHandler.TaskService.FeatureFlags = featureflag.NewService(featureflag.NewEnvProvider("FF_"))
	t.Cleanup(func() { testHandler.TaskService.FeatureFlags = original })

	runtime := dbfx.Runtime(t, "Feature delivery runtime")
	staffed := staffSquad(t, "feature-delivery", map[string]any{"runtime_id": runtime})
	if len(staffed.ReusedAgents) != 0 {
		t.Fatal("expected a fresh feature delivery roster")
	}
	f := newSecRemFlow(secRemSquad{
		runtime: runtime, squad: staffed.Squad.ID, leader: staffed.Squad.LeaderID, byRole: map[string]string{},
	})
	for _, id := range staffed.CreatedAgents {
		var key string
		dbfx.QueryRow(t, "SELECT template_key FROM agent WHERE id=$1", id).Scan(&key)
		f.byRole[key] = id
	}

	syncIssueCounter(t)
	req := newRequest("POST", "/api/issues?workspace_id="+testWorkspaceID, map[string]any{
		"title": "Configurable retries with the original default", "project_id": projectID,
		"status": "todo", "assignee_type": "squad", "assignee_id": f.squad,
	})
	var issue IssueResponse
	testutil.Call(t, testHandler.CreateIssue, req).Want(http.StatusCreated).JSON(&issue)
	f.issue = issue.ID
	dbfx.Cleanup(t, "DELETE FROM issue WHERE id=$1", f.issue)
	dbfx.Cleanup(t, "DELETE FROM activity_log WHERE issue_id=$1", f.issue)
	f.cleanupIssueRows(t)

	f.claim(t, f.leader)
	f.setStatus(t, "in_progress")
	steps := []struct{ role, request, result string }{
		{"code-reviewer", "Review A", "Must fix: A disables retries when the limit is zero."},
		{"implementer", "Preserve the default", "B keeps the default of three retries."},
		{"qa-engineer", "Verify B", "B passed both the explicit and default limit tests."},
		{"code-reviewer", "Review B", "B preserves the default. No outstanding findings."},
	}
	if !repair {
		steps = steps[1:]
	}
	for _, step := range steps {
		agent := f.agent(t, step.role)
		parent := ""
		if id := f.task(t, f.leader).TriggerCommentID; id != nil {
			parent = *id
		}
		dispatch := f.say(t, f.leader, parent, f.mention(agent)+" "+step.request)
		f.evaluate(t, "action", step.request)
		f.finish(t, f.leader)
		f.claim(t, agent)
		worker := f.task(t, agent)
		result := f.say(t, agent, dispatch.ID, step.result)
		if step.role == "code-reviewer" {
			var eligible bool
			dbfx.QueryRow(t, "SELECT dispatch_eligible FROM comment WHERE id=$1", result.ID).Scan(&eligible)
			if eligible || pendingTaskCountForAgentIssue(t, f.issue, f.leader) != 0 {
				t.Fatalf("%s: restricted review comment dispatched work", step.request)
			}
		}
		f.finish(t, agent)
		if n := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND status='queued'", f.issue); n != 1 {
			t.Fatalf("%s: got %d queued tasks, want one leader", step.request, n)
		}
		f.claim(t, f.leader)
		leader := f.task(t, f.leader)
		if !leader.IsLeaderTask || ordinaryDeliveryIssue(t, f.issue).Status != "in_progress" {
			t.Fatalf("%s: expected leader reassessment with the issue still in progress", step.request)
		}
		if step.role == "code-reviewer" {
			if n := dbfx.Count(t, `SELECT count(*) FROM agent_task_queue q JOIN comment c ON c.id=q.trigger_comment_id
				WHERE q.id=$1 AND q.squad_id=$2 AND q.trigger_evidence_kind='delegated_result' AND q.trigger_evidence_ref_id=$3
				AND c.author_type='system' AND c.source_task_id=$3`, leader.ID, f.squad, worker.ID); n != 1 {
				t.Fatalf("%s: leader did not receive the platform return for this review", step.request)
			}
		}
	}
	f.setStatus(t, "in_review")
	f.evaluate(t, "action", "B ready for human acceptance")
	f.finish(t, f.leader)
	if status := ordinaryDeliveryIssue(t, f.issue).Status; status != "in_review" {
		t.Fatalf("final status=%s, want in_review", status)
	}
	if n := dbfx.Count(t, "SELECT count(*) FROM comment WHERE issue_id=$1 AND author_type='member'", f.issue); n != 0 {
		t.Fatalf("flow required %d human comments", n)
	}
}
