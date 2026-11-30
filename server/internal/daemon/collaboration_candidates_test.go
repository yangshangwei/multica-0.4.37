package daemon

import (
	"context"
	"errors"
	"sync/atomic"

	"github.com/multica-ai/multica/server/internal/daemon/collaborationrun"
)

// The fixture proves claim/permit admission without resolving a provider. Start
// models an uncertain launch so production capacity and update fences are tested.
type collaborationCandidateLauncher struct{ starts atomic.Int64 }

func (*collaborationCandidateLauncher) Probe(context.Context) error { return nil }
func (l *collaborationCandidateLauncher) Start(context.Context, collaborationrun.ProviderInput) (*collaborationrun.Process, error) {
	l.starts.Add(1)
	return nil, errors.New("test launch acknowledgement unavailable")
}
