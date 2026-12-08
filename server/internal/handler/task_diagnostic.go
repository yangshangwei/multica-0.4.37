package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

// taskReadError distinguishes absent/hidden sources from an unavailable dependency.
func taskReadError(w http.ResponseWriter, err error) {
	if isNotFound(err) {
		writeError(w, http.StatusNotFound, "task not found")
		return
	}
	writeError(w, http.StatusInternalServerError, "failed to load task source")
}

// requireTaskReadAccess evaluates CURRENT source authority, independently of the
// task's frozen execution configuration. It also gates transcript reads.
func (h *Handler) requireTaskReadAccess(w http.ResponseWriter, r *http.Request, id string) (db.AgentTaskQueue, string, bool) {
	deny := func(status int) (db.AgentTaskQueue, string, bool) {
		writeError(w, status, "task not accessible")
		return db.AgentTaskQueue{}, "", false
	}
	taskID, ok := parseUUIDOrBadRequest(w, id, "task_id")
	if !ok {
		return db.AgentTaskQueue{}, "", false
	}
	if isMachineCredentialActor(r) {
		return deny(http.StatusForbidden)
	}
	userID, ok := requireUserID(w, r)
	if !ok {
		return db.AgentTaskQueue{}, "", false
	}
	ws := h.resolveWorkspaceID(r)
	wsID, ok := parseUUIDOrBadRequest(w, ws, "workspace_id")
	if !ok {
		return db.AgentTaskQueue{}, "", false
	}
	member, err := h.Queries.GetMemberByUserAndWorkspace(r.Context(), db.GetMemberByUserAndWorkspaceParams{UserID: parseUUID(userID), WorkspaceID: wsID})
	if err != nil {
		taskReadError(w, err)
		return db.AgentTaskQueue{}, "", false
	}
	task, err := h.Queries.GetAgentTask(r.Context(), taskID)
	if err != nil {
		taskReadError(w, err)
		return db.AgentTaskQueue{}, "", false
	}
	agent, err := h.Queries.GetAgentInWorkspace(r.Context(), db.GetAgentInWorkspaceParams{ID: task.AgentID, WorkspaceID: wsID})
	if err != nil {
		taskReadError(w, err)
		return db.AgentTaskQueue{}, "", false
	}
	var targets []db.AgentInvocationTarget
	if !roleAllowed(member.Role, "owner", "admin") && uuidToString(agent.OwnerID) != userID && agent.PermissionMode == "public_to" {
		targets, err = h.Queries.ListAgentInvocationTargets(r.Context(), agent.ID)
		if err != nil {
			taskReadError(w, err)
			return db.AgentTaskQueue{}, "", false
		}
	}
	if !memberAllowedToViewAgent(agent, targets, userID, member.Role) {
		return deny(http.StatusForbidden)
	}
	sourceFound := false
	if task.ChatSessionID.Valid {
		session, err := h.Queries.GetPublicChatSessionInWorkspace(r.Context(), db.GetPublicChatSessionInWorkspaceParams{ID: task.ChatSessionID, WorkspaceID: wsID})
		if err != nil {
			taskReadError(w, err)
			return db.AgentTaskQueue{}, "", false
		}
		if uuidToString(session.CreatorID) != userID {
			return deny(http.StatusForbidden)
		}
		if session.AgentID != task.AgentID {
			return deny(http.StatusNotFound)
		}
		sourceFound = true
	}
	if task.IssueID.Valid {
		if !h.requireTaskSourceIssue(w, r, task.IssueID, wsID) {
			return db.AgentTaskQueue{}, "", false
		}
		sourceFound = true
	}
	if task.AutopilotRunID.Valid {
		run, err := h.Queries.GetAutopilotRun(r.Context(), task.AutopilotRunID)
		if err != nil {
			taskReadError(w, err)
			return db.AgentTaskQueue{}, "", false
		}
		// Autopilot reads require workspace membership; collaborator grants gate writes only.
		_, err = h.Queries.GetAutopilotInWorkspace(r.Context(), db.GetAutopilotInWorkspaceParams{ID: run.AutopilotID, WorkspaceID: wsID})
		if err != nil {
			taskReadError(w, err)
			return db.AgentTaskQueue{}, "", false
		}
		sourceFound = true
	}
	if !sourceFound {
		var qc service.QuickCreateContext
		if json.Unmarshal(task.Context, &qc) != nil || qc.Type != service.QuickCreateContextType || qc.WorkspaceID != ws {
			return deny(http.StatusNotFound)
		}
		if qc.SourceContextID != "" {
			contextID, err := util.ParseUUID(qc.SourceContextID)
			if err != nil {
				return deny(http.StatusNotFound)
			}
			source, err := h.Queries.GetIssueSourceContextByID(r.Context(), db.GetIssueSourceContextByIDParams{ID: contextID, WorkspaceID: wsID})
			if err != nil {
				taskReadError(w, err)
				return db.AgentTaskQueue{}, "", false
			}
			if !h.requireTaskSourceIssue(w, r, source.SourceIssueID, wsID) {
				return db.AgentTaskQueue{}, "", false
			}
		}
	}
	return task, ws, true
}

func (h *Handler) requireTaskSourceIssue(w http.ResponseWriter, r *http.Request, id, ws pgtype.UUID) bool {
	issue, err := h.Queries.GetIssueInWorkspace(r.Context(), db.GetIssueInWorkspaceParams{ID: id, WorkspaceID: ws})
	if err != nil {
		taskReadError(w, err)
		return false
	}
	return !h.rejectLegacyCollaborationAccess(w, r, issue) && requireTaskCapabilityIssue(w, r, issue)
}

type TaskFailureDiagnosticResponse struct {
	TaskID        string                      `json:"task_id"`
	Status        string                      `json:"status"`
	FailureReason string                      `json:"failure_reason"`
	CompletedAt   *string                     `json:"completed_at"`
	Diagnostic    *protocol.FailureDiagnostic `json:"diagnostic"`
	Task          AgentTaskResponse           `json:"task"`
}

func (h *Handler) GetTaskFailureDiagnostic(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	task, ws, ok := h.requireTaskReadAccess(w, r, chi.URLParam(r, "taskId"))
	if !ok {
		return
	}
	private := task.KnowledgeContextVersion.Valid || len(task.KnowledgeDelivery) > 0
	var diagnostic *protocol.FailureDiagnostic
	if task.Status == "failed" {
		diagnostic = taskfailure.ParseDiagnostic(task.FailureDiagnostic, private)
	}
	response := taskToResponse(task, ws)
	response.FailureDiagnosticSummary = taskfailure.DiagnosticSummary(diagnostic)
	if private {
		response.Error = nil
		response.Result = nil
		response.WorkDir = ""
		response.RelativeWorkDir = ""
		response.DurableWorkDir = ""
		response.RelativeDurableWorkDir = ""
		response.HandoffNote = ""
		response.TriggerSummary = nil
		response.BranchName = ""
	}
	writeJSON(w, http.StatusOK, TaskFailureDiagnosticResponse{TaskID: uuidToString(task.ID), Status: task.Status, FailureReason: task.FailureReason.String, CompletedAt: timestampToPtr(task.CompletedAt), Diagnostic: diagnostic, Task: response})
}

func (h *Handler) taskDiagnosticSummaries(r *http.Request, ids []pgtype.UUID) (map[string]*protocol.FailureDiagnosticSummary, error) {
	out := make(map[string]*protocol.FailureDiagnosticSummary)
	if len(ids) == 0 || isMachineCredentialActor(r) {
		return out, nil
	}
	userID, err := util.ParseUUID(requestUserID(r))
	if err != nil {
		return out, nil
	}
	workspaceID, err := util.ParseUUID(h.resolveWorkspaceID(r))
	if err != nil {
		return out, nil
	}
	rows, err := h.Queries.ListReadableTaskDiagnostics(r.Context(), db.ListReadableTaskDiagnosticsParams{UserID: userID, WorkspaceID: workspaceID, TaskIds: ids})
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		d := taskfailure.ParseDiagnostic(row.FailureDiagnostic, row.KnowledgeContextVersion.Valid || len(row.KnowledgeDelivery) > 0)
		out[uuidToString(row.ID)] = taskfailure.DiagnosticSummary(d)
	}
	return out, nil
}

func (h *Handler) hydrateTaskDiagnostics(w http.ResponseWriter, r *http.Request, tasks []AgentTaskResponse) bool {
	ids := make([]pgtype.UUID, 0, len(tasks))
	for _, t := range tasks {
		if id, err := util.ParseUUID(t.ID); err == nil {
			ids = append(ids, id)
		}
	}
	summaries, err := h.taskDiagnosticSummaries(r, ids)
	if err != nil {
		taskReadError(w, err)
		return false
	}
	for i := range tasks {
		tasks[i].FailureDiagnosticSummary = summaries[tasks[i].ID]
	}
	return true
}

func (h *Handler) hydrateChatDiagnostics(w http.ResponseWriter, r *http.Request, messages []ChatMessageResponse) bool {
	ids := make([]pgtype.UUID, 0, len(messages))
	for _, m := range messages {
		if m.TaskID != nil {
			if id, err := util.ParseUUID(*m.TaskID); err == nil {
				ids = append(ids, id)
			}
		}
	}
	summaries, err := h.taskDiagnosticSummaries(r, ids)
	if err != nil {
		taskReadError(w, err)
		return false
	}
	for i := range messages {
		if messages[i].TaskID != nil {
			messages[i].FailureDiagnosticSummary = summaries[*messages[i].TaskID]
		}
	}
	return true
}

func (h *Handler) hydrateInboxDiagnostics(w http.ResponseWriter, r *http.Request, items []InboxItemResponse) bool {
	ids := make([]pgtype.UUID, 0, len(items))
	taskIDs := make([]string, len(items))
	for i, item := range items {
		var details map[string]string
		if json.Unmarshal(item.Details, &details) == nil {
			if id, err := util.ParseUUID(details["task_id"]); err == nil {
				ids = append(ids, id)
				taskIDs[i] = details["task_id"]
			}
		}
	}
	summaries, err := h.taskDiagnosticSummaries(r, ids)
	if err != nil {
		taskReadError(w, err)
		return false
	}
	for i := range items {
		items[i].FailureDiagnosticSummary = summaries[taskIDs[i]]
	}
	return true
}
