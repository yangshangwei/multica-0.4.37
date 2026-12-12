package service

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/inboxstate"
)

func (s *CollaborationService) lockCollaborationInboxIssue(ctx context.Context, tx pgx.Tx, issueID pgtype.UUID) (inboxstate.State, error) {
	q := s.Queries.WithTx(tx)
	viewer, err := collaborationNotificationViewer(ctx, q)
	if err != nil {
		return inboxstate.State{}, err
	}
	users, err := q.LockCollaborationUsers(ctx, []pgtype.UUID{viewer})
	if err != nil {
		return inboxstate.State{}, err
	}
	if len(users) != 1 {
		return inboxstate.State{}, collaborationError(http.StatusNotFound, "not_found")
	}
	if err = authorizeWorkflowAccount(ctx, q, viewer, users[0]); err != nil {
		return inboxstate.State{}, err
	}

	var workspaceID pgtype.UUID
	if err = tx.QueryRow(ctx, `SELECT workspace_id FROM issue WHERE id=$1`, issueID).Scan(&workspaceID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return inboxstate.State{}, collaborationError(http.StatusNotFound, "not_found")
		}
		return inboxstate.State{}, err
	}
	group := inboxstate.Group{WorkspaceID: workspaceID, RecipientType: "member", RecipientID: viewer, Kind: "issue", ID: issueID}
	state, err := inboxstate.LockReminder(ctx, tx, group)
	if errors.Is(err, pgx.ErrNoRows) {
		return inboxstate.State{}, collaborationError(http.StatusNotFound, "not_found")
	}
	if err != nil {
		return inboxstate.State{}, err
	}
	if _, err = s.ResolveIssueAccess(ctx, q, issueID); err != nil {
		return inboxstate.State{}, err
	}
	var owned bool
	if err = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM collaboration_notification WHERE issue_id=$1 AND recipient_user_id=$2 AND kind<>'removed')`, issueID, viewer).Scan(&owned); err != nil {
		return inboxstate.State{}, err
	}
	if !owned {
		return inboxstate.State{}, collaborationError(http.StatusNotFound, "not_found")
	}
	return state, nil
}

func (s *CollaborationService) SetIssueInboxPin(ctx context.Context, issueID pgtype.UUID, pinned bool, expectedRevision int64) (inboxstate.State, error) {
	if !issueID.Valid || expectedRevision < 0 {
		return inboxstate.State{}, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return inboxstate.State{}, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	state, err := s.lockCollaborationInboxIssue(ctx, tx, issueID)
	if err != nil {
		return inboxstate.State{}, err
	}
	if err = inboxstate.SetPin(ctx, tx, &state, pinned, expectedRevision); err != nil {
		if errors.Is(err, inboxstate.ErrPinConflict) {
			return inboxstate.State{}, collaborationError(http.StatusConflict, "pin_changed")
		}
		return inboxstate.State{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return inboxstate.State{}, err
	}
	return state, nil
}

func (s *CollaborationService) SnoozeIssueInbox(ctx context.Context, issueID pgtype.UUID, until time.Time, expectedRevision int64, note string) (inboxstate.State, error) {
	if !issueID.Valid || expectedRevision < 0 {
		return inboxstate.State{}, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return inboxstate.State{}, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	state, err := s.lockCollaborationInboxIssue(ctx, tx, issueID)
	if err != nil {
		return inboxstate.State{}, err
	}
	if err = inboxstate.Snooze(ctx, tx, &state, until, expectedRevision); err != nil {
		switch {
		case errors.Is(err, inboxstate.ErrConflict):
			return inboxstate.State{}, collaborationError(http.StatusConflict, "snooze_changed")
		case errors.Is(err, inboxstate.ErrInvalidTime):
			return inboxstate.State{}, collaborationError(http.StatusBadRequest, "invalid_snooze_time")
		default:
			return inboxstate.State{}, err
		}
	}
	state.Note = note
	if err = inboxstate.Save(ctx, tx, state); err != nil {
		return inboxstate.State{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return inboxstate.State{}, err
	}
	return state, nil
}

func (s *CollaborationService) UnsnoozeIssueInbox(ctx context.Context, issueID pgtype.UUID, expectedRevision int64) (inboxstate.State, error) {
	if !issueID.Valid || expectedRevision < 0 {
		return inboxstate.State{}, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return inboxstate.State{}, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	state, err := s.lockCollaborationInboxIssue(ctx, tx, issueID)
	if err != nil {
		return inboxstate.State{}, err
	}
	if err = inboxstate.Unsnooze(ctx, tx, &state, expectedRevision); err != nil {
		if errors.Is(err, inboxstate.ErrConflict) {
			return inboxstate.State{}, collaborationError(http.StatusConflict, "snooze_changed")
		}
		return inboxstate.State{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return inboxstate.State{}, err
	}
	return state, nil
}

func (s *CollaborationService) UndoIssueInboxSnooze(ctx context.Context, issueID, undoToken pgtype.UUID) (inboxstate.State, error) {
	if !issueID.Valid || !undoToken.Valid {
		return inboxstate.State{}, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return inboxstate.State{}, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	state, err := s.lockCollaborationInboxIssue(ctx, tx, issueID)
	if err != nil {
		return inboxstate.State{}, err
	}
	if err = inboxstate.Undo(ctx, tx, &state, undoToken); err != nil {
		if errors.Is(err, inboxstate.ErrConflict) {
			return inboxstate.State{}, collaborationError(http.StatusConflict, "snooze_changed")
		}
		return inboxstate.State{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return inboxstate.State{}, err
	}
	return state, nil
}
