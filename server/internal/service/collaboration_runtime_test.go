package service

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/json"
	"strconv"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/installation"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type managedCollaborationFixture struct {
	*collaborationQueueFixture
	runtime          db.AgentRuntime
	grant            db.CollaborationGrant
	binding          db.InstallationDaemonBinding
	installation     db.ManagedInstallation
	daemonCtx        context.Context
	gateEpoch        int64
	containment      string
	historicalInputs []protocol.CollaborationRunInput
}

// This fixture establishes real persisted managed/owner-consent prerequisites.
// The tests below exercise server protocol state only; native containment is
// proven separately by collaborationrun tests and the real-router Linux loop.
func newManagedCollaborationFixture(t *testing.T, runtimeModes ...string) *managedCollaborationFixture {
	t.Helper()
	t.Setenv("MULTICA_AUTH_MODE", "legacy")
	t.Setenv("MULTICA_DEPLOYMENT_ID", "68150177-594d-45d8-8a84-bc979b498b04")
	base := newCollaborationFixture(t)
	issue, err := base.svc.Create(base.ctx, base.params(t))
	if err != nil {
		t.Fatal(err)
	}
	f := &managedCollaborationFixture{collaborationQueueFixture: &collaborationQueueFixture{collaborationFixture: base, issue: issue}}
	for _, table := range []string{"collaboration_target", "collaboration_grant", "collaboration_channel", "collaboration_batch", "collaboration_command", "collaboration_execution_group", "collaboration_run"} {
		switch table {
		case "collaboration_grant":
			f.fx.Cleanup(t, `DELETE FROM collaboration_grant WHERE issue_id=$1`, issue.Issue.ID)
		default:
			f.fx.Cleanup(t, `DELETE FROM `+table+` WHERE session_id=$1`, issue.SessionID)
		}
	}
	for _, table := range []string{"collaboration_runtime_reservation", "collaboration_attempt", "collaboration_business_capability", "collaboration_termination", "collaboration_run_event"} {
		f.fx.Cleanup(t, `DELETE FROM `+table+` WHERE run_id IN (SELECT id FROM collaboration_run WHERE session_id=$1)`, issue.SessionID)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, issue.Issue.ID)
	for _, user := range []string{f.creator, f.handler} {
		f.fx.InsertNoID(t, "user_password_credential", testutil.Cols{"user_id": user, "username": "runtime" + uuid.NewString()[:8], "password_hash": "fixture-not-used-for-login", "must_change_password": false}, "user_id=$1", user)
	}
	org, err := f.svc.Queries.EnsureInternalOrganization(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.InsertNoID(t, "organization_workspace", testutil.Cols{"workspace_id": f.workspace, "organization_id": org.ID}, "workspace_id=$1", f.workspace)
	public, _, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	inst := f.fx.Insert(t, "managed_installation", testutil.Cols{"deployment_id": auth.ManagedDeploymentID(), "organization_id": org.ID, "public_key": []byte(public), "key_fingerprint": installation.Digest(public), "responsible_user_id": f.creator, "os": "linux"})
	daemon := uuid.NewString()
	runtimeMode := "cloud"
	if len(runtimeModes) > 0 {
		runtimeMode = runtimeModes[0]
	}
	runtimeID := f.fx.Runtime(t, "Managed collaboration fake runtime", testutil.Cols{"owner_id": f.creator, "daemon_id": daemon, "provider": "codex", "status": "online", "runtime_mode": runtimeMode})
	agentID := f.fx.Agent(t, "Managed collaboration fake agent "+uuid.NewString(), runtimeID, testutil.Cols{"owner_id": f.creator, "permission_mode": "private"})
	bindingID := f.fx.Insert(t, "installation_daemon_binding", testutil.Cols{"installation_id": inst, "workspace_id": f.workspace, "daemon_id": daemon, "principal_user_id": f.creator, "auth_version": 1, "binding_epoch": 1})
	t.Setenv("MULTICA_AUTH_MODE", "password")
	f.ctx = collaborationPasswordContext(util.MustParseUUID(f.creator), 1)
	f.daemonCtx = auth.WithPasswordSession(context.Background(), auth.PasswordSession{UserID: f.creator, Version: 1, Kind: "daemon_token", WorkspaceID: f.workspace, DaemonID: daemon, BindingID: bindingID, BindingEpoch: 1})

	// Imported historical resource identity; production registration is retired.
	roster, _ := json.Marshal([]collaboration.TargetResource{{Role: "agent", AgentID: agentID, RuntimeID: runtimeID, ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}})
	f.targetID = util.MustParseUUID(f.fx.Insert(t, "collaboration_target", testutil.Cols{"session_id": issue.SessionID, "kind": "agent", "resource_id": agentID, "roster": roster, "configuration_fingerprint": strings.Repeat("a", 64)}))
	grantID := f.fx.Insert(t, "collaboration_grant", testutil.Cols{"issue_id": issue.Issue.ID, "target_id": f.targetID, "config_version": 1, "role": "agent", "owner_user_id": f.creator, "owner_auth_epoch": 1, "execution_workspace_id": f.workspace, "agent_id": agentID, "runtime_id": runtimeID, "identity_kind": "managed", "installation_id": inst, "binding_id": bindingID, "binding_epoch": 1, "target_epoch": 1, "owner_participant_epoch": 1, "configuration_fingerprint": strings.Repeat("a", 64)})
	f.grant, err = f.svc.Queries.GetCollaborationGrant(f.ctx, util.MustParseUUID(grantID))
	if err != nil {
		t.Fatal(err)
	}
	f.runtime, err = f.svc.Queries.GetAgentRuntime(f.ctx, util.MustParseUUID(runtimeID))
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_runtime_scan_cursor WHERE runtime_id=$1 OR runtime_id IN (SELECT runtime_id FROM collaboration_grant WHERE issue_id=$2)`, f.runtime.ID, issue.Issue.ID)
	f.binding, err = f.svc.Queries.GetInstallationBinding(f.ctx, util.MustParseUUID(bindingID))
	if err != nil {
		t.Fatal(err)
	}
	f.installation, err = f.svc.Queries.GetManagedInstallation(f.ctx, util.MustParseUUID(inst))
	if err != nil {
		t.Fatal(err)
	}
	gate, err := f.svc.Queries.LockCollaborationGateShared(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	f.gateEpoch = gate.Epoch
	f.fx.Cleanup(t, `DELETE FROM collaboration_group_input i USING collaboration_channel ch WHERE i.channel_id=ch.id AND ch.session_id=$1`, issue.SessionID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_group_dependency d USING collaboration_command c WHERE d.command_id=c.id AND c.session_id=$1`, issue.SessionID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_execution_group WHERE session_id=$1`, issue.SessionID)
	return f
}

func (f *managedCollaborationFixture) submitManaged(t *testing.T, user, body string) CollaborationQueueReceipt {
	t.Helper()
	return f.collaborationQueueFixture.submit(t, user, body)
}

func (f *managedCollaborationFixture) resumeManaged(t *testing.T) {
	t.Helper()
	// Historical fixture only; no production resume call.
}

func (f *managedCollaborationFixture) claimManaged(t *testing.T) (pgtype.UUID, protocol.CollaborationRunClaimRequest, protocol.CollaborationRunClaimResponse) {
	t.Helper()
	var command, batch pgtype.UUID
	f.fx.QueryRow(t, `SELECT id,batch_id FROM collaboration_command WHERE session_id=$1 AND state='waiting' ORDER BY seq LIMIT 1`, f.issue.SessionID).Scan(&command, &batch)
	run := seedCollaborationGroupRun(t, f.fx, f.issue.SessionID, CollaborationQueueReceipt{CommandID: command, BatchID: batch}, 0)
	inputs, err := f.svc.Queries.ListCollaborationBatchInputs(f.ctx, batch)
	if err != nil {
		t.Fatal(err)
	}
	frozen := []protocol.CollaborationRunInput{}
	for _, input := range inputs {
		frozen = append(frozen, protocol.CollaborationRunInput{CommandID: util.UUIDToString(input.ID), AuthorUserID: util.UUIDToString(input.AuthorUserID), ParticipantEpoch: strconv.FormatInt(input.ParticipantEpoch, 10), AccountEpoch: strconv.FormatInt(input.AuthorAuthEpoch, 10), LifecycleEpoch: strconv.FormatInt(input.LifecycleEpoch, 10), Body: input.Content, AttachmentIDs: []string{}})
	}
	raw, _ := json.Marshal(frozen)
	f.historicalInputs = frozen
	if f.containment == protocol.CollaborationContainmentHostProcessSupervision {
		raw = nil
	}
	mode := f.containment
	if mode == "" {
		mode = protocol.CollaborationContainmentLinuxPIDNamespace
	}
	f.fx.Exec(t, `UPDATE collaboration_run SET containment=$5,resource_owner_user_id=$2,deployment_id=$3,leader_turn=1,progress_state='preparing',prompt_snapshot=$4 WHERE id=$1`, run.ID, f.creator, auth.ManagedDeploymentID(), raw, mode)
	run, err = f.svc.Queries.GetCollaborationRuntimeRun(f.ctx, run.ID)
	if err != nil {
		t.Fatal(err)
	}
	token, hash, err := newCollaborationCapability(CollaborationTerminationTokenPrefix)
	if err != nil {
		t.Fatal(err)
	}
	identity := collaborationRunIdentity(run, f.issue.Issue.ID)
	encoded, _ := json.Marshal(identity)
	f.fx.Insert(t, "collaboration_termination", testutil.Cols{"issue_id": f.issue.Issue.ID, "run_id": run.ID, "fence": run.Fence, "launch_nonce": run.LaunchNonce, "deployment_id": run.DeploymentID, "installation_id": run.InstallationID, "identity_kind": "managed", "public_key": make([]byte, 32), "token_hash": hash, "runtime_identity": encoded})
	seedControlReservation(t, f.collaborationQueueFixture, run)
	p := protocol.CollaborationRunClaimRequest{ProtocolVersion: protocol.CollaborationRuntimeProtocolVersion, DeploymentID: auth.ManagedDeploymentID(), InstallationID: util.UUIDToString(f.installation.ID), RuntimeID: util.UUIDToString(f.runtime.ID), BindingID: util.UUIDToString(f.binding.ID), BindingEpoch: "1", Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
	_, err = f.svc.Queries.CreateCollaborationBusinessEvent(f.ctx, db.CreateCollaborationBusinessEventParams{IssueID: f.issue.Issue.ID, RunID: run.ID, EventID: "resource", Kind: "resource_snapshot", Payload: []byte(`{"provider":"codex","account_source":"runtime_configuration"}`)})
	if err != nil {
		t.Fatal(err)
	}
	return run.ID, p, protocol.CollaborationRunClaimResponse{Identity: identity, Inputs: frozen, AgentID: util.UUIDToString(run.AgentID), ResourceOwnerID: f.creator, ExecutionWorkspaceID: f.workspace, TerminationToken: token}

}

func managedProof(identity protocol.CollaborationRunIdentity, nonce string) protocol.CollaborationRunProof {
	zero := 0
	return protocol.CollaborationRunProof{ReceiptID: uuid.NewString(), Identity: identity, LastAuthorizedAttemptSeq: "1", SealedAttemptSeq: "1", AttemptNonce: nonce, State: "exited_proven", Containment: protocol.CollaborationContainmentLinuxPIDNamespace, ExitCode: &zero}
}
