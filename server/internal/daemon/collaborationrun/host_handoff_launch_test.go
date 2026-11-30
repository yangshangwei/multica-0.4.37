package collaborationrun

import (
	"sync"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

type launchHandoffFixture struct {
	*hostRunFixture
	mu               sync.Mutex
	envelope         protocol.CollaborationHandoffEnvelope
	snapshots        []protocol.CollaborationHandoffSnapshotRequest
	bindings         []protocol.CollaborationHandoffBinding
	snapshotFailures []HTTPError
	bindingFailures  []HTTPError
	mutateSnapshot   func(*protocol.CollaborationHandoffEnvelope)
	mutateReceipt    func(*protocol.CollaborationHandoffBindingReceipt)
	loseSnapshot     bool
	loseBinding      bool
}
