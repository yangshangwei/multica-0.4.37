package service

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type resourceIdentityQueryError struct {
	db.DBTX
	err     error
	inspect func(context.Context)
}

func (q resourceIdentityQueryError) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if strings.HasPrefix(sql, "-- name: GetPasswordCredential ") {
		if q.inspect != nil {
			q.inspect(ctx)
		}
		if q.err != nil {
			return queueFailureRow{err: q.err}
		}
	}
	return q.DBTX.QueryRow(ctx, sql, args...)
}
