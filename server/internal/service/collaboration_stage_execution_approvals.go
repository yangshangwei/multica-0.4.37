package service

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func stageExecutionPayload(d db.CollaborationStageDecision) (stageReviewPayload, error) {
	var p stageReviewPayload
	if json.Unmarshal(d.Payload, &p) != nil || !stageDistinctIDs(p.DependsOn) {
		return p, collaborationError(409, "stage_dependency_invalid")
	}
	return p, nil
}

// This validates retained human issuers explicitly. It never installs an
// approver as the integration consumer or manufactures a request context.
func stageExecutionApprovalChain(ctx context.Context, tx pgx.Tx, sources StageExecutionSources, access CollaborationIssueAccess, state *collaborationStageState, candidate db.CollaborationStageCandidate, content stageCodeContent, d db.CollaborationStageDecision, observed CollaborationStageObserved, now time.Time) ([]db.CollaborationStageDecision, error) {
	q := db.New(tx)
	if d.CandidateID != candidate.CandidateID || d.CandidateVersion.Int64 != candidate.Version || d.ContentDigest.String != candidate.ContentDigest || d.Decision != "approved" || d.LifecycleEpoch != access.LifecycleEpoch {
		return nil, collaborationError(409, "stage_evidence_changed")
	}
	if !d.ExpiresAt.Valid || !now.Before(d.ExpiresAt.Time) {
		return nil, collaborationError(409, "stage_decision_expired")
	}
	if d.RoleRevision != state.task.RoleRevision {
		return nil, collaborationError(409, "stage_roles_changed")
	}
	if d.PolicyRevision != state.policy.Revision || !state.policy.Enabled {
		return nil, collaborationError(409, "stage_policy_changed")
	}
	_, err := q.GetCollaborationStageRevocation(ctx, db.GetCollaborationStageRevocationParams{IssueID: d.IssueID, DecisionID: d.DecisionID})
	if err == nil {
		return nil, collaborationError(409, "stage_decision_revoked")
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	head, err := q.GetCollaborationStageReviewHead(ctx, db.GetCollaborationStageReviewHeadParams{IssueID: d.IssueID, CandidateID: d.CandidateID, Step: d.Step})
	if err != nil {
		return nil, err
	}
	if head.DecisionID != d.DecisionID {
		return nil, collaborationError(409, "stage_evidence_changed")
	}
	valid, signer, err := stageSignerCurrent(ctx, q, state.role, d, now)
	if err != nil {
		return nil, err
	}
	if !valid {
		return nil, collaborationError(409, "stage_signer_changed")
	}
	payload, err := stageExecutionPayload(d)
	if err != nil {
		return nil, err
	}
	var chain []db.CollaborationStageDecision
	if d.Step == "code_review" {
		if len(payload.DependsOn) != 0 || payload.Evidence.CIDigest == nil || observed.CI.CIDigest == nil || *payload.Evidence.CIDigest != *observed.CI.CIDigest || stageCIRefusal(observed.CI) != "" {
			return nil, collaborationError(409, "stage_evidence_changed")
		}
	} else {
		if len(payload.DependsOn) != 1 {
			return nil, collaborationError(409, "stage_dependency_invalid")
		}
		previous, err := q.GetCollaborationStageDecision(ctx, db.GetCollaborationStageDecisionParams{IssueID: access.Issue.ID, DecisionID: util.MustParseUUID(payload.DependsOn[0])})
		if err != nil {
			return nil, err
		}
		expected := map[string]string{"qa": "code_review", "release": "qa", "rollback": "release"}[d.Step]
		if expected == "" || previous.Step != expected {
			return nil, collaborationError(409, "stage_dependency_invalid")
		}
		chain, err = stageExecutionApprovalChain(ctx, tx, sources, access, state, candidate, content, previous, observed, now)
		if err != nil {
			return nil, err
		}
	}
	switch d.Step {
	case "qa":
		if payload.Evidence.TestReportID == nil {
			return nil, collaborationError(409, "stage_test_report_unusable")
		}
		projectIssuerAccess := completionCollaborationAccess
		if _, readProjection := tx.(collaborationStageEvidenceReadTx); readProjection {
			projectIssuerAccess = readCompletionCollaborationAccess
		}
		issuerAccess, err := projectIssuerAccess(ctx, tx, access.Issue, d.ActorUserID)
		if err != nil {
			return nil, err
		}
		sourceAccess := access
		sourceAccess.SourceMember = issuerAccess.SourceMember
		credential := signer.credential(util.UUIDToString(d.ActorUserID))
		var code string
		if _, readProjection := tx.(collaborationStageEvidenceReadTx); readProjection {
			_, code, err = stageQAReportReadAs(ctx, tx, sourceAccess, candidate, *payload.Evidence.TestReportID, credential)
		} else {
			_, code, err = stageQAReportAs(ctx, tx, sourceAccess, candidate, *payload.Evidence.TestReportID, true, credential)
		}
		if err != nil {
			return nil, err
		}
		if code != "" {
			return nil, collaborationError(409, code)
		}
	case "release", "rollback":
		binding := payload.Execution
		if binding == nil || !stageDigest(binding.TargetDigest) || !stageDigest(binding.ArtifactDigest) {
			return nil, collaborationError(409, "stage_execution_unavailable")
		}
		digest, err := StageExecutionTargetDigest(binding.Target)
		if err != nil || digest != binding.TargetDigest {
			return nil, collaborationError(409, "stage_execution_target_changed")
		}
		currentTarget, err := stageResolveExecutionTarget(ctx, tx, sources, access.Issue.WorkspaceID, binding.TargetDigest)
		if err != nil {
			return nil, err
		}
		if _, e := q.GetStageExecutionIntentByApproval(ctx, db.GetStageExecutionIntentByApprovalParams{IssueID: d.IssueID, ApprovalDecisionID: d.DecisionID}); errors.Is(e, pgx.ErrNoRows) {
			if !stageTargetStateEqual(currentTarget, binding.Target) {
				return nil, collaborationError(409, "stage_execution_target_changed")
			}
		} else if e != nil {
			return nil, e
		}
		if d.Step == "release" {
			if payload.Evidence.Build == nil || payload.Evidence.Build.TargetDigest != binding.TargetDigest || payload.Evidence.Build.ArtifactDigest != binding.ArtifactDigest || payload.Evidence.Build.Environment != binding.Target.Environment || content.Baseline.Artifact == nil || content.Baseline.Artifact.ArtifactDigest != binding.ArtifactDigest {
				return nil, collaborationError(409, "stage_evidence_changed")
			}
			qa, _ := stageExecutionPayload(chain[len(chain)-1])
			if qa.Evidence.TestReportID == nil {
				return nil, collaborationError(409, "stage_test_report_unusable")
			}
			event, err := q.GetCollaborationStageTestReportEvent(ctx, db.GetCollaborationStageTestReportEventParams{IssueID: access.Issue.ID, ID: util.MustParseUUID(*qa.Evidence.TestReportID)})
			if err != nil {
				return nil, err
			}
			report, err := decodeStoredTestReport(event)
			if err != nil {
				return nil, err
			}
			if report.Report.Subject.ArtifactDigest == nil || *report.Report.Subject.ArtifactDigest != binding.ArtifactDigest {
				return nil, collaborationError(409, "stage_evidence_changed")
			}
		} else {
			if binding.DeploymentID == nil || binding.Metric == nil || payload.Evidence.DeploymentID == nil || *payload.Evidence.DeploymentID != *binding.DeploymentID || payload.Evidence.RollbackTargetDigest == nil || *payload.Evidence.RollbackTargetDigest != binding.ArtifactDigest || !reflect.DeepEqual(payload.Evidence.RollbackObservation, binding.Metric) {
				return nil, collaborationError(409, "stage_dependency_invalid")
			}
			deployment, intent, err := stageExecutionDeploymentFor(ctx, q, util.MustParseUUID(*binding.DeploymentID), access.Issue.ID, candidate.CandidateID)
			if err != nil {
				return nil, err
			}
			if intent.ApprovalDecisionID != chain[len(chain)-1].DecisionID || deployment.Observation.BeforeArtifactDigest == nil || *deployment.Observation.BeforeArtifactDigest != binding.ArtifactDigest {
				return nil, collaborationError(409, "stage_evidence_changed")
			}
			if _, err = stageCurrentRollbackMetric(ctx, tx, sources, access.Issue.ID, candidate.CandidateID, deployment, *binding.Metric, now); err != nil {
				return nil, err
			}
		}
	}
	return append(chain, d), nil
}

func stageEarlier(a, b time.Time) time.Time {
	if b.Before(a) {
		return b
	}
	return a
}

// Optional return references need current read authority and exact association,
// not current passing evidence or a still-configured execution adapter.
