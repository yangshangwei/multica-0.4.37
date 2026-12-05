package handler

import (
	"bytes"
	"mime"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
)

func (h *Handler) conversionService() *service.CollaborationService {
	s := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	s.Storage = h.Storage
	return s
}
func (h *Handler) conversionScope(w http.ResponseWriter, r *http.Request, recovery bool) (pgtype.UUID, pgtype.UUID, bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	source, ok := parseUUIDOrBadRequest(w, r.Header.Get("X-Workspace-ID"), "source_workspace_id")
	if !ok {
		return source, pgtype.UUID{}, false
	}
	if recovery {
		issue, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "id"), "issue_id")
		return source, issue, ok
	}
	issue, ok := h.loadIssueForUserWithCollaborationUpdate(w, r, chi.URLParam(r, "id"), true)
	if !ok {
		return source, pgtype.UUID{}, false
	}
	if issue.WorkspaceID != source {
		writeJSON(w, 404, map[string]any{"protocol_version": 1, "code": "not_found"})
		return source, pgtype.UUID{}, false
	}
	return source, issue.ID, true
}
func conversionWriteResponse(w http.ResponseWriter, out service.ConversionReceipt, status int, err error) {
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, status, out)
}
func (h *Handler) GetCollaborationConversionOptions(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, false)
	if !ok {
		return
	}
	out, e := h.conversionService().ConversionOptions(r.Context(), source, issue)
	if e != nil {
		writeCollaborationError(w, e)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) GetCollaborationConversionMaterials(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, false)
	if !ok {
		return
	}
	v := r.URL.Query()
	out, e := h.conversionService().ConversionMaterials(r.Context(), source, issue, v.Get("snapshot_token"), v.Get("section"), v.Get("cursor"))
	if e != nil {
		writeCollaborationError(w, e)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) CreateCollaborationConversionPreparation(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, true)
	if !ok {
		return
	}
	request, ok := parseUUIDOrBadRequest(w, r.Header.Get("Idempotency-Key"), "request_id")
	if !ok {
		return
	}
	var body service.ConversionCreateInput
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	out, status, e := h.conversionService().CreateConversionPreparation(r.Context(), source, issue, request, body)
	conversionWriteResponse(w, out, status, e)
}
func (h *Handler) GetCollaborationConversionPreparation(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, false)
	if !ok {
		return
	}
	prep, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "preparationId"), "preparation_id")
	if !ok {
		return
	}
	out, e := h.conversionService().ConversionPreparation(r.Context(), source, issue, prep)
	if e != nil {
		writeCollaborationError(w, e)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) GetCollaborationConversionPreparationFiles(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, false)
	if !ok {
		return
	}
	prep, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "preparationId"), "preparation_id")
	if !ok {
		return
	}
	out, e := h.conversionService().ConversionPreparationFiles(r.Context(), source, issue, prep, r.URL.Query().Get("cursor"))
	if e != nil {
		writeCollaborationError(w, e)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) GetCollaborationConversionPreparationContent(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, false)
	if !ok {
		return
	}
	prep, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "preparationId"), "preparation_id")
	if !ok {
		return
	}
	file, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "sourceAttachmentId"), "source_attachment_id")
	if !ok {
		return
	}
	data, name, contentType, e := h.conversionService().ConversionPreparationContent(r.Context(), source, issue, prep, file)
	if e != nil {
		writeCollaborationError(w, e)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "sandbox")
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
}
func (h *Handler) AdvanceCollaborationConversionPreparation(w http.ResponseWriter, r *http.Request) {
	h.writeConversionPreparation(w, r, false)
}
func (h *Handler) CancelCollaborationConversionPreparation(w http.ResponseWriter, r *http.Request) {
	h.writeConversionPreparation(w, r, true)
}
func (h *Handler) writeConversionPreparation(w http.ResponseWriter, r *http.Request, cancel bool) {
	source, issue, ok := h.conversionScope(w, r, true)
	if !ok {
		return
	}
	request, ok := parseUUIDOrBadRequest(w, r.Header.Get("Idempotency-Key"), "request_id")
	if !ok {
		return
	}
	prep, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "preparationId"), "preparation_id")
	if !ok {
		return
	}
	var body service.ConversionAdvanceInput
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	s := h.conversionService()
	var out service.ConversionReceipt
	var status int
	var e error
	if cancel {
		out, status, e = s.CancelConversionPreparation(r.Context(), source, issue, request, prep, body)
	} else {
		out, status, e = s.AdvanceConversionPreparation(r.Context(), source, issue, request, prep, body)
	}
	conversionWriteResponse(w, out, status, e)
}
func (h *Handler) GetCollaborationConversionResult(w http.ResponseWriter, r *http.Request) {
	h.getConversionResult(w, r, "")
}
func (h *Handler) GetCollaborationConversionPreparationResult(w http.ResponseWriter, r *http.Request) {
	kind := "preparation_create"
	if chi.URLParam(r, "preparationId") != "" {
		kind = "preparation_operation"
	}
	h.getConversionResult(w, r, kind)
}
func (h *Handler) getConversionResult(w http.ResponseWriter, r *http.Request, kind string) {
	source, issue, ok := h.conversionScope(w, r, true)
	if !ok {
		return
	}
	request, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "requestId"), "request_id")
	if !ok {
		return
	}
	var prep pgtype.UUID
	if raw := chi.URLParam(r, "preparationId"); raw != "" {
		prep, ok = parseUUIDOrBadRequest(w, raw, "preparation_id")
		if !ok {
			return
		}
	}
	out, status, e := h.conversionService().ConversionResult(r.Context(), source, issue, request, prep, kind)
	conversionWriteResponse(w, out, status, e)
}
func (h *Handler) CommitCollaborationConversion(w http.ResponseWriter, r *http.Request) {
	source, issue, ok := h.conversionScope(w, r, true)
	if !ok {
		return
	}
	request, ok := parseUUIDOrBadRequest(w, r.Header.Get("Idempotency-Key"), "request_id")
	if !ok {
		return
	}
	var body service.ConversionCommitInput
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	out, status, e := h.conversionService().CommitConversion(r.Context(), source, issue, request, body)
	conversionWriteResponse(w, out, status, e)
}
