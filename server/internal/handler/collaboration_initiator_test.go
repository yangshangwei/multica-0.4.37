package handler

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationInitiatorDetailProjectsDispatcherForAgentOriginal(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	original := dbfx.Agent(t, "Historical author", "")
	external := dbfx.User(t, "External reader", uuid.NewString()+"@example.test")
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": external}, "issue_id=$1 AND user_id=$2", issue, external)
	dbfx.Exec(t, `UPDATE issue SET creator_type='agent',creator_id=$2,assignee_id=$3 WHERE id=$1`, issue, original, external)
	comment := dbfx.Comment(t, issue, "Original historical comment", testutil.Cols{"author_type": "agent", "author_id": original})
	request := withURLParam(newRequest(http.MethodGet, "/api/collaboration/issues/"+issue, nil), "id", issue)
	request = request.WithContext(auth.WithAuthenticatedPrincipal(request.Context(), auth.AuthenticatedPrincipal{UserID: external, Kind: auth.CredentialJWT}))
	out := testutil.Call(t, testHandler.GetCollaborationIssue, request).Want(200).Map()
	creator, ok := out["creator"].(map[string]any)
	if !ok || creator["user_id"] != testUserID {
		t.Fatalf("historical Agent used as initiator: %v", out["creator"])
	}
	historical := testutil.Call(t, testHandler.GetCollaborationComment, collaborationContentRequest(http.MethodGet, issue, comment, external, "", nil)).Want(200).Map()
	author, ok := historical["author_agent"].(map[string]any)
	if !ok || author["agent_id"] != original || historical["content"] != "Original historical comment" {
		t.Fatalf("external reader lost original history: %v", historical)
	}
	if dbfx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND creator_type='agent' AND creator_id=$2`, issue, original) != 1 {
		t.Fatal("detail changed stored author")
	}
}
