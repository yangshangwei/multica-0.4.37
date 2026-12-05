package service

import (
	"context"
	"encoding/json"
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func conversionCommitFixture(t *testing.T, pending bool) (*collaborationFixture, pgtype.UUID, ConversionCommitInput) {
	t.Helper()
	f := newCollaborationFixture(t)
	ws := util.MustParseUUID(f.workspace)
	if err := f.svc.Queries.SeedIssueStatusEntries(f.ctx, ws); err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, ws)
	admission := "not_required"
	mode := "convert"
	if pending {
		admission = "pending"
		mode = "accept_and_convert"
	}
	issue := util.MustParseUUID(f.fx.Issue(t, "Original task", testutil.Cols{"admission_status": admission, "creator_type": "agent", "creator_id": f.fx.Agent(t, "Original agent", "")}))
	if pending {
		f.fx.InsertNoID(t, "issue_triage", testutil.Cols{"issue_id": issue, "workspace_id": ws}, "issue_id=$1", issue)
	}
	for _, table := range []string{"collaboration_conversion_operation", "collaboration_conversion_preparation", "triage_action", "triage_notification"} {
		f.fx.Cleanup(t, `DELETE FROM `+table+` WHERE issue_id=$1`, issue)
	}
	options, err := f.svc.ConversionOptions(f.ctx, ws, issue)
	if err != nil {
		t.Fatal(err)
	}
	receipt, _, err := f.svc.CreateConversionPreparation(f.ctx, ws, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{ExpectedIssueRevision: options["expected_issue_revision"].(string), SnapshotToken: options["snapshot_token"].(string)})
	if err != nil || receipt.PreparationID == nil {
		t.Fatalf("prepare: %+v %v", receipt, err)
	}
	progress, err := f.svc.ConversionPreparation(f.ctx, ws, issue, *receipt.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	input := ConversionCommitInput{ProtocolVersion: 1, Mode: mode, ExpectedIssueRevision: options["expected_issue_revision"].(string), PreparationID: *receipt.PreparationID, ExpectedPreparationRevision: receipt.PreparationRevision, ConfirmedSnapshotToken: *progress["confirmed_snapshot_token"].(*string), ShareScope: "whole_task", SharingConfirmed: true, HandlerUserID: util.MustParseUUID(f.handler)}
	if pending {
		input.AcceptanceFields = map[string]json.RawMessage{}
	}
	return f, issue, input
}

func TestConversionCommitKeepsIdentityAndReturnsOriginalResult(t *testing.T) {
	for _, pending := range []bool{false, true} {
		t.Run(map[bool]string{false: "convert", true: "accept"}[pending], func(t *testing.T) {
			f, id, input := conversionCommitFixture(t, pending)
			ws := util.MustParseUUID(f.workspace)
			request := util.MustParseUUID(uuid.NewString())
			before, err := f.svc.Queries.GetIssue(f.ctx, id)
			if err != nil {
				t.Fatal(err)
			}
			receipt, status, err := f.svc.CommitConversion(f.ctx, ws, id, request, input)
			if err != nil || status != 200 || receipt.Outcome != "converted" {
				t.Fatalf("commit: %+v %d %v", receipt, status, err)
			}
			after, err := f.svc.Queries.GetIssue(f.ctx, id)
			if err != nil {
				t.Fatal(err)
			}
			if after.ID != before.ID || after.Number != before.Number || after.CreatorID != before.CreatorID || after.CreatorType != before.CreatorType || after.CurrentIterationID != before.CurrentIterationID || after.ProjectID != before.ProjectID {
				t.Fatal("conversion replaced original identity or attribution")
			}
			replay, _, err := f.svc.CommitConversion(f.ctx, ws, id, request, input)
			if err != nil {
				t.Fatal(err)
			}
			a, _ := json.Marshal(receipt)
			b, _ := json.Marshal(replay)
			if string(a) != string(b) {
				t.Fatal("replay changed immutable receipt")
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, id) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND recipient_user_id=$2`, id, f.handler) != 1 {
				t.Fatal("duplicate event or assignment notice")
			}
			if pending && f.fx.Count(t, `SELECT count(*) FROM triage_action WHERE issue_id=$1 AND action='accept' AND execution_status='not_requested'`, id) != 1 {
				t.Fatal("missing atomic acceptance history")
			}
			access, err := f.svc.ResolveIssueAccess(f.ctx, nil, id)
			if err != nil || access.InitiatorUserID != util.MustParseUUID(f.creator) {
				t.Fatalf("dispatcher identity: %+v %v", access, err)
			}
			input.HandlerUserID = util.MustParseUUID(f.creator)
			if _, _, err = f.svc.CommitConversion(f.ctx, ws, id, request, input); !collaborationErrorCode(err, "idempotency_conflict") {
				t.Fatalf("changed request: %v", err)
			}
		})
	}
}
func TestConversionCommitStaleAndInvalidAcceptanceDoNotPartiallyApply(t *testing.T) {
	for _, scenario := range []string{"stale", "invalid_date"} {
		t.Run(scenario, func(t *testing.T) {
			f, id, input := conversionCommitFixture(t, true)
			if scenario == "stale" {
				f.fx.Exec(t, `UPDATE issue SET description='changed',revision=revision+1 WHERE id=$1`, id)
			} else {
				input.AcceptanceFields["start_date"] = json.RawMessage(`"2026-12-31"`)
				input.AcceptanceFields["due_date"] = json.RawMessage(`"2026-12-01"`)
			}
			r, status, err := f.svc.CommitConversion(f.ctx, util.MustParseUUID(f.workspace), id, util.MustParseUUID(uuid.NewString()), input)
			if err != nil || status < 400 || r.Outcome != "rejected" {
				t.Fatalf("rejection: %+v %d %v", r, status, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND admission_status='pending'`, id) != 1 || f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, id) != 0 || f.fx.Count(t, `SELECT count(*) FROM triage_action WHERE issue_id=$1`, id) != 0 {
				t.Fatal("partial acceptance or sharing")
			}
		})
	}
}

func TestConversionCommitBindsAllThirtyFiveFilesAndRollsBackFailure(t *testing.T) {
	for _, fail := range []bool{false, true} {
		t.Run(map[bool]string{false: "complete", true: "rollback"}[fail], func(t *testing.T) {
			f, source, issue := newConversionFixture(t)
			for i := 0; i < 35; i++ {
				name := fmt.Sprintf("bind-%d.txt", i)
				url, err := f.svc.Storage.Upload(f.ctx, name, []byte("old"), "text/plain", name)
				if err != nil {
					t.Fatal(err)
				}
				f.fx.Insert(t, "attachment", testutil.Cols{"workspace_id": source, "issue_id": issue, "uploader_type": "member", "uploader_id": f.creator, "filename": name, "url": url, "content_type": "text/plain", "size_bytes": 3})
			}
			options, err := f.svc.ConversionOptions(f.ctx, source, issue)
			if err != nil {
				t.Fatal(err)
			}
			prepared, _, err := f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
			if err != nil {
				t.Fatal(err)
			}
			for prepared.PreparationState != "ready" {
				prepared, _, err = f.svc.AdvanceConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), *prepared.PreparationID, ConversionAdvanceInput{prepared.PreparationRevision})
				if err != nil {
					t.Fatal(err)
				}
			}
			progress, err := f.svc.ConversionPreparation(f.ctx, source, issue, *prepared.PreparationID)
			if err != nil {
				t.Fatal(err)
			}
			if fail {
				f.fx.Exec(t, `UPDATE collaboration_attachment SET discarded_at=now() WHERE id=(SELECT target_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 ORDER BY ordinal DESC LIMIT 1)`, *prepared.PreparationID)
			}
			input := ConversionCommitInput{ProtocolVersion: 1, Mode: "convert", ExpectedIssueRevision: options["expected_issue_revision"].(string), PreparationID: *prepared.PreparationID, ExpectedPreparationRevision: prepared.PreparationRevision, ConfirmedSnapshotToken: *progress["confirmed_snapshot_token"].(*string), ShareScope: "whole_task", SharingConfirmed: true, HandlerUserID: util.MustParseUUID(f.handler)}
			receipt, status, err := f.svc.CommitConversion(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
			if err != nil {
				t.Fatal(err)
			}
			count := f.fx.Count(t, `SELECT count(*) FROM collaboration_attachment WHERE issue_id=$1 AND delivered_at IS NOT NULL`, issue)
			if fail {
				if status != 409 || receipt.Code != "attachment_unavailable" || count != 0 || f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, issue) != 0 {
					t.Fatalf("partial conversion: %+v files=%d", receipt, count)
				}
			} else {
				if status != 200 || count != 35 {
					t.Fatalf("truncated binding: %+v files=%d", receipt, count)
				}
			}
		})
	}
}

func TestConversionCommitIterationFactsPreservedAndAdmissionJoinsOnce(t *testing.T) {
	for _, pending := range []bool{false, true} {
		t.Run(map[bool]string{false: "preserve", true: "join"}[pending], func(t *testing.T) {
			f, id, input := conversionCommitFixture(t, pending)
			ws := util.MustParseUUID(f.workspace)
			period := sourceFieldIteration(t, f, "Dispatch iteration")
			if pending {
				input.AcceptanceFields["current_iteration_id"], _ = json.Marshal(period)
				input.AcceptanceFields["expected_iteration_revision"] = json.RawMessage(`"1"`)
			} else {
				// Seed a preexisting frozen commitment, then observe its unchanged identity.
				f.fx.Exec(t, `UPDATE issue SET current_iteration_id=$2,iteration_rollover_count=2,revision=revision+1 WHERE id=$1`, id, period)
				f.fx.InsertNoID(t, "iteration_participation", testutil.Cols{"workspace_id": ws, "iteration_id": period, "issue_id": id, "first_joined_at": "2026-10-01T00:00:00Z", "current_joined_at": "2026-10-01T00:00:00Z", "in_original": true, "original_facts": `{"marker":"frozen commitment"}`}, "iteration_id=$1 AND issue_id=$2", period, id)
				options, err := f.svc.ConversionOptions(f.ctx, ws, id)
				if err != nil {
					t.Fatal(err)
				}
				prep, _, err := f.svc.CreateConversionPreparation(f.ctx, ws, id, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
				if err != nil {
					t.Fatal(err)
				}
				progress, err := f.svc.ConversionPreparation(f.ctx, ws, id, *prep.PreparationID)
				if err != nil {
					t.Fatal(err)
				}
				input.ExpectedIssueRevision = options["expected_issue_revision"].(string)
				input.PreparationID = *prep.PreparationID
				input.ExpectedPreparationRevision = prep.PreparationRevision
				input.ConfirmedSnapshotToken = *progress["confirmed_snapshot_token"].(*string)
			}
			r, status, err := f.svc.CommitConversion(f.ctx, ws, id, util.MustParseUUID(uuid.NewString()), input)
			if err != nil || status != 200 {
				t.Fatalf("iteration conversion: %+v %d %v", r, status, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM iteration_participation WHERE iteration_id=$1 AND issue_id=$2 AND current_joined_at IS NOT NULL`, period, id) != 1 {
				t.Fatal("duplicated/missing participation")
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND current_iteration_id=$2`, id, period) != 1 {
				t.Fatal("iteration identity lost")
			}
			if pending {
				if f.fx.Count(t, `SELECT count(*) FROM iteration_event WHERE iteration_id=$1 AND issue_id=$2`, period, id) != 1 {
					t.Fatal("admission did not join exactly once")
				}
			} else {
				if f.fx.Count(t, `SELECT count(*) FROM iteration_participation WHERE iteration_id=$1 AND issue_id=$2 AND in_original AND original_facts->>'marker'='frozen commitment' AND first_joined_at=current_joined_at`, period, id) != 1 || f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND iteration_rollover_count=2`, id) != 1 {
					t.Fatal("conversion rewrote commitment or rollover")
				}
			}
		})
	}
}

func TestConversionCommitChildSummaryLockRejectsConcurrentChange(t *testing.T) {
	f, id, _ := conversionCommitFixture(t, false)
	source := util.MustParseUUID(f.workspace)
	child := f.fx.Issue(t, "Confirmed child", testutil.Cols{"parent_issue_id": id})
	options, err := f.svc.ConversionOptions(f.ctx, source, id)
	if err != nil {
		t.Fatal(err)
	}
	prep, _, err := f.svc.CreateConversionPreparation(f.ctx, source, id, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if err != nil {
		t.Fatal(err)
	}
	progress, err := f.svc.ConversionPreparation(f.ctx, source, id, *prep.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	input := ConversionCommitInput{ProtocolVersion: 1, Mode: "convert", ExpectedIssueRevision: options["expected_issue_revision"].(string), PreparationID: *prep.PreparationID, ExpectedPreparationRevision: prep.PreparationRevision, ConfirmedSnapshotToken: *progress["confirmed_snapshot_token"].(*string), ShareScope: "whole_task", SharingConfirmed: true, HandlerUserID: util.MustParseUUID(f.handler)}
	holder, err := f.pool.Begin(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer holder.Rollback(f.ctx)
	if _, err = holder.Exec(f.ctx, `UPDATE issue SET title='Changed child' WHERE id=$1`, child); err != nil {
		t.Fatal(err)
	}
	request := util.MustParseUUID(uuid.NewString())
	r, status, err := f.svc.CommitConversion(f.ctx, source, id, request, input)
	if err != nil || status != 409 || r.Code != "revision_conflict" {
		t.Fatalf("racing child: %+v %d %v", r, status, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1`, id) != 0 {
		t.Fatal("conversion bypassed locked child summary")
	}
	if err = holder.Commit(f.ctx); err != nil {
		t.Fatal(err)
	}
	r, status, err = f.svc.CommitConversion(f.ctx, source, id, util.MustParseUUID(uuid.NewString()), input)
	if err != nil || status != 409 || r.Code != "preparation_stale" {
		t.Fatalf("changed summary was silently shared: %+v %d %v", r, status, err)
	}
}

func TestConversionCommitReportsAcceptanceFieldErrors(t *testing.T) {
	for _, field := range []string{"project_id", "label_ids", "priority", "status", "due_date"} {
		t.Run(field, func(t *testing.T) {
			f, id, input := conversionCommitFixture(t, true)
			switch field {
			case "project_id":
				input.AcceptanceFields[field], _ = json.Marshal(uuid.NewString())
			case "label_ids":
				input.AcceptanceFields[field], _ = json.Marshal([]string{uuid.NewString()})
			case "priority":
				input.AcceptanceFields[field] = json.RawMessage(`"unknown"`)
			case "status":
				input.AcceptanceFields[field] = json.RawMessage(`"done"`)
			case "due_date":
				input.AcceptanceFields[field] = json.RawMessage(`"2026-02-31"`)
			}
			r, status, err := f.svc.CommitConversion(f.ctx, util.MustParseUUID(f.workspace), id, util.MustParseUUID(uuid.NewString()), input)
			if err != nil || status != 400 || r.FieldErrors == nil || len(*r.FieldErrors) != 1 || (*r.FieldErrors)[0].Field != "acceptance_fields."+field {
				t.Fatalf("missing field error: %+v %d %v", r, status, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND admission_status='pending'`, id) != 1 {
				t.Fatal("invalid acceptance partially committed")
			}
		})
	}
}

func TestConversionCommitConcurrentReplayProducesOneTransition(t *testing.T) {
	f, id, input := conversionCommitFixture(t, false)
	source := util.MustParseUUID(f.workspace)
	request := util.MustParseUUID(uuid.NewString())
	type answer struct {
		receipt ConversionReceipt
		status  int
		err     error
	}
	results := make(chan answer, 2)
	start := make(chan struct{})
	for i := 0; i < 2; i++ {
		go func() {
			<-start
			r, status, err := f.svc.CommitConversion(f.ctx, source, id, request, input)
			results <- answer{r, status, err}
		}()
	}
	close(start)
	first, second := <-results, <-results
	if first.err != nil || second.err != nil || first.status != 200 || second.status != 200 {
		t.Fatalf("concurrent replay: %+v %+v", first, second)
	}
	a, _ := json.Marshal(first.receipt)
	b, _ := json.Marshal(second.receipt)
	if string(a) != string(b) {
		t.Fatal("different results for one request")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, id) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE issue_id=$1`, id) != 1 {
		t.Fatal("concurrent replay duplicated event/notice")
	}
}

func TestConversionCommitTwoActorsOnlyOneDispatcherWins(t *testing.T) {
	f, id, input := conversionCommitFixture(t, false)
	source := util.MustParseUUID(f.workspace)
	f.fx.Member(t, f.workspace, f.outsider, "member")
	otherCtx := collaborationContext(f.outsider)
	options, err := f.svc.ConversionOptions(otherCtx, source, id)
	if err != nil {
		t.Fatal(err)
	}
	prep, _, err := f.svc.CreateConversionPreparation(otherCtx, source, id, util.MustParseUUID(uuid.NewString()), ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)})
	if err != nil {
		t.Fatal(err)
	}
	progress, err := f.svc.ConversionPreparation(otherCtx, source, id, *prep.PreparationID)
	if err != nil {
		t.Fatal(err)
	}
	other := input
	other.PreparationID = *prep.PreparationID
	other.ExpectedPreparationRevision = prep.PreparationRevision
	other.ConfirmedSnapshotToken = *progress["confirmed_snapshot_token"].(*string)
	type answer struct {
		receipt ConversionReceipt
		status  int
		err     error
	}
	results := make(chan answer, 2)
	start := make(chan struct{})
	for _, v := range []struct {
		ctx   context.Context
		input ConversionCommitInput
	}{{f.ctx, input}, {otherCtx, other}} {
		go func(v struct {
			ctx   context.Context
			input ConversionCommitInput
		}) {
			<-start
			r, status, err := f.svc.CommitConversion(v.ctx, source, id, util.MustParseUUID(uuid.NewString()), v.input)
			results <- answer{r, status, err}
		}(v)
	}
	close(start)
	first, second := <-results, <-results
	if first.err != nil || second.err != nil {
		t.Fatalf("competing actors: %+v %+v", first, second)
	}
	if first.status != 200 {
		first, second = second, first
	}
	if first.status != 200 || second.status != 409 || second.receipt.Outcome != "rejected" {
		t.Fatalf("winner/refusal: %+v %+v", first, second)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1 AND initiator_user_id=$2`, id, first.receipt.ActorUserID) != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, id) != 1 {
		t.Fatal("competing actors gained double authority")
	}
}
