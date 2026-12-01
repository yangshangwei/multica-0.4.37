package service

import (
	"context"
	"sync"

	"github.com/jackc/pgx/v5"
)

type collaborationDelayedBegin struct {
	TxStarter
	ready, release chan struct{}
	once           sync.Once
}

func (s *collaborationDelayedBegin) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	s.once.Do(func() {
		close(s.ready)
		select {
		case <-s.release:
		case <-ctx.Done():
		}
	})
	if err := ctx.Err(); err != nil {
		_ = tx.Rollback(context.Background())
		return nil, err
	}
	return tx, nil
}
