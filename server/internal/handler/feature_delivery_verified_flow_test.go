package handler

import (
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/pkg/featureflag"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// Real dispatch, claim, start, authenticated comments and acceptance. Git and
// GitHub are represented by daemon receipts and persisted check snapshots.
func TestFeatureDeliveryVerifiedFlow(t *testing.T) {
	for _, end := range []string{"accept", "stale_head", "same_sha_new_task", "scope_change", "missing_checkout", "revoked_at_completion", "old_daemon", "wrong_resource", "stale_checks", "criteria_after_review", "reviewer_removed", "unverified_report", "late_report", "same_sha_wrong_task"} {
		t.Run(end, func(t *testing.T) { runVerifiedFeatureFlow(t, end) })
	}
}

func runVerifiedFeatureFlow(t *testing.T, end string) {
	project := dbfx.Project(t, "RETRY-1")
	t.Setenv(featureDeliveryGateEnv, project)
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", project)
	t.Setenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS", "unit")
	t.Setenv("MULTICA_FEATURE_DELIVERY_GITHUB_REPOSITORY", "acme/retry")
	old := testHandler.TaskService.FeatureFlags
	testHandler.TaskService.FeatureFlags = featureflag.NewService(featureflag.NewEnvProvider("FF_"))
	t.Cleanup(func() { testHandler.TaskService.FeatureFlags = old })
	runtime := dbfx.Runtime(t, "Verification runtime", testutil.Cols{"runtime_mode": "local", "daemon_id": secRemDaemonID})
	resource := dbfx.Insert(t, "project_resource", testutil.Cols{
		"workspace_id": testWorkspaceID, "project_id": project, "resource_type": "local_directory",
		"resource_ref": fmt.Sprintf(`{"daemon_id":%q,"local_path":"/repo/retry","execution_mode":"worktree"}`, secRemDaemonID),
	})
	staffed := staffSquad(t, "feature-delivery", map[string]any{"runtime_id": runtime})
	if len(staffed.ReusedAgents) != 0 {
		t.Fatal("expected a fresh roster")
	}
	f := newSecRemFlow(secRemSquad{runtime: runtime, squad: staffed.Squad.ID, leader: staffed.Squad.LeaderID, byRole: map[string]string{}})
	for _, id := range staffed.CreatedAgents {
		var role string
		dbfx.QueryRow(t, "SELECT template_key FROM agent WHERE id=$1", id).Scan(&role)
		f.byRole[role] = id
	}
	syncIssueCounter(t)
	req := newRequest("POST", "/api/issues?workspace_id="+testWorkspaceID, map[string]any{
		"title": "RETRY-1", "description": "Stop at the configured limit. Zero keeps the default of three.", "project_id": project,
		"status": "todo", "assignee_type": "squad", "assignee_id": f.squad,
	})
	var issue IssueResponse
	testutil.Call(t, testHandler.CreateIssue, req).Want(http.StatusCreated).JSON(&issue)
	f.issue = issue.ID
	dbfx.Cleanup(t, "DELETE FROM issue WHERE id=$1", f.issue)
	dbfx.Cleanup(t, "DELETE FROM activity_log WHERE issue_id=$1", f.issue)
	f.cleanupIssueRows(t)

	a := protocol.LocalWorktreeCandidate{BaseCommit: strings.Repeat("1", 40), Commit: strings.Repeat("a", 40), Tree: strings.Repeat("2", 40)}
	b := protocol.LocalWorktreeCandidate{BaseCommit: a.Commit, Commit: strings.Repeat("b", 40), Tree: strings.Repeat("3", 40)}
	pr := dbfx.Insert(t, "github_pull_request", testutil.Cols{
		"workspace_id": testWorkspaceID, "installation_id": 1, "repo_owner": "acme", "repo_name": "retry", "pr_number": 421,
		"title": "RETRY-1", "state": "open", "html_url": "https://github.com/acme/retry/pull/421",
		"pr_created_at": testutil.Raw("now()"), "pr_updated_at": testutil.Raw("now()"), "head_sha": a.Commit,
		"snapshot_head_sha": a.Commit, "snapshot_complete": true, "snapshot_fetched_at": testutil.Raw("now()"), "checks_rollup_state": "SUCCESS",
	})
	dbfx.InsertNoID(t, "issue_pull_request", testutil.Cols{"issue_id": f.issue, "pull_request_id": pr}, "issue_id=$1 AND pull_request_id=$2", f.issue, pr)
	dbfx.InsertNoID(t, "github_pull_request_check_run", testutil.Cols{"pr_id": pr, "head_sha": a.Commit, "ordinal": 0, "name": "unit", "status": "completed", "conclusion": "success", "details_url": "https://github.com/acme/retry/actions/runs/421"}, "pr_id=$1", pr)

	snapshot := func(commit string) {
		t.Helper()
		dbfx.Exec(t, "UPDATE github_pull_request SET head_sha=$1,snapshot_head_sha=$1,snapshot_fetched_at=now() WHERE id=$2", commit, pr)
		dbfx.Exec(t, "UPDATE github_pull_request_check_run SET head_sha=$1 WHERE pr_id=$2", commit, pr)
	}
	claim := func(agent string, want *protocol.DeliveryVerificationTarget) {
		t.Helper()
		var response struct {
			Task *struct {
				AgentTaskResponse
				Target *protocol.DeliveryVerificationTarget `json:"delivery_verification_target"`
			} `json:"task"`
		}
		req := newDaemonTokenRequest("POST", "/api/daemon/runtimes/"+runtime+"/tasks/claim", nil, testWorkspaceID, secRemDaemonID)
		req.Header.Set("X-Client-Capabilities", protocol.DaemonCapabilityLocalWorktreeV1+","+protocol.DaemonCapabilityDeliveryVerificationV1)
		testutil.Call(t, testHandler.ClaimTaskByRuntime, withURLParam(req, "runtimeId", runtime)).Want(200).JSON(&response)
		task := response.Task
		if task == nil || task.AgentID != agent || task.AuthToken == "" || task.IsLeaderTask != (agent == f.leader) {
			t.Fatalf("missing or wrong claim for %s", f.who(agent))
		}
		if (want == nil) != (task.Target == nil) || (want != nil && *want != *task.Target) {
			t.Fatalf("claim for %s got %+v, want %+v", f.who(agent), task.Target, want)
		}
		start := newDaemonTokenRequest("POST", "/api/daemon/tasks/"+task.ID+"/start", nil, testWorkspaceID, secRemDaemonID)
		testutil.Call(t, testHandler.StartTask, withURLParam(start, "taskId", task.ID)).Want(200)
		f.running[agent] = task.AgentTaskResponse
	}
	if end == "old_daemon" || end == "wrong_resource" {
		claim(f.leader, nil)
		f.setStatus(t, "in_progress")
		id := f.agent(t, "implementer")
		f.say(t, f.leader, "", f.mention(id)+" Implement RETRY-1.")
		f.evaluate(t, "action", "implement")
		f.finish(t, f.leader)
		caps := protocol.DaemonCapabilityLocalWorktreeV1
		if end == "wrong_resource" {
			dbfx.Exec(t, "UPDATE agent_runtime SET daemon_id='other-machine' WHERE id=$1", runtime)
			caps += "," + protocol.DaemonCapabilityDeliveryVerificationV1
		}
		req := newDaemonTokenRequest("POST", "/api/daemon/runtimes/"+runtime+"/tasks/claim", nil, testWorkspaceID, secRemDaemonID)
		req.Header.Set("X-Client-Capabilities", caps)
		res := testutil.Call(t, testHandler.ClaimTaskByRuntime, withURLParam(req, "runtimeId", runtime))
		if res.Code != 422 && res.Code != 409 && res.Code != 403 {
			t.Fatalf("unsupported implementation claim returned %d", res.Code)
		}
		return
	}
	var target protocol.DeliveryVerificationTarget
	step := func(role string, version protocol.LocalWorktreeCandidate, report string) {
		t.Helper()
		agent := f.agent(t, role)
		parent := ""
		if id := f.task(t, f.leader).TriggerCommentID; id != nil {
			parent = *id
		}
		dispatch := f.say(t, f.leader, parent, f.mention(agent)+" Check RETRY-1.")
		f.evaluate(t, "action", role)
		f.finish(t, f.leader)
		body := map[string]any{"output": "Reported."}
		if role == "implementer" {
			claim(agent, nil)
			target = protocol.DeliveryVerificationTarget{SourceTaskID: f.task(t, agent).ID, ResourceID: resource, Candidate: version}
			body["branch_name"] = "agent/implementer/retry"
			body["local_worktree_resource_id"] = resource
			body["local_worktree_candidate"] = version
		} else {
			claim(agent, &target)
			if end != "missing_checkout" {
				receipt := target
				if end == "same_sha_wrong_task" {
					receipt.SourceTaskID = f.task(t, agent).ID
				}
				body["local_worktree_verified"] = receipt
			}
			report = "RETRY-1 results\n\n```multica-delivery\n" + fmt.Sprintf(report, version.Commit) + "\n```"
		}
		if end == "unverified_report" && role == "qa-engineer" {
			report = "All checks passed."
		}
		if end == "late_report" && role == "qa-engineer" {
			body["output"] = report
			report = "Still running."
		}
		f.say(t, agent, dispatch.ID, report)
		if end == "revoked_at_completion" && role == "implementer" {
			dbfx.Exec(t, "DELETE FROM squad_member WHERE squad_id=$1 AND member_id=$2", f.squad, agent)
		}
		id := f.task(t, agent).ID
		end := newDaemonTokenRequest("POST", "/api/daemon/tasks/"+id+"/complete", body, testWorkspaceID, secRemDaemonID)
		testutil.Call(t, testHandler.CompleteTask, withURLParam(end, "taskId", id)).Want(200)
		delete(f.running, agent)
		claim(f.leader, nil)
	}
	blocked := func(reason string) {
		t.Helper()
		decision := capabilityCall(t, f.task(t, f.leader).AuthToken, "PUT", "/api/issues/"+f.issue, map[string]any{"status": "in_review"}).Want(409).Map()
		if decision["code"] != "feature_delivery_"+reason {
			t.Fatalf("expected %s, got %v", reason, decision)
		}
		if ordinaryDeliveryIssue(t, f.issue).Status != "in_progress" {
			t.Fatal("rejected submission changed the parent")
		}
	}
	claim(f.leader, nil)
	f.setStatus(t, "in_progress")
	const qa = `{"commit":"%s","verdict":"pass","command":"go test -count=1 ./retry","passed":2,"failed":0,"skipped":0}`
	step("implementer", a, "A supports configurable retries.")
	if end == "revoked_at_completion" {
		blocked("candidate_missing")
		return
	}
	blocked("qa_missing")
	step("qa-engineer", a, qa)
	if end == "missing_checkout" || end == "unverified_report" || end == "late_report" || end == "same_sha_wrong_task" {
		blocked("qa_missing")
		return
	}
	const clearReview = `{"commit":"%s","verdict":"pass","must_fix":[],"resolved":[]}`
	if end == "same_sha_new_task" {
		step("code-reviewer", a, clearReview)
		first := target.SourceTaskID
		step("implementer", b, "B changes the retry policy.")
		snapshot(b.Commit)
		step("implementer", a, "Reapply the original A revision.")
		snapshot(a.Commit)
		if target.SourceTaskID == first {
			t.Fatal("reused the first execution")
		}
		blocked("qa_missing")
		step("qa-engineer", a, qa)
		blocked("review_missing")
		step("code-reviewer", a, clearReview)
		f.setStatus(t, "in_review")
		f.evaluate(t, "action", "fresh A verified")
		f.finish(t, f.leader)
		return
	}
	step("code-reviewer", a, `{"commit":"%s","verdict":"fail","must_fix":["F1"],"resolved":[]}`)
	blocked("must_fix_open")
	if end == "scope_change" {
		dbfx.Exec(t, "UPDATE issue SET description='Zero keeps 3 and every retry is logged.' WHERE id=$1", f.issue)
	}
	step("implementer", b, "B restores the default when limit is zero.")
	snapshot(b.Commit)
	blocked("must_fix_open")
	step("qa-engineer", b, qa)
	step("code-reviewer", b, clearReview)
	blocked("must_fix_open")
	step("code-reviewer", b, `{"commit":"%s","verdict":"pass","must_fix":[],"resolved":["F1"]}`)
	dbfx.Exec(t, "UPDATE github_pull_request_check_run SET conclusion='skipped' WHERE pr_id=$1", pr)
	blocked("checks_unverified")
	dbfx.Exec(t, "UPDATE github_pull_request_check_run SET conclusion='success' WHERE pr_id=$1", pr)
	if end == "stale_checks" {
		dbfx.Exec(t, "UPDATE github_pull_request SET snapshot_fetched_at=now()-interval '1 hour' WHERE id=$1", pr)
		blocked("checks_unverified")
		return
	}
	f.setStatus(t, "in_review")
	f.evaluate(t, "action", "B ready for acceptance")
	f.finish(t, f.leader)
	accept := func(want int) {
		t.Helper()
		testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", f.issue, map[string]any{"status": "done"})).Want(want)
	}
	if end == "reviewer_removed" {
		dbfx.Exec(t, "DELETE FROM squad_member WHERE squad_id=$1 AND member_id=$2", f.squad, f.agent(t, "code-reviewer"))
		accept(409)
		return
	}
	if end == "criteria_after_review" {
		dbfx.Exec(t, `UPDATE issue SET acceptance_criteria='["another required check"]'::jsonb WHERE id=$1`, f.issue)
		accept(409)
		return
	}
	if end == "stale_head" {
		dbfx.Exec(t, "UPDATE github_pull_request SET head_sha=$1 WHERE id=$2", strings.Repeat("c", 40), pr)
		accept(409)
		if ordinaryDeliveryIssue(t, f.issue).Status != "in_review" {
			t.Fatal("stale review was accepted")
		}
		return
	}
	accept(200)
	if ordinaryDeliveryIssue(t, f.issue).Status != "done" {
		t.Fatal("approved candidate not persisted")
	}
}
