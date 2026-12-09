package inboxstate

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

var ErrPinConflict = errors.New("inbox pin changed")

// SetPin changes only the personal group's pin. Callers hold Lock so it
// serializes with delivery and cleanup, while its independent version leaves
// snooze/undo and read state untouched.
func SetPin(ctx context.Context, tx pgx.Tx, state *State, pinned bool, revision int64) error {
	if revision < 0 || revision != state.PinRevision {
		return ErrPinConflict
	}
	next, err := db.New(tx).SetInboxPin(ctx, db.SetInboxPinParams{
		Pinned: pinned, WorkspaceID: state.WorkspaceID, RecipientType: state.RecipientType,
		RecipientID: state.RecipientID, GroupKind: state.GroupKind, GroupID: state.GroupID,
		ExpectedRevision: revision,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrPinConflict
	}
	if err != nil {
		return err
	}
	state.PinnedAt, state.PinRevision = next.PinnedAt, next.PinRevision
	return nil
}
