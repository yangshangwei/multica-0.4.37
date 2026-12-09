package handler

import (
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type workspaceInboxEntryCandidateResponse struct {
	service.WorkspaceInboxEntryCandidate
	Item InboxItemResponse `json:"item"`
}

type workspaceInboxEntryResponse struct {
	service.InboxEntrySource[workspaceInboxEntryCandidateResponse]
	WorkspaceID *string `json:"workspace_id"`
}

func (h *Handler) GetUnifiedInboxEntry(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	query := r.URL.Query()
	for key, values := range query {
		if key != "workspace_id" || len(values) != 1 || values[0] == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_inbox_entry_query", "error": "Invalid inbox entry query"})
			return
		}
	}
	var workspace pgtype.UUID
	if query.Has("workspace_id") {
		var ok bool
		workspace, ok = parseUUIDOrBadRequest(w, query.Get("workspace_id"), "workspace_id")
		if !ok {
			return
		}
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	entry, err := svc.UnifiedInboxEntry(r.Context(), workspace)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	candidate := func(value *service.WorkspaceInboxEntryCandidate) *workspaceInboxEntryCandidateResponse {
		if value == nil {
			return nil
		}
		return &workspaceInboxEntryCandidateResponse{WorkspaceInboxEntryCandidate: *value, Item: inboxRowToResponse(db.ListInboxItemsRow(value.Item))}
	}
	workspaceResponse := workspaceInboxEntryResponse{WorkspaceID: entry.Workspace.WorkspaceID,
		InboxEntrySource: service.InboxEntrySource[workspaceInboxEntryCandidateResponse]{Status: entry.Workspace.Status, UnreadCount: entry.Workspace.UnreadCount,
			ActiveCount: entry.Workspace.ActiveCount, OldestUnread: candidate(entry.Workspace.OldestUnread), NewestActive: candidate(entry.Workspace.NewestActive)}}
	writeJSON(w, http.StatusOK, struct {
		EntryVersion  int                                                                `json:"entry_version"`
		EvaluatedAt   string                                                             `json:"evaluated_at"`
		Workspace     workspaceInboxEntryResponse                                        `json:"workspace"`
		Collaboration service.InboxEntrySource[service.CollaborationInboxEntryCandidate] `json:"collaboration"`
	}{entry.EntryVersion, entry.EvaluatedAt, workspaceResponse, entry.Collaboration})
}
