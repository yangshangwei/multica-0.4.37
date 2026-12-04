package service

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Bind ordinary replies to an exact readable question without consuming its
// workflow request or changing who handles the task. The content transaction
// already holds the issue lock, so the request cannot change during validation.
func collaborationCommentInformationRequest(ctx context.Context, q *db.Queries, access CollaborationIssueAccess, parentID pgtype.UUID, explicit *pgtype.UUID) (pgtype.UUID, error) {
	var requestID pgtype.UUID
	if explicit != nil {
		requestID = *explicit
	}
	if parentID.Valid {
		parent, err := q.GetCollaborationComment(ctx, db.GetCollaborationCommentParams{
			IssueID: access.Issue.ID, WorkspaceID: access.Issue.WorkspaceID, CommentID: parentID,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return pgtype.UUID{}, collaborationError(http.StatusNotFound, "parent_comment_not_found")
		}
		if err != nil {
			return pgtype.UUID{}, err
		}
		if explicit != nil && requestID != parent.InformationRequestID {
			return pgtype.UUID{}, collaborationError(http.StatusBadRequest, "information_request_mismatch")
		}
		requestID = parent.InformationRequestID
	}
	if !requestID.Valid {
		return requestID, nil
	}
	request, err := q.GetCollaborationInformationRequest(ctx, db.GetCollaborationInformationRequestParams{
		IssueID: access.Issue.ID, RequestID: requestID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return pgtype.UUID{}, collaborationError(http.StatusNotFound, "information_request_not_found")
	}
	if err != nil {
		return pgtype.UUID{}, err
	}
	item, err := informationHistoryItem(ctx, q, request)
	if err != nil {
		return pgtype.UUID{}, err
	}
	if item.Provenance.State == "unavailable" {
		return pgtype.UUID{}, collaborationError(http.StatusConflict, "information_context_unavailable")
	}
	return requestID, nil
}
