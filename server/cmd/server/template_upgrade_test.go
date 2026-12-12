package main

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestTemplateUpgradeThroughRouter(t *testing.T) {
	fx := testutil.New(testPool, testWorkspaceID, testUserID)
	ws := fx.Workspace(t, "Template upgrades", "templates-"+uuid.NewString())
	fx.Member(t, ws, testUserID, "member")
	const path = "/api/template-upgrades"
	call := func(method, suffix string, body any) *testutil.Response {
		req := testutil.WithHeaders(testutil.JSONRequest(method, path+suffix, body), "Authorization", "Bearer "+testToken, "X-Workspace-ID", ws)
		return testutil.Call(t, testServer.Config.Handler.ServeHTTP, req)
	}
	testutil.Call(t, testServer.Config.Handler.ServeHTTP, testutil.JSONRequest("GET", path, nil)).Want(http.StatusUnauthorized)
	call("GET", "", nil).Want(403)
	call("GET", "/history", nil).Want(403)
	id := fx.Insert(t, "skill", testutil.Cols{"workspace_id": ws, "name": "multica-test-report", "description": "Team method", "content": "v1 custom", "created_by": testUserID})
	fx.Cleanup(t, "DELETE FROM template_upgrade WHERE workspace_id=$1", ws)
	fx.Exec(t, "UPDATE member SET role='admin' WHERE user_id=$1 AND workspace_id=$2", testUserID, ws)
	var result struct {
		Items []struct{ ID, Kind, Revision, State string }
	}
	call("GET", "", nil).Want(200).JSON(&result)
	if len(result.Items) != 1 || result.Items[0].ID != id || result.Items[0].State != "unverified" {
		t.Fatal("unexpected workspace scope or origin")
	}
	plan := map[string]any{"confirmed": true, "changes": []any{map[string]any{"kind": "skill", "id": id, "revision": result.Items[0].Revision, "action": "merge", "merged": map[string]any{"content": "reviewed merge"}}}}
	call("POST", "", plan).Want(200)
	call("POST", "", plan).Want(409)
	var log struct {
		History []struct {
			Actor string `json:"actor_id"`
		}
	}
	call("GET", "/history", nil).Want(200).JSON(&log)
	if len(log.History) != 1 || log.History[0].Actor != testUserID {
		t.Fatal("missing actor or duplicate upgrade")
	}
	fx.Exec(t, "UPDATE member SET role='member' WHERE user_id=$1 AND workspace_id=$2", testUserID, ws)
	call("POST", "", plan).Want(403)
}
