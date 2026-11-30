package service

import (
	"context"
	"strconv"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// newSharedRuntimeSquadFixture places a squad (leader+member) and an unrelated
// direct-agent lane on one managed runtime, so both lanes share a namespace.
func newSharedRuntimeSquadFixture(t *testing.T) (*managedCollaborationFixture, pgtype.UUID, pgtype.UUID) {
	t.Helper()
	f, member := newManagedSquadFixture(t)
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	agent := f.fx.Agent(t, "Other lane agent "+uuid.NewString(), util.UUIDToString(f.runtime.ID), testutil.Cols{"owner_id": f.creator, "permission_mode": "private"})
	registered, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: collaboration.TargetAgent,
		ResourceID: util.MustParseUUID(agent), ExpectedTargetSetVersion: session.TargetSetVersion,
		Roster: []collaboration.TargetResource{{Role: "agent", AgentID: agent, RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: registered.TargetID,
		AgentID: util.MustParseUUID(agent), ExpectedTargetEpoch: 1, ExpectedConfigVersion: 1,
		Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: 1}}); err != nil {
		t.Fatal(err)
	}
	f.resumeManaged(t)
	return f, member, registered.TargetID
}

func (f *managedCollaborationFixture) submitManagedTo(t *testing.T, targetID pgtype.UUID, body string) {
	t.Helper()
	target := queueTarget(t, f.collaborationQueueFixture, targetID)
	if _, err := f.svc.SubmitCommand(f.ctx, CollaborationSubmitCommandParams{CollaborationQueueRequest: f.request(), TargetID: targetID, InputEventID: util.MustParseUUID(uuid.NewString()),
		ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion, Content: body}); err != nil {
		t.Fatal(err)
	}
}

func (f *managedCollaborationFixture) managedClaimRequest() protocol.CollaborationRunClaimRequest {
	return protocol.CollaborationRunClaimRequest{ProtocolVersion: protocol.CollaborationRuntimeProtocolVersion, DeploymentID: auth.ManagedDeploymentID(),
		InstallationID: util.UUIDToString(f.installation.ID), RuntimeID: util.UUIDToString(f.runtime.ID), BindingID: util.UUIDToString(f.binding.ID),
		BindingEpoch: strconv.FormatInt(f.binding.BindingEpoch, 10), Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
}

func (f *managedCollaborationFixture) listRuns(t *testing.T) []pgtype.UUID {
	t.Helper()
	list, err := f.svc.ListRuntimeRuns(f.daemonCtx, f.runtime.ID)
	if err != nil {
		t.Fatal(err)
	}
	ids := make([]pgtype.UUID, 0, len(list.RunIDs))
	for _, id := range list.RunIDs {
		ids = append(ids, util.MustParseUUID(id))
	}
	return ids
}

func (f *managedCollaborationFixture) runAndFinish(t *testing.T, run pgtype.UUID) {
	t.Helper()
	claim, err := f.svc.ClaimRuntimeRun(f.daemonCtx, run, f.managedClaimRequest())
	if err != nil {
		t.Fatal(err)
	}
	token, nonce := permitSquadRun(t, f, run, claim)
	finishSquadRun(t, f, run, claim, token, nonce, "success")
}

// startSquadWithPendingMember leaves the squad leader's first turn ended, its
// member dispatch prepared but unreserved, and other-lane input waiting.
func startSquadWithPendingMember(t *testing.T, f *managedCollaborationFixture, member, other pgtype.UUID) pgtype.UUID {
	t.Helper()
	f.submitManaged(t, f.creator, "squad instruction")
	root, _, claim := f.claimManaged(t)
	token, nonce := permitSquadRun(t, f, root, claim)
	receipt, err := f.svc.CreateRuntimeComment(context.Background(), root, token, CollaborationRuntimeCommentParams{CommentID: util.MustParseUUID(uuid.NewString()),
		Content: "[@member](mention://agent/" + util.UUIDToString(member) + ") implement"})
	if err != nil || len(receipt.RunIDs) != 1 {
		t.Fatalf("member dispatch: %+v %v", receipt, err)
	}
	f.submitManagedTo(t, other, "other lane instruction")
	finishSquadRun(t, f, root, claim, token, nonce, "success")
	return receipt.RunIDs[0]
}

func (f *managedCollaborationFixture) groupCount(t *testing.T, target pgtype.UUID) int {
	t.Helper()
	return f.fx.Count(t, `SELECT count(*) FROM collaboration_execution_group WHERE target_id=$1`, target)
}

func nonlaunchProof(identity protocol.CollaborationRunIdentity, seq, nonce string) protocol.CollaborationRunProof {
	return protocol.CollaborationRunProof{ReceiptID: uuid.NewString(), Identity: identity, LastAuthorizedAttemptSeq: seq, SealedAttemptSeq: seq,
		AttemptNonce: nonce, State: "never_launched_proven", Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
}
