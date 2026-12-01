package service

import (
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func resourceOfferSquad(t *testing.T, f *collaborationOfferFixture) (CollaborationOfferResourceParams, collaboration.TargetResource, CollaborationResourceIdentity) {
	t.Helper()
	f.fx.Member(t, f.execution, f.handler, "member")
	fx := testutil.New(f.pool, f.execution, f.handler)
	runtime := fx.Runtime(t, "Second owner's runtime", testutil.Cols{"owner_id": f.handler, "status": "offline"})
	agent := fx.Agent(t, "Second owner's private agent", runtime, testutil.Cols{"owner_id": f.handler})
	installation := uuid.NewString()
	binding := fx.Insert(t, "collaboration_runtime_enrollment", testutil.Cols{"deployment_id": auth.ManagedDeploymentID(), "owner_user_id": f.handler,
		"execution_workspace_id": f.execution, "runtime_id": runtime, "installation_id": installation, "public_key": make([]byte, 32)})
	squad := fx.Squad(t, "Explicit two-owner squad", f.resource.AgentID)
	fx.SquadMember(t, squad, "agent", agent)
	leader := f.resource
	leader.Role = "leader"
	member := collaboration.TargetResource{Role: "member", AgentID: agent, RuntimeID: runtime, OwnerUserID: f.handler, ExecutionWorkspaceID: f.execution}
	p := f.offerParams(t)
	p.Kind, p.ResourceID, p.Roster = collaboration.TargetSquad, util.MustParseUUID(squad), []collaboration.TargetResource{leader, member}
	identity := CollaborationResourceIdentity{Kind: "enrolled", InstallationID: util.MustParseUUID(installation), BindingID: util.MustParseUUID(binding), BindingEpoch: 1}
	return p, member, identity
}
