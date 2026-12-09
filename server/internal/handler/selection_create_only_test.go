package handler

import (
	"net/http"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestSelectionCreateOnlySquadDoesNotQueueLeader(t *testing.T) {
	runtimeID := dbfx.Runtime(t, "Selection create-only runtime")
	leaderID := dbfx.Agent(t, "Selection create-only leader", runtimeID)
	squadID := dbfx.Squad(t, "Selection create-only squad", leaderID)

	// The active-status control proves this exact squad can execute; backlog
	// must suppress admission rather than merely relying on an invalid target.
	for _, tc := range []struct {
		status    string
		wantTasks int
	}{
		{status: "backlog", wantTasks: 0},
		{status: "todo", wantTasks: 1},
	} {
		t.Run(tc.status, func(t *testing.T) {
			var issue IssueResponse
			testutil.Call(t, testHandler.CreateIssue, newRequest(http.MethodPost, "/api/issues?workspace_id="+testWorkspaceID, map[string]any{
				"title":         "Selection squad " + tc.status,
				"status":        tc.status,
				"assignee_type": "squad",
				"assignee_id":   squadID,
			})).Want(http.StatusCreated).JSON(&issue)
			t.Cleanup(func() {
				testutil.Call(t, testHandler.DeleteIssue, withURLParam(newRequest(http.MethodDelete, "/api/issues/"+issue.ID, nil), "id", issue.ID)).Want(http.StatusNoContent)
			})

			if issue.Status != tc.status || issue.AssigneeType == nil || *issue.AssigneeType != "squad" || issue.AssigneeID == nil || *issue.AssigneeID != squadID {
				t.Fatalf("created issue changed the reviewed intent or squad: %+v", issue)
			}
			var status, assigneeType, assigneeID string
			dbfx.QueryRow(t, "SELECT status, assignee_type, assignee_id::text FROM issue WHERE id=$1", issue.ID).Scan(&status, &assigneeType, &assigneeID)
			if status != tc.status || assigneeType != "squad" || assigneeID != squadID {
				t.Fatalf("persisted issue = (%q, %q, %q), want (%q, squad, %q)", status, assigneeType, assigneeID, tc.status, squadID)
			}
			if count := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1", issue.ID); count != tc.wantTasks {
				t.Fatalf("%s squad issue has %d tasks, want %d", tc.status, count, tc.wantTasks)
			}
			if tc.wantTasks > 0 {
				if count := dbfx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND agent_id=$2 AND squad_id=$3 AND is_leader_task", issue.ID, leaderID, squadID); count != 1 {
					t.Fatalf("active squad control has %d tasks with the reviewed leader and squad, want 1", count)
				}
			}
		})
	}
}
