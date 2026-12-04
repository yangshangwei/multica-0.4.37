package service

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/storage"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func conversionFilesFixture(t *testing.T, n int) (*collaborationFixture, pgtype.UUID, pgtype.UUID, ConversionReceipt) {
	t.Helper()
	f, source, issue := newConversionFixture(t)
	for i := 0; i < n; i++ {
		key := fmt.Sprintf("source-%d.txt", i)
		location, e := f.svc.Storage.Upload(f.ctx, key, []byte("original"), "text/plain", key)
		if e != nil {
			t.Fatal(e)
		}
		f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": f.workspace, "issue_id": util.UUIDToString(issue), "uploader_type": "member", "uploader_id": f.creator, "filename": key, "url": location, "content_type": "text/plain", "size_bytes": 8})
	}
	o, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	p, _, e := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{o["expected_issue_revision"].(string), o["snapshot_token"].(string)})
	if e != nil {
		t.Fatal(e)
	}
	return f, source, issue, p
}

type conversionCommitFault struct {
	TxStarter
	stage   string
	after   bool
	fired   atomic.Bool
	arrived chan struct{}
	release chan struct{}
}
type conversionFaultTx struct {
	pgx.Tx
	owner *conversionCommitFault
	stage string
}

func (f *conversionCommitFault) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, e := f.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	return &conversionFaultTx{Tx: tx, owner: f}, nil
}
func (t *conversionFaultTx) Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	if strings.Contains(sql, "SET batch_ids=") {
		t.stage = "claim"
	}
	if strings.Contains(sql, "SET state='prepared'") {
		t.stage = "mapping"
	}
	if strings.Contains(sql, "SET result=$5") {
		t.stage = "receipt"
	}
	return t.Tx.Exec(ctx, sql, args...)
}
func (t *conversionFaultTx) Commit(ctx context.Context) error {
	f := t.owner
	if t.stage != f.stage || !f.fired.CompareAndSwap(false, true) {
		return t.Tx.Commit(ctx)
	}
	if f.after {
		if e := t.Tx.Commit(ctx); e != nil {
			return e
		}
	}
	if f.arrived != nil {
		close(f.arrived)
		select {
		case <-f.release:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	if f.arrived != nil {
		return nil
	}
	if !f.after {
		_ = t.Tx.Rollback(ctx)
	}
	return errors.New("synthetic commit response lost")
}

type conversionUploadAfterFailure struct {
	storage.Storage
	once atomic.Bool
}

func (s *conversionUploadAfterFailure) Upload(ctx context.Context, k string, b []byte, typ, name string) (string, error) {
	v, e := s.Storage.Upload(ctx, k, b, typ, name)
	if e == nil && s.once.CompareAndSwap(false, true) {
		return "", errors.New("synthetic crash after upload")
	}
	return v, e
}
func TestCollaborationConversionCrashRecoveryBoundaries(t *testing.T) {
	for _, at := range []string{"after_claim", "after_upload", "before_mapping", "after_receipt"} {
		t.Run(at, func(t *testing.T) {
			f, source, issue, prep := conversionFilesFixture(t, 1)
			store := f.svc.Storage
			switch at {
			case "after_claim":
				f.svc.TxStarter = &conversionCommitFault{TxStarter: f.pool, stage: "claim", after: true}
			case "before_mapping":
				f.svc.TxStarter = &conversionCommitFault{TxStarter: f.pool, stage: "mapping"}
			case "after_receipt":
				f.svc.TxStarter = &conversionCommitFault{TxStarter: f.pool, stage: "receipt", after: true}
			case "after_upload":
				f.svc.Storage = &conversionUploadAfterFailure{Storage: store}
			}
			request := util.MustParseUUID(uuid.NewString())
			_, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
			if e == nil {
				t.Fatal("fault did not interrupt response")
			}
			f.svc.TxStarter = f.pool
			f.svc.Storage = store
			before, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if e != nil {
				t.Fatal(e)
			}
			if at == "after_receipt" {
				if status != 200 || before.Outcome != "preparation_advanced" {
					t.Fatalf("committed result lost %+v", before)
				}
			} else {
				if status != 202 {
					t.Fatalf("incomplete claim lost %d", status)
				}
				f.fx.Exec(t, `UPDATE collaboration_conversion_operation SET lease_until=clock_timestamp()-interval '1 second' WHERE request_id=$1`, request)
				if e = f.svc.RecoverConversionBatch(f.ctx); e != nil {
					t.Fatal(e)
				}
			}
			after, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if e != nil || status != 200 || after.PreparationState != "ready" {
				t.Fatalf("recovered %+v %v", after, e)
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment WHERE source_workspace_id=$1`, source) != 1 {
				t.Fatal("duplicate effective attachment")
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
				t.Fatal("recovery dispatched")
			}
			replay, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
			if e != nil || replay.PreparationRevision != after.PreparationRevision {
				t.Fatalf("not exact replay %v", e)
			}
		})
	}
}

type conversionPausedUpload struct {
	storage.Storage
	once    atomic.Bool
	arrived chan string
	release chan struct{}
}

func (s *conversionPausedUpload) Upload(ctx context.Context, k string, b []byte, typ, name string) (string, error) {
	if s.once.CompareAndSwap(false, true) {
		s.arrived <- k
		select {
		case <-s.release:
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}
	return s.Storage.Upload(ctx, k, b, typ, name)
}
func TestCollaborationConversionLeaseTakeoverFencesLateWorker(t *testing.T) {
	f, source, issue, prep := conversionFilesFixture(t, 1)
	store := f.svc.Storage
	paused := &conversionPausedUpload{Storage: store, arrived: make(chan string, 1), release: make(chan struct{})}
	f.svc.Storage = paused
	request := util.MustParseUUID(uuid.NewString())
	done := make(chan error, 1)
	go func() {
		_, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
		done <- e
	}()
	var oldKey string
	select {
	case oldKey = <-paused.arrived:
	case <-time.After(5 * time.Second):
		t.Fatal("first worker never reached storage")
	}
	t.Cleanup(func() {
		select {
		case <-paused.release:
		default:
			close(paused.release)
		}
	})
	f.fx.Exec(t, `UPDATE collaboration_conversion_operation SET lease_until=clock_timestamp()-interval '1 second' WHERE request_id=$1`, request)
	if e := f.svc.RecoverConversionBatch(f.ctx); e != nil {
		t.Fatal(e)
	}
	var winner string
	var target, old pgtype.UUID
	if e := f.pool.QueryRow(f.ctx, `SELECT storage_key,target_attachment_id,source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1`, *prep.PreparationID).Scan(&winner, &target, &old); e != nil {
		t.Fatal(e)
	}
	if winner == oldKey {
		t.Fatal("lease reused old writable object")
	}
	reader, e := store.GetReader(f.ctx, winner)
	if e != nil {
		t.Fatal(e)
	}
	before, e := io.ReadAll(reader)
	reader.Close()
	if e != nil {
		t.Fatal(e)
	}
	if e = f.svc.CleanupConversionOrphan(f.ctx); e != nil {
		t.Fatal(e)
	}
	close(paused.release)
	select {
	case e = <-done:
		if e == nil {
			t.Fatal("old worker published")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("old worker stuck")
	}
	f.fx.Exec(t, `UPDATE collaboration_conversion_object_attempt SET cleaned_at=NULL WHERE storage_key=$1`, oldKey)
	if e = f.svc.CleanupConversionOrphan(f.ctx); e != nil {
		t.Fatal(e)
	}
	reader, e = store.GetReader(f.ctx, winner)
	if e != nil {
		t.Fatal(e)
	}
	after, e := io.ReadAll(reader)
	reader.Close()
	if e != nil || !bytes.Equal(before, after) {
		t.Fatal("stale worker changed winner ciphertext")
	}
	if _, e = store.GetReader(f.ctx, oldKey); e == nil {
		t.Fatal("late orphan survives sweep")
	}
	if data, _, _, e := f.svc.ConversionPreparationContent(f.ctx, source, issue, *prep.PreparationID, old); e != nil || string(data) != "original" {
		t.Fatalf("winner no longer readable %v", e)
	}
}
func TestCollaborationConversionSourceRevocationOrders(t *testing.T) {
	for _, at := range []string{"during_storage", "after_mapping", "after_receipt"} {
		t.Run(at, func(t *testing.T) {
			f, source, issue, prep := conversionFilesFixture(t, 1)
			request := util.MustParseUUID(uuid.NewString())
			done := make(chan error, 1)
			var release chan struct{}
			var arrived <-chan struct{}
			if at == "during_storage" {
				p := &conversionPausedUpload{Storage: f.svc.Storage, arrived: make(chan string, 1), release: make(chan struct{})}
				f.svc.Storage = p
				release = p.release
				signal := make(chan struct{})
				arrived = signal
				go func() { <-p.arrived; close(signal) }()
			} else {
				stage := "mapping"
				if at == "after_receipt" {
					stage = "receipt"
				}
				fault := &conversionCommitFault{TxStarter: f.pool, stage: stage, after: true, arrived: make(chan struct{}), release: make(chan struct{})}
				f.svc.TxStarter = fault
				release = fault.release
				arrived = fault.arrived
			}
			var once sync.Once
			unblock := func() { once.Do(func() { close(release) }) }
			t.Cleanup(unblock)
			go func() {
				_, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
				done <- e
			}()
			select {
			case <-arrived:
			case <-time.After(5 * time.Second):
				t.Fatal("batch did not reach revocation boundary")
			}
			f.fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, source, f.creator)
			unblock()
			select {
			case e := <-done:
				if e != nil {
					t.Fatalf("durable outcome not returned %v", e)
				}
			case <-time.After(5 * time.Second):
				t.Fatal("batch stuck")
			}
			r, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if e != nil || status != 200 {
				t.Fatalf("own revoked receipt unavailable %v", e)
			}
			if at == "after_receipt" {
				if r.Outcome != "preparation_advanced" {
					t.Fatal("changed already committed outcome")
				}
			} else if r.Code != "authorization_changed" || r.Outcome != "rejected" {
				t.Fatalf("revoked batch reported success %+v", r)
			}
			if _, e = f.svc.ConversionPreparation(f.ctx, source, issue, *prep.PreparationID); e == nil {
				t.Fatal("revoked actor read snapshot")
			}
			f.fx.Exec(t, `DELETE FROM issue WHERE id=$1`, issue)
			r, status, e = f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if e != nil || status != 200 {
				t.Fatalf("deleted original lost receipt %+v %v", r, e)
			}
		})
	}
}

func TestCollaborationConversionDeletedWorkspaceSettlesClaimedBatch(t *testing.T) {
	for _, at := range []string{"after_claim", "after_upload"} {
		t.Run(at, func(t *testing.T) {
			f, source, issue, prep := conversionFilesFixture(t, 1)
			store := f.svc.Storage
			if at == "after_claim" {
				f.svc.TxStarter = &conversionCommitFault{TxStarter: f.pool, stage: "claim", after: true}
			} else {
				f.svc.Storage = &conversionUploadAfterFailure{Storage: store}
			}
			request := util.MustParseUUID(uuid.NewString())
			if _, _, err := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"}); err == nil {
				t.Fatal("fault did not interrupt the claimed batch")
			}
			f.svc.TxStarter, f.svc.Storage = f.pool, store
			pending, status, err := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if err != nil || status != 202 || pending.Code != "operation_incomplete" {
				t.Fatalf("fault lost original claim: %+v %d %v", pending, status, err)
			}
			var key string
			f.fx.QueryRow(t, `SELECT storage_key FROM collaboration_conversion_file WHERE preparation_id=$1`, *prep.PreparationID).Scan(&key)
			// The handler deletion regression separately exercises the public
			// teardown. Here the durable batch already exists before its source
			// disappears, including the uploaded-but-unmapped object boundary.
			f.fx.Exec(t, `DELETE FROM workspace WHERE id=$1`, source)
			f.fx.Exec(t, `UPDATE collaboration_conversion_operation SET lease_until=clock_timestamp()-interval '1 second' WHERE request_id=$1`, request)
			if err = f.svc.RecoverConversionBatch(f.ctx); err != nil {
				t.Fatalf("deleted source left original batch incomplete: %v", err)
			}
			recovered, status, err := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if err != nil || status != 200 || recovered.Outcome != "rejected" || recovered.Code != "authorization_changed" || recovered.RequestID != request {
				t.Fatalf("deleted source did not preserve original refusal: %+v %d %v", recovered, status, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_preparation WHERE id=$1 AND active_request_id IS NULL`, *prep.PreparationID) != 1 {
				t.Fatal("terminal batch retained an active claim")
			}
			f.fx.Exec(t, `UPDATE collaboration_conversion_preparation SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1`, *prep.PreparationID)
			if err = f.svc.CleanupConversionPreparation(f.ctx); err != nil {
				t.Fatal(err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='cleaned'`, *prep.PreparationID) != 1 {
				t.Fatal("deleted source stranded preparation cleanup")
			}
			if reader, err := store.GetReader(f.ctx, key); err == nil {
				_ = reader.Close()
				t.Fatal("deleted source left prepared object readable")
			}
		})
	}
}

func TestCollaborationConversionRejectedLeaseCleansLateCurrentObject(t *testing.T) {
	for _, reason := range []string{"expired", "revoked_source"} {
		t.Run(reason, func(t *testing.T) {
			f, source, issue, prep := conversionFilesFixture(t, 1)
			store := f.svc.Storage
			paused := &conversionPausedUpload{Storage: store, arrived: make(chan string, 1), release: make(chan struct{})}
			f.svc.Storage = paused
			request := util.MustParseUUID(uuid.NewString())
			done := make(chan error, 1)
			go func() {
				_, _, err := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
				done <- err
			}()
			var key string
			select {
			case key = <-paused.arrived:
			case <-time.After(5 * time.Second):
				t.Fatal("old worker never reached upload")
			}
			var once sync.Once
			unblock := func() { once.Do(func() { close(paused.release) }) }
			defer unblock()
			if reason == "revoked_source" {
				f.fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, source, f.creator)
			}
			f.fx.Exec(t, `UPDATE collaboration_conversion_preparation SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1`, *prep.PreparationID)
			f.fx.Exec(t, `UPDATE collaboration_conversion_operation SET lease_until=clock_timestamp()-interval '1 second' WHERE request_id=$1`, request)
			if err := f.svc.RecoverConversionBatch(f.ctx); err != nil {
				t.Fatal(err)
			}
			result, status, err := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if err != nil || status != 200 || result.Outcome != "rejected" {
				t.Fatalf("replacement lease did not terminate: %+v %d %v", result, status, err)
			}
			if err := f.svc.CleanupConversionPreparation(f.ctx); err != nil {
				t.Fatal(err)
			}
			if err := f.svc.CleanupConversionOrphan(f.ctx); err != nil {
				t.Fatal(err)
			}
			unblock()
			select {
			case err := <-done:
				if err == nil {
					t.Fatal("abandoned old worker published a mapping")
				}
			case <-time.After(5 * time.Second):
				t.Fatal("late worker failed to finish")
			}
			reader, err := store.GetReader(f.ctx, key)
			if err != nil {
				t.Fatal("fixture did not reproduce a late uploaded object", err)
			}
			_ = reader.Close()
			// Advance the retained tombstone's retry horizon, not the product
			// cleanup interval, so the next sweep must remove the late bytes.
			f.fx.Exec(t, `UPDATE collaboration_conversion_object_attempt SET cleaned_at=clock_timestamp()-interval '11 minutes' WHERE storage_key=$1`, key)
			if err := f.svc.CleanupConversionOrphan(f.ctx); err != nil {
				t.Fatal(err)
			}
			if reader, err := store.GetReader(f.ctx, key); err == nil {
				_ = reader.Close()
				t.Fatal("abandoned current target escaped repeated cleanup")
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment WHERE source_workspace_id=$1`, source) != 0 {
				t.Fatal("late rejected upload published an attachment")
			}
		})
	}
}

func TestCollaborationConversionOrphanSweepPreservesConsumedBytes(t *testing.T) {
	f, source, issue, input, _, _ := conversionWriterFixture(t)
	var key string
	f.fx.QueryRow(t, `SELECT storage_key FROM collaboration_conversion_file WHERE preparation_id=$1`, input.PreparationID).Scan(&key)
	read := func() []byte {
		t.Helper()
		reader, err := f.svc.Storage.GetReader(f.ctx, key)
		if err != nil {
			t.Fatal(err)
		}
		defer reader.Close()
		data, err := io.ReadAll(reader)
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	before := read()
	result, status, err := f.svc.CommitConversion(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
	if err != nil || status != 200 || result.Outcome != "converted" {
		t.Fatalf("conversion failed: %+v %d %v", result, status, err)
	}
	f.fx.Exec(t, `UPDATE collaboration_conversion_preparation SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1`, input.PreparationID)
	for range 2 {
		if err := f.svc.CleanupConversionPreparation(f.ctx); err != nil {
			t.Fatal(err)
		}
		if err := f.svc.CleanupConversionOrphan(f.ctx); err != nil {
			t.Fatal(err)
		}
	}
	if !bytes.Equal(before, read()) || f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='prepared'`, input.PreparationID) != 1 {
		t.Fatal("orphan sweep altered delivered bytes or mapping")
	}
}

func TestCollaborationConversionOrphanSweepPrioritizesUncleanedAttempts(t *testing.T) {
	f, source, issue, prep := conversionFilesFixture(t, 2)
	advanced, _, err := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *prep.PreparationID, ConversionAdvanceInput{"1"})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = f.svc.CancelConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *prep.PreparationID, ConversionAdvanceInput{advanced.PreparationRevision}); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := f.svc.CleanupConversionPreparation(f.ctx); err != nil {
			t.Fatal(err)
		}
	}
	var first, second pgtype.UUID
	f.fx.QueryRow(t, `SELECT source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 AND ordinal=0`, *prep.PreparationID).Scan(&first)
	f.fx.QueryRow(t, `SELECT source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 AND ordinal=1`, *prep.PreparationID).Scan(&second)
	f.fx.Exec(t, `UPDATE collaboration_conversion_object_attempt SET cleaned_at=clock_timestamp()-interval '11 minutes' WHERE preparation_id=$1 AND source_attachment_id=$2`, *prep.PreparationID, first)
	if err := f.svc.CleanupConversionOrphan(f.ctx); err != nil {
		t.Fatal(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_object_attempt WHERE preparation_id=$1 AND source_attachment_id=$2 AND cleaned_at>clock_timestamp()-interval '1 minute'`, *prep.PreparationID, second) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_object_attempt WHERE preparation_id=$1 AND source_attachment_id=$2 AND cleaned_at<clock_timestamp()-interval '10 minutes'`, *prep.PreparationID, first) != 1 {
		t.Fatal("retrying tombstone overtook a never-cleaned attempt")
	}
	if err := f.svc.CleanupConversionOrphan(f.ctx); err != nil {
		t.Fatal(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_object_attempt WHERE preparation_id=$1 AND cleaned_at>clock_timestamp()-interval '1 minute'`, *prep.PreparationID) != 2 {
		t.Fatal("old retry tombstone did not receive the next sweep")
	}
}
