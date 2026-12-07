package handler

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/issuestatus"
	"net/http"
	"slices"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type collaborationWorkIssueBody struct {
	collaborationWorkflowBody
	RequestID         string `json:"request_id"`
	TargetWorkspaceID string `json:"target_workspace_id"`
	AgentID           string `json:"agent_id"`
	Title             string `json:"title"`
	Description       string `json:"description"`
	Status            string `json:"status"`
	Priority          string `json:"priority"`
	AllowDuplicate    bool   `json:"allow_duplicate"`
}

type collaborationWorkInputsBody struct {
	collaborationWorkIssueBody
	ProjectID  json.RawMessage                 `json:"project_id"`
	SourceRefs []service.PersonalWorkSourceRef `json:"source_refs"`
}

func (h *Handler) GetPersonalWorkIssue(w http.ResponseWriter, r *http.Request) {
	id, ok := collaborationResourceRead(w, r)
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	out, err := svc.ReadPersonalWorkIssue(r.Context(), id, chi.URLParam(r, "requestId"))
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) GetWorkIssueCollaboration(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	issue, ok := h.loadIssueForUser(w, r, chi.URLParam(r, "id"))
	if !ok {
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	out, err := svc.ReadWorkIssueCollaboration(r.Context(), issue.WorkspaceID, issue.ID)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, 200, out)
}
func (h *Handler) CreatePersonalWorkIssue(w http.ResponseWriter, r *http.Request) {
	if _, ok := collaborationResourceRead(w, r); !ok {
		return
	}
	var body collaborationWorkIssueBody
	var inputs *service.PersonalWorkInputs
	switch r.Header.Get("X-Multica-Personal-Work-Inputs-Version") {
	case "":
		if !decodeCollaborationWorkflowBodyLimit(w, r, &body, 2<<20) {
			return
		}
	case "1":
		var extended collaborationWorkInputsBody
		if !decodeCollaborationWorkflowBodyLimit(w, r, &extended, 2<<20) {
			return
		}
		if len(extended.ProjectID) == 0 || extended.SourceRefs == nil {
			writeJSON(w, 400, map[string]string{"code": "invalid_personal_work_inputs"})
			return
		}
		var project pgtype.UUID
		if string(extended.ProjectID) != "null" {
			var id string
			if json.Unmarshal(extended.ProjectID, &id) != nil {
				writeJSON(w, 400, map[string]string{"code": "invalid_personal_work_inputs"})
				return
			}
			var ok bool
			project, ok = parseUUIDOrBadRequest(w, id, "project_id")
			if !ok {
				return
			}
		}
		body = extended.collaborationWorkIssueBody
		inputs = &service.PersonalWorkInputs{ProjectID: project, SourceRefs: extended.SourceRefs}
	default:
		writeJSON(w, 400, map[string]string{"code": "personal_work_inputs_version_unsupported"})
		return
	}
	r.Header.Set("Idempotency-Key", body.RequestID)
	request, ok := collaborationWorkflowRequest(w, r, body.collaborationWorkflowBody)
	if !ok {
		return
	}
	target, ok := parseUUIDOrBadRequest(w, body.TargetWorkspaceID, "target_workspace_id")
	if !ok {
		return
	}
	agent, ok := parseUUIDOrBadRequest(w, body.AgentID, "agent_id")
	if !ok {
		return
	}
	principal, _ := collaboration.PrincipalFromContext(r.Context())
	actor := principal.UserID
	// The explicit target owns all ordinary creation checks, never the account
	// page's current-workspace mirror or a caller-supplied actor header.
	targetRequest := r.Clone(r.Context())
	targetRequest.Header = r.Header.Clone()
	targetRequest.Header.Set("X-Workspace-ID", body.TargetWorkspaceID)
	targetRequest.Header.Set("X-User-ID", actor)
	targetRequest.Header.Del("X-Workspace-Slug")
	if body.Status == "" {
		body.Status = "todo"
	}
	if body.Priority == "" {
		body.Priority = "none"
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	params := service.CollaborationWorkIssueParams{
		CollaborationWorkflowRequest: request, TargetWorkspaceID: target, AgentID: agent, Title: body.Title, Description: body.Description, Status: strings.ToLower(strings.TrimSpace(body.Status)), Priority: body.Priority, AllowDuplicate: body.AllowDuplicate,
	}
	opts := service.IssueCreateOpts{
		PrepareInTx: func(_ context.Context, tx pgx.Tx, p *service.IssueCreateParams) error {
			scoped := *h
			scoped.Queries, scoped.DB = h.Queries.WithTx(tx), tx
			entry, err := issuestatus.Resolve(r.Context(), scoped.Queries, p.WorkspaceID, p.Status)
			if errors.Is(err, issuestatus.ErrUnknownStatus) {
				if inputs != nil {
					return &service.CollaborationError{Status: 409, Code: "status_unavailable"}
				}
				return &issueUpdateAccessError{400, "invalid status"}
			}
			if err != nil {
				return err
			}
			p.Status = entry.Key
			if !slices.Contains(validIssuePriorities, p.Priority) {
				return &issueUpdateAccessError{400, "invalid priority"}
			}
			return h.prepareIssueCreationInTx(targetRequest, tx, p, "member", actor, "")
		},
		BroadcastPayload: func(issue db.Issue, attachments []db.Attachment, labels []db.IssueLabel) map[string]any {
			response := issueToResponse(issue, h.getIssuePrefix(r.Context(), target))
			h.fillStatusCategory(r.Context(), target, &response)
			return map[string]any{"issue": response}
		},
	}
	var out service.CollaborationWorkIssueView
	var created bool
	var err error
	if inputs == nil {
		out, created, err = svc.CreatePersonalWorkIssue(r.Context(), params, opts)
	} else {
		out, created, err = svc.CreatePersonalWorkIssueWithInputs(r.Context(), params, *inputs, opts)
	}
	if writeIssueDeliveryError(w, err) || writeIssueIterationOperationError(w, err) || writeIssueUpdateAccessError(w, err) || writeIssueAdmissionError(w, err) || writeIssueLimitReached(w, err) {
		return
	}
	if errors.Is(err, service.ErrActiveDuplicate) {
		writeJSON(w, 409, map[string]string{"code": "active_duplicate_issue", "error": "An active issue has this title. Confirm duplicate creation."})
		return
	}
	if errors.Is(err, service.ErrIssueCreationForbidden) {
		writeJSON(w, 403, map[string]string{"code": "target_unavailable", "error": "Workspace membership required"})
		return
	}
	if errors.Is(err, service.ErrIssueStatusUnavailable) {
		writeJSON(w, 409, map[string]string{"code": "status_unavailable", "error": "Target status changed"})
		return
	}
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	code := http.StatusOK
	if out.InputsReceipt != nil && out.InputsReceipt.Outcome == "refused" {
		writeJSON(w, http.StatusConflict, out)
		return
	}
	if created {
		code = http.StatusCreated
	}
	writeJSON(w, code, out)
}
