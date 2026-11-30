package service

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func newManagedSquadFixture(t *testing.T) (*managedCollaborationFixture, pgtype.UUID) {
	t.Helper()
	f, _, member := newManagedSquadResourcesFixture(t, false)
	return f, member
}

func newManagedSquadResourcesFixture(t *testing.T, separateMemberNamespace bool) (*managedCollaborationFixture, *managedCollaborationFixture, pgtype.UUID) {
	t.Helper()
	f := newManagedCollaborationFixture(t)
	memberFixture := *f
	if separateMemberNamespace {
		daemon := uuid.NewString()
		runtimeID := f.fx.Runtime(t, "Independent managed member runtime", testutil.Cols{"owner_id": f.creator, "daemon_id": daemon, "provider": "codex", "status": "online"})
		bindingID := f.fx.Insert(t, "installation_daemon_binding", testutil.Cols{"installation_id": f.installation.ID, "workspace_id": f.workspace, "daemon_id": daemon, "principal_user_id": f.creator, "auth_version": 1, "binding_epoch": 1})
		var err error
		memberFixture.runtime, err = f.svc.Queries.GetAgentRuntime(f.ctx, util.MustParseUUID(runtimeID))
		if err != nil {
			t.Fatal(err)
		}
		memberFixture.binding, err = f.svc.Queries.GetInstallationBinding(f.ctx, util.MustParseUUID(bindingID))
		if err != nil {
			t.Fatal(err)
		}
		memberFixture.daemonCtx = auth.WithPasswordSession(context.Background(), auth.PasswordSession{UserID: f.creator, Version: 1, Kind: "daemon_token", WorkspaceID: f.workspace, DaemonID: daemon, BindingID: bindingID, BindingEpoch: 1})
	}
	leader := util.UUIDToString(f.grant.AgentID)
	member := f.fx.Agent(t, "Squad member "+uuid.NewString(), util.UUIDToString(memberFixture.runtime.ID), testutil.Cols{"owner_id": f.creator, "permission_mode": "private"})
	squad := f.fx.Squad(t, "Collaboration squad", leader)
	f.fx.SquadMember(t, squad, "agent", member)
	target, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: collaboration.TargetSquad,
		ResourceID: util.MustParseUUID(squad), ExpectedTargetSetVersion: 2, Roster: []collaboration.TargetResource{
			{Role: "leader", AgentID: leader, RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator},
			{Role: "member", AgentID: member, RuntimeID: util.UUIDToString(memberFixture.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator},
		}})
	if err != nil {
		t.Fatal(err)
	}
	f.targetID = target.TargetID
	for _, agent := range []string{leader, member} {
		binding := f.binding
		if agent == member {
			binding = memberFixture.binding
		}
		_, err = f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: f.targetID,
			AgentID: util.MustParseUUID(agent), ExpectedTargetEpoch: 1, ExpectedConfigVersion: 1,
			Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: binding.ID, BindingEpoch: 1}})
		if err != nil {
			t.Fatal(err)
		}
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_delegation WHERE group_id IN (SELECT id FROM collaboration_execution_group WHERE session_id=$1)`, f.issue.SessionID)
	return f, &memberFixture, util.MustParseUUID(member)
}

func permitSquadRun(t *testing.T, f *managedCollaborationFixture, run pgtype.UUID, claim protocol.CollaborationRunClaimResponse) (string, string) {
	t.Helper()
	permit := seedHistoricalPermit(t, f, run, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	return permit.BusinessToken, permit.AttemptNonce
}

func finishSquadRun(t *testing.T, f *managedCollaborationFixture, run pgtype.UUID, claim protocol.CollaborationRunClaimResponse, token, nonce, outcome string) {
	t.Helper()
	err := f.svc.RecordRuntimeOutcome(context.Background(), run, token, protocol.CollaborationRunOutcome{Identity: claim.Identity, EventID: uuid.NewString(), AttemptSeq: "1", AttemptNonce: nonce, Outcome: outcome})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.AcceptRuntimeProof(context.Background(), run, claim.TerminationToken, managedProof(claim.Identity, nonce)); err != nil {
		t.Fatal(err)
	}
}

func assertSquadExecutionRead(t *testing.T, f *managedCollaborationFixture, unread int) {
	t.Helper()
	access, err := f.svc.ResolveIssueAccess(f.ctx, f.svc.Queries, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	view, err := f.svc.ExecutionView(f.ctx, access)
	if err != nil || view.ProtocolVersion != 5 || len(view.Groups) != 1 || len(view.Groups[0].UnreadInputs) != unread {
		t.Fatalf("squad execution projection: %+v %v", view, err)
	}
}
