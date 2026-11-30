package collaborationrun

import (
	"context"
)

type preparationTestLauncher struct {
	root           string
	preparationErr error
	starts         int
	preparations   int
}

func (l *preparationTestLauncher) Probe(context.Context) error { return nil }
func (l *preparationTestLauncher) Prepare(context.Context, ProviderInput, *Client) (*PreparedRun, error) {
	l.preparations++
	if l.preparationErr != nil {
		return nil, l.preparationErr
	}
	return &PreparedRun{root: l.root}, nil
}
func (l *preparationTestLauncher) Start(context.Context, ProviderInput) (*Process, error) {
	l.starts++
	return nil, ErrUnsupported
}
