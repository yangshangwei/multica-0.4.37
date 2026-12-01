package service

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func stageExecutionRequestValid(p StageExecutionRequest) bool {
	return p.WorkspaceID.Valid && p.WorkspaceID.Bytes != [16]byte{} && p.IssueID.Valid && p.IssueID.Bytes != [16]byte{} && p.ApprovalDecisionID.Valid && p.ApprovalDecisionID.Bytes != [16]byte{} && stageUUID(p.RequestID) && p.Candidate.valid() && stageDigest(p.TargetDigest)
}
func stageExecutionInvocation(row db.CollaborationStageExecutionIntent) (StageExecutionInvocation, error) {
	var inv StageExecutionInvocation
	if json.Unmarshal(row.Invocation, &inv) != nil || inv.IntentID != util.UUIDToString(row.IntentID) || inv.IssueID != util.UUIDToString(row.IssueID) || inv.ApprovalDecisionID != util.UUIDToString(row.ApprovalDecisionID) || inv.Kind != row.Kind || inv.TargetDigest != row.TargetDigest || inv.ArtifactDigest != row.ArtifactDigest || inv.Target.WorkspaceID != util.UUIDToString(row.WorkspaceID) || inv.ExternalRequestKey != util.UUIDToString(row.IntentID) || !inv.DispatchExpiresAt.Equal(row.DispatchExpiresAt.Time) {
		return inv, collaborationError(503, "stage_execution_unavailable")
	}
	digest, err := StageExecutionTargetDigest(inv.Target)
	if err != nil || digest != row.TargetDigest || stageExecutionPhysicalKey(inv.Target) != row.PhysicalTargetKey {
		return inv, collaborationError(503, "stage_execution_unavailable")
	}
	return inv, nil
}
func stageExecutionReceiptFor(ctx context.Context, q *db.Queries, row db.CollaborationStageExecutionIntent) (StageExecutionReceipt, error) {
	out := StageExecutionReceipt{Version: 1, IssueID: util.UUIDToString(row.IssueID), RequestID: util.UUIDToString(row.RequestID), IntentID: util.UUIDToString(row.IntentID), ApprovalDecisionID: util.UUIDToString(row.ApprovalDecisionID), Kind: row.Kind, State: "pending"}
	observation, err := q.GetStageExecutionTerminal(ctx, row.IntentID)
	if errors.Is(err, pgx.ErrNoRows) {
		observation, err = q.GetStageExecutionLatestObservation(ctx, row.IntentID)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.State = observation.Result
	id := util.UUIDToString(observation.ObservationID)
	out.ObservationID = &id
	if observation.Result == "succeeded" || observation.Result == "failed" {
		out.FactID = &id
	}
	return out, nil
}
func stageCheckConsumer(ctx context.Context, tx pgx.Tx, sources StageExecutionSources, p StageExecutionRequest, target StageExecutionTarget, proof StageExecutionProof) (StageExecutionConsumer, error) {
	if sources == nil {
		return StageExecutionConsumer{}, collaborationError(409, "stage_execution_unavailable")
	}
	consumer, err := sources.AuthorizeExecution(ctx, tx, p, target, proof)
	if err != nil {
		return consumer, err
	}
	now, err := db.New(tx).ArtifactExecutionDatabaseTime(ctx)
	if err != nil {
		return consumer, err
	}
	if !stageBoundedText(consumer.Subject, 256) || consumer.ValidUntil.IsZero() || !now.Time.Before(consumer.ValidUntil) {
		return consumer, collaborationError(403, "forbidden")
	}
	return consumer, nil
}
func (s *CollaborationService) stageExecutionHistory(ctx context.Context, tx pgx.Tx, p StageExecutionRequest, proof StageExecutionProof) (StageExecutionReceipt, bool, error) {
	q := db.New(tx)
	row, err := q.GetStageExecutionIntentByApproval(ctx, db.GetStageExecutionIntentByApprovalParams{IssueID: p.IssueID, ApprovalDecisionID: p.ApprovalDecisionID})
	if errors.Is(err, pgx.ErrNoRows) {
		return StageExecutionReceipt{}, false, nil
	}
	if err != nil {
		return StageExecutionReceipt{}, false, err
	}
	inv, err := stageExecutionInvocation(row)
	if err != nil {
		return StageExecutionReceipt{}, true, err
	}
	consumer, err := stageCheckConsumer(ctx, tx, s.StageExecutionSources, p, inv.Target, proof)
	if err != nil {
		return StageExecutionReceipt{}, true, err
	}
	digest, err := stageExecutionRequestDigest(p)
	if err != nil {
		return StageExecutionReceipt{}, true, err
	}
	if row.WorkspaceID != p.WorkspaceID || row.RequestDigest != digest || row.ConsumerSubject != consumer.Subject {
		return StageExecutionReceipt{}, true, collaborationError(409, "stage_execution_conflict")
	}
	receipt, err := stageExecutionReceiptFor(ctx, q, row)
	return receipt, true, err
}

func (s *CollaborationService) StageExecutionReceipt(ctx context.Context, p StageExecutionRequest, proof StageExecutionProof) (StageExecutionReceipt, error) {
	if !stageExecutionRequestValid(p) {
		return StageExecutionReceipt{}, collaborationError(400, "invalid_stage_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return StageExecutionReceipt{}, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	if err = stageExecutionReady(ctx, db.New(tx)); err != nil {
		return StageExecutionReceipt{}, err
	}
	receipt, found, err := s.stageExecutionHistory(ctx, tx, p, proof)
	if err != nil {
		return StageExecutionReceipt{}, err
	}
	if !found {
		return StageExecutionReceipt{}, collaborationError(404, "not_found")
	}
	return receipt, tx.Commit(ctx)
}

// Retired consumers cannot create an execution intent or dispatch work.
func (s *CollaborationService) PrepareStageExecution(ctx context.Context, p StageExecutionRequest, proof StageExecutionProof) (StageExecutionReceipt, error) {
	return StageExecutionReceipt{}, collaborationError(410, collaborationAIRemoved)
}

func stageExecutionDeploymentFor(ctx context.Context, q *db.Queries, factID, issue, candidate pgtype.UUID) (StageExecutionDeployment, db.CollaborationStageExecutionIntent, error) {
	var out StageExecutionDeployment
	fact, err := q.GetStageExecutionFact(ctx, factID)
	if err != nil {
		return out, db.CollaborationStageExecutionIntent{}, err
	}
	intent, err := q.GetStageExecutionIntent(ctx, fact.IntentID)
	if err != nil {
		return out, intent, err
	}
	if fact.Result != "succeeded" || intent.Kind != "deployment" || intent.IssueID != issue || intent.CandidateID != candidate {
		return out, intent, collaborationError(409, "stage_execution_fact_missing")
	}
	inv, err := stageExecutionInvocation(intent)
	if err != nil {
		return out, intent, err
	}
	var observation StageExecutionObservation
	if json.Unmarshal(fact.Observation, &observation) != nil || observation.Result != "succeeded" || observation.AfterArtifactDigest == nil || *observation.AfterArtifactDigest != intent.ArtifactDigest {
		return out, intent, collaborationError(503, "stage_execution_unavailable")
	}
	return StageExecutionDeployment{FactID: util.UUIDToString(factID), Invocation: inv, Observation: observation}, intent, nil
}
