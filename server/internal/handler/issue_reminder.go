package handler

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/pkg/dbid"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type IssueReminderResponse struct {
	ID          string  `json:"id"`
	WorkspaceID string  `json:"workspace_id"`
	UserID      string  `json:"user_id"`
	IssueID     string  `json:"issue_id"`
	RemindAt    string  `json:"remind_at"`
	Note        string  `json:"note"`
	RemindedAt  *string `json:"reminded_at"`
	CreatedAt   string  `json:"created_at"`
	UpdatedAt   string  `json:"updated_at"`
}

func issueReminderToResponse(r db.IssueReminder) IssueReminderResponse {
	return IssueReminderResponse{
		ID:          uuidToString(r.ID),
		WorkspaceID: uuidToString(r.WorkspaceID),
		UserID:      uuidToString(r.UserID),
		IssueID:     uuidToString(r.IssueID),
		RemindAt:    r.RemindAt.Time.UTC().Format(time.RFC3339Nano),
		Note:        r.Note,
		RemindedAt:  inboxTimePtr(r.RemindedAt),
		CreatedAt:   r.CreatedAt.Time.UTC().Format(time.RFC3339Nano),
		UpdatedAt:   r.UpdatedAt.Time.UTC().Format(time.RFC3339Nano),
	}
}

func (h *Handler) publishIssueReminderUpdated(workspaceID, userID, issueID string, reminder *IssueReminderResponse) {
	h.publish(protocol.EventIssueReminderUpdated, workspaceID, "member", userID, map[string]any{
		"user_id":  userID,
		"issue_id": issueID,
		"reminder": reminder,
	})
}

func (h *Handler) ListMyIssueReminders(w http.ResponseWriter, r *http.Request) {
	userID, ok := requireUserID(w, r)
	if !ok {
		return
	}
	wsID, ok := parseUUIDOrBadRequest(w, ctxWorkspaceID(r.Context()), "workspace id")
	if !ok {
		return
	}
	rows, err := h.Queries.ListIssueRemindersByUser(r.Context(), db.ListIssueRemindersByUserParams{
		WorkspaceID: wsID,
		UserID:      parseUUID(userID),
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to list issue reminders")
		return
	}
	resp := make([]IssueReminderResponse, len(rows))
	for i, row := range rows {
		resp[i] = issueReminderToResponse(row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"reminders": resp})
}

func (h *Handler) SetIssueReminder(w http.ResponseWriter, r *http.Request) {
	userID, ok := requireUserID(w, r)
	if !ok {
		return
	}
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	var req struct {
		RemindAt string `json:"remind_at"`
		Note     string `json:"note"`
	}
	decoder := json.NewDecoder(io.LimitReader(r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	var trailing any
	if decoder.Decode(&req) != nil || decoder.Decode(&trailing) != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid issue reminder request")
		return
	}
	remindAt, err := time.Parse(time.RFC3339Nano, req.RemindAt)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid remind_at")
		return
	}
	if !remindAt.After(time.Now()) {
		writeError(w, http.StatusBadRequest, "remind_at must be in the future")
		return
	}
	note := strings.TrimSpace(req.Note)
	if utf8.RuneCountInString(note) > 200 {
		writeError(w, http.StatusBadRequest, "note must be at most 200 characters")
		return
	}

	row, err := h.Queries.UpsertIssueReminder(r.Context(), db.UpsertIssueReminderParams{
		WorkspaceID: issue.WorkspaceID,
		UserID:      parseUUID(userID),
		IssueID:     issue.ID,
		RemindAt:    pgtype.Timestamptz{Time: remindAt.UTC(), Valid: true},
		Note:        note,
	})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save issue reminder")
		return
	}
	resp := issueReminderToResponse(row)
	h.publishIssueReminderUpdated(uuidToString(issue.WorkspaceID), userID, uuidToString(issue.ID), &resp)
	writeJSON(w, http.StatusOK, resp)
}

func (h *Handler) ClearIssueReminder(w http.ResponseWriter, r *http.Request) {
	userID, ok := requireUserID(w, r)
	if !ok {
		return
	}
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	if _, err := h.Queries.DeleteIssueReminder(r.Context(), db.DeleteIssueReminderParams{
		WorkspaceID: issue.WorkspaceID,
		UserID:      parseUUID(userID),
		IssueID:     issue.ID,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to clear issue reminder")
		return
	}
	h.publishIssueReminderUpdated(uuidToString(issue.WorkspaceID), userID, uuidToString(issue.ID), nil)
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) deliverDueIssueRemindersOnce(ctx context.Context) error {
	if err := h.Queries.CleanupTerminalIssueReminders(ctx); err != nil {
		return err
	}
	due, err := h.Queries.ListDueIssueReminders(ctx)
	if err != nil {
		return err
	}
	for _, candidate := range due {
		tx, err := h.TxStarter.Begin(ctx)
		if err != nil {
			return err
		}
		q := h.Queries.WithTx(tx)
		delivered, err := q.MarkIssueReminderDelivered(ctx, candidate.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			tx.Rollback(ctx)
			continue
		}
		if err != nil {
			tx.Rollback(ctx)
			return err
		}
		detailMap := map[string]string{
			"reminder_id": uuidToString(delivered.ID),
			"remind_at":   delivered.RemindAt.Time.UTC().Format(time.RFC3339Nano),
		}
		if delivered.Note != "" {
			detailMap["note"] = delivered.Note
		}
		details, _ := json.Marshal(detailMap)
		body := pgtype.Text{Valid: false}
		if delivered.Note != "" {
			body = pgtype.Text{String: delivered.Note, Valid: true}
		}
		item, err := q.CreateInboxItem(ctx, db.CreateInboxItemParams{
			ID:            dbid.NewV7(),
			WorkspaceID:   candidate.WorkspaceID,
			RecipientType: "member",
			RecipientID:   candidate.UserID,
			Type:          "issue_reminder",
			Severity:      "attention",
			IssueID:       candidate.IssueID,
			Title:         candidate.IssueTitle,
			Body:          body,
			ActorType:     pgtype.Text{String: "system", Valid: true},
			ActorID:       pgtype.UUID{Valid: false},
			Details:       details,
		})
		if err != nil {
			tx.Rollback(ctx)
			return err
		}
		if err := tx.Commit(ctx); err != nil {
			return err
		}
		wsID := uuidToString(candidate.WorkspaceID)
		userID := uuidToString(candidate.UserID)
		issueID := uuidToString(candidate.IssueID)
		h.publish(protocol.EventInboxNew, wsID, "system", "", map[string]any{
			"item": inboxToResponse(item),
		})
		resp := issueReminderToResponse(delivered)
		h.publishIssueReminderUpdated(wsID, userID, issueID, &resp)
	}
	return nil
}

func (h *Handler) RunIssueReminders(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		if err := h.deliverDueIssueRemindersOnce(ctx); err != nil {
			slog.WarnContext(ctx, "issue reminder delivery deferred", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
