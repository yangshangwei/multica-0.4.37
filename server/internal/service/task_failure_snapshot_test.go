package service

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

func failureSnapshotFixture(t *testing.T) (*testutil.Fixture, *TaskService, string) {
	t.Helper()
	if strings.TrimSpace(os.Getenv("DATABASE_URL")) == "" {
		t.Skip("explicit isolated DATABASE_URL required")
	}
	fx, s, agent, runtime := triageBoundaryFixture(t)
	issue := fx.Issue(t, "failure snapshot")
	task := fx.Task(t, util.UUIDToString(agent), testutil.Cols{"issue_id": issue, "runtime_id": runtime, "status": "running", "max_attempts": 1})
	return fx, s, task
}

func failWithSnapshot(t *testing.T, s *TaskService, id string, d *protocol.FailureDiagnostic) *db.AgentTaskQueue {
	t.Helper()
	row, err := s.FailTaskWithDiagnostic(t.Context(), util.MustParseUUID(id), "original failure", "original-session", "/original-dir", "", "agent_error.unknown", false, "", "", d)
	if err != nil {
		t.Fatal(err)
	}
	return row
}

func TestFailureSnapshotImmutableAndTerminalFences(t *testing.T) {
	for _, status := range []string{"running", "completed", "cancelled", "failed"} {
		t.Run(status, func(t *testing.T) {
			fx, s, id := failureSnapshotFixture(t)
			fx.Exec(t, `UPDATE agent_task_queue SET status=$1 WHERE id=$2`, status, id)
			d := taskfailure.BasicDiagnostic("first failure", "opencode", "provider/original")
			first := failWithSnapshot(t, s, id, d)
			if status != "running" {
				if first.Status != status || len(first.FailureDiagnostic) > 0 {
					t.Fatal("late callback changed terminal snapshot")
				}
				return
			}
			if first.Error.String != "original failure" || first.FailureReason.String != "agent_error.unknown" || first.SessionID.String != "original-session" {
				t.Fatal("diagnosis changed machine control fields")
			}
			d.ConfiguredModel = "provider/later"
			d.RawMessage = "second failure"
			fx.Exec(t, `UPDATE agent SET runtime_config='{"model":"later"}' WHERE id=$1`, first.AgentID)
			second := failWithSnapshot(t, s, id, d)
			if !bytes.Equal(first.FailureDiagnostic, second.FailureDiagnostic) || !first.CompletedAt.Time.Equal(second.CompletedAt.Time) {
				t.Fatal("duplicate callback overwrote history")
			}
		})
	}
}

func TestFailureSnapshotPrivateAndUnsupported(t *testing.T) {
	for _, private := range []bool{false, true} {
		t.Run(map[bool]string{true: "private", false: "normal"}[private], func(t *testing.T) {
			fx, s, id := failureSnapshotFixture(t)
			if private {
				fx.Exec(t, `UPDATE agent_task_queue SET knowledge_context_version=1 WHERE id=$1`, id)
			}
			d := taskfailure.BasicDiagnostic("private-content api_key=synthetic-secret", "codex", "private-model")
			row, err := s.FailTaskWithDiagnostic(t.Context(), util.MustParseUUID(id), "original failure", "", "", "", "agent_error.unknown", false, "", "", d)
			if err != nil {
				t.Fatal(err)
			}
			if private && (strings.Contains(string(row.FailureDiagnostic), "private-") || strings.Contains(string(row.FailureDiagnostic), "synthetic-secret")) {
				t.Fatal("private failure persisted free text")
			}
			if strings.Contains(string(row.FailureDiagnostic), "synthetic-secret") {
				t.Fatal("credential not redacted")
			}
		})
	}
	_, s, id := failureSnapshotFixture(t)
	row := failWithSnapshot(t, s, id, &protocol.FailureDiagnostic{Version: 99, RawMessage: "unsafe"})
	if row.Status != "failed" || len(row.FailureDiagnostic) > 0 {
		t.Fatal("unsupported diagnostic blocked failure")
	}
}

type failureCommitStarter struct{ pool *pgxpool.Pool }

func (s failureCommitStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return failureCommitTx{tx}, nil
}

type failureCommitTx struct{ pgx.Tx }

func (tx failureCommitTx) Commit(ctx context.Context) error {
	_ = tx.Tx.Rollback(ctx)
	return errors.New("synthetic commit fault")
}
func TestFailureSnapshotRollsBackWithTerminalWrite(t *testing.T) {
	fx, s, id := failureSnapshotFixture(t)
	s.TxStarter = failureCommitStarter{fx.Pool}
	_, err := s.FailTaskWithDiagnostic(t.Context(), util.MustParseUUID(id), "failure", "", "", "", "agent_error.unknown", false, "", "", taskfailure.BasicDiagnostic("failure", "codex", "model"))
	if err == nil {
		t.Fatal("commit fault succeeded")
	}
	row, err := s.Queries.GetAgentTask(t.Context(), util.MustParseUUID(id))
	if err != nil {
		t.Fatal(err)
	}
	if row.Status != "running" || row.Error.Valid || row.FailureDiagnostic != nil || row.CompletedAt.Valid {
		t.Fatal("partial terminal write survived rollback")
	}
}

func TestFailureSnapshotDoesNotChangeRetryOrSession(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		t.Run(map[bool]string{true: "enabled", false: "disabled"}[enabled], func(t *testing.T) {
			fx, s, id := failureSnapshotFixture(t)
			fx.Exec(t, `UPDATE agent_task_queue SET max_attempts=3,attempt=1 WHERE id=$1`, id)
			fx.Cleanup(t, `DELETE FROM agent_task_queue WHERE parent_task_id=$1`, id)
			var d *protocol.FailureDiagnostic
			if enabled {
				d = taskfailure.BasicDiagnostic("provider not found", "opencode", "original")
			}
			row, err := s.FailTaskWithDiagnostic(t.Context(), util.MustParseUUID(id), "connection reset", "safe-session", "/safe-dir", "", "agent_error.provider_network", false, "", "", d)
			if err != nil {
				t.Fatal(err)
			}
			if row.Status != "failed" || row.FailureReason.String != "agent_error.provider_network" || row.SessionID.String != "safe-session" {
				t.Fatal("control fields changed")
			}
			var count int
			var inherited bool
			fx.QueryRow(t, `SELECT count(*),COALESCE(bool_or(failure_diagnostic IS NOT NULL),false) FROM agent_task_queue WHERE parent_task_id=$1`, id).Scan(&count, &inherited)
			if count != 1 || inherited {
				t.Fatalf("retry count=%d inherited=%v", count, inherited)
			}
		})
	}
}

func TestFailureSnapshotMigrationAndSerialization(t *testing.T) {
	fx, _, _ := failureSnapshotFixture(t)
	tx, err := fx.Pool.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	if _, err = tx.Exec(t.Context(), `CREATE TEMP TABLE agent_task_queue (id uuid, error text) ON COMMIT DROP`); err != nil {
		t.Fatal(err)
	}
	for _, direction := range []string{"up", "up", "down", "down", "up"} {
		raw, err := os.ReadFile("../../migrations/908_agent_failure_diagnostic." + direction + ".sql")
		if err != nil {
			t.Fatal(err)
		}
		if _, err = tx.Exec(t.Context(), string(raw)); err != nil {
			t.Fatalf("%s: %v", direction, err)
		}
	}
	var nullable string
	if err = tx.QueryRow(t.Context(), `SELECT is_nullable FROM information_schema.columns WHERE table_schema LIKE 'pg_temp_%' AND table_name='agent_task_queue' AND column_name='failure_diagnostic'`).Scan(&nullable); err != nil || nullable != "YES" {
		t.Fatalf("nullable snapshot column: %s %v", nullable, err)
	}
	raw, err := json.Marshal(db.AgentTaskQueue{FailureDiagnostic: []byte(`{"raw_message":"private-marker"}`)})
	if err != nil || strings.Contains(string(raw), "private-marker") || strings.Contains(string(raw), "failure_diagnostic") {
		t.Fatal("generic queue serialization exposed diagnostic")
	}
}
