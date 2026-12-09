package handler

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/inboxstate"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type InboxPinReceipt struct {
	WorkspaceID string  `json:"workspace_id"`
	GroupKind   string  `json:"group_kind"`
	GroupID     string  `json:"group_id"`
	PinnedAt    *string `json:"pinned_at"`
	PinRevision int64   `json:"pin_revision"`
}

func (h *Handler) SetInboxPin(w http.ResponseWriter, r *http.Request) {
	previous, ok := h.loadInboxItemForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	var request struct {
		Pinned           *bool  `json:"pinned"`
		ExpectedRevision *int64 `json:"expected_revision"`
	}
	decoder := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	var trailing any
	if decoder.Decode(&request) != nil || decoder.Decode(&trailing) != io.EOF ||
		request.Pinned == nil || request.ExpectedRevision == nil || *request.ExpectedRevision < 0 {
		writeError(w, http.StatusBadRequest, "pinned and nonnegative expected_revision are required")
		return
	}
	tx, err := h.TxStarter.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update inbox pin")
		return
	}
	defer tx.Rollback(r.Context())
	group := inboxstate.ForItem(previous)
	state, err := inboxstate.Lock(r.Context(), tx, group)
	if err == nil {
		current, loadErr := db.New(tx).GetInboxItemInWorkspace(r.Context(), db.GetInboxItemInWorkspaceParams{
			ID: previous.ID, WorkspaceID: previous.WorkspaceID,
		})
		if loadErr != nil {
			err = loadErr
		} else if inboxstate.ForItem(current) != group {
			err = pgx.ErrNoRows
		}
	}
	if err == nil {
		err = inboxstate.SetPin(r.Context(), tx, &state, *request.Pinned, *request.ExpectedRevision)
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		switch {
		case errors.Is(err, inboxstate.ErrPinConflict):
			writeError(w, http.StatusConflict, "inbox pin changed; refresh and retry")
		case errors.Is(err, pgx.ErrNoRows):
			writeError(w, http.StatusNotFound, "inbox item not found")
		default:
			writeError(w, http.StatusInternalServerError, "failed to update inbox pin")
		}
		return
	}
	h.publishInboxState(state)
	writeJSON(w, http.StatusOK, InboxPinReceipt{
		WorkspaceID: uuidToString(state.WorkspaceID), GroupKind: state.GroupKind,
		GroupID: uuidToString(state.GroupID), PinnedAt: inboxTimePtr(state.PinnedAt), PinRevision: state.PinRevision,
	})
}
