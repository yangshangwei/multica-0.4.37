package service

import (
	"context"
	"errors"
	"fmt"
	"github.com/multica-ai/multica/server/internal/storage"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func newConversionFixture(t *testing.T) (*collaborationFixture, pgtype.UUID, pgtype.UUID) {
	t.Helper()
	f, _ := newCollaborationAttachmentFixture(t)
	source := util.MustParseUUID(f.workspace)
	issue := util.MustParseUUID(f.fx.Issue(t, "Conversion original"))
	for _, table := range []string{"collaboration_conversion_operation", "collaboration_conversion_preparation"} {
		f.fx.Cleanup(t, "DELETE FROM "+table+" WHERE source_workspace_id=$1", source)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_conversion_file WHERE preparation_id IN(SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, source)
	f.fx.Cleanup(t, `DELETE FROM collaboration_conversion_object_attempt WHERE preparation_id IN(SELECT id FROM collaboration_conversion_preparation WHERE source_workspace_id=$1)`, source)
	return f, source, issue
}
func TestCollaborationConversionPreparationZeroAndCrossKind(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	options, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	if options["eligible"] != true {
		t.Fatalf("ineligible %v", options["blockers"])
	}
	request := util.MustParseUUID(uuid.NewString())
	r, status, e := f.svc.CreateConversionPreparation(f.ctx, source, issue, request, ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if e != nil || status != 201 || r.PreparationState != "ready" {
		t.Fatalf("zero prep: %+v %d %v", r, status, e)
	}
	original, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
	if e != nil || status != 200 || original.PreparationID == nil || *original.PreparationID != *r.PreparationID {
		t.Fatalf("recovery %v", e)
	}
	_, _, e = f.svc.CancelConversionPreparation(f.ctx, source, issue, request, *r.PreparationID, ConversionAdvanceInput{"1"})
	if !collaborationErrorCode(e, "idempotency_conflict") {
		t.Fatalf("cross kind accepted %v", e)
	}
	f.fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, source, f.creator)
	if _, status, e = f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, ""); e != nil || status != 200 {
		t.Fatalf("lost source receipt %d %v", status, e)
	}
	if _, e = f.svc.ConversionPreparation(f.ctx, source, issue, *r.PreparationID); e == nil {
		t.Fatal("lost source read preparation")
	}
}
func TestCollaborationConversionPreparationThirtyFiveAndReservation(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	for i := 0; i < 35; i++ {
		key := fmt.Sprintf("old-%d.txt", i)
		url, e := f.svc.Storage.Upload(f.ctx, key, []byte("old"), "text/plain", key)
		if e != nil {
			t.Fatal(e)
		}
		f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": f.workspace, "issue_id": util.UUIDToString(issue), "uploader_type": "member", "uploader_id": f.creator, "filename": key, "url": url, "content_type": "text/plain", "size_bytes": 3})
	}
	options, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	r, _, e := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if e != nil {
		t.Fatal(e)
	}
	first, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *r.PreparationID, ConversionAdvanceInput{"1"})
	if e != nil || first.PreparationState != "preparing" {
		t.Fatalf("first: %+v %v", first, e)
	}
	second, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *r.PreparationID, ConversionAdvanceInput{first.PreparationRevision})
	if e != nil || second.PreparationState != "ready" {
		t.Fatalf("second %+v %v", second, e)
	}
	progress, e := f.svc.ConversionPreparation(f.ctx, source, issue, *r.PreparationID)
	if e != nil || progress["prepared_files"] != 35 {
		t.Fatalf("incomplete %v %v", progress, e)
	}
	var draft, target, old pgtype.UUID
	if e = f.pool.QueryRow(f.ctx, `SELECT draft_id,target_attachment_id,source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 LIMIT 1`, *r.PreparationID).Scan(&draft, &target, &old); e != nil {
		t.Fatal(e)
	}
	if _, e = f.svc.GetAttachment(f.ctx, pgtype.UUID{}, draft, target); e == nil {
		t.Fatal("reserved read bypass")
	}
	if e = f.svc.DiscardAttachmentDraft(f.ctx, draft, target); e == nil {
		t.Fatal("reserved discard bypass")
	}
	if data, _, _, e := f.svc.ConversionPreparationContent(f.ctx, source, issue, *r.PreparationID, old); e != nil || string(data) != "old" {
		t.Fatalf("prepared byte preview %v", e)
	}
	f.fx.Comment(t, util.UUIDToString(issue), "new information")
	if _, _, _, e = f.svc.ConversionPreparationContent(f.ctx, source, issue, *r.PreparationID, old); !collaborationErrorCode(e, "preparation_stale") {
		t.Fatalf("changed content preview %v", e)
	}
}

func TestCollaborationConversionRecoveryRetainsClaimAndCleansCancelled(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	url, e := f.svc.Storage.Upload(f.ctx, "old.txt", []byte("old"), "text/plain", "old.txt")
	if e != nil {
		t.Fatal(e)
	}
	old := util.MustParseUUID(f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": f.workspace, "issue_id": util.UUIDToString(issue), "uploader_type": "member", "uploader_id": f.creator, "filename": "old.txt", "url": url, "content_type": "text/plain", "size_bytes": 3}))
	options, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	r, _, e := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if e != nil {
		t.Fatal(e)
	}
	originalStore := f.svc.Storage
	f.svc.Storage = conversionFailUpload{Storage: originalStore}
	request := util.MustParseUUID(uuid.NewString())
	_, _, e = f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *r.PreparationID, ConversionAdvanceInput{"1"})
	if !collaborationErrorCode(e, "storage_unavailable") {
		t.Fatalf("expected transient upload failure %v", e)
	}
	pending, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
	if e != nil || status != 202 || pending.Code != "operation_incomplete" {
		t.Fatalf("claim lost %+v %d %v", pending, status, e)
	}
	f.svc.Storage = originalStore
	f.fx.Exec(t, `UPDATE collaboration_conversion_operation SET lease_until=clock_timestamp()-interval '1 second' WHERE request_id=$1`, request)
	if e = f.svc.RecoverConversionBatch(f.ctx); e != nil {
		t.Fatal(e)
	}
	done, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
	if e != nil || status != 200 || done.PreparationState != "ready" {
		t.Fatalf("recovery %+v %d %v", done, status, e)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
		t.Fatal("recovery auto converted")
	}
	cancelled, _, e := f.svc.CancelConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *r.PreparationID, ConversionAdvanceInput{done.PreparationRevision})
	if e != nil || cancelled.Outcome != "preparation_cancelled" {
		t.Fatal(e)
	}
	if _, _, _, e = f.svc.ConversionPreparationContent(f.ctx, source, issue, *r.PreparationID, old); e == nil {
		t.Fatal("cancelled preview leaked")
	}
	if e = f.svc.CleanupConversionPreparation(f.ctx); e != nil {
		t.Fatal(e)
	}
	if e = f.svc.CleanupConversionOrphan(f.ctx); e != nil {
		t.Fatal(e)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='cleaned'`, *r.PreparationID) != 1 {
		t.Fatal("cancelled bytes not cleaned")
	}
}

type conversionFailUpload struct{ storage.Storage }

func (conversionFailUpload) Upload(context.Context, string, []byte, string, string) (string, error) {
	return "", errors.New("synthetic upload outage")
}

func TestCollaborationConversionGateRefusalDoesNotClaimRequest(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	options, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	f.fx.Exec(t, `UPDATE collaboration_execution_gate SET creation_enabled=false WHERE id=1`)
	request := util.MustParseUUID(uuid.NewString())
	_, _, e = f.svc.CreateConversionPreparation(f.ctx, source, issue, request, ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if !collaborationErrorCode(e, "collaboration_unavailable") {
		t.Fatalf("gate refusal %v", e)
	}
	result, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
	if e != nil || status != 404 || result.Code != "operation_not_found" {
		t.Fatalf("gate claimed request %+v %d %v", result, status, e)
	}
}

func TestCollaborationConversionMissingSourceIsDurableRejection(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": f.workspace, "issue_id": util.UUIDToString(issue), "uploader_type": "member", "uploader_id": f.creator, "filename": "missing.txt", "url": f.svc.Storage.ObjectURL("missing.txt"), "content_type": "text/plain", "size_bytes": 3})
	options, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	prep, _, e := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if e != nil {
		t.Fatal(e)
	}
	request := util.MustParseUUID(uuid.NewString())
	r, status, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, request, *prep.PreparationID, ConversionAdvanceInput{"1"})
	if e != nil || status != 409 || r.Outcome != "rejected" || r.Code != "attachment_unavailable" {
		t.Fatalf("missing source not final %+v %d %v", r, status, e)
	}
	got, status, e := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
	if e != nil || status != 200 || got.Outcome != "rejected" {
		t.Fatalf("missing rejection receipt %+v %d %v", got, status, e)
	}
}
