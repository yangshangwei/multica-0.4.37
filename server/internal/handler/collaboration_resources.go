package handler

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/service"
)

func collaborationResourceRead(w http.ResponseWriter, r *http.Request) (pgtype.UUID, bool) {
	if !collaborationExecutionRead(w, r) {
		return pgtype.UUID{}, false
	}
	prepareCollaborationContentRequest(w, r)
	principal, ok := collaboration.PrincipalFromContext(r.Context())
	if !ok || !principal.Human() {
		writeJSON(w, http.StatusNotFound, map[string]string{"code": "not_found"})
		return pgtype.UUID{}, false
	}
	return parseUUIDOrBadRequest(w, chi.URLParam(r, "id"), "issue_id")
}

func (h *Handler) GetCollaborationResources(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) GetCollaborationParticipants(w http.ResponseWriter, r *http.Request) {
	issue, ok := collaborationResourceRead(w, r)
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	result, err := svc.Participants(r.Context(), issue)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *Handler) GetCollaborationResourceOptions(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) GetCollaborationResourceIdentity(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) GetCollaborationResourceOperation(w http.ResponseWriter, r *http.Request) {
	issue, ok := collaborationResourceRead(w, r)
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	receipt, err := svc.GetResourceOperation(r.Context(), issue, chi.URLParam(r, "requestId"))
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	if receipt.Redacted {
		writeJSON(w, http.StatusOK, struct {
			Redacted        bool        `json:"redacted"`
			ProtocolVersion int         `json:"protocol_version"`
			IssueID         pgtype.UUID `json:"issue_id"`
			RequestID       string      `json:"request_id"`
			Action          string      `json:"action"`
			Status          int         `json:"status"`
			Code            string      `json:"code"`
		}{true, receipt.ProtocolVersion, receipt.IssueID, receipt.RequestID, receipt.Action, receipt.Status, receipt.Code})
		return
	}
	writeJSON(w, http.StatusOK, receipt)
}
