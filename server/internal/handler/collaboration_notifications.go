package handler

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
)

func (h *Handler) ListCollaborationNotifications(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	query := r.URL.Query()
	windowRequest := query.Has("anchor") || query.Has("position") || query.Has("newer_cursor") || strings.HasPrefix(query.Get("cursor"), "ni1.")
	selectors := 0
	for key, values := range query {
		if windowRequest {
			switch key {
			case "view", "include_archived", "limit", "cursor", "anchor", "position", "newer_cursor":
			default:
				writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Invalid notification query"})
				return
			}
			if len(values) != 1 || values[0] == "" {
				writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Invalid notification query"})
				return
			}
		}
		if key == "anchor" || key == "position" || key == "newer_cursor" || key == "cursor" {
			selectors++
		}
	}
	if selectors > 1 || len(query["view"]) > 1 || len(query["include_archived"]) > 1 || query.Has("view") && query.Has("include_archived") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Invalid notification query"})
		return
	}
	view := query.Get("view")
	if query.Has("view") && view != "all" && view != "unread" && view != "archived" && view != "snoozed" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Invalid notification view"})
		return
	}
	includeArchived := false
	if value := query.Get("include_archived"); value != "" {
		var err error
		includeArchived, err = strconv.ParseBool(value)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Invalid archive filter"})
			return
		}
	}
	if windowRequest {
		if view == "" || query.Has("include_archived") {
			writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_notification_query", "error": "Window requires an explicit view"})
			return
		}
		limit := 50
		if query.Has("limit") {
			parsed, err := strconv.Atoi(query.Get("limit"))
			if err != nil || parsed < 1 || parsed > 100 {
				writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_limit", "error": "Invalid page limit"})
				return
			}
			limit = parsed
		}
		var anchor pgtype.UUID
		if query.Has("anchor") {
			var ok bool
			anchor, ok = parseUUIDOrBadRequest(w, query.Get("anchor"), "anchor")
			if !ok {
				return
			}
		}
		svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
		page, err := svc.NotificationWindow(r.Context(), service.CollaborationNotificationWindowQuery{Limit: limit, View: view, AnchorID: anchor, Position: query.Get("position"), NewerCursor: query.Get("newer_cursor"), Cursor: query.Get("cursor")})
		if err != nil {
			writeCollaborationError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, page)
		return
	}
	limit, before, beforeID, ok := collaborationContentPagination(w, r, 50)
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	page, err := svc.ListNotifications(r.Context(), service.CollaborationNotificationsQuery{
		Limit: limit, View: view, IncludeArchived: includeArchived, BeforeAt: before, BeforeID: beforeID})
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	var next *string
	if page.HasMore && len(page.Items) > 0 {
		last := page.Items[len(page.Items)-1]
		next, err = collaborationNextContentCursor(last.CreatedAt, last.ID)
		if err != nil {
			writeCollaborationError(w, err)
			return
		}
	}
	response := map[string]any{"items": page.Items, "unread_count": page.UnreadCount, "next_cursor": next}
	if len(page.PinnedItems) > 0 {
		response["pinned_items"] = page.PinnedItems
	}
	if view != "" {
		response["view"] = view
	}
	writeJSON(w, http.StatusOK, response)
}

func (h *Handler) ReadCollaborationNotification(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationNotificationState(w, r, "read")
}

func (h *Handler) ArchiveCollaborationNotification(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationNotificationState(w, r, "archive")
}

func (h *Handler) UnarchiveCollaborationNotification(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationNotificationState(w, r, "unarchive")
}

func (h *Handler) setCollaborationNotificationState(w http.ResponseWriter, r *http.Request, action string) {
	prepareCollaborationContentRequest(w, r)
	id, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "notificationId"), "notification_id")
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	receipt, err := svc.SetNotificationState(r.Context(), id, action)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	// The committed notification row is the durable recovery source; this
	// content-free hint updates the same viewer's other windows immediately.
	h.publish("collaboration:workbench_changed", "", "member", requestUserID(r), nil)
	writeJSON(w, http.StatusOK, receipt)
}

func (h *Handler) ReadCollaborationIssueNotifications(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationIssueNotificationsState(w, r, "read")
}

func (h *Handler) ArchiveCollaborationIssueNotifications(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationIssueNotificationsState(w, r, "archive")
}

func (h *Handler) UnarchiveCollaborationIssueNotifications(w http.ResponseWriter, r *http.Request) {
	h.setCollaborationIssueNotificationsState(w, r, "unarchive")
}

func (h *Handler) setCollaborationIssueNotificationsState(w http.ResponseWriter, r *http.Request, action string) {
	prepareCollaborationContentRequest(w, r)
	issueID, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "issueId"), "issue_id")
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	receipt, err := svc.SetIssueNotificationsState(r.Context(), issueID, action)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publish("collaboration:workbench_changed", "", "member", requestUserID(r), nil)
	writeJSON(w, http.StatusOK, receipt)
}

func (h *Handler) ReadAllCollaborationNotifications(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	receipt, err := svc.MarkAllNotificationsRead(r.Context())
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publish("collaboration:workbench_changed", "", "member", requestUserID(r), nil)
	writeJSON(w, http.StatusOK, receipt)
}

func (h *Handler) ArchiveReadCollaborationNotifications(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	receipt, err := svc.ArchiveReadNotifications(r.Context())
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	h.publish("collaboration:workbench_changed", "", "member", requestUserID(r), nil)
	writeJSON(w, http.StatusOK, receipt)
}
