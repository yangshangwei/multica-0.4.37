package service

import (
	"strconv"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/storage"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func claimPreparedCandidate(t *testing.T, f *managedCollaborationFixture, runID pgtype.UUID) (protocol.CollaborationRunClaimRequest, protocol.CollaborationRunClaimResponse) {
	t.Helper()
	request := preparationClaimRequest(f)
	request.PreparationVersion, request.BundleDigest = 1, strings.Repeat("a", 64)
	claim, err := f.svc.ClaimRuntimeRun(f.daemonCtx, runID, request)
	if err != nil || claim.Preparation == nil {
		t.Fatalf("negotiated preparation claim failed: %v", err)
	}
	if err = protocol.ValidateCollaborationPreparation(claim.Preparation, claim.Identity, claim.Inputs); err != nil {
		t.Fatalf("claim returned preparation unrelated to its actual prompt: %v", err)
	}
	return request, claim
}

func permitPreparedClaim(t *testing.T, f *managedCollaborationFixture, runID pgtype.UUID, claim protocol.CollaborationRunClaimResponse) (protocol.CollaborationRunPermitRequest, protocol.CollaborationRunPermitResponse) {
	t.Helper()
	p := protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
	permit, err := f.svc.PermitRuntimeRun(f.daemonCtx, runID, p)
	if err != nil {
		t.Fatal(err)
	}
	return p, permit
}

func preparationDeliveredFile(t *testing.T, f *managedCollaborationFixture) CollaborationAttachmentView {
	t.Helper()
	if f.svc.Storage == nil {
		t.Setenv("LOCAL_UPLOAD_DIR", t.TempDir())
		t.Setenv("LOCAL_UPLOAD_BASE_URL", "")
		f.svc.Storage = storage.NewLocalStorageFromEnv()
	}
	p := attachmentUploadParams(f.collaborationFixture)
	p.SourceWorkspaceID, p.IssueID = pgtype.UUID{}, f.issue.Issue.ID
	file, err := f.svc.UploadAttachmentDraft(f.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment WHERE id=$1`, file.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment_reference WHERE attachment_id=$1`, file.ID)
	if _, err = f.svc.DeliverAttachments(f.ctx, CollaborationAttachmentDelivery{IssueID: f.issue.Issue.ID, DraftID: &p.DraftID,
		AttachmentIDs: []pgtype.UUID{file.ID}, RequestID: uuid.NewString()}); err != nil {
		t.Fatal(err)
	}
	return file
}

func preparationClaimRequest(f *managedCollaborationFixture) protocol.CollaborationRunClaimRequest {
	return protocol.CollaborationRunClaimRequest{ProtocolVersion: protocol.CollaborationRuntimeProtocolVersion,
		DeploymentID: auth.ManagedDeploymentID(), InstallationID: util.UUIDToString(f.installation.ID),
		RuntimeID: util.UUIDToString(f.runtime.ID), BindingID: util.UUIDToString(f.binding.ID),
		BindingEpoch: strconv.FormatInt(f.binding.BindingEpoch, 10), Containment: protocol.CollaborationContainmentLinuxPIDNamespace}
}

func preparationCandidate(t *testing.T, f *managedCollaborationFixture) pgtype.UUID {
	t.Helper()
	f.submitManaged(t, f.creator, "Use the explicitly delivered file")
	f.resumeManaged(t)
	list, err := f.svc.ListRuntimeRuns(f.daemonCtx, f.runtime.ID)
	if err != nil || len(list.RunIDs) != 1 {
		t.Fatalf("one admitted candidate: %+v %v", list, err)
	}
	return util.MustParseUUID(list.RunIDs[0])
}

func preparationIndependentIssue(t *testing.T, f *managedCollaborationFixture) *managedCollaborationFixture {
	t.Helper()
	created, err := f.svc.Create(f.ctx, f.params(t))
	if err != nil {
		t.Fatal(err)
	}
	healthy := *f
	healthy.collaborationQueueFixture = &collaborationQueueFixture{collaborationFixture: f.collaborationFixture, issue: created}
	registered, err := healthy.svc.RegisterTarget(healthy.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: healthy.request(),
		Kind: collaboration.TargetAgent, ResourceID: f.grant.AgentID, ExpectedTargetSetVersion: 1,
		Roster: []collaboration.TargetResource{{Role: "agent", AgentID: util.UUIDToString(f.grant.AgentID), RuntimeID: util.UUIDToString(f.runtime.ID),
			OwnerUserID: f.creator, ExecutionWorkspaceID: f.workspace}}})
	if err != nil {
		t.Fatal(err)
	}
	healthy.targetID = registered.TargetID
	healthy.grant = consentManagedControlTarget(t, &healthy, queueTarget(t, healthy.collaborationQueueFixture, healthy.targetID), f.grant.AgentID)
	for _, table := range []string{"collaboration_channel", "collaboration_target", "collaboration_batch", "collaboration_command", "collaboration_execution_group", "collaboration_run"} {
		f.fx.Cleanup(t, `DELETE FROM `+table+` WHERE session_id=$1`, created.SessionID)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_grant WHERE issue_id=$1`, created.Issue.ID)
	for _, table := range []string{"collaboration_termination", "collaboration_attempt", "collaboration_business_capability", "collaboration_runtime_reservation", "collaboration_run_event"} {
		f.fx.Cleanup(t, `DELETE FROM `+table+` WHERE run_id IN (SELECT id FROM collaboration_run WHERE session_id=$1)`, created.SessionID)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_group_input WHERE channel_id IN (SELECT id FROM collaboration_channel WHERE session_id=$1)`, created.SessionID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_group_dependency WHERE target_id=$1`, healthy.targetID)
	healthy.submitManaged(t, healthy.creator, "healthy text-only issue")
	healthy.resumeManaged(t)
	return &healthy
}

func preparationManifestIDs(p *protocol.CollaborationPreparation) map[string]bool {
	ids := make(map[string]bool, len(p.Attachments))
	for _, file := range p.Attachments {
		ids[file.ID] = true
	}
	return ids
}
