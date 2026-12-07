package main

import (
	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"testing"
	"time"
)

func TestTaskKnowledgeViewProductionRouteHumanAndScope(t *testing.T) {
	if testPool == nil || testServer == nil {
		t.Fatal("task-owned production router fixture required")
	}
	fx := testutil.New(testPool, testWorkspaceID, testUserID)
	issue := fx.Issue(t, "knowledge preparation route")
	runtime := fx.Runtime(t, "knowledge preparation route runtime")
	agent := fx.Agent(t, "knowledge preparation route agent", runtime)
	task := fx.Task(t, agent, testutil.Cols{"runtime_id": runtime, "issue_id": issue, "status": "running", "claim_generation": 1})
	path := "/api/issues/" + issue + "/tasks/" + task + "/knowledge-preparation"
	call := func(token, workspace, path string) *testutil.Response {
		return testutil.Call(t, testServer.Config.Handler.ServeHTTP, testutil.WithHeaders(testutil.JSONRequest("GET", path, nil), "Authorization", "Bearer "+token, "X-Workspace-ID", workspace))
	}
	r := call(testToken, testWorkspaceID, path).Want(200)
	if r.Header().Get("Cache-Control") != "no-store" || r.Map()["record_state"] != "not_recorded" || r.Map()["task_id"] != task {
		t.Fatalf("invalid route projection: %s", r.Text())
	}
	pat, err := auth.GeneratePATToken()
	if err != nil {
		t.Fatal(err)
	}
	patID := fx.Insert(t, "personal_access_token", testutil.Cols{"user_id": testUserID, "name": "Preparation read", "token_hash": auth.HashToken(pat), "token_prefix": "mul_test", "expires_at": time.Now().Add(time.Hour)})
	call(pat, testWorkspaceID, path).Want(200)
	other := fx.Workspace(t, "other projection scope", "other-preparation-"+uuid.NewString())
	fx.Member(t, other, testUserID, "owner")
	call(testToken, other, path).Want(404)
	call(testToken, testWorkspaceID, "/api/issues/"+fx.Issue(t, "different issue")+"/tasks/"+task+"/knowledge-preparation").Want(404)
	call(testToken, testWorkspaceID, "/api/issues/"+issue+"/tasks/invalid/knowledge-preparation").Want(400)
	token, err := auth.GenerateAgentTaskToken()
	if err != nil {
		t.Fatal(err)
	}
	fx.Insert(t, "task_token", testutil.Cols{"token_hash": auth.HashToken(token), "task_id": task, "agent_id": agent, "workspace_id": testWorkspaceID, "user_id": testUserID, "expires_at": time.Now().Add(time.Hour)})
	call(token, testWorkspaceID, path).Want(403)
	fx.Exec(t, `UPDATE personal_access_token SET revoked=true WHERE id=$1`, patID)
	call(pat, testWorkspaceID, path).WantOneOf(401, 403)
}
