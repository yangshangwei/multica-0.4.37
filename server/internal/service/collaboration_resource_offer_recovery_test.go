package service

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type resourceOfferFailureStarter struct {
	TxStarter
	queryName string
	eventKind string
}

type resourceOfferFailureTx struct {
	pgx.Tx
	queryName string
	eventKind string
}

func (s resourceOfferFailureStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return resourceOfferFailureTx{Tx: tx, queryName: s.queryName, eventKind: s.eventKind}, nil
}

func (tx resourceOfferFailureTx) fail(sql string, args []any) bool {
	return strings.HasPrefix(sql, "-- name: "+tx.queryName+" ") && (tx.eventKind == "" || len(args) > 3 && args[3] == tx.eventKind)
}

func (tx resourceOfferFailureTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if tx.fail(sql, args) {
		return queueFailureRow{errors.New("injected resource offer persistence failure")}
	}
	return tx.Tx.QueryRow(ctx, sql, args...)
}

func (tx resourceOfferFailureTx) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	if tx.fail(sql, args) {
		return nil, errors.New("injected resource offer persistence failure")
	}
	return tx.Tx.Query(ctx, sql, args...)
}

func (tx resourceOfferFailureTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if tx.fail(sql, args) {
		return pgconn.CommandTag{}, errors.New("injected resource offer persistence failure")
	}
	return tx.Tx.Exec(ctx, sql, args...)
}

func resourceOfferStateSnapshot(t *testing.T, f *collaborationOfferFixture) string {
	t.Helper()
	control := controlStateSnapshot(t, &collaborationQueueFixture{collaborationFixture: f.collaborationFixture, issue: f.issue})
	var offers string
	f.fx.QueryRow(t, `SELECT jsonb_build_object(
		'offers', (SELECT jsonb_agg(to_jsonb(o) ORDER BY o.id) FROM collaboration_resource_offer o WHERE o.issue_id=$1),
		'source', (SELECT to_jsonb(i) FROM issue_collaboration i WHERE i.issue_id=$1),
		'operations', (SELECT jsonb_agg(to_jsonb(o) ORDER BY o.id) FROM collaboration_operation o WHERE o.scope_kind='issue' AND o.scope_id=$1)
	)::text`, f.issue.Issue.ID).Scan(&offers)
	return control + offers
}
