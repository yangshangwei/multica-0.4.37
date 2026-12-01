package daemon

import (
	"context"
	"sync"
	"testing"
)

func TestRetiredCollaborationPollerNeverDispatches(t *testing.T) {
	// A stale enabled flag and retained config cannot make the upgraded daemon poll.
	p := &collaborationPoller{enabled: true}
	sem := newTaskSlotSemaphore(1)
	var wg sync.WaitGroup
	if p.dispatch(context.Background(), context.Background(), 0, sem, make(chan struct{}, 1), &wg) {
		t.Fatal("retired poller dispatched new execution")
	}
	if len(sem) != 1 {
		t.Fatal("retired dispatch consumed ordinary task capacity")
	}
}
