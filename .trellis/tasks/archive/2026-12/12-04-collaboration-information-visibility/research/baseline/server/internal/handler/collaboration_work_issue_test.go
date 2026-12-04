package handler

import (
	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"net/http"
	"strings"
	"testing"
)

func TestPersonalWorkHTTPPrivateAtomicCreation(t *testing.T) {
	h, fx, creator, actor, issue := deliveryHTTPFixture(t)
	target := fx.Workspace(t, "Handler development", "personal-http-"+uuid.NewString())
	fx.Member(t, target, actor, "owner")
	targetFX := testutil.New(testPool, target, actor)
	agent := targetFX.Agent(t, "Handler agent", "", testutil.Cols{"permission_mode": "private"})
	fx.Cleanup(t, `DELETE FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, issue)
	fx.Cleanup(t, `DELETE FROM issue WHERE workspace_id=$1`, target)
	body := collaborationEditBodyValues()
	body["request_id"] = uuid.NewString()
	body["target_workspace_id"] = target
	body["agent_id"] = agent
	body["title"] = "Reviewed title"
	body["description"] = "Confirmed text" + strings.Repeat("中文", 12000)
	body["status"] = "backlog"
	body["priority"] = "none"
	post := func(body any, as string) *testutil.Response {
		return testutil.Call(t, h.CreatePersonalWorkIssue, deliveryHTTPRequest("POST", issue, "/my-work-issue", as, "", body))
	}
	get := func(as string) *testutil.Response {
		return testutil.Call(t, h.GetPersonalWorkIssue, deliveryHTTPRequest("GET", issue, "/my-work-issue", as, "", nil))
	}
	if get(actor).Want(200).Map()["state"] != "create" {
		t.Fatal("missing create state")
	}
	var first service.CollaborationWorkIssueView
	post(body, actor).Want(201).JSON(&first)
	if first.WorkIssue == nil || first.WorkIssue.WorkspaceID != target || strings.HasPrefix(first.WorkIssue.Identifier, "-") {
		t.Fatalf("wrong target: %+v", first)
	}
	post(body, actor).Want(200)
	get(creator).Want(404)
	outsider := fx.User(t, "Target-only reader", uuid.NewString()+"@example.test")
	fx.Member(t, target, outsider, "member")
	reverse := func(as string) *testutil.Response {
		r := deliveryHTTPRequest(http.MethodGet, first.WorkIssue.ID, "/my-collaboration", as, "", nil)
		r.Header.Set("X-Workspace-ID", target)
		r.Header.Set("X-User-ID", as)
		return testutil.Call(t, h.GetWorkIssueCollaboration, r)
	}
	reverse(actor).Want(200)
	if body := reverse(outsider).Want(200).Text(); strings.TrimSpace(body) != "null" {
		t.Fatalf("another target member must not learn whether a personal mapping exists: %s", body)
	}
	if get(outsider).Want(404).Map()["code"] != "not_found" {
		t.Fatal("source disclosure")
	}
	for _, field := range []string{"source_comment_id", "attachment_ids", "creator_id", "parent_issue_id"} {
		body[field] = "not-allowed"
		post(body, actor).Want(400)
		delete(body, field)
	}
	body["title"] = "Changed input"
	if post(body, actor).Want(409).Map()["code"] != "idempotency_conflict" {
		t.Fatal("reused request changed content")
	}
	body["title"] = "Reviewed title"
	body["request_id"] = uuid.NewString()
	if post(body, actor).Want(409).Map()["code"] != "work_issue_exists" {
		t.Fatal("different request duplicated")
	}
	if fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, target) != 1 {
		t.Fatal("HTTP retry duplicated ordinary task")
	}
}

func TestPersonalWorkHTTPAbsentReverseMappingIsAnAuthorizedEmptyRead(t *testing.T) {
	h, fx, _, actor, _ := deliveryHTTPFixture(t)
	target := fx.Workspace(t, "Ordinary development", "personal-empty-"+uuid.NewString())
	fx.Member(t, target, actor, "member")
	targetFX := testutil.New(testPool, target, actor)
	ordinary := targetFX.Issue(t, "No personal collaboration", nil)
	outsider := fx.User(t, "No target access", uuid.NewString()+"@example.test")
	read := func(id, as string) *testutil.Response {
		r := deliveryHTTPRequest(http.MethodGet, id, "/my-collaboration", as, "", nil)
		r.Header.Set("X-Workspace-ID", target)
		r.Header.Set("X-User-ID", as)
		return testutil.Call(t, h.GetWorkIssueCollaboration, r)
	}
	if body := read(ordinary, actor).Want(200).Text(); strings.TrimSpace(body) != "null" {
		t.Fatalf("ordinary issue without a personal mapping should return JSON null: %s", body)
	}
	read(ordinary, outsider).Want(404)
	read(uuid.NewString(), actor).Want(404)
}
func TestPersonalWorkHTTPRechecksAgentInvocationAndMembership(t *testing.T) {
	h, fx, _, actor, issue := deliveryHTTPFixture(t)
	target := fx.Workspace(t, "Restricted target", "personal-perm-"+uuid.NewString())
	fx.Member(t, target, actor, "member")
	owner := fx.User(t, "Agent owner", uuid.NewString()+"@example.test")
	fx.Member(t, target, owner, "owner")
	targetFX := testutil.New(testPool, target, owner)
	agent := targetFX.Agent(t, "Private agent", "")
	body := collaborationEditBodyValues()
	body["request_id"] = uuid.NewString()
	body["target_workspace_id"] = target
	body["agent_id"] = agent
	body["title"] = "Attempt private agent"
	body["status"] = "backlog"
	call := func() {
		testutil.Call(t, h.CreatePersonalWorkIssue, deliveryHTTPRequest("POST", issue, "/my-work-issue", actor, "", body)).Want(403)
	}
	call()
	fx.Exec(t, `UPDATE agent SET owner_id=$2 WHERE id=$1`, agent, actor)
	fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, target, actor)
	call()
	if fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, target) != 0 || fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, issue) != 0 {
		t.Fatal("denied creation committed work")
	}
}
