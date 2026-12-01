package handler

import (
	"net/http"

	"github.com/multica-ai/multica/server/internal/service"
)

// Historical execution endpoints retain authentication and object access,
// while their implementations have no shared-resource or execution behavior.
func (h *Handler) retiredCollaborationAI(w http.ResponseWriter, r *http.Request) {
	issue, ok := collaborationResourceRead(w, r)
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	if _, err := svc.ResolveIssueAccess(r.Context(), nil, issue); err != nil {
		writeCollaborationError(w, err)
		return
	}

	writeJSON(w, http.StatusGone, map[string]string{"error": "collaboration_ai_removed", "code": "collaboration_ai_removed"})
}
