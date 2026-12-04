package handler

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationInformationExchangeWireAuthorityAndQuery(t *testing.T) {
	t.Setenv("MULTICA_AUTH_MODE", "legacy")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	human := auth.AuthenticatedPrincipal{UserID: testUserID, Kind: auth.CredentialJWT, ExpiresAt: time.Now().Add(time.Hour)}
	path := "/api/collaboration/issues/" + issue + "/information-exchange"
	read := func(path string, principal auth.AuthenticatedPrincipal) *http.Request {
		request := testutil.WithURLParams(testutil.JSONRequest(http.MethodGet, path, nil), "id", issue)
		request.Header.Set("X-Workspace-ID", "unrelated-workspace")
		return request.WithContext(auth.WithAuthenticatedPrincipal(request.Context(), principal))
	}
	empty := testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path, human)).Want(http.StatusOK).Map()
	if empty["protocol_version"] != float64(1) || empty["issue_id"] != issue || empty["state"] != "none" || empty["selected_handoff_id"] != nil || empty["request"] != nil || empty["response"] != nil {
		t.Fatalf("empty exchange contract: %v", empty)
	}
	requestID := dbfx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": issue, "actor_user_id": testUserID,
		"from_user_id": testUserID, "to_user_id": testUserID, "purpose": "information", "requester_user_id": testUserID,
		"previous_status": "todo", "note": "PRIVATE_EXCHANGE_QUESTION", "resolution": "returned"})
	responseID := dbfx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": issue, "actor_user_id": testUserID,
		"from_user_id": testUserID, "to_user_id": testUserID, "purpose": "information_return", "parent_request_id": requestID,
		"previous_status": "blocked", "note": "PRIVATE_EXCHANGE_RESPONSE"})
	for _, selection := range []string{requestID, responseID, strings.ToUpper(requestID)} {
		response := testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path+"?handoff_id="+selection, human)).Want(http.StatusOK)
		out := response.Map()
		if out["selected_handoff_id"] != strings.ToLower(selection) || out["state"] != "available" ||
			out["request"].(map[string]any)["handoff_id"] != requestID || out["response"].(map[string]any)["handoff_id"] != responseID {
			t.Fatalf("selected exchange wire mismatch: %v", out)
		}
		if response.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("private exchange became cacheable")
		}
		if len(out["accounts"].([]any)) != 1 {
			t.Fatal("account names missing or duplicated")
		}
	}
	for _, query := range []string{"?handoff_id=", "?handoff_id=00000000-0000-0000-0000-000000000000", "?handoff_id=invalid", "?handoff_id=" + requestID + "&handoff_id=" + responseID, "?limit=1", "?handoff_id=%", "?handoff_id=" + requestID + "&other=1"} {
		t.Run(query, func(t *testing.T) {
			testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path+query, human)).Want(http.StatusBadRequest)
		})
	}
	testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path+"?handoff_id="+uuid.NewString(), human)).Want(http.StatusNotFound)
	other := collaborationBoundaryIssue(t, testWorkspaceID)
	foreignID := dbfx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": other, "actor_user_id": testUserID,
		"from_user_id": testUserID, "to_user_id": testUserID, "purpose": "information", "requester_user_id": testUserID,
		"previous_status": "todo", "note": "FOREIGN_PRIVATE_EXCHANGE"})
	testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path+"?handoff_id="+foreignID, human)).Want(http.StatusNotFound)
	outsider := human
	outsider.UserID = dbfx.User(t, "Unrelated exchange reader", "exchange-"+uuid.NewString()+"@example.test")
	machine := human
	machine.Kind = auth.CredentialTask
	for _, principal := range []auth.AuthenticatedPrincipal{outsider, machine} {
		for _, suffix := range []string{"?handoff_id=" + requestID, "?handoff_id=%"} {
			denied := testutil.Call(t, testHandler.GetCollaborationInformationExchange, read(path+suffix, principal)).Want(http.StatusNotFound)
			if strings.Contains(denied.Text(), "PRIVATE_EXCHANGE") || denied.Map()["code"] != "not_found" {
				t.Fatal("private query/content disclosed before authority")
			}
		}
	}
}
