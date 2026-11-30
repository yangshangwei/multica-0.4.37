package service

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func (t *collaborationWorkflowTx) codeCandidate(ctx context.Context, ref CollaborationStageCandidateRef) (db.CollaborationStageCandidate, stageCodeContent, *CollaborationWorkflowReceipt, error) {
	c, err := t.q.GetCollaborationStageCodeHead(ctx, t.access.Issue.ID)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && !ref.matches(c) {
		r := t.result("stage_candidate_changed", 409)
		return c, stageCodeContent{}, &r, nil
	}
	if err != nil {
		return c, stageCodeContent{}, nil, err
	}
	content, err := decodeStageCode(c)
	return c, content, nil, err
}

func stageArtifactUnavailable(err error) bool {
	var artifact ArtifactError
	return errors.Is(err, pgx.ErrNoRows) || errors.As(err, &artifact)
}

func stageTarget(stage string) bool {
	return stage == "development" || stage == "code_review" || stage == "qa" || stage == "release" || stage == "verification"
}

func (s *CollaborationService) CreateStageCodeCandidate(ctx context.Context, p CollaborationStageCodeParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

type stageReviewPayload struct {
	Evidence  CollaborationStageReviewEvidence `json:"evidence"`
	DependsOn []string                         `json:"depends_on"`
	Execution *stageExecutionBinding           `json:"execution,omitempty"`
}

func stageDistinctIDs(ids []string) bool {
	if len(ids) > 32 {
		return false
	}
	seen := map[string]bool{}
	for _, id := range ids {
		if !stageUUID(id) || seen[id] {
			return false
		}
		seen[id] = true
	}
	return true
}

func (s *CollaborationService) DecideStage(ctx context.Context, p CollaborationStageReviewParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func (s *CollaborationService) RevokeStageDecision(ctx context.Context, p CollaborationStageRevocationParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

// Legacy stage advances cannot resume the retired collaboration workflow.
func (s *CollaborationService) AdvanceStage(ctx context.Context, p CollaborationStageAdvanceParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func stageDecisionRefusal(state string) string {
	switch state {
	case "expired":
		return "stage_decision_expired"
	case "revoked":
		return "stage_decision_revoked"
	case "signer_changed":
		return "stage_signer_changed"
	case "roles_changed":
		return "stage_roles_changed"
	case "policy_changed":
		return "stage_policy_changed"
	default:
		return "stage_evidence_changed"
	}
}
