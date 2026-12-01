package service

import (
	"context"
	"testing"
)

func checkpointMatrixResult(t *testing.T, ctx context.Context, done <-chan error) error {
	t.Helper()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		t.Fatal("competing service transaction did not finish after releasing its lock: ", ctx.Err())
		return ctx.Err()
	}
}
