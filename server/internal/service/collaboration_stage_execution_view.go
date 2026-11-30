package service

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func (s *CollaborationService) stageExecutionReviewState(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, state *collaborationStageState, candidate db.CollaborationStageCandidate, content stageCodeContent, d db.CollaborationStageDecision, observed CollaborationStageObserved, refusal string, now time.Time) (string, *CollaborationStageRevocationView, error) {
	status, revocation, err := stageReviewState(ctx, tx, access, state, candidate, content, d, observed, refusal, now)
	if err != nil || status != "evidence_changed" || refusal != "" || d.Decision != "approved" || (d.Step != "release" && d.Step != "rollback") {
		return status, revocation, err
	}
	chain, err := stageExecutionApprovalChain(ctx, tx, s.StageExecutionSources, access, state, candidate, content, d, observed, now)
	if err == nil {
		// Match consumption's current authority for every original issuer,
		// including artifact-read rights that the current viewer cannot replace.
		_, code, issuerErr := lockStageFinalSigners(ctx, tx, access, state, chain)
		if issuerErr != nil {
			return "", nil, issuerErr
		}
		if code != "" {
			return "evidence_changed", revocation, nil
		}
		return "valid", revocation, nil
	}
	if stageExecutionCode(err) != "" {
		return "evidence_changed", revocation, nil
	}
	return "", nil, err
}
func (s *CollaborationService) stageExecutionEvidence(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, candidate db.CollaborationStageCandidate, out *CollaborationStageCodeEvidenceView, now time.Time) error {
	q := db.New(tx)
	if err := stageExecutionReady(ctx, q); err != nil {
		return err
	}

	intents, err := q.ListStageExecutionIntents(ctx, db.ListStageExecutionIntentsParams{IssueID: access.Issue.ID, CandidateID: candidate.CandidateID, Limit: 50})
	if err != nil {
		return err
	}
	for _, intent := range intents {
		inv, err := stageExecutionInvocation(intent)
		if err != nil {
			return err
		}
		receipt, err := stageExecutionReceiptFor(ctx, q, intent)
		if err != nil {
			return err
		}
		operation := CollaborationStageExecutionOperationView{IntentID: inv.IntentID, Kind: inv.Kind, ApprovalDecisionID: inv.ApprovalDecisionID, Environment: inv.Target.Environment, TargetDigest: inv.TargetDigest, ArtifactDigest: inv.ArtifactDigest, State: receipt.State, FactID: receipt.FactID, CreatedAt: intent.AdmittedAt.Time.UTC()}
		observation, err := q.GetStageExecutionTerminal(ctx, intent.IntentID)
		if errors.Is(err, pgx.ErrNoRows) {
			observation, err = q.GetStageExecutionLatestObservation(ctx, intent.IntentID)
		}
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		if err == nil && observation.ExternalOperationID.Valid {
			id := observation.ExternalOperationID.String
			operation.ExternalOperationID = &id
		}
		out.ExecutionOperations = append(out.ExecutionOperations, operation)
	}
	facts, err := q.ListStageExecutionFacts(ctx, db.ListStageExecutionFactsParams{IssueID: access.Issue.ID, CandidateID: candidate.CandidateID, Limit: 50})
	if err != nil {
		return err
	}
	for _, observation := range facts {
		intent, err := q.GetStageExecutionIntent(ctx, observation.IntentID)
		if err != nil {
			return err
		}
		inv, err := stageExecutionInvocation(intent)
		if err != nil {
			return err
		}
		var fact StageExecutionObservation
		if json.Unmarshal(observation.Observation, &fact) != nil || !observation.ExternalOperationID.Valid {
			return collaborationError(503, "stage_execution_unavailable")
		}
		out.ExecutionFacts = append(out.ExecutionFacts, CollaborationStageExecutionFactView{FactID: util.UUIDToString(observation.ObservationID), IntentID: inv.IntentID, TargetDigest: inv.TargetDigest, Kind: inv.Kind, SourceKind: "integration", Environment: inv.Target.Environment, OperationID: observation.ExternalOperationID.String, Result: observation.Result, ArtifactDigest: inv.ArtifactDigest, PreviousArtifactDigest: fact.BeforeArtifactDigest, ApprovalDecisionID: inv.ApprovalDecisionID, ObservedAt: fact.ObservedAt.UTC()})
	}

	metrics, err := q.ListStageRollbackObservations(ctx, db.ListStageRollbackObservationsParams{IssueID: access.Issue.ID, CandidateID: candidate.CandidateID, Limit: 50})
	if err != nil {
		return err
	}
	for _, row := range metrics {
		metric, err := decodeStageMetric(row)
		if err != nil {
			return err
		}
		deployment, _, err := stageExecutionDeploymentFor(ctx, q, row.DeploymentID, access.Issue.ID, candidate.CandidateID)
		if err != nil {
			return err
		}
		state, err := stageMetricState(ctx, tx, s.StageExecutionSources, row, deployment.Invocation.Target, now)
		if err != nil {
			return err
		}
		out.RollbackObservations = append(out.RollbackObservations, CollaborationStageRollbackObservationView{ObservationID: util.UUIDToString(row.ObservationID), Version: stageVersion(row.Version), ObservationDigest: row.ObservationDigest, DeploymentID: metric.DeploymentID, Environment: deployment.Invocation.Target.Environment, TargetDigest: metric.TargetDigest, ArtifactDigest: metric.ArtifactDigest, Condition: metric.Condition, State: state, WindowStart: metric.WindowStart.UTC(), WindowEnd: metric.WindowEnd.UTC(), ObservedAt: metric.ObservedAt.UTC(), ValidUntil: metric.ValidUntil.UTC(), Summary: metric.Summary})
	}
	return nil
}
