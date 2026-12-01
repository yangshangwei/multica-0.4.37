package service

import (
	"context"
	"errors"
	"net/http"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/internal/util"
)

type workflowReceiptReadResult struct {
	receipt CollaborationWorkflowOperationReceipt
	err     error
}

type workflowHeldReceiptRead struct {
	pid     uint32
	release func()
	done    <-chan workflowReceiptReadResult
}

// The existing barrier forwards all SQL and holds the actual account fence
// after authorization, before looking up the actor's immutable operation.
func holdWorkflowReceiptRead(t *testing.T, f *stageReviewFixture, request CollaborationWorkflowRequest) workflowHeldReceiptRead {
	t.Helper()
	ctx, cancel := context.WithTimeout(f.reviewerCtx, 5*time.Second)
	reached, resume := make(chan uint32, 1), make(chan struct{})
	done := make(chan workflowReceiptReadResult, 1)
	var once sync.Once
	release := func() { once.Do(func() { close(resume) }) }
	t.Cleanup(func() { release(); cancel(); <-done })
	reader := *f.svc
	reader.TxStarter = stageProjectionBarrierStarter{TxStarter: f.pool, needle: "GetCollaborationOperation", reached: reached, resume: resume}
	go func() {
		defer close(done)
		receipt, err := reader.GetWorkflowOperation(ctx, request.IssueID, request.RequestID)
		done <- workflowReceiptReadResult{receipt: receipt, err: err}
	}()
	select {
	case pid := <-reached:
		return workflowHeldReceiptRead{pid: pid, release: release, done: done}
	case result := <-done:
		t.Fatalf("receipt reader did not reach its post-account-authorization barrier: %v", result.err)
	case <-ctx.Done():
		t.Fatal("receipt reader did not reach its barrier within the unchanged five-second deadline")
	}
	return workflowHeldReceiptRead{}
}

func TestCollaborationWorkflowReceiptReadThenStageEvidence(t *testing.T) {
	f := newStageReviewFixture(t)
	stageArtifactReadFixture(t, f)
	candidate, request, original := workflowReceiptFixture(t, f)
	prior := f.evidence(t, f.reviewerCtx, candidate)
	if prior.Candidate.Baseline == nil || prior.Candidate.Baseline.Artifact == nil {
		t.Fatal("receipt/R4 fixture did not retain an actual artifact-bound candidate")
	}
	ctx, cancel := context.WithTimeout(f.reviewerCtx, 5*time.Second)
	defer cancel()
	held := holdWorkflowReceiptRead(t, f, request.CollaborationWorkflowRequest)
	began := make(chan uint32, 1)
	reader := *f.svc
	reader.TxStarter = stageProjectionBarrierStarter{TxStarter: f.pool, began: began}
	view, err := reader.StageCodeEvidence(ctx, f.issue.Issue.ID, candidate.CandidateID)
	var secondPID uint32
	select {
	case secondPID = <-began:
	default:
		t.Fatal("stage reader did not begin its actual PostgreSQL transaction")
	}
	held.release()
	first := <-held.done
	if secondPID == held.pid {
		t.Fatal("receipt/R4 fixture did not use distinct PostgreSQL connections")
	}
	if err != nil {
		t.Fatalf("same-actor R4 contended with a held immutable receipt reader: SQLSTATE=%s err=%v", stagePgCode(err), err)
	}
	if view.Candidate.CandidateID != prior.Candidate.CandidateID || !reflect.DeepEqual(view.Candidate.Baseline, prior.Candidate.Baseline) {
		t.Fatalf("concurrent R4 lost its exact currently readable artifact candidate: %+v", view.Candidate)
	}
	if first.err != nil || first.receipt.Status != original.Status || first.receipt.Code != original.Code || first.receipt.CollaborationRevision != original.CollaborationRevision ||
		!reflect.DeepEqual(first.receipt.StageConfirmation, original.StageConfirmation) {
		t.Fatalf("held receipt read changed the original actor's minimal result: %+v %v", first.receipt, first.err)
	}
}

func TestCollaborationWorkflowStageEvidenceThenReceiptRead(t *testing.T) {
	f := newStageReviewFixture(t)
	stageArtifactReadFixture(t, f)
	candidate, request, original := workflowReceiptFixture(t, f)
	prior := f.evidence(t, f.reviewerCtx, candidate)
	if prior.Candidate.Baseline == nil || prior.Candidate.Baseline.Artifact == nil {
		t.Fatal("R4/receipt fixture did not retain an actual artifact-bound candidate")
	}
	ctx, cancel := context.WithTimeout(f.reviewerCtx, 5*time.Second)
	defer cancel()
	held := holdStageArtifactR4(t, f, candidate)
	began := make(chan uint32, 1)
	reader := *f.svc
	reader.TxStarter = stageProjectionBarrierStarter{TxStarter: f.pool, began: began}
	receipt, err := reader.GetWorkflowOperation(ctx, request.IssueID, request.RequestID)
	var secondPID uint32
	select {
	case secondPID = <-began:
	default:
		t.Fatal("receipt reader did not begin its actual PostgreSQL transaction")
	}
	// The immutable receipt must finish before the held R4 is released.
	held.release()
	first := <-held.done
	if secondPID == held.pid {
		t.Fatal("R4/receipt fixture did not use distinct PostgreSQL connections")
	}
	if err != nil {
		t.Fatalf("same-actor receipt read blocked behind an authorized R4 reader: SQLSTATE=%s err=%v", stagePgCode(err), err)
	}
	if receipt.Status != original.Status || receipt.Code != original.Code || receipt.CollaborationRevision != original.CollaborationRevision ||
		!reflect.DeepEqual(receipt.StageConfirmation, original.StageConfirmation) {
		t.Fatalf("concurrent receipt read changed the original minimal result: %+v", receipt)
	}
	if first.err != nil || first.view.Candidate.CandidateID != prior.Candidate.CandidateID || !reflect.DeepEqual(first.view.Candidate.Baseline, prior.Candidate.Baseline) {
		t.Fatalf("held R4 lost its exact authorized candidate during receipt recovery: %+v %v", first.view.Candidate, first.err)
	}
}

func TestCollaborationWorkflowReceiptReadCurrentAuthority(t *testing.T) {
	t.Run("wrong_actor", func(t *testing.T) {
		f := newStageReviewFixture(t)
		_, request, original := workflowReceiptFixture(t, f)
		receipt, err := f.svc.GetWorkflowOperation(f.ctx, request.IssueID, request.RequestID)
		var refused *CollaborationError
		if !errors.As(err, &refused) || refused.Status != http.StatusNotFound || refused.Code != "not_found" || !reflect.DeepEqual(receipt, CollaborationWorkflowOperationReceipt{}) {
			t.Fatalf("another current actor read the original reviewer's receipt: %+v %v", receipt, err)
		}
		own, err := f.svc.GetWorkflowOperation(f.reviewerCtx, request.IssueID, request.RequestID)
		if err != nil || own.Code != original.Code || !reflect.DeepEqual(own.StageConfirmation, original.StageConfirmation) {
			t.Fatalf("wrong-actor refusal changed original-key recovery: %+v %v", own, err)
		}
	})
	t.Run("disabled_account", func(t *testing.T) {
		f := newStageReviewFixture(t)
		_, request, _ := workflowReceiptFixture(t, f)
		f.fx.Exec(t, `UPDATE "user" SET disabled_at=clock_timestamp() WHERE id=$1`, f.reviewer)
		receipt, err := f.svc.GetWorkflowOperation(f.reviewerCtx, request.IssueID, request.RequestID)
		var refused *CollaborationError
		if !errors.As(err, &refused) || refused.Status != http.StatusForbidden || refused.Code != "forbidden" || !reflect.DeepEqual(receipt, CollaborationWorkflowOperationReceipt{}) {
			t.Fatalf("disabled account recovered a retained receipt: %+v %v", receipt, err)
		}
	})
}

// Retain an actual human workflow receipt beside imported historical evidence.
// The reviewer remains a participant; an invite refusal is actor-scoped history.
func workflowReceiptFixture(t *testing.T, f *stageReviewFixture) (CollaborationStageCandidateRef, CollaborationParticipantParams, CollaborationWorkflowReceipt) {
	t.Helper()
	candidate := f.code(t, nil)
	request := CollaborationParticipantParams{CollaborationWorkflowRequest: f.req(t, f.reviewerCtx), TargetUserID: util.MustParseUUID(f.outsider)}
	receipt, err := f.svc.InviteParticipant(f.reviewerCtx, request)
	if !collaborationErrorCode(err, "forbidden") || receipt.Code != "forbidden" {
		t.Fatalf("human receipt fixture: %+v %v", receipt, err)
	}
	return candidate, request, receipt
}
