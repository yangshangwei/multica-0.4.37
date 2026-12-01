package service

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Pause the first scan immediately before its cursor write, after runtime
// authorization. This reproduces deletion after the old unlocked read.
type runtimeScanEnsureBarrierStarter struct {
	TxStarter
	reached chan int
	release <-chan struct{}
	once    sync.Once
}

type runtimeScanEnsureBarrierTx struct {
	pgx.Tx
	starter *runtimeScanEnsureBarrierStarter
}

func (s *runtimeScanEnsureBarrierStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &runtimeScanEnsureBarrierTx{Tx: tx, starter: s}, nil
}

func (tx *runtimeScanEnsureBarrierTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if strings.Contains(sql, "-- name: EnsureCollaborationRuntimeScanCursor ") {
		pause := false
		tx.starter.once.Do(func() { pause = true })
		if pause {
			tx.starter.reached <- int(tx.Conn().PgConn().PID())
			select {
			case <-tx.starter.release:
			case <-ctx.Done():
				return pgconn.CommandTag{}, ctx.Err()
			}
		}
	}
	return tx.Tx.Exec(ctx, sql, args...)
}

// Return whether the competing operation finished before reaching the actual
// database lock. An early result is retained so the test can still commit both
// sides and assert the persisted orphan count, rather than just timing out.
func runtimeScanWaitForBlockOrResult(t *testing.T, ctx context.Context, f *managedCollaborationFixture, blocker int, done <-chan error) (bool, error) {
	t.Helper()
	ticker := time.NewTicker(10 * time.Millisecond)
	defer ticker.Stop()
	for {
		var blocked bool
		if err := f.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1::int=ANY(pg_blocking_pids(pid)))`, blocker).Scan(&blocked); err != nil {
			t.Fatal(err)
		}
		if blocked {
			return false, nil
		}
		select {
		case err := <-done:
			return true, err
		case <-ctx.Done():
			t.Fatal("competing operation neither completed nor reached the runtime fence")
		case <-ticker.C:
		}
	}
}

func deleteRuntimeScanResources(ctx context.Context, q *db.Queries, f *managedCollaborationFixture, scope string) error {
	if scope == "workspace" {
		if err := q.LockWorkspaceTaskOwnerRuntimes(ctx, f.runtime.WorkspaceID); err != nil {
			return err
		}
	}
	// The actual teardown locks the runtime before agents, retained execution
	// invalidation and the final runtime/workspace deletion statement.
	if _, err := TeardownRuntime(ctx, q, f.runtime.ID, RuntimeTeardownOptions{CancelNonTerminalTasks: true}); err != nil {
		return err
	}
	if scope == "workspace" {
		return q.DeleteWorkspaceRuntimesAndProjects(ctx, f.runtime.WorkspaceID)
	}
	return q.DeleteAgentRuntime(ctx, f.runtime.ID)
}
