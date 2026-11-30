package service

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type stageSourceFenceStarter struct {
	TxStarter
	query  string
	before func()
}
type stageSourceFenceTx struct {
	pgx.Tx
	query  string
	before func()
	fired  bool
}

func (s stageSourceFenceStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &stageSourceFenceTx{Tx: tx, query: s.query, before: s.before}, nil
}
func (t *stageSourceFenceTx) fire(sql string) {
	if !t.fired && strings.Contains(sql, "-- name: "+t.query+" ") {
		t.fired = true
		t.before()
	}
}
func (t *stageSourceFenceTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	t.fire(sql)
	return t.Tx.Exec(ctx, sql, args...)
}
func (t *stageSourceFenceTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	t.fire(sql)
	return t.Tx.QueryRow(ctx, sql, args...)
}
