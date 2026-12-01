package handler

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

type resourceOfferHTTPFixture struct {
	*configHTTPFixture
	owner, handler, execution, ownedRuntime, ownedAgent, hiddenAgent string
}

func newResourceOfferHTTPFixture(t *testing.T) *resourceOfferHTTPFixture {
	t.Helper()
	base := newConfigHTTPFixture(t)
	t.Setenv("MULTICA_DEPLOYMENT_ID", "68150177-594d-45d8-8a84-bc979b498b04")
	owner := dbfx.User(t, "Private resource provider", "offer-owner-"+uuid.NewString()+"@example.test")
	handler := dbfx.User(t, "Outside resource organizer", "offer-organizer-"+uuid.NewString()+"@example.test")
	execution := dbfx.Workspace(t, "Private owner inventory", "offer-inventory-"+uuid.NewString())
	dbfx.Member(t, execution, owner, "owner")
	for _, actor := range []string{owner, handler} {
		dbfx.InsertNoID(t, "collaboration_account_fence", testutil.Cols{"user_id": actor}, "user_id=$1", actor)
		dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": base.issue, "user_id": actor}, "issue_id=$1 AND user_id=$2", base.issue, actor)
	}
	dbfx.Exec(t, "UPDATE issue SET assignee_type='member',assignee_id=$2 WHERE id=$1", base.issue, handler)
	fx := testutil.New(testPool, execution, owner)
	runtime := fx.Runtime(t, "Private offered machine", testutil.Cols{"status": "offline"})
	agent := fx.Agent(t, "Explicitly offered agent", runtime, testutil.Cols{"instructions": "NEVER_EXPOSE_OFFER_CONFIGURATION"})
	hidden := fx.Agent(t, "UNSELECTED_PRIVATE_AGENT", runtime)
	fx.Insert(t, "collaboration_runtime_enrollment", testutil.Cols{"deployment_id": auth.ManagedDeploymentID(), "owner_user_id": owner,
		"execution_workspace_id": execution, "runtime_id": runtime, "installation_id": uuid.NewString(), "public_key": make([]byte, 32)})
	base.owned = append(base.owned, runtime, agent, hidden)
	dbfx.Cleanup(t, "DELETE FROM collaboration_resource_offer WHERE issue_id=$1", base.issue)
	dbfx.Cleanup(t, "DELETE FROM collaboration_grant WHERE issue_id=$1", base.issue)
	return &resourceOfferHTTPFixture{configHTTPFixture: base, owner: owner, handler: handler, execution: execution, ownedRuntime: runtime, ownedAgent: agent, hiddenAgent: hidden}
}

func (f *resourceOfferHTTPFixture) body() map[string]any {
	body := switchHTTPBody()
	body["execution_workspace_id"], body["kind"], body["resource_id"] = f.execution, "agent", f.ownedAgent
	body["roster"] = []collaboration.TargetResource{{Role: "agent", AgentID: f.ownedAgent, RuntimeID: f.ownedRuntime, OwnerUserID: f.owner, ExecutionWorkspaceID: f.execution}}
	return body
}

func (f *resourceOfferHTTPFixture) offer(t *testing.T) service.CollaborationQueueReceipt {
	t.Helper()
	var result service.CollaborationQueueReceipt
	testutil.Call(t, testHandler.OfferCollaborationResource, collaborationContentRequest(http.MethodPost, f.issue, "", f.owner, uuid.NewString(), f.body())).Want(http.StatusCreated).JSON(&result)
	return result
}
