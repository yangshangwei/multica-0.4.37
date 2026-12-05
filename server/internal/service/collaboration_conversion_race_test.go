package service

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type conversionCommitAnswer struct {
	receipt ConversionReceipt
	status  int
	err     error
}

func conversionWriterFixture(t *testing.T) (*collaborationFixture, pgtype.UUID, pgtype.UUID, ConversionCommitInput, pgtype.UUID, pgtype.UUID) {
	t.Helper()
	f, source, issue := newConversionFixture(t)
	comment := util.MustParseUUID(f.fx.Comment(t, util.UUIDToString(issue), "Reviewed history"))
	url, err := f.svc.Storage.Upload(f.ctx, "reviewed.txt", []byte("reviewed"), "text/plain", "reviewed.txt")
	if err != nil {
		t.Fatal(err)
	}
	file := util.MustParseUUID(f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": source, "issue_id": issue, "uploader_type": "member", "uploader_id": f.creator, "filename": "reviewed.txt", "url": url, "content_type": "text/plain", "size_bytes": 8}))
	f.fx.Cleanup(t, `DELETE FROM attachment WHERE issue_id=$1`, issue)
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment WHERE source_workspace_id=$1`, source)
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment_reference WHERE attachment_id IN (SELECT id FROM collaboration_attachment WHERE source_workspace_id=$1)`, source)
	options, err := f.svc.ConversionOptions(f.ctx, source, issue)
	if err != nil {
		t.Fatal(err)
	}
	prepared, _, err := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if err != nil {
		t.Fatal(err)
	}
	prepared, _, err = f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *prepared.PreparationID, ConversionAdvanceInput{prepared.PreparationRevision})
	if err != nil || prepared.PreparationState != "ready" {
		t.Fatalf("prepare reviewed file: %+v %v", prepared, err)
	}
	progress, err := f.svc.ConversionPreparation(f.ctx, source, issue, *prepared.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	input := ConversionCommitInput{ProtocolVersion: 1, Mode: "convert", ExpectedIssueRevision: options["expected_issue_revision"].(string), PreparationID: *prepared.PreparationID, ExpectedPreparationRevision: prepared.PreparationRevision, ConfirmedSnapshotToken: *progress["confirmed_snapshot_token"].(*string), ShareScope: "whole_task", SharingConfirmed: true, HandlerUserID: util.MustParseUUID(f.handler)}
	return f, source, issue, input, comment, file
}

// Exercise the real generated writers, rather than a stand-in lock statement.
// In the first order conversion must observe the committed ordinary change;
// in the reverse order a writer waiting on an old snapshot must reclassify.
func TestConversionCommitOrdinaryWriterOrders(t *testing.T) {
	for _, writer := range []string{"comment_create", "comment_update", "comment_delete", "attachment_create", "attachment_delete", "enqueue", "deferred"} {
		for _, first := range []string{"ordinary", "conversion"} {
			t.Run(writer+"/"+first+"_first", func(t *testing.T) {
				f, source, issue, input, comment, file := conversionWriterFixture(t)
				runtime := util.MustParseUUID(f.fx.Runtime(t, "Ordinary writer runtime"))
				agent := util.MustParseUUID(f.fx.Agent(t, "Ordinary writer", util.UUIDToString(runtime)))
				f.fx.Cleanup(t, `DELETE FROM agent_task_queue WHERE issue_id=$1`, issue)
				ctx, cancel := context.WithTimeout(f.ctx, 15*time.Second)
				defer cancel()
				write := func(q *db.Queries) error {
					switch writer {
					case "comment_create":
						_, err := q.CreateComment(ctx, db.CreateCommentParams{IssueID: issue, WorkspaceID: source, AuthorType: "member", AuthorID: util.MustParseUUID(f.creator), Content: "New ordinary history", Type: "comment"})
						return err
					case "comment_update":
						_, err := q.UpdateComment(ctx, db.UpdateCommentParams{ID: comment, Content: "Changed ordinary history"})
						return err
					case "comment_delete":
						out, err := q.DeleteComment(ctx, db.DeleteCommentParams{ID: comment, WorkspaceID: source})
						if err == nil && !out.Changed {
							return pgx.ErrNoRows
						}
						return err
					case "attachment_create":
						_, err := q.CreateAttachment(ctx, db.CreateAttachmentParams{ID: util.MustParseUUID(uuid.NewString()), IssueID: issue, WorkspaceID: source, UploaderType: "member", UploaderID: util.MustParseUUID(f.creator), Filename: "new.txt", Url: "/uploads/new.txt", ContentType: "text/plain", SizeBytes: 1})
						return err
					case "attachment_delete":
						out, err := q.DeleteAttachment(ctx, db.DeleteAttachmentParams{ID: file, WorkspaceID: source})
						if err == nil && !out.Changed {
							return pgx.ErrNoRows
						}
						return err
					case "enqueue":
						_, err := q.CreateAgentTask(ctx, db.CreateAgentTaskParams{AgentID: agent, RuntimeID: runtime, IssueID: issue})
						return err
					default:
						_, err := q.CreateDeferredChannelIssueTask(ctx, db.CreateDeferredChannelIssueTaskParams{AgentID: agent, RuntimeID: runtime, IssueID: issue, FireAt: pgtype.Timestamptz{Time: time.Now().Add(time.Hour), Valid: true}})
						return err
					}
				}
				request := util.MustParseUUID(uuid.NewString())
				if first == "ordinary" {
					tx, err := f.pool.Begin(ctx)
					if err != nil {
						t.Fatal(err)
					}
					defer tx.Rollback(context.Background())
					if err = write(db.New(tx)); err != nil {
						t.Fatalf("ordinary write before conversion: %v", err)
					}
					var result conversionCommitAnswer
					done := make(chan error, 1)
					go func() {
						result.receipt, result.status, result.err = f.svc.CommitConversion(ctx, source, issue, request, input)
						done <- result.err
					}()
					waitWorkflowBlocked(t, &collaborationQueueFixture{collaborationFixture: f}, int(tx.Conn().PgConn().PID()), done)
					if err = tx.Commit(ctx); err != nil {
						t.Fatal(err)
					}
					if err = <-done; err != nil || result.status != 409 || result.receipt.Outcome != "rejected" {
						t.Fatalf("conversion ignored committed ordinary writer: %+v", result)
					}
					want := "revision_conflict"
					if writer == "enqueue" || writer == "deferred" {
						want = "conversion_execution_pending"
					}
					if result.receipt.Code != want || f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
						t.Fatalf("unexpected conversion after ordinary writer: %+v", result)
					}
					return
				}
				release := make(chan struct{})
				var once sync.Once
				unblock := func() { once.Do(func() { close(release) }) }
				defer unblock()
				barrier := recipientCommitStarter{TxStarter: f.pool, reached: make(chan int, 1), release: release}
				svc := *f.svc
				svc.TxStarter = barrier
				converted := make(chan conversionCommitAnswer, 1)
				go func() {
					r, status, err := svc.CommitConversion(ctx, source, issue, request, input)
					converted <- conversionCommitAnswer{r, status, err}
				}()
				var blocker int
				select {
				case blocker = <-barrier.reached:
				case result := <-converted:
					t.Fatalf("conversion did not reach commit: %+v", result)
				case <-ctx.Done():
					t.Fatal(ctx.Err())
				}
				written := make(chan error, 1)
				go func() { written <- write(f.svc.Queries) }()
				// NOWAIT writers may refuse immediately; existing lock-first writers
				// must visibly wait for this transaction and classify after it commits.
				var writeErr error
				finished := false
				for !finished {
					select {
					case writeErr = <-written:
						finished = true
					case <-ctx.Done():
						t.Fatal(ctx.Err())
					default:
					}
					var blocked bool
					if err := f.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND $1::int=ANY(pg_blocking_pids(pid)))`, blocker).Scan(&blocked); err != nil {
						t.Fatal(err)
					}
					if blocked {
						break
					}
				}
				unblock()
				result := <-converted
				if result.err != nil || result.status != 200 {
					t.Fatalf("leading conversion: %+v", result)
				}
				if !finished {
					writeErr = <-written
				}
				if !errors.Is(writeErr, pgx.ErrNoRows) {
					t.Fatalf("ordinary writer crossed conversion boundary: %v", writeErr)
				}
				if err := write(f.svc.Queries); !errors.Is(err, pgx.ErrNoRows) {
					t.Fatalf("fresh ordinary retry crossed conversion boundary: %v", err)
				}
				if f.fx.Count(t, `SELECT count(*) FROM comment WHERE issue_id=$1 AND content='Reviewed history'`, issue) != 1 || f.fx.Count(t, `SELECT count(*) FROM attachment WHERE issue_id=$1`, issue) != 1 || f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, issue) != 0 {
					t.Fatal("refused ordinary writer changed shared history or started execution")
				}
			})
		}
	}
}

func TestConversionCommitAuthorityChangeOrders(t *testing.T) {
	for _, authority := range []string{"source_membership", "recipient_account"} {
		for _, first := range []string{"revocation", "conversion"} {
			t.Run(authority+"/"+first+"_first", func(t *testing.T) {
				f, issue, input := conversionCommitFixture(t, false)
				source := util.MustParseUUID(f.workspace)
				ctx, cancel := context.WithTimeout(f.ctx, 15*time.Second)
				defer cancel()
				request := util.MustParseUUID(uuid.NewString())
				revoke := func(tx pgx.Tx) error {
					if authority == "source_membership" {
						_, err := tx.Exec(ctx, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, source, f.creator)
						return err
					}
					_, err := tx.Exec(ctx, `UPDATE "user" SET disabled_at=now() WHERE id=$1`, f.handler)
					return err
				}
				if first == "revocation" {
					tx, err := f.pool.Begin(ctx)
					if err != nil {
						t.Fatal(err)
					}
					defer tx.Rollback(context.Background())
					if err = revoke(tx); err != nil {
						t.Fatal(err)
					}
					var result conversionCommitAnswer
					done := make(chan error, 1)
					go func() {
						result.receipt, result.status, result.err = f.svc.CommitConversion(ctx, source, issue, request, input)
						done <- result.err
					}()
					waitWorkflowBlocked(t, &collaborationQueueFixture{collaborationFixture: f}, int(tx.Conn().PgConn().PID()), done)
					if err = tx.Commit(ctx); err != nil {
						t.Fatal(err)
					}
					<-done
					if authority == "source_membership" {
						if !errors.Is(result.err, pgx.ErrNoRows) {
							t.Fatalf("conversion did not reject the removed source member: %+v", result)
						}
					} else if result.err != nil || result.status != 409 || result.receipt.Code != "recipient_unavailable" {
						t.Fatalf("conversion did not reject the disabled recipient: %+v", result)
					}
					if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 || f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, issue) != 0 {
						t.Fatal("revoked conversion partially granted authority or emitted an event")
					}
					return
				}
				release := make(chan struct{})
				var once sync.Once
				unblock := func() { once.Do(func() { close(release) }) }
				defer unblock()
				barrier := recipientCommitStarter{TxStarter: f.pool, reached: make(chan int, 1), release: release}
				svc := *f.svc
				svc.TxStarter = barrier
				converted := make(chan conversionCommitAnswer, 1)
				go func() {
					r, status, err := svc.CommitConversion(ctx, source, issue, request, input)
					converted <- conversionCommitAnswer{r, status, err}
				}()
				var blocker int
				select {
				case blocker = <-barrier.reached:
				case result := <-converted:
					t.Fatalf("conversion did not reach commit: %+v", result)
				case <-ctx.Done():
					t.Fatal(ctx.Err())
				}
				done := make(chan error, 1)
				go func() {
					tx, err := f.pool.Begin(ctx)
					if err != nil {
						done <- err
						return
					}
					defer tx.Rollback(context.Background())
					if err = revoke(tx); err == nil {
						err = tx.Commit(ctx)
					}
					done <- err
				}()
				waitWorkflowBlocked(t, &collaborationQueueFixture{collaborationFixture: f}, blocker, done)
				unblock()
				result := <-converted
				if result.err != nil || result.status != 200 {
					t.Fatalf("leading conversion failed: %+v", result)
				}
				if err := <-done; err != nil {
					t.Fatal(err)
				}
				recovered, status, err := f.svc.ConversionResult(ctx, source, issue, request, pgtype.UUID{}, "")
				if err != nil || status != 200 || recovered.EventID == nil || *recovered.EventID != *result.receipt.EventID || recovered.Code != "issue_converted" {
					t.Fatalf("later revocation rewrote committed result: %+v %d %v", recovered, status, err)
				}
			})
		}
	}
}
