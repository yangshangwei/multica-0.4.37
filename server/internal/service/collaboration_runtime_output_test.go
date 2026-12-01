package service

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/storage"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type runtimeOutputFixture struct {
	*managedCollaborationFixture
	dir    string
	run    pgtype.UUID
	claim  protocol.CollaborationRunClaimResponse
	permit protocol.CollaborationRunPermitResponse
}

func configureRuntimeOutputStorage(t *testing.T, f *managedCollaborationFixture) string {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("LOCAL_UPLOAD_DIR", dir)
	t.Setenv("LOCAL_UPLOAD_BASE_URL", "")
	f.svc.Storage = storage.NewLocalStorageFromEnv()
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment WHERE source_workspace_id=$1`, f.workspace)
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment_reference WHERE attachment_id IN (SELECT id FROM collaboration_attachment WHERE source_workspace_id=$1)`, f.workspace)
	f.fx.Cleanup(t, `DELETE FROM comment WHERE issue_id=$1`, f.issue.Issue.ID)
	return dir
}

func newRuntimeOutputFixture(t *testing.T) *runtimeOutputFixture {
	t.Helper()
	f := newManagedCollaborationFixture(t)
	dir := configureRuntimeOutputStorage(t, f)
	f.submitManaged(t, f.creator, "produce a private output file")
	f.resumeManaged(t)
	run, _, claim := f.claimManaged(t)
	permit, err := f.svc.PermitRuntimeRun(f.daemonCtx, run, protocol.CollaborationRunPermitRequest{Identity: claim.Identity, AttemptSeq: "1", AttemptNonce: uuid.NewString(), Containment: protocol.CollaborationContainmentLinuxPIDNamespace})
	if err != nil {
		t.Fatal(err)
	}
	return &runtimeOutputFixture{managedCollaborationFixture: f, dir: dir, run: run, claim: claim, permit: permit}
}

func runtimeOutputInput() CollaborationRuntimeCommentAttachmentParams {
	return CollaborationRuntimeCommentAttachmentParams{CollaborationRuntimeCommentParams: CollaborationRuntimeCommentParams{CommentID: util.MustParseUUID(uuid.NewString()), Content: "Original Agent output"}, Name: "result.txt", Data: []byte("private original output sentinel\n")}
}

func (f *runtimeOutputFixture) write(p CollaborationRuntimeCommentAttachmentParams) (CollaborationRuntimeCommentReceipt, error) {
	return f.svc.CreateRuntimeCommentAttachment(context.Background(), f.run, f.permit.BusinessToken, p)
}

func (f *runtimeOutputFixture) outcome() protocol.CollaborationRunOutcome {
	return protocol.CollaborationRunOutcome{Identity: f.claim.Identity, EventID: uuid.NewString(), AttemptSeq: f.permit.AttemptSeq, AttemptNonce: f.permit.AttemptNonce, Outcome: "success", Body: "Original final answer"}
}

func runtimeOutputObjectNames(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(filepath.Join(dir, storage.CollaborationPrivatePrefix))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		t.Fatal(err)
	}
	names := make([]string, 0, len(entries))
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	return names
}

func assertRuntimeOutputCount(t *testing.T, f *runtimeOutputFixture, comments, files int) {
	t.Helper()
	if got := f.fx.Count(t, `SELECT count(*) FROM comment WHERE issue_id=$1 AND author_type='agent'`, f.issue.Issue.ID); got != comments {
		t.Fatalf("Agent comments=%d, want %d", got, comments)
	}
	if got := f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment WHERE run_id=$1`, f.run); got != files {
		t.Fatalf("run output rows=%d, want %d", got, files)
	}
	if got := f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment_reference WHERE attachment_id IN (SELECT id FROM collaboration_attachment WHERE run_id=$1)`, f.run); got != files*2 {
		t.Fatalf("permanent issue/comment refs=%d, want %d", got, files*2)
	}
	if got := f.fx.Count(t, `SELECT count(*) FROM collaboration_run_event WHERE run_id=$1 AND kind='comment'`, f.run); got != comments {
		t.Fatalf("original comment events=%d, want %d", got, comments)
	}
}

type runtimeOutputWriteFault struct {
	TxStarter
	query string
	hits  atomic.Int32
	retry bool
}

type runtimeOutputWriteFaultTx struct {
	pgx.Tx
	owner *runtimeOutputWriteFault
}

func (s *runtimeOutputWriteFault) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &runtimeOutputWriteFaultTx{Tx: tx, owner: s}, nil
}

func (t *runtimeOutputWriteFaultTx) fail(sql string) error {
	if strings.Contains(sql, "-- name: "+t.owner.query+" ") {
		t.owner.hits.Add(1)
		if t.owner.retry {
			return &pgconn.PgError{Code: "40001", Message: "rolled back output contention"}
		}
		return errors.New("required output write failed")
	}
	return nil
}

func (t *runtimeOutputWriteFaultTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if err := t.fail(sql); err != nil {
		return queueFailureRow{err: err}
	}
	return t.Tx.QueryRow(ctx, sql, args...)
}

func (t *runtimeOutputWriteFaultTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if err := t.fail(sql); err != nil {
		return pgconn.CommandTag{}, err
	}
	return t.Tx.Exec(ctx, sql, args...)
}
