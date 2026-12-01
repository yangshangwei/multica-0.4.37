package service

import (
	"context"
	"strings"
	"sync/atomic"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type stageExecutionReadAccessProbe struct {
	TxStarter
	collaboration, session *atomic.Int32
}

type stageExecutionReadAccessProbeTx struct {
	pgx.Tx
	collaboration, session *atomic.Int32
}

func (s stageExecutionReadAccessProbe) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &stageExecutionReadAccessProbeTx{Tx: tx, collaboration: s.collaboration, session: s.session}, nil
}

func (tx *stageExecutionReadAccessProbeTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	result, err := tx.Tx.Exec(ctx, sql, args...)
	if err == nil && result.RowsAffected() == 1 {
		if strings.Contains(sql, "FROM issue_collaboration WHERE issue_id=$1 FOR ") {
			tx.collaboration.Add(1)
		}
		if strings.Contains(sql, "FROM collaboration_session WHERE issue_id=$1 FOR ") {
			tx.session.Add(1)
		}
	}
	return result, err
}
