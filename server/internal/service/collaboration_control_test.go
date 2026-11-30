package service

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/testutil"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func seedControlReservation(t *testing.T, f *collaborationQueueFixture, run db.CollaborationRun) {
	t.Helper()
	f.fx.InsertNoID(t, "collaboration_runtime_reservation", testutil.Cols{
		"run_id": run.ID, "execution_workspace_id": run.ExecutionWorkspaceID, "agent_id": run.AgentID,
		"runtime_id": run.RuntimeID, "daemon_id": "control-test-" + uuid.NewString(),
		"installation_id": run.InstallationID, "binding_id": run.BindingID,
	}, "run_id=$1", run.ID)
}

func enableControlGate(t *testing.T, f *collaborationFixture) int64 {
	t.Helper()
	gate, err := f.svc.Queries.LockCollaborationGateShared(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `UPDATE collaboration_execution_gate SET enabled=true WHERE id=1`)
	f.fx.Cleanup(t, `UPDATE collaboration_execution_gate SET enabled=$1,epoch=$2 WHERE id=1`, gate.Enabled, gate.Epoch)
	return gate.Epoch
}

func controlStateSnapshot(t *testing.T, f *collaborationQueueFixture) string {
	t.Helper()
	var snapshot string
	f.fx.QueryRow(t, `SELECT jsonb_build_object(
		'session', (SELECT to_jsonb(s) FROM collaboration_session s WHERE s.id=$1),
		'channels', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM collaboration_channel c WHERE c.session_id=$1),
		'targets', (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM collaboration_target t WHERE t.session_id=$1),
		'commands', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM collaboration_command c WHERE c.session_id=$1),
		'groups', (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM collaboration_execution_group g WHERE g.session_id=$1),
		'runs', (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id) FROM collaboration_run r WHERE r.session_id=$1),
		'grants', (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.id) FROM collaboration_grant g WHERE g.issue_id=$2),
		'delegations', (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.id) FROM collaboration_delegation d
			JOIN collaboration_execution_group g ON g.id=d.group_id WHERE g.session_id=$1),
		'terminations', (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.run_id) FROM collaboration_termination p WHERE p.issue_id=$2),
		'capabilities', (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.run_id,c.attempt_seq) FROM collaboration_business_capability c
			JOIN collaboration_run r ON r.id=c.run_id WHERE r.session_id=$1),
		'attempts', (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.run_id,a.attempt_seq) FROM collaboration_attempt a
			JOIN collaboration_run r ON r.id=a.run_id WHERE r.session_id=$1),
		'reservations', (SELECT jsonb_agg(to_jsonb(v) ORDER BY v.run_id) FROM collaboration_runtime_reservation v
			JOIN collaboration_run r ON r.id=v.run_id WHERE r.session_id=$1),
		'events', (SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id) FROM collaboration_event e WHERE e.issue_id=$2)
	)::text`, f.issue.SessionID, f.issue.Issue.ID).Scan(&snapshot)
	return snapshot
}

type controlCommitStarter struct {
	TxStarter
	ready   chan int
	release <-chan struct{}
}

type controlCommitTx struct {
	pgx.Tx
	starter *controlCommitStarter
}

func (s *controlCommitStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &controlCommitTx{Tx: tx, starter: s}, nil
}

func (tx *controlCommitTx) Commit(ctx context.Context) error {
	var pid int
	if err := tx.Tx.QueryRow(ctx, `SELECT pg_backend_pid()`).Scan(&pid); err != nil {
		return err
	}
	select {
	case tx.starter.ready <- pid:
	case <-ctx.Done():
		return ctx.Err()
	}
	select {
	case <-tx.starter.release:
		return tx.Tx.Commit(ctx)
	case <-ctx.Done():
		return ctx.Err()
	}
}
