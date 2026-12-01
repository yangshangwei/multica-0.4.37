package service

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// Independent managed namespaces are test prerequisites. Claims/permits below
// use the real service; sealed proof payloads do not observe a kernel process.
func ownerSwitchNamespace(t *testing.T, f *managedCollaborationFixture, owner, name string) *managedCollaborationFixture {
	t.Helper()
	other := *f
	queue := *f.collaborationQueueFixture
	other.collaborationQueueFixture = &queue
	daemon := uuid.NewString()
	runtime := f.fx.Runtime(t, name+" runtime", testutil.Cols{"owner_id": owner, "daemon_id": daemon, "provider": "codex", "status": "online"})
	other.runtime = mustRuntime(t, f.svc.Queries, util.MustParseUUID(runtime))
	binding := f.fx.Insert(t, "installation_daemon_binding", testutil.Cols{"installation_id": f.installation.ID, "workspace_id": f.workspace,
		"daemon_id": daemon, "principal_user_id": owner, "auth_version": 1, "binding_epoch": 1})
	var err error
	other.binding, err = f.svc.Queries.GetInstallationBinding(f.ctx, util.MustParseUUID(binding))
	if err != nil {
		t.Fatal(err)
	}
	other.daemonCtx = auth.WithPasswordSession(context.Background(), auth.PasswordSession{UserID: owner, Version: 1, Kind: "daemon_token",
		WorkspaceID: f.workspace, DaemonID: daemon, BindingID: binding, BindingEpoch: 1})
	agent := f.fx.Agent(t, name+" agent", runtime, testutil.Cols{"owner_id": owner, "permission_mode": "private"})
	other.grant = db.CollaborationGrant{AgentID: util.MustParseUUID(agent)}
	f.fx.Cleanup(t, `DELETE FROM collaboration_runtime_scan_cursor WHERE runtime_id=$1`, other.runtime.ID)
	return &other
}

func mustRuntime(t *testing.T, q *db.Queries, id pgtype.UUID) db.AgentRuntime {
	t.Helper()
	runtime, err := q.GetAgentRuntime(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	return runtime
}

func ownerSwitchResource(f *managedCollaborationFixture, role string) collaboration.TargetResource {
	return collaboration.TargetResource{Role: role, AgentID: util.UUIDToString(f.grant.AgentID), RuntimeID: util.UUIDToString(f.runtime.ID),
		ExecutionWorkspaceID: f.workspace, OwnerUserID: util.UUIDToString(f.runtime.OwnerID)}
}

func ownerSwitchConsent(t *testing.T, f *managedCollaborationFixture, target db.CollaborationTarget) db.CollaborationGrant {
	t.Helper()
	owner := collaborationPasswordContext(f.runtime.OwnerID, 1)
	consented, err := f.svc.ConsentTargetResource(owner, CollaborationConsentParams{CollaborationQueueRequest: f.request(),
		TargetID: target.ID, AgentID: f.grant.AgentID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: f.binding.BindingEpoch}})
	if err != nil {
		t.Fatal(err)
	}
	grant, err := f.svc.Queries.GetCollaborationGrant(owner, consented.GrantID)
	if err != nil {
		t.Fatal(err)
	}
	return grant
}

func ownerSwitchRegister(t *testing.T, f *managedCollaborationFixture, kind collaboration.TargetKind, resource pgtype.UUID, roster []collaboration.TargetResource) db.CollaborationTarget {
	t.Helper()
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	registered, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: kind,
		ResourceID: resource, ExpectedTargetSetVersion: session.TargetSetVersion, Roster: roster})
	if err != nil {
		t.Fatal(err)
	}
	f.targetID = registered.TargetID
	return queueTarget(t, f.collaborationQueueFixture, registered.TargetID)
}

type ownerSwitchPermittedRun struct {
	run    pgtype.UUID
	claim  protocol.CollaborationRunClaimResponse
	permit protocol.CollaborationRunPermitResponse
}

func ownerSwitchClaimPermit(t *testing.T, f *managedCollaborationFixture, input CollaborationQueueReceipt) ownerSwitchPermittedRun {
	t.Helper()
	list, err := f.svc.ListRuntimeRuns(f.daemonCtx, f.runtime.ID)
	if err != nil || len(list.RunIDs) != 1 {
		target := queueTarget(t, f.collaborationQueueFixture, input.TargetID)
		promotion, promoteErr := collaborationRuntimeMutation(f.daemonCtx, f.svc, func(tx pgx.Tx) (collaborationRuntimePromotion, error) {
			return f.svc.promoteCollaborationRuntimeBatch(f.daemonCtx, tx, target.SessionID, target.ID, f.runtime.ID)
		})
		t.Fatalf("exact namespace candidate unavailable name=%s runtime=%s target=%s hold=%v list=%+v err=%v promotion=%+v promoteErr=%v", f.runtime.Name, util.UUIDToString(f.runtime.ID), util.UUIDToString(target.ID), target.HoldReason, list, err, promotion, promoteErr)
	}
	run, _, claim := f.claimManaged(t)
	if len(claim.Inputs) != 1 || claim.Inputs[0].CommandID != util.UUIDToString(input.CommandID) ||
		claim.Identity.TargetID != util.UUIDToString(input.TargetID) ||
		f.fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE id=$1 AND runtime_id=$2`, run, f.runtime.ID) != 1 {
		t.Fatal("managed claim did not consume the original target input in its actual namespace")
	}
	permit, err := f.svc.PermitRuntimeRun(f.daemonCtx, run, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1",
		AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	if err != nil {
		t.Fatal(err)
	}
	return ownerSwitchPermittedRun{run: run, claim: claim, permit: permit}
}

func ownerSwitchTargetSnapshot(t *testing.T, f *managedCollaborationFixture, target pgtype.UUID) string {
	t.Helper()
	var snapshot string
	f.fx.QueryRow(t, `SELECT jsonb_build_object(
		'target',(SELECT to_jsonb(t) FROM collaboration_target t WHERE t.id=$1),
		'channel',(SELECT to_jsonb(c) FROM collaboration_channel c JOIN collaboration_target t ON t.channel_id=c.id WHERE t.id=$1),
		'grants',(SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM collaboration_grant g WHERE g.target_id=$1),
		'commands',(SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM collaboration_command c WHERE c.target_id=$1),
		'groups',(SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM collaboration_execution_group g WHERE g.target_id=$1),
		'runs',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM collaboration_run r WHERE r.target_id=$1),
		'attempts',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.run_id,a.attempt_seq) FROM collaboration_attempt a
			WHERE a.run_id IN (SELECT id FROM collaboration_run WHERE target_id=$1)),
		'proofs',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.run_id) FROM collaboration_termination p
			WHERE p.run_id IN (SELECT id FROM collaboration_run WHERE target_id=$1)),
		'reservations',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.run_id) FROM collaboration_runtime_reservation r
			WHERE r.run_id IN (SELECT id FROM collaboration_run WHERE target_id=$1)),
		'records',(SELECT jsonb_agg(to_jsonb(e) ORDER BY e.run_id,e.seq) FROM collaboration_run_event e
			WHERE e.run_id IN (SELECT id FROM collaboration_run WHERE target_id=$1))
	)::text`, target).Scan(&snapshot)
	return snapshot
}
