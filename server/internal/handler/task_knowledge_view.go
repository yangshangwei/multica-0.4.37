package handler

import (
	"github.com/go-chi/chi/v5"
	"net/http"
)

// GetTaskKnowledgePreparation only exposes the authorized human display projection.
func (h *Handler) GetTaskKnowledgePreparation(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	taskID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "taskId"), "task_id")
	if !ok {
		return
	}
	view, err := h.knowledgeService().TaskKnowledgePreparation(r.Context(), issue.WorkspaceID, issue.ID, taskID)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, view)
}
