package handler

import (
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/multica-ai/multica/server/internal/inboxstate"
	"github.com/multica-ai/multica/server/internal/service"
)

func (h *Handler) SetCollaborationIssueInboxPin(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	issueID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "issueId"), "issue_id")
	if !ok {
		return
	}
	var body struct {
		Pinned           *bool  `json:"pinned"`
		ExpectedRevision *int64 `json:"expected_revision"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	if body.Pinned == nil || body.ExpectedRevision == nil || *body.ExpectedRevision < 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_request", "error": "Invalid pin request"})
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	state, err := svc.SetIssueInboxPin(r.Context(), issueID, *body.Pinned, *body.ExpectedRevision)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publishCollaborationInboxState(state)
	writeJSON(w, http.StatusOK, InboxPinReceipt{
		WorkspaceID: uuidToString(state.WorkspaceID), GroupKind: state.GroupKind, GroupID: uuidToString(state.GroupID),
		PinnedAt: inboxTimePtr(state.PinnedAt), PinRevision: state.PinRevision,
	})
}

func (h *Handler) SnoozeCollaborationIssueInbox(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	issueID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "issueId"), "issue_id")
	if !ok {
		return
	}
	var body struct {
		SnoozedUntil     string `json:"snoozed_until"`
		ExpectedRevision *int64 `json:"expected_revision"`
		Note             string `json:"note"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	if body.ExpectedRevision == nil || *body.ExpectedRevision < 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_request", "error": "Invalid snooze request"})
		return
	}
	until, err := time.Parse(time.RFC3339Nano, body.SnoozedUntil)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_snooze_time", "error": "Invalid snooze time"})
		return
	}
	note := strings.TrimSpace(body.Note)
	if utf8.RuneCountInString(note) > 200 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_snooze_note", "error": "Snooze note is too long"})
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	state, err := svc.SnoozeIssueInbox(r.Context(), issueID, until, *body.ExpectedRevision, note)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publishCollaborationInboxState(state)
	writeJSON(w, http.StatusOK, inboxSnoozeReceipt(state))
}

func (h *Handler) UnsnoozeCollaborationIssueInbox(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	issueID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "issueId"), "issue_id")
	if !ok {
		return
	}
	var body struct {
		ExpectedRevision *int64 `json:"expected_revision"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	if body.ExpectedRevision == nil || *body.ExpectedRevision < 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_request", "error": "Invalid unsnooze request"})
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	state, err := svc.UnsnoozeIssueInbox(r.Context(), issueID, *body.ExpectedRevision)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publishCollaborationInboxState(state)
	writeJSON(w, http.StatusOK, inboxSnoozeReceipt(state))
}

func (h *Handler) UndoCollaborationIssueInboxSnooze(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	issueID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "issueId"), "issue_id")
	if !ok {
		return
	}
	var body struct {
		UndoToken string `json:"undo_token"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	undoToken, ok := parseUUIDOrBadRequest(w, body.UndoToken, "undo_token")
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	state, err := svc.UndoIssueInboxSnooze(r.Context(), issueID, undoToken)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publishCollaborationInboxState(state)
	writeJSON(w, http.StatusOK, inboxSnoozeReceipt(state))
}

func (h *Handler) publishCollaborationInboxState(state inboxstate.State) {
	h.publishInboxState(state)
	h.publish("collaboration:workbench_changed", "", "member", uuidToString(state.RecipientID), nil)
}
