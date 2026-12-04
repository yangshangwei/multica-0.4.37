package service

import (
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
)

func TestCollaborationConversionBatchSizesAndReservationWriters(t *testing.T) {
	for _, count := range []int{0, 1, 32, 33, 35} {
		t.Run(fmt.Sprint(count), func(t *testing.T) {
			f, source, issue, prep := conversionFilesFixture(t, count)
			current := prep
			for current.PreparationState != "ready" {
				next, _, e := f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *prep.PreparationID, ConversionAdvanceInput{current.PreparationRevision})
				if e != nil {
					t.Fatal(e)
				}
				current = next
			}
			progress, e := f.svc.ConversionPreparation(f.ctx, source, issue, *prep.PreparationID)
			if e != nil || progress["prepared_files"] != count {
				t.Fatalf("lost files %v %v", progress, e)
			}
			if count == 0 {
				return
			}
			var draft, target, old pgtype.UUID
			if e = f.pool.QueryRow(f.ctx, `SELECT draft_id,target_attachment_id,source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 ORDER BY ordinal LIMIT 1`, *prep.PreparationID).Scan(&draft, &target, &old); e != nil {
				t.Fatal(e)
			}
			upload := CollaborationAttachmentUpload{DraftID: draft, SourceWorkspaceID: source, RequestID: uuid.NewString(), Name: "bypass.txt", ContentType: "text/plain", Data: []byte("bypass")}
			if _, e = f.svc.UploadAttachmentDraft(f.ctx, upload); !collaborationErrorCode(e, "attachment_scope_mismatch") {
				t.Fatalf("reserved upload %v", e)
			}
			// The raw Issue fixture does not advance production's allocation counter.
			f.fx.Exec(t, `UPDATE workspace SET issue_counter=(SELECT max(number) FROM issue WHERE workspace_id=$1) WHERE id=$1`, source)
			create := f.params(t)
			create.DraftID = &draft
			create.AttachmentIDs = []pgtype.UUID{target}
			if _, e = f.svc.Create(f.ctx, create); !collaborationErrorCode(e, "attachment_scope_mismatch") {
				t.Fatalf("reserved create %v", e)
			}
			if e = f.svc.DiscardAttachmentDraft(f.ctx, draft, target); !collaborationErrorCode(e, "attachment_scope_mismatch") {
				t.Fatalf("reserved discard %v", e)
			}
			if _, e = f.svc.GetAttachment(f.ctx, pgtype.UUID{}, draft, target); !collaborationErrorCode(e, "not_found") {
				t.Fatalf("reserved download %v", e)
			}
			if _, e = f.svc.ListDraftAttachments(f.ctx, draft); !collaborationErrorCode(e, "not_found") {
				t.Fatalf("reserved list %v", e)
			}
			if _, e = f.svc.MintAttachmentReadStamp(f.ctx, issue, target); !collaborationErrorCode(e, "not_found") {
				t.Fatalf("reserved native capability %v", e)
			}
			var uploadID string
			if e = f.pool.QueryRow(f.ctx, `SELECT upload_request_id::text FROM collaboration_conversion_file WHERE preparation_id=$1 AND target_attachment_id=$2`, *prep.PreparationID, target).Scan(&uploadID); e != nil {
				t.Fatal(e)
			}
			if _, e = f.svc.GetAttachmentUpload(f.ctx, draft, uploadID); !collaborationErrorCode(e, "not_found") {
				t.Fatalf("reserved upload metadata %v", e)
			}

			if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
				t.Fatal("ordinary path converted source")
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment WHERE source_workspace_id=$1 AND issue_id IS NOT NULL`, source) != 0 {
				t.Fatal("ordinary path consumed prepared files")
			}
			var prepared int
			if e = f.pool.QueryRow(f.ctx, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='prepared'`, *prep.PreparationID).Scan(&prepared); e != nil || prepared != count {
				t.Fatal("ordinary path destroyed preparation")
			}
		})
	}
}

func TestCollaborationConversionInvalidTriageDefaultUnavailable(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	f.fx.Exec(t, `UPDATE issue SET admission_status='pending',status='backlog' WHERE id=$1`, issue)
	f.fx.Exec(t, `INSERT INTO issue_triage(issue_id,workspace_id) VALUES($1,$2)`, issue, source)
	f.fx.Cleanup(t, `DELETE FROM issue_triage WHERE issue_id=$1`, issue)
	f.fx.Exec(t, `INSERT INTO workspace_triage_settings(workspace_id,acceptance_status) VALUES($1,'no-longer-defined') ON CONFLICT(workspace_id) DO UPDATE SET acceptance_status=EXCLUDED.acceptance_status`, source)
	f.fx.Cleanup(t, `DELETE FROM workspace_triage_settings WHERE workspace_id=$1`, source)
	out, e := f.svc.ConversionOptions(f.ctx, source, issue)
	if e != nil {
		t.Fatal(e)
	}
	if out["eligible"] != false || out["snapshot_token"] != nil || out["acceptance_context"] != nil {
		t.Fatalf("invalid default offered conversion %+v", out)
	}
}
