package service

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func stageMetricDigest(metric StageRollbackMetric) (string, error) {
	metric.NativeID = ""
	return stageExecutionDigest("collaboration-stage-rollback-metric-v1", metric)
}
func decodeStageMetric(row db.CollaborationStageRollbackObservation) (StageRollbackMetric, error) {
	var metric StageRollbackMetric
	if json.Unmarshal(row.Metric, &metric) != nil || metric.DeploymentID != util.UUIDToString(row.DeploymentID) || metric.NativeVersion != stageVersion(row.NativeVersion) || stageMetricStream(metric) != row.StreamKey {
		return metric, collaborationError(503, "stage_rollback_observation_unavailable")
	}
	digest, err := stageMetricDigest(metric)
	if err != nil || digest != row.ObservationDigest {
		return metric, collaborationError(503, "stage_rollback_observation_unavailable")
	}
	return metric, nil
}

// Rollback observations belonged to the retired stage approval workflow.
func (s *CollaborationService) RecordStageRollbackObservation(ctx context.Context, deploymentID pgtype.UUID, proof StageExecutionProof) (StageRollbackMetricReceipt, error) {
	return StageRollbackMetricReceipt{}, collaborationError(410, collaborationAIRemoved)
}

func stageMetricState(ctx context.Context, tx pgx.Tx, sources StageExecutionSources, row db.CollaborationStageRollbackObservation, target StageExecutionTarget, now time.Time) (string, error) {
	q := db.New(tx)
	metric, err := decodeStageMetric(row)
	if err != nil {
		return "", err
	}
	head, err := q.StageRollbackNativeHead(ctx, row.StreamKey)
	if err != nil {
		return "", err
	}
	if head != row.NativeVersion {
		return "superseded", nil
	}
	ambiguous, err := q.StageRollbackNativeAmbiguous(ctx, db.StageRollbackNativeAmbiguousParams{StreamKey: row.StreamKey, NativeVersion: head})
	if err != nil {
		return "", err
	}
	if ambiguous {
		return "ambiguous", nil
	}
	if !now.Before(metric.ValidUntil) {
		return "expired", nil
	}
	if sources == nil {
		return "unavailable", nil
	}
	if err = sources.CheckMetricCurrent(ctx, tx, target, metric); err != nil {
		if stageExecutionCode(err) != "" {
			return "unavailable", nil
		}
		return "", err
	}
	return "current", nil
}
func stageCurrentRollbackMetric(ctx context.Context, tx pgx.Tx, sources StageExecutionSources, issue, candidate pgtype.UUID, deployment StageExecutionDeployment, ref CollaborationStageRollbackRef, now time.Time) (StageRollbackMetric, error) {
	q := db.New(tx)
	row, err := q.GetStageRollbackObservation(ctx, util.MustParseUUID(ref.ObservationID))
	if errors.Is(err, pgx.ErrNoRows) || err == nil && (row.IssueID != issue || row.CandidateID != candidate || row.DeploymentID != util.MustParseUUID(deployment.FactID) || row.ObservationDigest != ref.ObservationDigest) {
		return StageRollbackMetric{}, collaborationError(409, "stage_rollback_observation_changed")
	}
	if err != nil {
		return StageRollbackMetric{}, err
	}
	locked, err := q.TryLockCollaborationAuthorityNamespace(ctx, "collaboration-stage-metric:"+row.StreamKey)
	if err != nil {
		return StageRollbackMetric{}, err
	}
	if !locked {
		return StageRollbackMetric{}, collaborationError(409, "stage_rollback_observation_unavailable")
	}
	metric, err := decodeStageMetric(row)
	if err != nil {
		return metric, err
	}
	state, err := stageMetricState(ctx, tx, sources, row, deployment.Invocation.Target, now)
	if err != nil {
		return metric, err
	}
	if state != "current" || metric.Condition != "anomaly" || metric.TargetDigest != deployment.Invocation.TargetDigest || metric.ArtifactDigest != deployment.Invocation.ArtifactDigest {
		return metric, collaborationError(409, "stage_rollback_observation_unavailable")
	}
	return metric, nil
}
