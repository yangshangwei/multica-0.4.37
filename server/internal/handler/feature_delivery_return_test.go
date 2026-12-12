package handler

import (
	"fmt"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// A member's comment can arrive before its daemon has finalized the worktree
// or sealed the report. An early no_action must not consume the terminal return.
func TestFeatureDeliveryReturnAfterEarlyLeaderExit(t *testing.T) {
	runFeatureDeliveryReturn(t, false)
}

func TestFeatureDeliveryReturnWaitsForPreviousHead(t *testing.T) {
	runFeatureDeliveryReturn(t, true)
}

func runFeatureDeliveryReturn(t *testing.T, changeHead bool) {
	t.Helper()
	project := dbfx.Project(t, "Feature delivery early reply")
	t.Setenv(featureDeliveryGateEnv, project)
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", "")
	runtime := dbfx.Runtime(t, "Early reply runtime", testutil.Cols{"runtime_mode": "local", "daemon_id": secRemDaemonID})
	resource := dbfx.Insert(t, "project_resource", testutil.Cols{"workspace_id": testWorkspaceID, "project_id": project, "resource_type": "local_directory", "resource_ref": fmt.Sprintf(`{"daemon_id":%q,"local_path":"/repo/retry","execution_mode":"worktree"}`, secRemDaemonID)})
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
	f.file(t, testUserID, "Review a retry change after progress")
	dbfx.Exec(t, "UPDATE issue SET project_id=$1 WHERE id=$2", project, f.issue)
	claim := func(id string) AgentTaskResponse {
		t.Helper()
		var response struct {
			Task *AgentTaskResponse `json:"task"`
		}
		req := newDaemonTokenRequest("POST", "/api/daemon/runtimes/"+runtime+"/tasks/claim", nil, testWorkspaceID, secRemDaemonID)
		req.Header.Set("X-Client-Capabilities", protocol.DaemonCapabilityLocalWorktreeV1+","+protocol.DaemonCapabilityDeliveryVerificationV1)
		testutil.Call(t, testHandler.ClaimTaskByRuntime, withURLParam(req, "runtimeId", runtime)).Want(200).JSON(&response)
		task := response.Task
		if task == nil || task.AgentID != id || task.IsLeaderTask != (id == f.leader) {
			t.Fatalf("missing or wrong claim for %s", f.who(id))
		}
		start := newDaemonTokenRequest("POST", "/api/daemon/tasks/"+task.ID+"/start", nil, testWorkspaceID, secRemDaemonID)
		testutil.Call(t, testHandler.StartTask, withURLParam(start, "taskId", task.ID)).Want(200)
		f.running[id] = *task
		return *task
	}
	claim(f.leader)
	f.setStatus(t, "in_progress")
	candidate := protocol.LocalWorktreeCandidate{BaseCommit: strings.Repeat("1", 40), Commit: strings.Repeat("a", 40), Tree: strings.Repeat("2", 40)}
	var pr string
	if changeHead {
		pr = dbfx.Insert(t, "github_pull_request", testutil.Cols{
			"workspace_id": testWorkspaceID, "installation_id": 1, "repo_owner": "acme", "repo_name": "retry", "pr_number": 422,
			"title": "RETRY-1", "state": "open", "html_url": "https://github.com/acme/retry/pull/422",
			"pr_created_at": testutil.Raw("now()"), "pr_updated_at": testutil.Raw("now()"), "head_sha": candidate.BaseCommit,
		})
		dbfx.InsertNoID(t, "issue_pull_request", testutil.Cols{"issue_id": f.issue, "pull_request_id": pr}, "issue_id=$1 AND pull_request_id=$2", f.issue, pr)
	}
	var target protocol.DeliveryVerificationTarget
	for _, role := range []string{"implementer", "qa-engineer", "code-reviewer"} {
		agent := f.agent(t, role)
		parent := ""
		if id := f.task(t, f.leader).TriggerCommentID; id != nil {
			parent = *id
		}
		dispatch := f.say(t, f.leader, parent, f.mention(agent)+" Check RETRY-1.")
		f.evaluate(t, "action", role)
		f.finish(t, f.leader)
		worker := claim(agent)
		body := map[string]any{"output": "Reported."}
		if role == "implementer" {
			target = protocol.DeliveryVerificationTarget{SourceTaskID: worker.ID, Candidate: candidate, ResourceID: resource}
			body["local_worktree_candidate"] = candidate
			body["local_worktree_resource_id"] = resource
			body["branch_name"] = "agent/implementer/retry"
		} else {
			if worker.DeliveryVerificationTarget == nil || *worker.DeliveryVerificationTarget != target {
				t.Fatalf("wrong %s verification target", role)
			}
			body["local_worktree_verified"] = target
		}
		f.say(t, agent, dispatch.ID, "Still checking; final evidence pending.")
		if changeHead {
			if n := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND is_leader_task AND status='queued' AND context->>'head_sha'=$2", f.issue, candidate.BaseCommit); n != 1 {
				t.Fatal("progress did not queue a leader for the original PR head")
			}
			dbfx.Exec(t, "UPDATE github_pull_request SET head_sha=$1 WHERE id=$2", candidate.Commit, pr)
		} else if role != "code-reviewer" {
			claim(f.leader)
			f.evaluate(t, "no_action", "waiting for terminal evidence")
			f.finish(t, f.leader)
		}
		if !changeHead && pendingTaskCountForAgentIssue(t, f.issue, f.leader) != 0 {
			t.Fatalf("%s: unexpected leader before completion", role)
		}
		for range 2 {
			end := newDaemonTokenRequest("POST", "/api/daemon/tasks/"+worker.ID+"/complete", body, testWorkspaceID, secRemDaemonID)
			testutil.Call(t, testHandler.CompleteTask, withURLParam(end, "taskId", worker.ID)).Want(200)
		}
		delete(f.running, agent)
		if changeHead {
			// No cross-head merge. The old leader must finish before the durable
			// return can claim the pending slot with the new head.
			old := claim(f.leader)
			if n := dbfx.Count(t, `SELECT count(*) FROM agent_task_queue q JOIN comment c ON c.id=q.trigger_comment_id OR c.id=ANY(q.coalesced_comment_ids)
				WHERE q.id=$1 AND c.author_type='system' AND c.source_task_id=$2`, old.ID, worker.ID); n != 0 {
				t.Fatal("new return merged into the old PR head")
			}
			f.evaluate(t, "no_action", "previous head")
			f.finish(t, f.leader)
		}
		if _, err := testHandler.TaskService.RecoverPendingDelegatedFailures(t.Context(), 50); err != nil {
			t.Fatal(err)
		}
		if n := pendingTaskCountForAgentIssue(t, f.issue, f.leader); n != 1 {
			t.Fatalf("%s: got %d leader tasks after completion, want one", role, n)
		}
		leader := claim(f.leader)
		if changeHead {
			if n := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE id=$1 AND context->>'head_sha'=$2", leader.ID, candidate.Commit); n != 1 {
				t.Fatal("new return did not use the current PR head")
			}
		}
		if n := dbfx.Count(t, `SELECT count(*) FROM agent_task_queue q JOIN comment c ON c.id=q.trigger_comment_id
   WHERE q.id=$1 AND q.squad_id=$2 AND q.trigger_evidence_kind='delegated_result' AND q.trigger_evidence_ref_id=$3
   AND c.author_type='system' AND c.source_task_id=$3`, leader.ID, f.squad, worker.ID); n != 1 {
			t.Fatalf("%s: missing original platform return", role)
		}
		if changeHead {
			break
		}
	}
	if status := ordinaryDeliveryIssue(t, f.issue).Status; status != "in_progress" {
		t.Fatalf("unexpected acceptance: %s", status)
	}
	f.evaluate(t, "no_action", "no verified QA report")
	f.finish(t, f.leader)
}
