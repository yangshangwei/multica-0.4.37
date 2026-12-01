package service

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestCollaborationRetirementCannotReopenExecution(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		gate := db.CollaborationExecutionGate{Enabled: enabled, HostExecutionEnabled: true}
		if adminCollaborationGateAllows(gate, AdminCollaborationGateOpenExecution) {
			t.Fatal("retired execution cannot be reopened by an administrator")
		}
		view := adminCollaborationGateView(pgtype.UUID{}, gate, PlatformRoleSuperAdmin, time.Now())
		if view.ExecutionEnabled || view.HostExecutionEnabled {
			t.Fatal("legacy configuration must not advertise executable collaboration AI")
		}
	}
}

func TestCollaborationRetirementHumanCommentsAndScopedRefusal(t *testing.T) {
	f := newCollaborationContentFixture(t)
	request := CollaborationQueueRequest{IssueID: f.issue.Issue.ID, RequestID: uuid.NewString(), ExpectedLifecycleEpoch: 1, ExpectedParticipantEpoch: 1, ExpectedAccountEpoch: 1}
	calls := []struct {
		name string
		call func(context.Context) error
	}{
		{"register", func(ctx context.Context) error {
			_, err := f.svc.RegisterTarget(ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: request})
			return err
		}},
		{"command", func(ctx context.Context) error {
			_, err := f.svc.SubmitCommand(ctx, CollaborationSubmitCommandParams{CollaborationQueueRequest: request})
			return err
		}},
		{"offer", func(ctx context.Context) error {
			_, err := f.svc.OfferResource(ctx, CollaborationOfferResourceParams{CollaborationQueueRequest: request}, nil)
			return err
		}},
		{"resume", func(ctx context.Context) error {
			_, err := f.svc.ResumeQueue(ctx, CollaborationResumeQueueParams{CollaborationStopQueueParams: CollaborationStopQueueParams{CollaborationQueueRequest: request}})
			return err
		}},
	}
	for _, c := range calls {
		t.Run(c.name, func(t *testing.T) {
			if err := c.call(f.ctx); !collaborationErrorCode(err, collaborationAIRemoved) {
				t.Fatalf("participant retirement: %v", err)
			}
			if err := c.call(collaborationContext(f.outsider)); !collaborationErrorCode(err, "not_found") {
				t.Fatalf("retirement disclosed private issue: %v", err)
			}
		})
	}
	text := "[@old agent](mention://agent/" + uuid.NewString() + ") [@person](mention://member/" + f.handler + ") human discussion"
	p := f.input(text)
	preview, err := f.svc.PreviewComment(f.ctx, f.issue.Issue.ID, p.CollaborationCommentInput)
	if err != nil || len(preview.Targets) != 0 || len(preview.Recipients) == 0 {
		t.Fatalf("human preview: %+v %v", preview, err)
	}
	receipt, err := f.svc.CreateComment(f.ctx, p)
	if err != nil || len(receipt.Targets) != 0 {
		t.Fatalf("human comment: %+v %v", receipt, err)
	}
	replay, err := f.svc.CreateComment(f.ctx, p)
	if err != nil || replay.CommentID != receipt.CommentID {
		t.Fatalf("original human receipt: %+v %v", replay, err)
	}
	ai := f.input("old explicit execution", util.MustParseUUID(uuid.NewString()))
	refused, err := f.svc.CreateComment(f.ctx, ai)
	if !collaborationErrorCode(err, collaborationAIRemoved) || refused.Status != 410 {
		t.Fatalf("AI comment retirement: %+v %v", refused, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM comment WHERE issue_id=$1`, f.issue.Issue.ID) != 1 {
		t.Fatal("retired intent partially wrote a comment")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1`, f.issue.SessionID) != 0 {
		t.Fatal("human comment started AI")
	}
}

func TestCollaborationRetirementConcurrentCommandsNeverWrite(t *testing.T) {
	f := newCollaborationContentFixture(t)
	var wg sync.WaitGroup
	errs := make(chan error, 12)
	for range 12 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := f.svc.SubmitCommand(f.ctx, CollaborationSubmitCommandParams{CollaborationQueueRequest: CollaborationQueueRequest{IssueID: f.issue.Issue.ID, RequestID: uuid.NewString()}})
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if !collaborationErrorCode(err, collaborationAIRemoved) {
			t.Fatalf("concurrent retirement: %v", err)
		}
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1`, f.issue.SessionID) != 0 {
		t.Fatal("retirement race created input")
	}
}

func TestCollaborationRetirementProofKeepsCapacityUntilConfirmed(t *testing.T) {
	f := newCollaborationQueueFixture(t)
	q := f.svc.Queries
	target := queueTarget(t, f, f.targetID)
	channel, err := q.EnsureCollaborationChannel(f.ctx, db.EnsureCollaborationChannelParams{SessionID: f.issue.SessionID, RootAgentID: target.ResourceID})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = q.BindCollaborationTargetChannel(f.ctx, db.BindCollaborationTargetChannelParams{TargetID: target.ID, SessionID: f.issue.SessionID, ChannelID: channel.ID}); err != nil {
		t.Fatal(err)
	}
	batch, err := q.CreateCollaborationBatch(f.ctx, db.CreateCollaborationBatchParams{SessionID: f.issue.SessionID, ChannelID: channel.ID, EffectiveTargetID: target.ID, Seq: 1})
	if err != nil {
		t.Fatal(err)
	}
	command, err := q.CreateCollaborationCommand(f.ctx, db.CreateCollaborationCommandParams{SessionID: f.issue.SessionID, TargetID: target.ID, InputEventID: util.MustParseUUID(uuid.NewString()), Seq: 1, AuthorUserID: util.MustParseUUID(f.creator), ParticipantEpoch: 1, AuthorAuthEpoch: 1, LifecycleEpoch: 1, Content: "retained historical input", ChannelID: channel.ID, BatchID: batch.ID, Attachments: []byte(`[]`)})
	if err != nil {
		t.Fatal(err)
	}
	run := seedCollaborationGroupRun(t, f.fx, f.issue.SessionID, CollaborationQueueReceipt{CommandID: command.ID, BatchID: batch.ID}, 1)
	f.fx.Exec(t, `UPDATE collaboration_run SET containment='linux_pid_namespace_v1',resource_owner_user_id=$2,deployment_id=$3,leader_turn=1,progress_state='launch_authorized' WHERE id=$1`, run.ID, f.creator, auth.ManagedDeploymentID())
	f.fx.Exec(t, `UPDATE collaboration_channel SET next_command_seq=2 WHERE id=$1`, channel.ID)
	run, err = q.GetCollaborationRuntimeRun(f.ctx, run.ID)
	if err != nil {
		t.Fatal(err)
	}
	seedControlReservation(t, f, run)
	nonce := uuid.NewString()
	f.fx.InsertNoID(t, "collaboration_attempt", testutil.Cols{"run_id": run.ID, "attempt_seq": 1, "attempt_nonce": nonce, "claim_generation": run.ClaimGeneration, "containment": "linux_pid_namespace_v1"}, "run_id=$1", run.ID)
	token, hash, err := newCollaborationCapability(CollaborationTerminationTokenPrefix)
	if err != nil {
		t.Fatal(err)
	}
	identity := collaborationRunIdentity(run, f.issue.Issue.ID)
	encoded, _ := json.Marshal(identity)
	f.fx.Insert(t, "collaboration_termination", testutil.Cols{"issue_id": f.issue.Issue.ID, "run_id": run.ID, "fence": run.Fence, "launch_nonce": run.LaunchNonce, "deployment_id": run.DeploymentID, "installation_id": run.InstallationID, "identity_kind": "managed", "public_key": make([]byte, 32), "token_hash": hash, "runtime_identity": encoded})
	f.fx.Cleanup(t, `DELETE FROM collaboration_run_event WHERE run_id=$1`, run.ID)
	stop, err := f.svc.RuntimeStopIntent(context.Background(), run.ID, token)
	if err != nil || !stop.StopRequested {
		t.Fatalf("retired stop intent: %+v %v", stop, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_runtime_reservation WHERE run_id=$1 AND released_at IS NULL`, run.ID) != 1 {
		t.Fatal("stop request released unconfirmed reservation")
	}
	proof := protocol.CollaborationRunProof{Containment: protocol.CollaborationContainmentLinuxPIDNamespace, Identity: identity, ReceiptID: uuid.NewString(), State: "never_launched_proven", LastAuthorizedAttemptSeq: "1", SealedAttemptSeq: "1", AttemptNonce: nonce}
	receipt, err := f.svc.AcceptRuntimeProof(context.Background(), run.ID, token, proof)
	if err != nil || !receipt.Accepted {
		t.Fatalf("retained proof: %+v %v", receipt, err)
	}
	replay, err := f.svc.AcceptRuntimeProof(context.Background(), run.ID, token, proof)
	if err != nil || replay.ReceiptID != receipt.ReceiptID {
		t.Fatalf("proof replay: %+v %v", replay, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_runtime_reservation WHERE run_id=$1 AND released_at IS NULL`, run.ID) != 0 {
		t.Fatal("proof did not release original reservation")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1 AND state='waiting'`, f.issue.SessionID) != 0 {
		t.Fatal("proof returned old input to waiting")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE session_id=$1`, f.issue.SessionID) != 1 {
		t.Fatal("proof created a continuation")
	}
}

func TestCollaborationRetirementClaimPermitRaceWithOriginalProof(t *testing.T) {
	f := newManagedCollaborationFixture(t)
	f.submitManaged(t, f.creator, "historical run with an issued permit")
	runID, request, claim := f.claimManaged(t)
	permit := seedHistoricalPermit(t, f, runID, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	proof := managedProof(claim.Identity, permit.AttemptNonce)
	var wg sync.WaitGroup
	errs := make(chan error, 32)
	for range 12 {
		wg.Add(2)
		go func() {
			defer wg.Done()
			_, err := f.svc.ClaimRuntimeRun(f.daemonCtx, runID, request)
			if !collaborationErrorCode(err, collaborationAIRemoved) {
				errs <- fmt.Errorf("claim returned %v", err)
			}
		}()
		go func() {
			defer wg.Done()
			_, err := f.svc.PermitRuntimeRun(f.daemonCtx, runID, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "2", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
			if !collaborationErrorCode(err, collaborationAIRemoved) {
				errs <- fmt.Errorf("permit returned %v", err)
			}
		}()
	}
	wg.Add(1)
	go func() {
		defer wg.Done()
		if _, err := f.svc.AcceptRuntimeProof(context.Background(), runID, claim.TerminationToken, proof); err != nil {
			errs <- err
		}
	}()
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Error(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_attempt WHERE run_id=$1`, runID) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_business_capability WHERE run_id=$1`, runID) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE session_id=$1`, f.issue.SessionID) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1 AND state='waiting'`, f.issue.SessionID) != 0 {
		t.Fatal("retirement race authorized or queued additional work")
	}
}

func TestCollaborationRetirementMachineOnlyConfirmsImmutableReceipt(t *testing.T) {
	f := newManagedCollaborationFixture(t)
	f.submitManaged(t, f.creator, "historical receipt scope")
	runID, _, claim := f.claimManaged(t)
	permit := seedHistoricalPermit(t, f, runID, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	original := CollaborationRuntimeCommentParams{CommentID: util.MustParseUUID(uuid.NewString()), Content: "historical output"}
	saved := seedHistoricalRuntimeComment(t, f, runID, original)
	outcome := recordedOutcome(claim, permit, 1)
	seedHistoricalOutcome(t, f, runID, outcome)
	f.fx.Exec(t, `UPDATE collaboration_business_capability SET revoked_at=now() WHERE run_id=$1`, runID)
	before := f.fx.Count(t, `SELECT count(*) FROM collaboration_run_event WHERE run_id=$1`, runID)
	replay, err := f.svc.CreateRuntimeComment(context.Background(), runID, permit.BusinessToken, original)
	if err != nil || replay.CommentID != saved.CommentID {
		t.Fatalf("original comment receipt: %+v %v", replay, err)
	}
	if err = f.svc.RecordRuntimeOutcome(context.Background(), runID, permit.BusinessToken, outcome); err != nil {
		t.Fatalf("original outcome receipt: %v", err)
	}
	original.CommentID = util.MustParseUUID(uuid.NewString())
	if _, err = f.svc.CreateRuntimeComment(context.Background(), runID, permit.BusinessToken, original); !collaborationErrorCode(err, collaborationAIRemoved) {
		t.Fatalf("new output: %v", err)
	}
	outcome.EventID = uuid.NewString()
	if err = f.svc.RecordRuntimeOutcome(context.Background(), runID, permit.BusinessToken, outcome); !collaborationErrorCode(err, collaborationAIRemoved) {
		t.Fatalf("new outcome: %v", err)
	}
	original.CommentID = saved.CommentID
	original.Content = "changed replay"
	if _, err = f.svc.CreateRuntimeComment(context.Background(), runID, permit.BusinessToken, original); !collaborationErrorCode(err, "comment_conflict") {
		t.Fatalf("changed original payload: %v", err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_run_event WHERE run_id=$1`, runID) != before || f.fx.Count(t, `SELECT count(*) FROM comment WHERE issue_id=$1 AND author_type='agent'`, f.issue.Issue.ID) != 1 {
		t.Fatal("retired machine changed business history")
	}
}

func TestCollaborationRetirementMachineCannotReadOrPrepareNewWork(t *testing.T) {
	f := newManagedCollaborationFixture(t)
	f.submitManaged(t, f.creator, "retained private input")
	runID, _, claim := f.claimManaged(t)
	permit := seedHistoricalPermit(t, f, runID, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	before := f.fx.Count(t, `SELECT count(*) FROM collaboration_run_event WHERE run_id=$1`, runID)
	for name, invoke := range map[string]func() error{
		"context":     func() error { _, err := f.svc.RuntimeContext(f.ctx, runID, permit.BusinessToken); return err },
		"preparation": func() error { _, err := f.svc.RuntimePreparation(f.ctx, runID, permit.BusinessToken); return err },
		"attachment": func() error {
			_, err := f.svc.RuntimeAttachment(f.ctx, runID, util.MustParseUUID(uuid.NewString()), 1, permit.BusinessToken)
			return err
		},
		"memory_base":  func() error { _, err := f.svc.RuntimeMemoryBase(f.ctx, runID, permit.BusinessToken); return err },
		"memory":       func() error { _, err := f.svc.RuntimeMemory(f.ctx, runID, permit.BusinessToken); return err },
		"test_subject": func() error { _, err := f.svc.RuntimeTestSubject(f.ctx, runID, permit.BusinessToken); return err },
		"squad_activity": func() error {
			return f.svc.RuntimeSquadActivity(f.ctx, runID, permit.BusinessToken, uuid.NewString(), "action", "new work")
		},
	} {
		t.Run(name, func(t *testing.T) {
			if err := invoke(); !collaborationErrorCode(err, collaborationAIRemoved) {
				t.Fatalf("retired machine operation: %v", err)
			}
		})
	}
	f.svc.KnowledgeContextEnabled = true
	prepare := protocol.CollaborationRunKnowledgePrepare{ProtocolVersion: 1, Identity: claim.Identity, RequestID: uuid.NewString(), HandoffID: uuid.NewString(), InvocationFingerprint: strings.Repeat("a", 64)}
	if _, err := f.svc.PrepareRuntimeKnowledge(f.daemonCtx, runID, "retired-token-hash", prepare); !collaborationErrorCode(err, collaborationAIRemoved) {
		t.Fatalf("shared knowledge preparation: %v", err)
	}
	authorize := protocol.CollaborationRunKnowledgeAuthorization{CollaborationRunKnowledgePrepare: prepare, AttemptSeq: "1", AttemptNonce: permit.AttemptNonce, ManifestSHA256: strings.Repeat("b", 64), PromptSHA256: strings.Repeat("c", 64)}
	if _, err := f.svc.AuthorizeRuntimeKnowledge(f.daemonCtx, runID, "retired-token-hash", authorize); !collaborationErrorCode(err, collaborationAIRemoved) {
		t.Fatalf("shared knowledge authorization: %v", err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_run_event WHERE run_id=$1`, runID) != before {
		t.Fatal("retired machine appended business history")
	}
}
