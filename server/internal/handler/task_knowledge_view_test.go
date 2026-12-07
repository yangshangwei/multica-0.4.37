package handler

import (
	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"net/http"
	"testing"
)

func TestTaskKnowledgeViewHTTPHumanScopeAndNoStore(t *testing.T) {
	h, fx, creator, outsider, shared := deliveryHTTPFixture(t)
	issue := fx.Issue(t, "ordinary knowledge history")
	runtime := fx.Runtime(t, "projection runtime")
	agent := fx.Agent(t, "knowledge history", runtime)
	task := fx.Task(t, agent, testutil.Cols{"issue_id": issue, "status": "completed", "runtime_id": runtime})
	request := func(as, source, taskID string) *http.Request {
		r := deliveryHTTPRequest("GET", source, "/tasks/"+taskID+"/knowledge-preparation", as, "", nil)
		r.Header.Set("X-Workspace-ID", fx.WorkspaceID)
		r.Header.Set("X-User-ID", as)
		return testutil.WithURLParams(r, "id", source, "taskId", taskID)
	}
	response := testutil.Call(t, h.GetTaskKnowledgePreparation, request(creator, issue, task)).Want(200)
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("private projection can be cached")
	}
	var out service.TaskKnowledgePreparationView
	response.JSON(&out)
	if out.TaskID != task || out.RecordState != "not_recorded" {
		t.Fatalf("wrong record: %+v", out)
	}
	testutil.Call(t, h.GetTaskKnowledgePreparation, request(outsider, issue, task)).Want(404)
	testutil.Call(t, h.GetTaskKnowledgePreparation, request(creator, fx.Issue(t, "other issue"), task)).Want(404)
	testutil.Call(t, h.GetTaskKnowledgePreparation, request(creator, shared, task)).WantOneOf(404, 409)
	testutil.Call(t, h.GetTaskKnowledgePreparation, request(creator, issue, "invalid")).Want(400)
	testutil.Call(t, h.GetTaskKnowledgePreparation, request(creator, issue, uuid.NewString())).Want(404)
	machine := request(creator, issue, task)
	machine = machine.WithContext(auth.WithAuthenticatedPrincipal(machine.Context(), auth.AuthenticatedPrincipal{UserID: creator, Kind: auth.CredentialTask}))
	testutil.Call(t, h.GetTaskKnowledgePreparation, machine).WantOneOf(403, 404)
}
