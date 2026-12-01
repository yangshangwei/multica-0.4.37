package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/collaboration"
	db "github.com/multica-ai/multica/server/pkg/db/generated"

	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

type stageReviewFixture struct {
	*collaborationStageFixture
	child, pr, head string
	artifact        *CollaborationStageArtifactSelection
}

func newStageReviewFixture(t *testing.T) *stageReviewFixture {
	t.Helper()
	f := newCollaborationStageFixture(t)
	principal := func(user string) context.Context {
		return auth.WithAuthenticatedPrincipal(context.Background(), auth.AuthenticatedPrincipal{UserID: user, Kind: auth.CredentialJWT, ExpiresAt: time.Now().Add(time.Hour)})
	}
	f.ctx, f.handlerCtx, f.reviewerCtx, f.qaCtx, f.releaseCtx = principal(f.creator), principal(f.handler), principal(f.reviewer), principal(f.qa), principal(f.release)
	// The designated reviewer explicitly has source access. Participation alone
	// is deliberately insufficient to read/approve private source evidence.
	f.fx.Member(t, f.workspace, f.reviewer, "member")
	child := f.fx.Issue(t, "Synthetic reviewed child", testutil.Cols{"parent_issue_id": f.issue.Issue.ID, "project_id": f.project})
	f.revise(t, true)
	f.configure(t)
	item := stageChildView(t, f.view(t), child)
	f.confirmScope(t, CollaborationStageScopeChild{IssueID: util.MustParseUUID(child), ContentDigest: stageReadableDigest(t, item)})
	head := strings.Repeat("b", 40)
	pr := f.githubPR(t, child, head, false)
	f.fx.Insert(t, "github_installation", testutil.Cols{"workspace_id": f.workspace, "installation_id": int64(1), "account_login": "synthetic-stage", "account_type": "User"})
	f.fx.Exec(t, `UPDATE github_pull_request SET snapshot_head_sha=head_sha,snapshot_fetched_at=clock_timestamp()-interval '1 minute',snapshot_complete=true WHERE id=$1`, pr)
	f.fx.InsertNoID(t, "github_pull_request_check_run", testutil.Cols{"pr_id": pr, "head_sha": head, "ordinal": int32(0), "name": "synthetic unit tests", "status": "completed", "conclusion": "success"}, "pr_id=$1", pr)
	return &stageReviewFixture{collaborationStageFixture: f, child: child, pr: pr, head: head}
}

// code imports a historical candidate while obtaining independent artifact
// evidence from its existing M1 evaluator. No collaboration execution is used.
func (f *stageReviewFixture) code(t *testing.T, supersedes *CollaborationStageCandidateRef) CollaborationStageCandidateRef {
	t.Helper()
	tx, err := f.pool.Begin(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(f.ctx)
	q := db.New(tx)
	child, err := q.GetIssue(f.ctx, util.MustParseUUID(f.child))
	if err != nil {
		t.Fatal(err)
	}
	root, err := q.GetIssue(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	mapping, err := q.GetCollaborationStageChild(f.ctx, child.ID)
	if err != nil {
		t.Fatal(err)
	}
	now, err := q.ArtifactExecutionDatabaseTime(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	pr, source, _, err := loadStageCodeSource(f.ctx, q, child.WorkspaceID, child.ID, CollaborationStageCodeRef{Provider: "github", PullRequestID: util.MustParseUUID(f.pr), HeadSHA: f.head}, now.Time)
	if err != nil {
		t.Fatal(err)
	}
	content := stageCodeContent{ImplementerUserID: f.handler, RoleRevision: f.stageInt(t, `SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1`), Source: source, Baseline: CollaborationStageCodeBaseline{RequirementDigest: collaboration.StageChildContentDigest(root.Title, root.Description.String), ChildIssueID: f.child, ChildSemanticVersion: stageVersion(mapping.SemanticVersion), PullRequest: pr}}
	if f.artifact != nil {
		observed, err := stageArtifactObservation(f.ctx, tx, child, f.artifact.ApprovalID, f.head)
		if err != nil {
			t.Fatal(err)
		}
		content.Source.ArtifactObservation = &observed
		content.Baseline.Artifact = &CollaborationStageArtifactBaseline{ApprovalID: util.UUIDToString(f.artifact.ApprovalID), ArtifactDigest: observed.ArtifactDigest}
	}
	raw, digest, err := stageJSONDigest(content)
	if err != nil {
		t.Fatal(err)
	}
	sourceRaw, _ := json.Marshal(content.Source)
	p := db.CreateCollaborationStageCodeCandidateParams{CandidateID: util.MustParseUUID(uuid.NewString()), IssueID: root.ID, WorkspaceID: root.WorkspaceID, Version: 1, Content: raw, ContentDigest: digest, Source: sourceRaw, LifecycleEpoch: mapping.LifecycleEpoch, SubmittedBy: util.MustParseUUID(f.creator), OperationID: util.MustParseUUID(uuid.NewString())}
	if supersedes != nil {
		p.Version = supersedes.Version + 1
		p.ParentCandidateID = supersedes.CandidateID
	}
	c, err := q.CreateCollaborationStageCodeCandidate(f.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(f.ctx); err != nil {
		t.Fatal(err)
	}
	return CollaborationStageCandidateRef{CandidateID: c.CandidateID, Version: c.Version, ContentDigest: c.ContentDigest}
}

func (f *stageReviewFixture) advanceParams(t *testing.T, c CollaborationStageCandidateRef, target string, decisions ...string) CollaborationStageAdvanceParams {
	t.Helper()
	return CollaborationStageAdvanceParams{CollaborationWorkflowRequest: f.req(t, f.ctx), ExpectedPolicyRevision: f.policyRevision,
		ExpectedRoleRevision: f.stageInt(t, `SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1`), ExpectedStageRevision: f.stageInt(t, `SELECT stage_revision FROM collaboration_stage_task WHERE issue_id=$1`),
		TargetStage: target, Candidate: c, DecisionIDs: append([]string{}, decisions...)}
}

func (f *stageReviewFixture) evidence(t *testing.T, ctx context.Context, c CollaborationStageCandidateRef) CollaborationStageCodeEvidenceView {
	t.Helper()
	view, err := f.svc.StageCodeEvidence(ctx, f.issue.Issue.ID, c.CandidateID)
	if err != nil {
		t.Fatal(err)
	}
	return view
}

func (f *stageReviewFixture) reviewParams(t *testing.T, c CollaborationStageCandidateRef, decision string) CollaborationStageReviewParams {
	t.Helper()
	view := f.evidence(t, f.reviewerCtx, c)
	p := CollaborationStageReviewParams{CollaborationWorkflowRequest: f.req(t, f.reviewerCtx), ExpectedPolicyRevision: f.policyRevision, ExpectedRoleRevision: f.stageInt(t, `SELECT role_revision FROM collaboration_stage_task WHERE issue_id=$1`),
		ExpectedStageRevision: f.stageInt(t, `SELECT stage_revision FROM collaboration_stage_task WHERE issue_id=$1`), Step: "code_review", Decision: decision, Candidate: c, DependsOn: []string{}, Reason: "Synthetic human review"}
	if decision == "approve" {
		expires := view.CheckedAt.Add(5 * time.Minute).Truncate(time.Microsecond)
		p.ExpiresAt = &expires
		p.Evidence.CIDigest = view.Observed.CI.CIDigest
	}
	return p
}

func (f *stageReviewFixture) approved(t *testing.T) (CollaborationStageCandidateRef, CollaborationStageReviewParams, CollaborationWorkflowReceipt) {
	t.Helper()
	c := f.code(t, nil)
	if _, err := f.svc.AdvanceStage(f.ctx, f.advanceParams(t, c, "code_review")); err != nil {
		t.Fatal(err)
	}
	p := f.reviewParams(t, c, "approve")
	r, err := f.svc.DecideStage(f.reviewerCtx, p)
	if err != nil {
		t.Fatal(err)
	}
	return c, p, r
}

func TestStageCodeCandidateDiscoveryEmpty(t *testing.T) {
	f := newCollaborationStageFixture(t)
	f.revise(t, true)
	f.configure(t)
	f.confirmScope(t)
	raw, err := json.Marshal(f.view(t))
	if err != nil {
		t.Fatal(err)
	}
	var view map[string]json.RawMessage
	if err = json.Unmarshal(raw, &view); err != nil {
		t.Fatal(err)
	}
	var candidates struct {
		Items     []json.RawMessage `json:"items"`
		Truncated bool              `json:"truncated"`
	}
	if json.Unmarshal(view["code_candidates"], &candidates) != nil || candidates.Items == nil || len(candidates.Items) != 0 || candidates.Truncated {
		t.Fatalf("stage view has no authoritative empty code-candidate discovery: %s", raw)
	}
}
