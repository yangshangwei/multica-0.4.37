package inboxstate

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/internal/util"
)

func TestPinCompareAndSwapPreservesSnoozeAndDelivery(t *testing.T) {
	f := newStateFixture(t)
	ctx := context.Background()
	notice, err := Deliver(ctx, f.pool, f.params("status_changed", nil))
	if err != nil {
		t.Fatal(err)
	}
	g := ForItem(notice.Item)
	tx, err := f.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	state, err := Lock(ctx, tx, g)
	if err != nil {
		t.Fatal(err)
	}
	if err := Snooze(ctx, tx, &state, time.Now().Add(time.Hour), state.Revision); err != nil {
		t.Fatal(err)
	}
	revision, undo, deadline := state.Revision, state.UndoToken, state.SnoozedUntil
	if err := SetPin(ctx, tx, &state, true, 0); err != nil {
		t.Fatal(err)
	}
	if !state.PinnedAt.Valid || state.PinRevision != 1 || state.Revision != revision ||
		state.UndoToken != undo || state.SnoozedUntil != deadline {
		t.Fatal("pin changed snooze state or failed to set its independent version")
	}
	pinnedAt := state.PinnedAt
	if err := SetPin(ctx, tx, &state, true, 1); err != nil {
		t.Fatal(err)
	}
	if state.PinnedAt != pinnedAt || state.PinRevision != 2 {
		t.Fatal("repeated pin reordered the group or failed to advance its version")
	}
	if err := SetPin(ctx, tx, &state, false, 1); !errors.Is(err, ErrPinConflict) {
		t.Fatalf("stale pin did not conflict: %v", err)
	}
	if err := Undo(ctx, tx, &state, undo); err != nil {
		t.Fatalf("pin invalidated snooze undo: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	next, err := Deliver(ctx, f.pool, f.params("status_changed", nil))
	if err != nil {
		t.Fatal(err)
	}
	if next.Item.ID == notice.Item.ID || next.State.PinnedAt != pinnedAt || next.State.PinRevision != 2 {
		t.Fatal("new notification lost the group pin")
	}
	restored, err := Read(ctx, f.pool, g)
	if err != nil || restored.PinnedAt != pinnedAt || restored.PinRevision != 2 {
		t.Fatalf("pin did not persist through snooze undo and delivery: %v", err)
	}
	f.snooze(t, next.Item)
	comment := f.fx.Comment(t, f.issue, "A new direct mention after pinning")
	woken, err := Deliver(ctx, f.pool, f.params("mentioned", []byte(`{"mention_scope":"member","comment_id":"`+comment+`"}`)))
	if err != nil || woken.Suppressed || woken.State.SnoozedUntil.Valid ||
		woken.State.PinnedAt != pinnedAt || woken.State.PinRevision != 2 {
		t.Fatalf("critical reminder failed to retain pin: %v", err)
	}
}

func TestPinConcurrentExpectedRevisionHasOneWinner(t *testing.T) {
	f := newStateFixture(t)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	g := Group{util.MustParseUUID(f.workspace), "member", util.MustParseUUID(f.user), "issue", util.MustParseUUID(f.issue)}
	start := make(chan struct{})
	results := make(chan error, 2)
	var workers sync.WaitGroup
	for range 2 {
		workers.Add(1)
		go func() {
			defer workers.Done()
			<-start
			tx, err := f.pool.Begin(ctx)
			if err != nil {
				results <- err
				return
			}
			defer tx.Rollback(ctx)
			state, err := Lock(ctx, tx, g)
			if err == nil {
				err = SetPin(ctx, tx, &state, true, 0)
			}
			if err == nil {
				err = tx.Commit(ctx)
			}
			results <- err
		}()
	}
	close(start)
	workers.Wait()
	close(results)
	var accepted, conflicts int
	for err := range results {
		switch {
		case err == nil:
			accepted++
		case errors.Is(err, ErrPinConflict):
			conflicts++
		default:
			t.Fatal(err)
		}
	}
	if accepted != 1 || conflicts != 1 {
		t.Fatalf("pin CAS accepted=%d conflicts=%d; want one each", accepted, conflicts)
	}
}
