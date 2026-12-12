package service

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/featureflag"
)

func seedFeatureReview(t *testing.T) (*securityReturnFixture, *TaskService, string) {
	t.Helper()
	f, s := seedSecurityReturnFixture(t)
	project := f.fx.Project(t, "Feature delivery pilot")
	f.fx.Exec(t, "UPDATE issue SET project_id=$1 WHERE id=$2", project, f.issueID)
	f.fx.Exec(t, "UPDATE squad SET template_key='feature-delivery',template_version=1 WHERE id=$1", f.squad)
	f.fx.Exec(t, "UPDATE agent SET template_key='feature-delivery-lead',template_version=1 WHERE id=$1", f.coordinator)
	f.fx.Exec(t, "UPDATE agent SET template_key='code-reviewer',template_version=2 WHERE id=$1", f.worker)
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", project)
	s.FeatureFlags = featureflag.NewService(featureflag.NewEnvProvider("FF_"))
	return f, s, project
}

func TestFeatureReviewReturnScope(t *testing.T) {
	for _, mode := range []string{"disabled", "other project", "global switch", "missing project", "wrong reviewer", "wrong leader", "guest", "legacy", "revoked", "historical completion"} {
		t.Run(mode, func(t *testing.T) {
			f, s, project := seedFeatureReview(t)
			f.result(t, "comment")
			switch mode {
			case "disabled":
				s.FeatureFlags = nil
			case "other project":
				t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", f.fx.Project(t, "Not selected"))
			case "global switch":
				t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", "true")
			case "missing project":
				f.fx.Exec(t, "UPDATE issue SET project_id=NULL WHERE id=$1", f.issueID)
			case "wrong reviewer":
				f.fx.Exec(t, "UPDATE agent SET template_key='security-reviewer' WHERE id=$1", f.worker)
			case "wrong leader":
				f.fx.Exec(t, "UPDATE agent SET template_key='security-remediation-lead' WHERE id=$1", f.coordinator)
			case "guest":
				f.fx.Exec(t, "UPDATE issue SET assignee_type='member',assignee_id=$1 WHERE id=$2", f.userID, f.issueID)
			case "legacy":
				f.fx.Exec(t, "UPDATE agent SET template_version=1 WHERE id=$1", f.worker)
			case "revoked":
				f.fx.Exec(t, "DELETE FROM squad_member WHERE squad_id=$1 AND member_id=$2", f.squad, f.worker)
			case "historical completion":
				t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", "")
				f.complete(t, s)
				t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", project)
			}
			f.complete(t, s)
			if n := f.fx.Count(t, "SELECT count(*) FROM comment WHERE source_task_id=$1 AND author_type='system' AND type='progress_update'", f.workerTask); n != 0 {
				t.Fatal("unexpected platform return")
			}
			if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND agent_id=$2 AND id<>$3", f.issueID, f.coordinator, f.sourceTask); n != 0 {
				t.Fatal("unexpected leader execution")
			}
		})
	}
}

func TestFeatureReviewReturnIsNotApproval(t *testing.T) {
	for _, mode := range []string{"completed", "progress only", "final failure"} {
		t.Run(mode, func(t *testing.T) {
			f, s, _ := seedFeatureReview(t)
			kind, want := "delegated_result", "Review evidence is available"
			switch mode {
			case "completed":
				f.result(t, "comment")
			case "progress only":
				f.result(t, "progress_update")
				want = "no review result"
			case "final failure":
				kind, want = "delegated_failure", "failed without an automatic retry pending"
			}
			if mode == "final failure" {
				if _, err := s.FailTask(t.Context(), f.workerTask, "review failed", "", "", "", "agent_error.process_failure", false, "", ""); err != nil {
					t.Fatal(err)
				}
			} else {
				f.complete(t, s)
				f.complete(t, s)
			}
			if _, err := s.RecoverPendingDelegatedFailures(t.Context(), 50); err != nil {
				t.Fatal(err)
			}
			var content, status string
			f.fx.QueryRow(t, "SELECT c.content,i.status FROM comment c JOIN issue i ON i.id=c.issue_id WHERE c.source_task_id=$1 AND c.author_type='system' AND c.type='progress_update'", f.workerTask).Scan(&content, &status)
			if !strings.Contains(content, want) || status != "in_progress" {
				t.Fatalf("unexpected return %q at %q", content, status)
			}
			if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE issue_id=$1 AND agent_id=$2 AND is_leader_task AND status='queued' AND trigger_evidence_kind=$3 AND trigger_evidence_ref_id=$4", f.issueID, f.coordinator, kind, f.workerTask); n != 1 {
				t.Fatalf("got %d queued returns", n)
			}
		})
	}
}

func TestFeatureReviewReturnRechecksScope(t *testing.T) {
	for _, phase := range []string{"claim", "start"} {
		t.Run(phase, func(t *testing.T) {
			f, s, _ := seedFeatureReview(t)
			f.result(t, "comment")
			f.complete(t, s)
			var returned string
			f.fx.QueryRow(t, "SELECT id::text FROM agent_task_queue WHERE trigger_evidence_kind='delegated_result' AND trigger_evidence_ref_id=$1", f.workerTask).Scan(&returned)
			f.fx.Exec(t, "UPDATE agent_task_queue SET status='dispatched',dispatched_at=now() WHERE id=$1", returned)
			if phase == "claim" {
				f.fx.Exec(t, "UPDATE issue SET project_id=NULL WHERE id=$1", f.issueID)
				if err := finalizeReturnTestTask(t, s, f, returned); err == nil {
					t.Fatal("claim after project change")
				}
			} else {
				t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", "")
				if _, err := s.StartTask(t.Context(), util.MustParseUUID(returned)); err == nil {
					t.Fatal("started after pilot was disabled")
				}
			}
		})
	}
}

// Interrupt the terminal transaction either before or just after its commit.
type reviewReturnFault struct {
	TxStarter
	loseAck bool
}

type reviewFaultTx struct {
	pgx.Tx
	loseAck bool
}

func (s reviewReturnFault) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return reviewFaultTx{tx, s.loseAck}, nil
}

func (tx reviewFaultTx) QueryRow(ctx context.Context, query string, args ...any) pgx.Row {
	if !tx.loseAck && strings.HasPrefix(query, "-- name: CreateComment :one") {
		return &mockRow{err: pgx.ErrNoRows}
	}
	return tx.Tx.QueryRow(ctx, query, args...)
}

var errReviewCommitLost = errors.New("simulated loss after terminal commit")

func (tx reviewFaultTx) Commit(ctx context.Context) error {
	if err := tx.Tx.Commit(ctx); err != nil {
		return err
	}
	if tx.loseAck {
		return errReviewCommitLost
	}
	return nil
}

func TestFeatureReviewReturnTransaction(t *testing.T) {
	for _, mode := range []string{"completed", "failed"} {
		for _, loseAck := range []bool{false, true} {
			fault := "rollback"
			if loseAck {
				fault = "lost acknowledgement"
			}
			t.Run(mode+"/"+fault, func(t *testing.T) {
				f, s, _ := seedFeatureReview(t)
				f.result(t, "comment")
				submit := func() error {
					if mode == "completed" {
						_, err := s.CompleteTask(t.Context(), f.workerTask, []byte(`{"output":""}`), "", "", "", false, "", "")
						return err
					}
					_, err := s.FailTask(t.Context(), f.workerTask, "review failed", "", "", "", "agent_error.process_failure", false, "", "")
					return err
				}
				s.TxStarter = reviewReturnFault{f.pool, loseAck}
				err := submit()
				s.TxStarter = f.pool
				if loseAck {
					if !errors.Is(err, errReviewCommitLost) {
						t.Fatalf("expected lost acknowledgement, got %v", err)
					}
					if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE id=$1 AND status=$2", f.workerTask, mode); n != 1 {
						t.Fatal("terminal update did not commit")
					}
				} else {
					if err == nil {
						t.Fatal("returned success after signal insert rolled back")
					}
					if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE id=$1 AND status='running'", f.workerTask); n != 1 {
						t.Fatal("terminal update escaped rollback")
					}
					if err := submit(); err != nil {
						t.Fatal(err)
					}
				}
				for range 2 {
					if _, err := s.RecoverPendingDelegatedFailures(t.Context(), 50); err != nil {
						t.Fatal(err)
					}
				}
				if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE agent_id=$1 AND status='queued' AND trigger_evidence_ref_id=$2", f.coordinator, f.workerTask); n != 1 {
					t.Fatalf("got %d recovered leader tasks", n)
				}
			})
		}
	}
}

func TestFeatureReviewReturnOutputOnly(t *testing.T) {
	f, s, _ := seedFeatureReview(t)
	if _, err := s.CompleteTask(t.Context(), f.workerTask, []byte(`{"output":"Must fix: zero no longer uses the original retry limit."}`), "", "", "", false, "", ""); err != nil {
		t.Fatal(err)
	}
	var content string
	f.fx.QueryRow(t, "SELECT content FROM comment WHERE source_task_id=$1 AND author_type='system' AND type='progress_update'", f.workerTask).Scan(&content)
	if !strings.Contains(content, "before completion") {
		t.Fatalf("signal does not distinguish a later fallback: %s", content)
	}
	if n := f.fx.Count(t, "SELECT count(*) FROM comment WHERE source_task_id=$1 AND author_type='agent' AND NOT dispatch_eligible", f.workerTask); n != 1 {
		t.Fatal("expected one inert output comment")
	}
}

func TestFeatureReviewReturnWaitsForRetry(t *testing.T) {
	f, s, _ := seedFeatureReview(t)
	if _, err := s.FailTask(t.Context(), f.workerTask, "task timed out", "", "", "", "timeout", false, "", ""); err != nil {
		t.Fatal(err)
	}
	if n := f.fx.Count(t, "SELECT count(*) FROM agent_task_queue WHERE parent_task_id=$1", f.workerTask); n != 1 {
		t.Fatalf("got %d retries", n)
	}
	if n := f.fx.Count(t, "SELECT count(*) FROM comment WHERE source_task_id=$1 AND author_type='system' AND type='progress_update'", f.workerTask); n != 0 {
		t.Fatal("premature terminal signal while retry pending")
	}
}
