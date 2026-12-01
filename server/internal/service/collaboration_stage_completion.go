package service

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// StageCompletionError contains only bounded, source-safe refusal facts.
// It does not contain retained evidence or confer artifact read authority.
type StageCompletionError struct{ Blockers []CollaborationStageBlocker }

func (e *StageCompletionError) Error() string { return "stage_incomplete" }
func (e *StageCompletionError) Unwrap() error { return collaborationError(409, "stage_incomplete") }

func checkStageSubmissionSchema(ctx context.Context, tx pgx.Tx) error {
	var version string
	err := tx.QueryRow(ctx, `SELECT version FROM schema_migrations WHERE version='864_collaboration_stage_submission_ready' FOR SHARE NOWAIT`).Scan(&version)
	if errors.Is(err, pgx.ErrNoRows) {
		return collaborationError(503, "stage_schema_unavailable")
	}
	if err != nil {
		return err
	}
	q := db.New(tx)
	ready, err := q.CollaborationStageSubmissionReady(ctx)
	if err != nil {
		return err
	}
	if !ready.Valid || !ready.Bool {
		return collaborationError(503, "stage_schema_unavailable")
	}
	return nil
}
