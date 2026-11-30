package service

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// collaborationStageFixture is one collaboration root inside a project. The
// stage policy is switched on only through the real policy revision service.
type collaborationStageFixture struct {
	*collaborationQueueFixture
	project                    string
	reviewer, qa, release      string
	policyRevision             int64
	reviewerCtx, handlerCtx    context.Context
	qaCtx, releaseCtx, machine context.Context
}

func stageCredential(user string) ArtifactCredentialSnapshot {
	return ArtifactCredentialSnapshot{Principal: auth.AuthenticatedPrincipal{UserID: user, Kind: auth.CredentialJWT, ExpiresAt: time.Now().Add(time.Hour)}}
}

func newCollaborationStageFixture(t *testing.T) *collaborationStageFixture {
	t.Helper()
	base := newCollaborationFixture(t)
	base.ctx = auth.WithAuthenticatedPrincipal(base.ctx, stageCredential(base.creator).Principal)
	if err := base.svc.Queries.SeedIssueStatusEntries(base.ctx, util.MustParseUUID(base.workspace)); err != nil {
		t.Fatal(err)
	}
	base.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, base.workspace)
	project := base.fx.Project(t, "Stage governed project")
	p := base.params(t)
	p.ProjectID = util.MustParseUUID(project)
	issue, err := base.svc.Create(base.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	fx := base.fx
	for _, statement := range []string{
		`DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`,
		`DELETE FROM issue_handoff WHERE issue_id=$1`,
	} {
		fx.Cleanup(t, statement, issue.Issue.ID)
	}
	for _, table := range []string{"collaboration_stage_child", "collaboration_stage_revocation", "collaboration_stage_decision", "collaboration_stage_candidate", "collaboration_stage_role", "collaboration_stage_task", "project_stage_policy"} {
		fx.Cleanup(t, `DELETE FROM `+table+` WHERE workspace_id=$1`, base.workspace)
	}
	fx.Cleanup(t, `DELETE FROM agent_task_queue WHERE issue_id IN (SELECT id FROM issue WHERE workspace_id=$1)`, base.workspace)
	f := &collaborationStageFixture{collaborationQueueFixture: &collaborationQueueFixture{collaborationFixture: base, issue: issue}, project: project}
	suffix := strings.ReplaceAll(uuid.NewString(), "-", "")
	f.reviewer = fx.User(t, "Code reviewer", "reviewer-"+suffix+"@example.test")
	f.qa = fx.User(t, "QA approver", "qa-"+suffix+"@example.test")
	f.release = fx.User(t, "Release approver", "release-"+suffix+"@example.test")
	fx.Cleanup(t, `DELETE FROM collaboration_account_fence WHERE user_id=ANY($1::uuid[])`, []string{f.reviewer, f.qa, f.release})
	for _, user := range []string{f.reviewer, f.qa, f.release} {
		if _, err := f.svc.InviteParticipant(f.ctx, CollaborationParticipantParams{CollaborationWorkflowRequest: f.req(t, f.ctx), TargetUserID: util.MustParseUUID(user)}); err != nil {
			t.Fatal(err)
		}
	}
	f.handlerCtx = auth.WithAuthenticatedPrincipal(context.Background(), stageCredential(f.handler).Principal)
	f.reviewerCtx = auth.WithAuthenticatedPrincipal(context.Background(), stageCredential(f.reviewer).Principal)
	f.qaCtx = auth.WithAuthenticatedPrincipal(context.Background(), stageCredential(f.qa).Principal)
	f.releaseCtx = auth.WithAuthenticatedPrincipal(context.Background(), stageCredential(f.release).Principal)
	f.machine = auth.WithAuthenticatedPrincipal(context.Background(), auth.AuthenticatedPrincipal{UserID: f.creator, Kind: auth.CredentialTask})
	return f
}

// req reads the actor's current observations, as a client would before a write.
func (f *collaborationStageFixture) req(t *testing.T, ctx context.Context) CollaborationWorkflowRequest {
	t.Helper()
	access, err := f.svc.ResolveIssueAccess(ctx, nil, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationWorkflowRequest{CollaborationQueueRequest: CollaborationQueueRequest{IssueID: f.issue.Issue.ID, RequestID: uuid.NewString(),
		ExpectedLifecycleEpoch: access.LifecycleEpoch, ExpectedParticipantEpoch: access.ParticipantEpoch.Int64, ExpectedAccountEpoch: access.AccountEpoch.Int64},
		ExpectedCollaborationRevision: access.Revision}
}

func (f *collaborationStageFixture) revise(t *testing.T, enabled bool) {
	t.Helper()
	receipt, err := f.svc.ReviseStagePolicy(f.ctx, StagePolicyRevisionParams{WorkspaceID: util.MustParseUUID(f.workspace), ProjectID: util.MustParseUUID(f.project),
		RequestID: uuid.NewString(), ExpectedRevision: f.policyRevision, Enabled: enabled, Reason: "test policy revision", Credential: stageCredential(f.creator)})
	if err != nil {
		t.Fatal(err)
	}
	f.policyRevision++
	if receipt.StageConfirmation.PolicyRevision != stageVersion(f.policyRevision) {
		t.Fatalf("policy revision receipt: %+v", receipt)
	}
}

func (f *collaborationStageFixture) roleSet() CollaborationStageRoleSet {
	id := util.MustParseUUID
	return CollaborationStageRoleSet{BusinessOwner: id(f.creator), Implementer: id(f.handler), ProductApprover: id(f.creator),
		CodeReviewer: id(f.reviewer), QAApprover: id(f.qa), ReleaseApprover: id(f.release)}
}

func (f *collaborationStageFixture) view(t *testing.T) CollaborationStageView {
	t.Helper()
	view, err := f.svc.StageView(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	return view
}

// configure seeds a retained pre-retirement role ledger for ordinary child/read
// regressions. Public collaboration stage writers are permanently unavailable.
func (f *collaborationStageFixture) configure(t *testing.T) int64 {
	t.Helper()
	current := f.stageInt(t, `SELECT COALESCE((SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1),0)`)
	access, err := f.svc.ResolveIssueAccess(f.ctx, nil, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	roles := f.roleSet()
	_, err = f.svc.Queries.CreateCollaborationStageRole(f.ctx, db.CreateCollaborationStageRoleParams{IssueID: f.issue.Issue.ID, WorkspaceID: util.MustParseUUID(f.workspace), Revision: current + 1,
		BusinessOwnerUserID: roles.BusinessOwner, ImplementerUserID: roles.Implementer, ProductApproverUserID: roles.ProductApprover, CodeReviewerUserID: roles.CodeReviewer, QaApproverUserID: roles.QAApprover, ReleaseApproverUserID: roles.ReleaseApprover,
		PolicyRevision: f.policyRevision, LifecycleEpoch: access.LifecycleEpoch, ConfiguredBy: util.MustParseUUID(f.creator), OperationID: util.MustParseUUID(uuid.NewString())})
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `INSERT INTO collaboration_stage_task (issue_id,workspace_id,role_revision) VALUES ($1,$2,$3) ON CONFLICT(issue_id) DO UPDATE SET role_revision=$3`, f.issue.Issue.ID, f.workspace, current+1)
	return current + 1
}

func (f *collaborationStageFixture) stageInt(t *testing.T, query string) int64 {
	t.Helper()
	var value int64
	f.fx.QueryRow(t, query, f.issue.Issue.ID).Scan(&value)
	return value
}

// confirmScope imports historical scope facts; it does not call a retired writer.
func (f *collaborationStageFixture) confirmScope(t *testing.T, children ...CollaborationStageScopeChild) CollaborationWorkflowReceipt {
	t.Helper()
	access, err := f.svc.ResolveIssueAccess(f.ctx, nil, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	decision := util.MustParseUUID(uuid.NewString())
	_, err = f.svc.Queries.CreateCollaborationStageDecision(f.ctx, db.CreateCollaborationStageDecisionParams{DecisionID: decision, IssueID: f.issue.Issue.ID, WorkspaceID: util.MustParseUUID(f.workspace), Step: "scope", Decision: "confirmed", RoleRevision: f.stageInt(t, `SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1`), PolicyRevision: f.policyRevision, LifecycleEpoch: access.LifecycleEpoch, ActorUserID: util.MustParseUUID(f.creator), ParticipantEpoch: access.ParticipantEpoch.Int64, AccountEpoch: access.AccountEpoch.Int64, CredentialKind: "jwt", Reason: "Retained historical scope", Payload: []byte(`{}`), OperationID: util.MustParseUUID(uuid.NewString())})
	if err != nil {
		t.Fatal(err)
	}
	for _, child := range children {
		p := db.ConfirmCollaborationStageChildParams{ChildIssueID: child.IssueID, RootIssueID: f.issue.Issue.ID, WorkspaceID: util.MustParseUUID(f.workspace), DecisionID: decision, LifecycleEpoch: access.LifecycleEpoch}
		if child.Code != nil {
			p.CodeProvider = pgtype.Text{String: child.Code.Provider, Valid: true}
			p.CodePullRequestID = child.Code.PullRequestID
			p.CodeHeadSha = pgtype.Text{String: child.Code.HeadSHA, Valid: true}
		}
		if _, err = f.svc.Queries.ConfirmCollaborationStageChild(f.ctx, p); err != nil {
			t.Fatal(err)
		}
	}
	_, err = f.svc.Queries.SetCollaborationStageScope(f.ctx, db.SetCollaborationStageScopeParams{DecisionID: decision, IssueID: f.issue.Issue.ID, ExpectedScopeRevision: f.stageInt(t, `SELECT scope_revision FROM collaboration_stage_task WHERE issue_id=$1`)})
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationWorkflowReceipt{Code: "stage_scope_confirmed", StageConfirmation: &CollaborationStageConfirmation{DecisionID: util.UUIDToString(decision)}}
}

func stageContent(titles ...string) collaboration.StageProposalContent {
	content := collaboration.StageProposalContent{Summary: "Split the delivery"}
	for _, title := range titles {
		content.Children = append(content.Children, collaboration.StageProposalChild{Title: title, Description: "Scope of " + title, Priority: "medium"})
	}
	return content
}

func (f *collaborationStageFixture) propose(t *testing.T, ctx context.Context, titles ...string) CollaborationStageConfirmation {
	t.Helper()
	receipt, err := f.svc.CreateStageProposal(ctx, CollaborationStageProposalParams{CollaborationWorkflowRequest: f.req(t, ctx),
		ExpectedPolicyRevision: f.policyRevision, Content: stageContent(titles...), Source: CollaborationStageProposalSource{Kind: "manual"}})
	if err != nil || receipt.Code != "stage_proposal_created" || receipt.StageConfirmation == nil || !receipt.StageConfirmation.valid(stageKindCreateProposal) {
		t.Fatalf("create proposal: %+v %v", receipt, err)
	}
	return *receipt.StageConfirmation
}

func stageRef(c CollaborationStageConfirmation) CollaborationStageCandidateRef {
	version := int64(0)
	for _, digit := range c.Version {
		version = version*10 + int64(digit-'0')
	}
	return CollaborationStageCandidateRef{CandidateID: util.MustParseUUID(c.CandidateID), Version: version, ContentDigest: c.ContentDigest}
}

func (f *collaborationStageFixture) decision(t *testing.T, ctx context.Context, c CollaborationStageConfirmation, decision, reason string) CollaborationStageDecisionParams {
	t.Helper()
	return CollaborationStageDecisionParams{CollaborationWorkflowRequest: f.req(t, ctx), ExpectedPolicyRevision: f.policyRevision,
		ExpectedRoleRevision: f.stageInt(t, `SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1`),
		ProposalID:           util.MustParseUUID(c.ProposalID), Candidate: stageRef(c), Decision: decision, Reason: reason}
}

func (f *collaborationStageFixture) children(t *testing.T) int {
	t.Helper()
	return f.fx.Count(t, `SELECT count(*) FROM issue WHERE parent_issue_id=$1`, f.issue.Issue.ID)
}

func (f *collaborationStageFixture) stageRows(t *testing.T) string {
	t.Helper()
	var snapshot string
	f.fx.QueryRow(t, `SELECT jsonb_build_object(
 'task',(SELECT jsonb_agg(to_jsonb(x)-'updated_at') FROM collaboration_stage_task x WHERE issue_id=$1),
 'roles',(SELECT count(*) FROM collaboration_stage_role WHERE issue_id=$1),
 'candidates',(SELECT count(*) FROM collaboration_stage_candidate WHERE issue_id=$1),
 'decisions',(SELECT count(*) FROM collaboration_stage_decision WHERE issue_id=$1),
 'children',(SELECT jsonb_agg(to_jsonb(x)-'updated_at' ORDER BY child_issue_id) FROM collaboration_stage_child x WHERE root_issue_id=$1),
 'issues',(SELECT count(*) FROM issue WHERE parent_issue_id=$1),
 'tasks',(SELECT count(*) FROM agent_task_queue WHERE issue_id IN (SELECT id FROM issue WHERE parent_issue_id=$1)),
 'events',(SELECT count(*) FROM collaboration_event WHERE issue_id=$1))::text`, f.issue.Issue.ID).Scan(&snapshot)
	return snapshot
}

func TestStagePolicyRevisionCASAuthorityAndOriginalKey(t *testing.T) {
	f := newCollaborationStageFixture(t)
	ws, project := util.MustParseUUID(f.workspace), util.MustParseUUID(f.project)
	params := func(user string, expected int64, enabled bool) StagePolicyRevisionParams {
		return StagePolicyRevisionParams{WorkspaceID: ws, ProjectID: project, RequestID: uuid.NewString(), ExpectedRevision: expected, Enabled: enabled,
			Reason: "enable the fixed stage contract", Credential: stageCredential(user)}
	}
	policyRows := func() int {
		return f.fx.Count(t, `SELECT count(*) FROM project_stage_policy WHERE project_id=$1`, f.project)
	}
	initial, err := f.svc.GetStagePolicy(f.ctx, ws, project, stageCredential(f.creator))
	if err != nil || initial.PolicyRevision != "0" || initial.Enabled || initial.CreatedBy != nil {
		t.Fatalf("absent policy is not virtual revision 0/disabled: %+v %v", initial, err)
	}
	member := f.fx.User(t, "Plain member", "member-"+strings.ReplaceAll(uuid.NewString(), "-", "")+"@example.test")
	f.fx.Member(t, f.workspace, member, "member")
	task := stageCredential(f.creator)
	task.Principal.Kind = auth.CredentialTask
	agentActor := stageCredential(f.creator)
	agentActor.Principal.AgentActor = true
	expired := stageCredential(f.creator)
	expired.Principal.ExpiresAt = time.Now().Add(-time.Minute)
	for name, tc := range map[string]struct {
		credential ArtifactCredentialSnapshot
		code       string
	}{
		"member": {stageCredential(member), "stage_policy_management_denied"}, "outsider": {stageCredential(f.outsider), "stage_policy_denied"},
		"external_handler": {stageCredential(f.handler), "stage_policy_denied"}, "task_token": {task, "stage_policy_denied"},
		"agent_actor": {agentActor, "stage_policy_denied"}, "expired": {expired, "stage_policy_denied"},
	} {
		p := params(f.creator, 0, true)
		p.Credential = tc.credential
		if _, err := f.svc.ReviseStagePolicy(f.ctx, p); !collaborationErrorCode(err, tc.code) || policyRows() != 0 {
			t.Fatalf("%s wrote or was not refused with %s: %v", name, tc.code, err)
		}
	}
	blank := params(f.creator, 0, true)
	blank.Reason = "  "
	if _, err = f.svc.ReviseStagePolicy(f.ctx, blank); !collaborationErrorCode(err, "invalid_stage_policy_request") {
		t.Fatalf("blank reason accepted: %v", err)
	}
	before := f.stageRows(t)
	enable := params(f.creator, 0, true)
	first, err := f.svc.ReviseStagePolicy(f.ctx, enable)
	if err != nil || first.Code != "stage_policy_revised" || first.StageConfirmation.Action != "revise_policy" || first.StageConfirmation.PolicyRevision != "1" ||
		first.StageConfirmation.Enabled == nil || !*first.StageConfirmation.Enabled || first.StageConfirmation.IssueID != "" || first.StageConfirmation.ProjectID != f.project {
		t.Fatalf("enable revision: %+v %v", first, err)
	}
	if f.stageRows(t) != before {
		t.Fatal("enabling assigned roles, approved children or started work")
	}
	replay, err := f.svc.ReviseStagePolicy(f.ctx, enable)
	if err != nil || replay != first && (replay.Code != first.Code || replay.StageConfirmation.PolicyRevision != "1") || policyRows() != 1 {
		t.Fatalf("original key created another revision: %+v %v", replay, err)
	}
	changed := enable
	changed.Reason = "a different intent"
	if _, err = f.svc.ReviseStagePolicy(f.ctx, changed); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("changed body reused the original key: %v", err)
	}
	if _, err = f.svc.ReviseStagePolicy(f.ctx, params(f.creator, 0, false)); !collaborationErrorCode(err, "stage_policy_revision_conflict") || policyRows() != 1 {
		t.Fatalf("stale revision wrote: %v", err)
	}
	if _, err = f.fx.Pool.Exec(f.ctx, `UPDATE project_stage_policy SET enabled=false WHERE project_id=$1`, f.project); err == nil {
		t.Fatal("a policy revision was rewritten in place")
	}
	recovered, err := f.svc.GetStagePolicyOperation(f.ctx, ws, project, stageCredential(f.creator), enable.RequestID)
	if err != nil || recovered.StageConfirmation.PolicyRevision != "1" {
		t.Fatalf("original key recovery: %+v %v", recovered, err)
	}
	if _, err = f.svc.GetStagePolicyOperation(f.ctx, ws, project, stageCredential(f.creator), uuid.NewString()); !collaborationErrorCode(err, "stage_policy_operation_not_found") {
		t.Fatalf("unknown key inferred a result: %v", err)
	}
	disable := params(f.creator, 1, false)
	second, err := f.svc.ReviseStagePolicy(f.ctx, disable)
	if err != nil || second.StageConfirmation.PolicyRevision != "2" || *second.StageConfirmation.Enabled {
		t.Fatalf("explicit disable: %+v %v", second, err)
	}
	// The first key still describes its own revision, not the current value.
	recovered, err = f.svc.GetStagePolicyOperation(f.ctx, ws, project, stageCredential(f.creator), enable.RequestID)
	if err != nil || recovered.StageConfirmation.PolicyRevision != "1" || !*recovered.StageConfirmation.Enabled {
		t.Fatalf("recovery inferred from the current policy: %+v %v", recovered, err)
	}
	current, err := f.svc.GetStagePolicy(f.ctx, ws, project, stageCredential(member))
	if err != nil || current.PolicyRevision != "2" || current.Enabled || current.Reason == "" {
		t.Fatalf("member read: %+v %v", current, err)
	}
	// Losing administration keeps the original receipt but grants no new write.
	f.fx.Exec(t, `UPDATE member SET role='member' WHERE workspace_id=$1 AND user_id=$2`, f.workspace, f.creator)
	if replay, err = f.svc.ReviseStagePolicy(f.ctx, disable); err != nil || replay.StageConfirmation.PolicyRevision != "2" {
		t.Fatalf("former admin lost the original receipt: %+v %v", replay, err)
	}
	if _, err = f.svc.ReviseStagePolicy(f.ctx, params(f.creator, 2, true)); !collaborationErrorCode(err, "stage_policy_management_denied") || policyRows() != 2 {
		t.Fatalf("former admin wrote a revision: %v", err)
	}
	other := f.fx.Insert(t, "project", testutil.Cols{"workspace_id": f.fx.Workspace(t, "Elsewhere", "elsewhere-"+strings.ReplaceAll(uuid.NewString(), "-", "")), "title": "Foreign", "status": "planned", "priority": "none"})
	if _, err = f.svc.GetStagePolicy(f.ctx, ws, util.MustParseUUID(other), stageCredential(member)); !collaborationErrorCode(err, "stage_policy_project_not_found") {
		t.Fatalf("foreign project resolved: %v", err)
	}
}

// decisionRaw builds a decision for a root that has no role configuration yet.

func stagePgCode(err error) string {
	var pgerr *pgconn.PgError
	if errors.As(err, &pgerr) {
		return pgerr.Code
	}
	return ""
}

var _ = pgtype.UUID{}
var _ = stagePgCode

// A required write that fails after children were created must leave nothing:
// no child prefix, mapping, decision, number or operation row.

// Activation, every stage write and migration 819 must check the same exact
// index and trigger shape; a drifted copy would let one of them pass alone.
func TestStageReadinessPredicateIsSharedWithMigration(t *testing.T) {
	body, err := os.ReadFile(filepath.Join("..", "..", "migrations", "819_collaboration_stage_ready.up.sql"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(body), collaborationStageReadinessSQL) {
		t.Fatal("migration 819 and the runtime readiness predicate differ")
	}
	f := newCollaborationStageFixture(t)
	var ready bool
	if err = f.pool.QueryRow(f.ctx, collaborationStageReadinessSQL).Scan(&ready); err != nil || !ready {
		t.Fatalf("the migrated task database is not stage-ready: %v %v", ready, err)
	}
}
