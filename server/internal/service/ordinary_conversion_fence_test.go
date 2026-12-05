package service

import (
	"errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"testing"
)

func TestOrdinaryConversionWriteFenceRejectsConvertedAndConcurrentOwner(t *testing.T) {
	f := newCollaborationFixture(t)
	id := util.MustParseUUID(f.fx.Issue(t, "Fence owner"))
	var allowed bool
	if err := f.fx.Pool.QueryRow(f.ctx, `SELECT lock_ordinary_issue_write($1)`, id).Scan(&allowed); err != nil || !allowed {
		t.Fatalf("ordinary write: %v %v", allowed, err)
	}
	holder, err := f.fx.Pool.Begin(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer holder.Rollback(f.ctx)
	if _, err = holder.Exec(f.ctx, `SELECT id FROM issue WHERE id=$1 FOR UPDATE`, id); err != nil {
		t.Fatal(err)
	}
	if err = f.fx.Pool.QueryRow(f.ctx, `SELECT lock_ordinary_issue_write($1)`, id).Scan(&allowed); err != nil || allowed {
		t.Fatalf("concurrent owner must refuse: %v %v", allowed, err)
	}
	if err = holder.Rollback(f.ctx); err != nil {
		t.Fatal(err)
	}
	f.fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"issue_id": id, "initiator_user_id": f.creator}, "issue_id=$1", id)
	if err = f.fx.Pool.QueryRow(f.ctx, `SELECT lock_ordinary_issue_write($1)`, id).Scan(&allowed); err != nil || allowed {
		t.Fatalf("converted write: %v %v", allowed, err)
	}
	if err = f.fx.Pool.QueryRow(f.ctx, `SELECT lock_issue_execution($1)`, id).Scan(&allowed); err != nil || allowed {
		t.Fatalf("historical execution retry: %v %v", allowed, err)
	}
	if err = f.fx.Pool.QueryRow(f.ctx, `SELECT lock_ordinary_issue_write($1)`, uuid.NewString()).Scan(&allowed); err != nil || allowed {
		t.Fatalf("deleted owner: %v %v", allowed, err)
	}
	if err = f.fx.Pool.QueryRow(f.ctx, `SELECT lock_ordinary_issue_write(NULL)`).Scan(&allowed); err != nil || !allowed {
		t.Fatalf("unbound attachment: %v %v", allowed, err)
	}
}

func TestOrdinaryCommentAndAttachmentCannotWriteAfterConversion(t *testing.T) {
	f, id, input := conversionCommitFixture(t, false)
	originalComment := util.MustParseUUID(f.fx.Comment(t, util.UUIDToString(id), "Retained comment"))
	// Refresh the preparation after the ordinary comment becomes part of history.
	source := util.MustParseUUID(f.workspace)
	options, err := f.svc.ConversionOptions(f.ctx, source, id)
	if err != nil {
		t.Fatal(err)
	}
	prepared, _, err := f.svc.CreateConversionPreparation(f.ctx, source, id, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if err != nil {
		t.Fatal(err)
	}
	progress, err := f.svc.ConversionPreparation(f.ctx, source, id, *prepared.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	input.ExpectedIssueRevision = options["expected_issue_revision"].(string)
	input.PreparationID = *prepared.PreparationID
	input.ExpectedPreparationRevision = prepared.PreparationRevision
	input.ConfirmedSnapshotToken = *progress["confirmed_snapshot_token"].(*string)
	result, _, err := f.svc.CommitConversion(f.ctx, source, id, util.MustParseUUID(uuid.NewString()), input)
	if err != nil || result.Outcome != "converted" {
		t.Fatalf("convert: %+v %v", result, err)
	}
	_, err = f.svc.Queries.CreateComment(f.ctx, db.CreateCommentParams{IssueID: id, WorkspaceID: source, AuthorType: "member", AuthorID: util.MustParseUUID(f.creator), Content: "Late ordinary comment", Type: "comment"})
	if !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("late comment accepted: %v", err)
	}
	_, err = f.svc.Queries.UpdateComment(f.ctx, db.UpdateCommentParams{ID: originalComment, Content: "Late edit", SourceTaskID: pgtype.UUID{}})
	if !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("late edit accepted: %v", err)
	}
	deleted, err := f.svc.Queries.DeleteComment(f.ctx, db.DeleteCommentParams{ID: originalComment, WorkspaceID: source})
	if err != nil || deleted.Changed {
		t.Fatalf("late delete accepted: %+v %v", deleted, err)
	}
	_, err = f.svc.Queries.CreateAttachment(f.ctx, db.CreateAttachmentParams{ID: util.MustParseUUID(uuid.NewString()), WorkspaceID: source, IssueID: id, UploaderType: "member", UploaderID: util.MustParseUUID(f.creator), Filename: "late.txt", Url: "/uploads/late.txt", ContentType: "text/plain", SizeBytes: 1})
	if !errors.Is(err, pgx.ErrNoRows) {
		t.Fatalf("late attachment accepted: %v", err)
	}
	comment, err := f.svc.Queries.GetComment(f.ctx, originalComment)
	if err != nil || comment.Content != "Retained comment" {
		t.Fatalf("original content changed: %v", err)
	}
}
