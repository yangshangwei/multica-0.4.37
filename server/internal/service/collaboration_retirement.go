package service

import (
	"context"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

const collaborationAIRemoved = "collaboration_ai_removed"

// Retired writes keep the original object boundary. No configuration or
// historical authorization can grant new collaboration execution.
func (s *CollaborationService) retiredCollaborationWrite(ctx context.Context, issueID pgtype.UUID) error {
	principal, ok := collaboration.PrincipalFromContext(ctx)
	if !ok || !principal.Human() {
		return collaborationError(http.StatusForbidden, "forbidden")
	}
	if _, err := s.ResolveIssueAccess(ctx, s.Queries, issueID); err != nil {
		return err
	}
	return collaborationError(http.StatusGone, collaborationAIRemoved)
}

// A retired machine capability may acknowledge only its own immutable receipt.
// It cannot read current task content or mint a fresh business operation.
func (s *CollaborationService) retainedRuntimeReceipt(ctx context.Context, q *db.Queries, runID pgtype.UUID, token string) (*collaborationRuntimeState, error) {
	if !strings.HasPrefix(token, CollaborationBusinessTokenPrefix) || len(token) != 68 {
		return nil, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	capability, err := q.GetCollaborationBusinessCapabilityByHash(ctx, db.GetCollaborationBusinessCapabilityByHashParams{RunID: runID, TokenHash: collaborationCapabilityHash(token)})
	if err != nil {
		return nil, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	run, err := q.GetCollaborationRuntimeRun(ctx, runID)
	if err != nil {
		return nil, err
	}
	session, err := q.GetCollaborationSessionByID(ctx, run.SessionID)
	if err != nil {
		return nil, err
	}
	issue, err := q.GetIssue(ctx, session.IssueID)
	if err != nil {
		return nil, err
	}
	// The original attempt owns the receipt even after later attempts/retirement.
	run.AuthorizedAttemptSeq = capability.AttemptSeq
	return &collaborationRuntimeState{collaborationQueueTx: &collaborationQueueTx{q: q, session: session, access: CollaborationIssueAccess{Issue: issue}}, run: run}, nil
}
