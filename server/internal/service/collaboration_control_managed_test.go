package service

import (
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func consentManagedControlTarget(t *testing.T, f *managedCollaborationFixture, target db.CollaborationTarget, agent pgtype.UUID) db.CollaborationGrant {
	t.Helper()
	r, err := f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: target.ID, AgentID: agent,
		ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: f.binding.BindingEpoch}})
	if err != nil {
		t.Fatal(err)
	}
	grant, err := f.svc.Queries.GetCollaborationGrant(f.ctx, r.GrantID)
	if err != nil {
		t.Fatal(err)
	}
	return grant
}

func registerManagedControlTarget(t *testing.T, f *managedCollaborationFixture, squad bool) (db.CollaborationTarget, db.CollaborationGrant) {
	t.Helper()
	role, kind := "agent", collaboration.TargetAgent
	agent := f.grant.AgentID
	var resource pgtype.UUID
	if squad {
		role, kind = "leader", collaboration.TargetSquad
		resource = util.MustParseUUID(f.fx.Squad(t, "Control alias "+uuid.NewString(), util.UUIDToString(agent)))
	} else {
		agent = util.MustParseUUID(f.fx.Agent(t, "Control target "+uuid.NewString(), util.UUIDToString(f.runtime.ID), testutil.Cols{"owner_id": f.creator, "permission_mode": "private"}))
		resource = agent
	}
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	r, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: kind, ResourceID: resource,
		ExpectedTargetSetVersion: session.TargetSetVersion, Roster: []collaboration.TargetResource{{Role: role, AgentID: util.UUIDToString(agent),
			RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}}})
	if err != nil {
		t.Fatal(err)
	}
	target := queueTarget(t, f.collaborationQueueFixture, r.TargetID)
	return target, consentManagedControlTarget(t, f, target, agent)
}

func submitManagedControlInput(t *testing.T, f *managedCollaborationFixture, target db.CollaborationTarget, author, content string) CollaborationQueueReceipt {
	t.Helper()
	r, err := f.svc.SubmitCommand(collaborationPasswordContext(util.MustParseUUID(author), 1), CollaborationSubmitCommandParams{
		CollaborationQueueRequest: f.request(), TargetID: target.ID, InputEventID: util.MustParseUUID(uuid.NewString()),
		ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion, Content: content,
	})
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func managedTargetResume(t *testing.T, f *managedCollaborationFixture, target pgtype.UUID) CollaborationResumeQueueParams {
	t.Helper()
	return CollaborationResumeQueueParams{CollaborationStopQueueParams: CollaborationStopQueueParams{CollaborationQueueRequest: f.request(),
		Scope: collaboration.ControlTarget, Targets: []CollaborationTargetControl{targetControl(queueTarget(t, f.collaborationQueueFixture, target))}}, ExpectedExecutionEpoch: f.gateEpoch}
}
