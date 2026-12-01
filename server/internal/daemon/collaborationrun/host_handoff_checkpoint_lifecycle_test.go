package collaborationrun

import (
	"sync"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

type handoffCheckpointLifecycleFixture struct {
	*launchHandoffFixture
	mu          sync.Mutex
	mode        string
	release     chan struct{}
	started     chan struct{}
	proof       chan struct{}
	startOnce   sync.Once
	proofOnce   sync.Once
	releaseOnce sync.Once
	checkpoints []protocol.CollaborationRecordingCheckpoint
	seals       []protocol.CollaborationRecordingSeal
	claims      int
	snapshots   int
	retained    int
}

func (f *handoffCheckpointLifecycleFixture) unblock() {
	f.releaseOnce.Do(func() { close(f.release) })
}
