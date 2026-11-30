package service

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func (f *collaborationStageFixture) githubPR(t *testing.T, issue, head string, referenceOnly bool) string {
	t.Helper()
	now := time.Now()
	id := f.fx.Insert(t, "github_pull_request", testutil.Cols{"workspace_id": f.workspace, "installation_id": int64(1), "repo_owner": "stage", "repo_name": uuid.NewString(),
		"pr_number": 1, "title": "Private pull request title", "state": "open", "html_url": "https://example.invalid/private", "pr_created_at": now, "pr_updated_at": now, "head_sha": head})
	f.fx.InsertNoID(t, "issue_pull_request", testutil.Cols{"issue_id": issue, "pull_request_id": id, "reference_only": referenceOnly}, "issue_id=$1 AND pull_request_id=$2", issue, id)
	return id
}

func (f *collaborationStageFixture) vcsPR(t *testing.T, issue, head string) string {
	t.Helper()
	now := time.Now()
	id := f.fx.Insert(t, "vcs_pull_request", testutil.Cols{"workspace_id": f.workspace, "connection_id": uuid.NewString(), "provider": "gitlab", "repo_owner": "stage", "repo_name": uuid.NewString(),
		"pr_number": 1, "title": "Private merge request title", "state": "open", "html_url": "https://example.invalid/private", "pr_created_at": now, "pr_updated_at": now, "head_sha": head})
	f.fx.InsertNoID(t, "issue_vcs_pull_request", testutil.Cols{"issue_id": issue, "pull_request_id": id}, "issue_id=$1 AND pull_request_id=$2", issue, id)
	return id
}

func stageChildView(t *testing.T, view CollaborationStageView, issue string) CollaborationStageChildView {
	t.Helper()
	for _, item := range view.Children.Items {
		if item.IssueID == issue {
			return item
		}
	}
	t.Fatalf("child %s is not in the stage view", issue)
	return CollaborationStageChildView{}
}

func stageReadableDigest(t *testing.T, child CollaborationStageChildView) string {
	t.Helper()
	if !child.CanOpen || child.ContentDigest == nil {
		t.Fatal("fixture child is not source-readable")
	}
	return *child.ContentDigest
}

// On first enablement or a reopen the product approver confirms each adopted
// child together with the code version it carries forward. The server accepts
// only a pull request it finds linked to that child with exactly that head.

type stageScopeCodeProbeStarter struct {
	TxStarter
	beforeDecision func()
	needle         string
}

type stageScopeCodeProbeTx struct {
	pgx.Tx
	beforeDecision func()
	needle         string
}

func (s stageScopeCodeProbeStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	needle := s.needle
	if needle == "" {
		needle = "-- name: CreateCollaborationStageDecision "
	}
	return &stageScopeCodeProbeTx{Tx: tx, beforeDecision: s.beforeDecision, needle: needle}, nil
}

func (t *stageScopeCodeProbeTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if strings.Contains(sql, t.needle) {
		t.beforeDecision()
	}
	return t.Tx.QueryRow(ctx, sql, args...)
}

// A connector mutation after the observed head was read must not commit before
// the confirmation does. Both PR rows and association rows need the same fence
// because existing connector writers do not share the child's issue lock.
