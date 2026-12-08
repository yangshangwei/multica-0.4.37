package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/middleware"
	"github.com/multica-ai/multica/server/internal/testutil"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

func diagnosticRequest(id string) *http.Request {
	return withURLParam(newRequest("GET", "/api/tasks/"+id+"/failure-diagnostic", nil), "taskId", id)
}

func TestFailureDiagnosticCurrentSourcesAndTranscript(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic agent", testRuntimeID)
	issue := dbfx.Issue(t, "diagnostic issue")
	raw := `{"version":1,"reason":"agent_error.missing_config","detail_code":"provider_not_configured","stage":"model_resolution","evidence_source":"structured_error","model_source":"runtime_default","resolved_model":"provider/original","raw_message":"safe"}`
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "status": "failed", "failure_diagnostic": raw})
	var out TaskFailureDiagnosticResponse
	resp := testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(200)
	resp.JSON(&out)
	if resp.Header().Get("Cache-Control") != "no-store" || out.Diagnostic == nil || out.Task.ID != task {
		t.Fatalf("missing authorized snapshot: %+v", out)
	}
	dbfx.Exec(t, `UPDATE agent SET runtime_config = '{"model":"later"}' WHERE id=$1`, agent)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(200).JSON(&out)
	if out.Diagnostic.ResolvedModel != "provider/original" {
		t.Fatal("history read current model")
	}
	testutil.Call(t, testHandler.ListTaskMessagesByUser, diagnosticRequest(task)).Want(200)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest("invalid")).Want(400)
	outsider := dbfx.User(t, "diagnostic outsider", "diagnostic-outsider@example.test")
	dbfx.Member(t, testWorkspaceID, outsider, "member")
	req := diagnosticRequest(task)
	req.Header.Set("X-User-ID", outsider)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, req).Want(403)
	testutil.Call(t, testHandler.ListTaskMessagesByUser, req).Want(403)
	dbfx.Exec(t, `DELETE FROM issue WHERE id=$1`, issue)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(404)
	testutil.Call(t, testHandler.ListTaskMessagesByUser, diagnosticRequest(task)).Want(404)
}

func TestFailureDiagnosticChatQuickCreateAndUnknown(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic sources", testRuntimeID)
	session := dbfx.Insert(t, "chat_session", testutil.Cols{"workspace_id": testWorkspaceID, "agent_id": agent, "creator_id": testUserID, "title": "diagnostic chat", "explicitly_created_at": testutil.Raw("now()")})
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "chat_session_id": session, "status": "failed"})
	var out TaskFailureDiagnosticResponse
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(200).JSON(&out)
	if out.Diagnostic != nil {
		t.Fatal("legacy failure fabricated diagnostic")
	}
	other := dbfx.User(t, "other chat", "diagnostic-chat-other@example.test")
	dbfx.Exec(t, `UPDATE chat_session SET creator_id=$1 WHERE id=$2`, other, session)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(403)
	quick := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "status": "completed", "context": `{"type":"quick_create","workspace_id":"` + testWorkspaceID + `"}`})
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(quick)).Want(200).JSON(&out)
	if out.Status != "completed" || out.Diagnostic != nil {
		t.Fatal("business completion semantics changed")
	}
	unknown := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "status": "failed"})
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(unknown)).Want(404)
}

// A query fault must not be disguised as deleted/unauthorized history.
type diagnosticFaultDB struct {
	db.DBTX
	match string
}

func (d diagnosticFaultDB) QueryRow(ctx context.Context, query string, args ...any) pgx.Row {
	if strings.Contains(query, d.match) {
		return diagnosticFaultRow{}
	}
	return d.DBTX.QueryRow(ctx, query, args...)
}
func (d diagnosticFaultDB) Exec(ctx context.Context, query string, args ...any) (pgconn.CommandTag, error) {
	return d.DBTX.Exec(ctx, query, args...)
}

type diagnosticFaultRow struct{}

func (diagnosticFaultRow) Scan(...any) error { return errors.New("synthetic dependency failure") }
func TestFailureDiagnosticDependencyFailures(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic fault", testRuntimeID)
	issue := dbfx.Issue(t, "diagnostic fault")
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "status": "failed"})
	for _, query := range []string{"-- name: GetMemberByUserAndWorkspace", "-- name: GetAgentTask ", "-- name: GetAgentInWorkspace", "-- name: GetIssueInWorkspace"} {
		h := *testHandler
		h.Queries = db.New(diagnosticFaultDB{DBTX: testPool, match: query})
		testutil.Call(t, h.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(500)
	}
}

func TestFailureDiagnosticSafeProjection(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic safe", testRuntimeID)
	issue := dbfx.Issue(t, "diagnostic safe")
	d := taskfailure.BasicDiagnostic("private-marker", "codex", "private-model")
	raw, _ := json.Marshal(d)
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "status": "failed", "failure_diagnostic": string(raw), "knowledge_context_version": 1, "error": "private-marker", "work_dir": "/private-path"})
	var out TaskFailureDiagnosticResponse
	response := testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(200)
	response.JSON(&out)
	wire, _ := json.Marshal(out)
	if strings.Contains(string(wire), "private-marker") || strings.Contains(string(wire), "private-model") || strings.Contains(string(wire), "private-path") {
		t.Fatalf("private snapshot leaked: %s", wire)
	}
}

func (d diagnosticFaultDB) Query(ctx context.Context, query string, args ...any) (pgx.Rows, error) {
	if strings.Contains(query, d.match) {
		return nil, errors.New("synthetic dependency failure")
	}
	return d.DBTX.Query(ctx, query, args...)
}

func TestFailureDiagnosticAutomationAndCapturedSource(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic automation", testRuntimeID)
	ap := dbfx.Insert(t, "autopilot", testutil.Cols{"workspace_id": testWorkspaceID, "title": "diagnostic automation", "assignee_id": agent, "status": "paused", "created_by_type": "member", "created_by_id": testUserID})
	run := dbfx.Insert(t, "autopilot_run", testutil.Cols{"autopilot_id": ap, "source": "manual", "status": "completed"})
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "autopilot_run_id": run, "status": "failed"})
	for _, fn := range []func(http.ResponseWriter, *http.Request){testHandler.GetTaskFailureDiagnostic, testHandler.ListTaskMessagesByUser} {
		testutil.Call(t, fn, diagnosticRequest(task)).Want(200)
	}
	for _, query := range []string{"-- name: GetAutopilotRun ", "-- name: GetAutopilotInWorkspace"} {
		h := *testHandler
		h.Queries = db.New(diagnosticFaultDB{DBTX: testPool, match: query})
		testutil.Call(t, h.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(500)
	}
	dbfx.Exec(t, `DELETE FROM autopilot WHERE id=$1`, ap)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(404)

	issue := dbfx.Issue(t, "captured source")
	comment := dbfx.Comment(t, issue, "source comment")
	source := dbfx.Insert(t, "issue_source_context", testutil.Cols{"id": uuid.NewString(), "workspace_id": testWorkspaceID, "source_issue_id": issue, "anchor_comment_id": comment, "captured_by_user_id": testUserID, "snapshot_version": 1, "snapshot": `{}`, "capture_digest": "synthetic-digest", "state": "attached", "issue_id": issue, "attached_at": testutil.Raw("now()")})
	quick := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "status": "failed", "context": `{"type":"quick_create","workspace_id":"` + testWorkspaceID + `","source_context_id":"` + source + `"}`})
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(quick)).Want(200)
	h := *testHandler
	h.Queries = db.New(diagnosticFaultDB{DBTX: testPool, match: "-- name: GetIssueSourceContextByID"})
	testutil.Call(t, h.GetTaskFailureDiagnostic, diagnosticRequest(quick)).Want(500)
	dbfx.Exec(t, `DELETE FROM issue WHERE id=$1`, issue)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(quick)).Want(404)
}

func TestFailureDiagnosticCrossWorkspaceRevocationAndBatch(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic batch", testRuntimeID, testutil.Cols{"permission_mode": "public_to"})
	dbfx.Insert(t, "agent_invocation_target", testutil.Cols{"agent_id": agent, "target_type": "workspace", "target_id": testWorkspaceID})
	issue := dbfx.Issue(t, "diagnostic batch")
	raw := `{"version":1,"reason":"agent_error.unknown","stage":"unknown","evidence_source":"fallback","model_source":"unknown"}`
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "status": "failed", "failure_diagnostic": raw})
	viewer := dbfx.User(t, "diagnostic viewer", "diagnostic-viewer@example.test")
	member := dbfx.Member(t, testWorkspaceID, viewer, "member")
	req := diagnosticRequest(task)
	req.Header.Set("X-User-ID", viewer)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, req).Want(200)
	h := *testHandler
	h.Queries = db.New(diagnosticFaultDB{DBTX: testPool, match: "-- name: ListAgentInvocationTargets"})
	testutil.Call(t, h.GetTaskFailureDiagnostic, req).Want(500)
	summaries, err := testHandler.taskDiagnosticSummaries(req, []pgtype.UUID{parseUUID(task)})
	if err != nil || summaries[task] == nil {
		t.Fatalf("authorized summary missing: %v", err)
	}
	dbfx.Exec(t, `DELETE FROM member WHERE id=$1`, member)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, req).Want(404)
	summaries, err = testHandler.taskDiagnosticSummaries(req, []pgtype.UUID{parseUUID(task)})
	if err != nil || len(summaries) != 0 {
		t.Fatal("revoked summary accessible")
	}
	foreign := dbfx.Workspace(t, "foreign diagnostic", "foreign-diagnostic")
	dbfx.Member(t, foreign, testUserID, "owner")
	cross := diagnosticRequest(task)
	cross.Header.Set("X-Workspace-ID", foreign)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, cross).Want(404)
	testutil.Call(t, testHandler.ListTaskMessagesByUser, cross).Want(404)
}

func TestFailureDiagnosticOptionalPayloadCannotBreakFail(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic callback", testRuntimeID)
	issue := dbfx.Issue(t, "diagnostic callback")
	for _, optional := range []any{nil, "bad", map[string]any{"version": 99}, map[string]any{"version": 1, "reason": "agent_error.unknown", "raw_message": "safe"}} {
		task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "status": "running", "max_attempts": 1})
		req := withURLParam(newRequest("POST", "/api/daemon/tasks/"+task+"/fail", map[string]any{"error": "original error", "failure_reason": "agent_error.unknown", "failure_diagnostic": optional}), "taskId", task)
		testutil.Call(t, testHandler.FailTask, req).Want(200)
		var status, original string
		dbfx.QueryRow(t, `SELECT status,error FROM agent_task_queue WHERE id=$1`, task).Scan(&status, &original)
		if status != "failed" || original != "original error" {
			t.Fatal("optional diagnostic changed failure")
		}
	}
}

func TestFailureDiagnosticHiddenChatAndFault(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic hidden chat", testRuntimeID)
	session := dbfx.ChatSession(t, agent)
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "chat_session_id": session, "status": "failed"})
	dbfx.Exec(t, `UPDATE chat_session SET explicitly_created_at=NULL WHERE id=$1`, session)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(404)
	dbfx.Exec(t, `UPDATE chat_session SET explicitly_created_at=now() WHERE id=$1`, session)
	h := *testHandler
	h.Queries = db.New(diagnosticFaultDB{DBTX: testPool, match: "-- name: GetPublicChatSessionInWorkspace"})
	testutil.Call(t, h.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(500)
	testutil.Call(t, h.ListTaskMessagesByUser, diagnosticRequest(task)).Want(500)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(200)
	dbfx.Exec(t, `DELETE FROM agent WHERE id=$1`, agent)
	testutil.Call(t, testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).Want(404)
}

func TestFailureDiagnosticSummaryMatchesEveryAuthorizedList(t *testing.T) {
	agent := dbfx.Agent(t, "diagnostic same snapshot", testRuntimeID)
	issue := dbfx.Issue(t, "diagnostic same snapshot")
	session := dbfx.ChatSession(t, agent)
	raw := `{"version":1,"reason":"agent_error.missing_config","detail_code":"provider_not_configured","stage":"model_resolution","evidence_source":"structured_error","model_source":"runtime_default","resolved_model":"private-model","raw_message":"private-raw"}`
	task := dbfx.Task(t, agent, testutil.Cols{"runtime_id": testRuntimeID, "issue_id": issue, "chat_session_id": session, "status": "failed", "failure_diagnostic": raw})
	dbfx.Insert(t, "chat_message", testutil.Cols{"chat_session_id": session, "role": "assistant", "content": "failed", "task_id": task, "failure_reason": "agent_error.unknown"})
	item := dbfx.Insert(t, "inbox_item", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": testUserID, "type": "quick_create_failed", "severity": "action_required", "title": "failed", "details": `{"task_id":"` + task + `"}`})
	call := func(fn http.HandlerFunc, req *http.Request) *testutil.Response {
		return testutil.Call(t, middleware.RequireWorkspaceMember(testHandler.Queries)(fn).ServeHTTP, req).Want(200)
	}
	var detail TaskFailureDiagnosticResponse
	call(testHandler.GetTaskFailureDiagnostic, diagnosticRequest(task)).JSON(&detail)
	expected, _ := json.Marshal(detail.Task.FailureDiagnosticSummary)
	var tasks []AgentTaskResponse
	call(testHandler.ListTasksByIssue, withURLParam(newRequest("GET", "/api/issues/"+issue+"/tasks", nil), "id", issue)).JSON(&tasks)
	if len(tasks) != 1 {
		t.Fatalf("tasks=%d", len(tasks))
	}
	var chats []ChatMessageResponse
	call(testHandler.ListChatMessages, withURLParam(newRequest("GET", "/api/chat/sessions/"+session+"/messages", nil), "sessionId", session)).JSON(&chats)
	if len(chats) != 1 {
		t.Fatalf("messages=%d", len(chats))
	}
	var inbox []InboxItemResponse
	call(testHandler.ListInbox, newRequest("GET", "/api/inbox", nil)).JSON(&inbox)
	var inboxSummary *protocol.FailureDiagnosticSummary
	for _, row := range inbox {
		if row.ID == item {
			inboxSummary = row.FailureDiagnosticSummary
		}
	}
	for _, summary := range []*protocol.FailureDiagnosticSummary{tasks[0].FailureDiagnosticSummary, chats[0].FailureDiagnosticSummary, inboxSummary} {
		got, _ := json.Marshal(summary)
		if string(got) != string(expected) || summary == nil {
			t.Fatalf("summary drift: %s != %s", got, expected)
		}
		if strings.Contains(string(got), "private-") {
			t.Fatal("summary leaked content")
		}
	}
}
