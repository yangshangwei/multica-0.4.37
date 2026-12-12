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
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const chatSnoozeNoteMaxLen = 200

type SnoozeChatSessionRequest struct {
	SnoozedUntil string `json:"snoozed_until"`
	Note         string `json:"note"`
}

// SnoozeChatSession defers an active chat session until a future timestamp,
// optionally attaching a short reminder note.
func (h *Handler) SnoozeChatSession(w http.ResponseWriter, r *http.Request) {
	userID, ok := requireUserID(w, r)
	if !ok {
		return
	}
	workspaceID := ctxWorkspaceID(r.Context())
	sessionID := chi.URLParam(r, "sessionId")

	var req SnoozeChatSessionRequest
	decoder := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	var trailing any
	if decoder.Decode(&req) != nil || decoder.Decode(&trailing) != io.EOF {
		writeError(w, http.StatusBadRequest, "invalid chat snooze request")
		return
	}

	until, err := time.Parse(time.RFC3339Nano, req.SnoozedUntil)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid snoozed_until")
		return
	}
	if !until.After(time.Now()) {
		writeError(w, http.StatusBadRequest, "snoozed_until must be in the future")
		return
	}
	note := strings.TrimSpace(req.Note)
	if utf8.RuneCountInString(note) > chatSnoozeNoteMaxLen {
		writeError(w, http.StatusBadRequest, "note must be at most 200 characters")
		return
	}

	session, ok := h.gatePublicChatSessionForUser(w, r, userID, workspaceID, sessionID)
	if !ok {
		return
	}
	if session.Status == "archived" {
		writeError(w, http.StatusConflict, "archived chat session cannot be snoozed")
		return
	}

	updated, err := h.Queries.SetChatSessionSnooze(r.Context(), db.SetChatSessionSnoozeParams{
		ID:           session.ID,
		SnoozedUntil: pgtype.Timestamptz{Time: until.UTC(), Valid: true},
		SnoozeNote:   note,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusConflict, "archived chat session cannot be snoozed")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to snooze chat session")
		return
	}

	h.publishChatSnoozeUpdated(updated, false, 0)
	writeJSON(w, http.StatusOK, chatSessionToResponse(updated))
}

// UnsnoozeChatSession immediately restores a snoozed chat session as a surfaced
// reminder in the main list with an unread badge.
func (h *Handler) UnsnoozeChatSession(w http.ResponseWriter, r *http.Request) {
	userID, ok := requireUserID(w, r)
	if !ok {
		return
	}
	workspaceID := ctxWorkspaceID(r.Context())
	sessionID := chi.URLParam(r, "sessionId")

	session, ok := h.gatePublicChatSessionForUser(w, r, userID, workspaceID, sessionID)
	if !ok {
		return
	}
	if session.Status == "archived" {
		writeError(w, http.StatusConflict, "archived chat session cannot be unsnoozed")
		return
	}

	updated, err := h.Queries.UnsnoozeChatSession(r.Context(), session.ID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusConflict, "archived chat session cannot be unsnoozed")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to unsnooze chat session")
		return
	}

	h.publishChatSnoozeUpdated(updated, true, 1)
	resp := chatSessionToResponse(updated)
	resp.HasUnread = true
	resp.UnreadCount = 1
	writeJSON(w, http.StatusOK, resp)
}

func (h *Handler) publishChatSnoozeUpdated(session db.ChatSession, hasUnread bool, unreadCount int) {
	resolvedSessionID := uuidToString(session.ID)
	workspaceID := uuidToString(session.WorkspaceID)
	creatorID := uuidToString(session.CreatorID)
	snoozedUntil := inboxTimePtr(session.SnoozedUntil)
	snoozeNote := inboxReasonPtr(session.SnoozeNote)
	remindedAt := inboxTimePtr(session.RemindedAt)
	h.publishChat(protocol.EventChatSessionUpdated, workspaceID, "member", creatorID, resolvedSessionID, protocol.ChatSessionUpdatedPayload{
		ChatSessionID: resolvedSessionID,
		Title:         session.Title,
		SnoozedUntil:  &snoozedUntil,
		SnoozeNote:    &snoozeNote,
		RemindedAt:    &remindedAt,
		HasUnread:     &hasUnread,
		UnreadCount:   &unreadCount,
		UpdatedAt:     timestampToString(session.UpdatedAt),
	})
}

func (h *Handler) expireChatSessionSnoozesOnce(ctx context.Context) error {
	sessions, err := h.Queries.ExpireDueChatSessionSnoozes(ctx)
	if err != nil {
		return err
	}
	for _, session := range sessions {
		h.publishChatSnoozeUpdated(session, true, 1)
	}
	return nil
}

// RunChatSessionSnoozes periodically wakes active chat sessions whose snooze
// deadline has passed and broadcasts chat:session_updated to their creator.
func (h *Handler) RunChatSessionSnoozes(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		if err := h.expireChatSessionSnoozesOnce(ctx); err != nil {
			slog.WarnContext(ctx, "chat session snooze expiry deferred", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
