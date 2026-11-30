package service

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type runtimeOutputRaceResult struct {
	receipt CollaborationRuntimeCommentReceipt
	err     error
}

func raceRuntimeOutputs(t *testing.T, f *runtimeOutputFixture, inputs [2]CollaborationRuntimeCommentAttachmentParams) [2]runtimeOutputRaceResult {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	arrived, release := make(chan struct{}, 2), make(chan struct{})
	var once sync.Once
	finish := func() { once.Do(func() { close(release) }) }
	defer finish()
	f.svc.Storage = collaborationUploadHookStorage{Storage: f.svc.Storage, uploaded: func() { arrived <- struct{}{}; <-release }}
	var results [2]runtimeOutputRaceResult
	var wg sync.WaitGroup
	for i := range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i].receipt, results[i].err = f.svc.CreateRuntimeCommentAttachment(ctx, f.run, f.permit.BusinessToken, inputs[i])
		}()
	}
	reached := 0
	for reached < 2 {
		select {
		case <-arrived:
			reached++
		case <-ctx.Done():
			finish()
			wg.Wait()
			t.Fatalf("only %d/2 requests reached the real storage barrier: %+v", reached, results)
		}
	}
	finish()
	wg.Wait()
	return results
}

type runtimeOutputRetryReplayStarter struct {
	TxStarter
	other     CollaborationService
	fixture   *runtimeOutputFixture
	input     CollaborationRuntimeCommentAttachmentParams
	failed    bool
	recovered bool
	otherErr  error
}

type runtimeOutputRetryReplayTx struct {
	pgx.Tx
	owner    *runtimeOutputRetryReplayStarter
	faulted  bool
	replayed bool
}

func (s *runtimeOutputRetryReplayStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &runtimeOutputRetryReplayTx{Tx: tx, owner: s}, nil
}

func (t *runtimeOutputRetryReplayTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if strings.Contains(sql, "-- name: CreateCollaborationEvent ") && !t.owner.failed {
		t.owner.failed, t.faulted = true, true
		return queueFailureRow{err: &pgconn.PgError{Code: "40001", Message: "output callback rolled back after insert"}}
	}
	if t.owner.recovered && strings.Contains(sql, "-- name: GetCollaborationRuntimeEvent ") {
		t.replayed = true
	}
	return t.Tx.QueryRow(ctx, sql, args...)
}

func (t *runtimeOutputRetryReplayTx) Rollback(ctx context.Context) error {
	err := t.Tx.Rollback(ctx)
	if t.faulted && !t.owner.recovered {
		t.owner.recovered = true
		_, t.owner.otherErr = t.owner.other.CreateRuntimeCommentAttachment(ctx, t.owner.fixture.run, t.owner.fixture.permit.BusinessToken, t.owner.input)
	}
	return err
}

func (t *runtimeOutputRetryReplayTx) Commit(ctx context.Context) error {
	if err := t.Tx.Commit(ctx); err != nil {
		return err
	}
	if t.replayed {
		return errors.New("lost read-only replay commit reply")
	}
	return nil
}
