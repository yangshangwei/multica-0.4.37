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

func TestPersonalWorkHTTPInputsNegotiationAndProject(t *testing.T) {
	h, fx, _, actor, issue := deliveryHTTPFixture(t)
	target := fx.Workspace(t, "Inputs target", "inputs-"+uuid.NewString())
	fx.Member(t, target, actor, "owner")
	targetFX := testutil.New(testPool, target, actor)
	agent := targetFX.Agent(t, "Inputs agent", "")
	project := targetFX.Project(t, "Chosen project")
	fx.Cleanup(t, `DELETE FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, issue)
	fx.Cleanup(t, `DELETE FROM issue WHERE workspace_id=$1`, target)
	body := collaborationEditBodyValues()
	body["request_id"], body["target_workspace_id"], body["agent_id"] = uuid.NewString(), target, agent
	body["title"], body["description"], body["status"], body["priority"] = "Explicit project", "Only reviewed text", "backlog", "none"
	body["project_id"], body["source_refs"] = project, []any{}
	get := testutil.Call(t, h.GetPersonalWorkIssue, deliveryHTTPRequest("GET", issue, "/my-work-issue", actor, "", nil)).Want(200).Map()
	if get["personal_work_issue_version"] != float64(1) || get["personal_work_inputs_version"] != float64(1) {
		t.Fatalf("missing additive input capability: %v", get)
	}
	post := func(version string) *testutil.Response {
		r := deliveryHTTPRequest("POST", issue, "/my-work-issue", actor, "", body)
		if version != "" {
			r.Header.Set("X-Multica-Personal-Work-Inputs-Version", version)
		}
		return testutil.Call(t, h.CreatePersonalWorkIssue, r)
	}
	post("").Want(400)
	post("2").Want(400)
	first := post("1").Want(201).Map()
	if first["inputs_receipt"].(map[string]any)["outcome"] != "created" {
		t.Fatalf("missing sealed success: %v", first)
	}
	work := first["work_issue"].(map[string]any)
	if work["project_id"] != project || fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND project_id=$2`, work["id"], project) != 1 {
		t.Fatalf("project not applied: %v", work)
	}
	post("1").Want(200)
	delete(body, "project_id")
	delete(body, "source_refs")
	if post("").Want(409).Map()["code"] != "idempotency_conflict" {
		t.Fatal("v1 bypassed extension request fence")
	}
}

func TestPersonalWorkHTTPInputsRefusalRecovery(t *testing.T) {
	h, fx, _, actor, issue := deliveryHTTPFixture(t)
	target := fx.Workspace(t, "Refusal target", "refused-"+uuid.NewString())
	fx.Member(t, target, actor, "owner")
	targetFX := testutil.New(testPool, target, actor)
	agent := targetFX.Agent(t, "Refusal agent", "")
	body := collaborationEditBodyValues()
	key := uuid.NewString()
	body["request_id"], body["target_workspace_id"], body["agent_id"] = key, target, agent
	body["title"], body["status"], body["project_id"] = "Source refusal", "backlog", nil
	body["source_refs"] = []any{map[string]any{"kind": "memory", "version": "1", "sha256": strings.Repeat("a", 64)}}
	post := func() *testutil.Response {
		r := deliveryHTTPRequest("POST", issue, "/my-work-issue", actor, "", body)
		r.Header.Set("X-Multica-Personal-Work-Inputs-Version", "1")
		return testutil.Call(t, h.CreatePersonalWorkIssue, r)
	}
	refusal := post().Want(409).Map()
	if refusal["state"] != "create" || refusal["code"] != "source_unavailable" || refusal["request_id"] != key {
		t.Fatalf("wrong sealed refusal: %v", refusal)
	}
	r := deliveryHTTPRequest("GET", issue, "/my-work-issue/operations/"+key, actor, key, nil)
	recovery := testutil.Call(t, h.GetPersonalWorkIssue, r).Want(200).Map()
	if recovery["inputs_receipt"].(map[string]any)["outcome"] != "refused" || recovery["inputs_receipt"].(map[string]any)["issue_id"] != issue || recovery["request_id"] != key {
		t.Fatalf("original refusal recovery mismatch: %v", recovery)
	}
	post().Want(409)
	if fx.Count(t, `SELECT count(*) FROM collaboration_operation WHERE scope_id=$1 AND actor_user_id=$2 AND request_id=$3 AND completed_at IS NOT NULL`, issue, actor, key) != 1 {
		t.Fatal("refusal was not sealed exactly once")
	}
	if fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, target) != 0 {
		t.Fatal("refusal created task")
	}
	for _, bad := range []any{nil, []any{map[string]any{"kind": "memory", "version": "1", "sha256": strings.Repeat("a", 64), "private_field": "x"}}, []any{map[string]any{"kind": "run_record", "version": "1", "sha256": strings.Repeat("a", 64)}}} {
		body["source_refs"] = bad
		post().Want(400)
	}
	body["request_id"], body["source_refs"], body["status"] = uuid.NewString(), []any{}, "removed_custom_status"
	missingStatus := post().Want(409).Map()
	if missingStatus["inputs_receipt"].(map[string]any)["code"] != "status_unavailable" {
		t.Fatalf("removed status stranded request: %v", missingStatus)
	}
}
