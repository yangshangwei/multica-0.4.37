package service

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestConversionCommitExecutionEligibilityAndTerminalHistory(t *testing.T) {
	for _, state := range []string{"queued", "dispatched", "running", "waiting_local_directory", "deferred", "completed", "failed", "cancelled"} {
		t.Run(state, func(t *testing.T) {
			f, issue, input := conversionCommitFixture(t, false)
			source := util.MustParseUUID(f.workspace)
			runtime := f.fx.Runtime(t, "Historical runtime")
			agent := f.fx.Agent(t, "Historical agent", runtime)
			task := util.MustParseUUID(f.fx.Task(t, agent, testutil.Cols{"issue_id": issue, "runtime_id": runtime, "status": state}))
			terminal := state == "completed" || state == "failed" || state == "cancelled"
			options, err := f.svc.ConversionOptions(f.ctx, source, issue)
			if err != nil || options["eligible"] != terminal {
				t.Fatalf("execution eligibility for %s: %v %v", state, options, err)
			}
			receipt, status, err := f.svc.CommitConversion(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
			if err != nil {
				t.Fatal(err)
			}
			if !terminal {
				if status != 409 || receipt.Code != "conversion_execution_pending" || f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
					t.Fatalf("live execution converted: %+v %d", receipt, status)
				}
				return
			}
			if status != 200 || receipt.Outcome != "converted" || f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE id=$1 AND status=$2`, task, state) != 1 {
				t.Fatalf("terminal history lost or disallowed: %+v %d", receipt, status)
			}
			if _, err := f.svc.Queries.CreateRetryTask(f.ctx, db.CreateRetryTaskParams{ID: task}); !errors.Is(err, pgx.ErrNoRows) {
				t.Fatalf("historical execution gained retry authority: %v", err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, issue) != 1 {
				t.Fatal("historical retry created ordinary execution")
			}
		})
	}
}

func TestConversionCommitCapturedSourceAndPrivateWorkRemainBlocked(t *testing.T) {
	for _, reason := range []string{"captured_source", "private_work"} {
		t.Run(reason, func(t *testing.T) {
			f, issue, input := conversionCommitFixture(t, false)
			source := util.MustParseUUID(f.workspace)
			privateID := uuid.NewString()
			want := "conversion_execution_pending"
			if reason == "captured_source" {
				anchor := f.fx.Comment(t, util.UUIDToString(issue), "Captured ordinary input")
				capture := f.fx.Insert(t, "issue_source_context", testutil.Cols{"id": privateID, "workspace_id": source, "source_issue_id": issue, "anchor_comment_id": anchor, "captured_by_user_id": f.creator, "snapshot_version": 1, "snapshot": "{}", "capture_digest": "conversion-boundary", "state": "abandoned"})
				runtime := f.fx.Runtime(t, "Captured source runtime")
				agent := f.fx.Agent(t, "Captured source agent", runtime)
				f.fx.Task(t, agent, testutil.Cols{"runtime_id": runtime, "status": "deferred", "context": `{"type":"quick_create","source_context_id":"` + capture + `"}`})
			} else {
				want = "conversion_unavailable"
				f.fx.InsertNoID(t, "collaboration_work_issue", testutil.Cols{"collaboration_issue_id": privateID, "source_workspace_id": uuid.NewString(), "actor_user_id": f.outsider, "target_workspace_id": source, "work_issue_id": issue, "request_id": uuid.NewString(), "payload_hash": "conversion-private-work"}, "work_issue_id=$1", issue)
			}
			options, err := f.svc.ConversionOptions(f.ctx, source, issue)
			if err != nil || options["eligible"] != false {
				t.Fatalf("private source incorrectly eligible: %v %v", options, err)
			}
			encoded, err := json.Marshal(options)
			if err != nil || strings.Contains(string(encoded), privateID) || strings.Contains(string(encoded), f.outsider) {
				t.Fatal("eligibility disclosed a private source or its owner")
			}
			// The private-work association does not change the issue revision. It
			// must still be detected in the actual commit after the old preview.
			if reason == "private_work" {
				r, status, err := f.svc.CommitConversion(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
				if err != nil || status != 409 || r.Code != want || f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
					t.Fatalf("late private association was converted: %+v %d %v", r, status, err)
				}
			}
			blockers := options["blockers"].([]string)
			if len(blockers) != 1 || blockers[0] != want {
				t.Fatalf("incorrect private refusal: %v", blockers)
			}
		})
	}
}

func TestConversionHistoricalPluginCommentRetainsItsOrigin(t *testing.T) {
	f, source, issue := newConversionFixture(t)
	pluginID := util.MustParseUUID(uuid.NewString())
	created, err := f.svc.Queries.CreateComment(f.ctx, db.CreateCommentParams{IssueID: issue, WorkspaceID: source, AuthorType: "plugin", AuthorID: pluginID, Content: "Historical plugin observation", Type: "comment"})
	if err != nil {
		t.Fatal(err)
	}
	options, err := f.svc.ConversionOptions(f.ctx, source, issue)
	if err != nil {
		t.Fatal(err)
	}
	materials, err := f.svc.ConversionMaterials(f.ctx, source, issue, options["snapshot_token"].(string), "comments", "")
	if err != nil {
		t.Fatal(err)
	}
	items := materials["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("historical plugin comment omitted: %d", len(items))
	}
	comment := items[0].(ConversionComment)
	if comment.ID != created.ID || comment.Content != created.Content || comment.Author.Type != "plugin" || comment.Author.ID != pluginID || comment.Author.Name != nil || comment.Author.AvatarURL != nil {
		t.Fatalf("plugin identity was lost or relabeled: %+v", comment)
	}
	prepared, _, err := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if err != nil {
		t.Fatal(err)
	}
	progress, err := f.svc.ConversionPreparation(f.ctx, source, issue, *prepared.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	input := ConversionCommitInput{ProtocolVersion: 1, Mode: "convert", ExpectedIssueRevision: options["expected_issue_revision"].(string), PreparationID: *prepared.PreparationID, ExpectedPreparationRevision: prepared.PreparationRevision, ConfirmedSnapshotToken: *progress["confirmed_snapshot_token"].(*string), ShareScope: "whole_task", SharingConfirmed: true, HandlerUserID: util.MustParseUUID(f.handler)}
	r, status, err := f.svc.CommitConversion(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
	if err != nil || status != 200 || r.Outcome != "converted" {
		t.Fatalf("plugin history prevented conversion: %+v %d %v", r, status, err)
	}
	history, err := f.svc.GetComment(collaborationContext(f.handler), issue, created.ID)
	if err != nil || history.ID != created.ID || history.AuthorType != "plugin" || history.Content != created.Content || history.Author != nil || history.InformationRequestID != nil || history.CanEdit || !history.CreatedAt.Equal(created.CreatedAt.Time) {
		t.Fatalf("shared historical plugin comment changed origin or powers: %+v %v", history, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM comment WHERE id=$1 AND author_type='plugin' AND author_id=$2`, created.ID, pluginID) != 1 {
		t.Fatal("conversion rewrote the stored plugin author")
	}
}
