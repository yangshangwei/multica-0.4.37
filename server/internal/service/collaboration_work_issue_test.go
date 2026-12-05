package service

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/events"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func personalWorkFixture(t *testing.T) (*collaborationQueueFixture, CollaborationWorkIssueParams, IssueCreateOpts) {
	t.Helper()
	f := newCollaborationQueueFixture(t)
	target := f.fx.Workspace(t, "Personal development", "work-"+uuid.NewString())
	f.fx.Member(t, target, f.handler, "owner")
	fx := testutil.New(f.pool, target, f.handler)
	runtime := fx.Runtime(t, "Controlled runtime", testutil.Cols{"provider": "codex"})
	agent := fx.Agent(t, "Personal agent", runtime)
	f.svc.Issues.TaskService = NewTaskService(f.svc.Queries, f.pool, nil, events.New())
	f.fx.Cleanup(t, `DELETE FROM collaboration_work_issue WHERE source_workspace_id=$1`, f.workspace)
	f.fx.Cleanup(t, `DELETE FROM issue WHERE workspace_id=$1`, target)
	p := CollaborationWorkIssueParams{CollaborationWorkflowRequest: workflowRequest(f, 1), TargetWorkspaceID: util.MustParseUUID(target), AgentID: util.MustParseUUID(agent), Title: "Reviewed work", Description: "Only selected text", Status: "todo", Priority: "none"}
	opts := IssueCreateOpts{PrepareInTx: func(ctx context.Context, tx pgx.Tx, p *IssueCreateParams) error {
		agent, err := db.New(tx).GetAgentInWorkspace(ctx, db.GetAgentInWorkspaceParams{ID: p.AssigneeID, WorkspaceID: p.WorkspaceID})
		if err != nil {
			return err
		}
		if agent.OwnerID != p.CreatorID {
			return ErrIssueCreationForbidden
		}
		return nil
	}}
	return f, p, opts
}
func TestPersonalWorkConcurrentReplayAndConflict(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	ctx := collaborationContext(f.handler)
	var wg sync.WaitGroup
	var created atomic.Int32
	results := make(chan CollaborationWorkIssueView, 12)
	errs := make(chan error, 12)
	for i := 0; i < 12; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			v, new, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts)
			if new {
				created.Add(1)
			}
			results <- v
			errs <- err
		}()
	}
	wg.Wait()
	close(results)
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	var id string
	for v := range results {
		if v.State != "available" || v.WorkIssue == nil {
			t.Fatalf("unexpected projection: %+v", v)
		}
		if id != "" && id != v.WorkIssue.ID {
			t.Fatal("duplicate target")
		}
		id = v.WorkIssue.ID
	}
	if created.Load() != 1 || f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 1 || f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 1 {
		t.Fatal("creation was not atomic/idempotent")
	}
	if got := f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, id); got != 1 {
		t.Fatalf("Agent enqueue count=%d, want 1", got)
	}
	if f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, p.IssueID) != 0 {
		t.Fatal("collaboration triggered Agent")
	}
	recovered, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
	if err != nil || recovered.WorkIssue.ID != id {
		t.Fatalf("lost-response recovery: %+v %v", recovered, err)
	}
	changed := p
	changed.Title = "Different input"
	if _, _, err = f.svc.CreatePersonalWorkIssue(ctx, changed, opts); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("changed key: %v", err)
	}
	changed = p
	changed.RequestID = uuid.NewString()
	changed.TargetWorkspaceID = util.MustParseUUID(f.workspace)
	if _, _, err = f.svc.CreatePersonalWorkIssue(ctx, changed, opts); !collaborationErrorCode(err, "work_issue_exists") {
		t.Fatalf("second target: %v", err)
	}
	if _, err = f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, changed.RequestID); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("different request recovery: %v", err)
	}
	f.fx.Exec(t, `DELETE FROM agent_task_queue WHERE issue_id=$1`, id)
	f.fx.Exec(t, `DELETE FROM issue WHERE id=$1`, id)
	replay, new, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts)
	if err != nil || new || replay.State != "unavailable" || replay.WorkIssue != nil {
		t.Fatalf("deleted target must remain tombstone: %+v %v", replay, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
		t.Fatal("replay resurrected deleted target")
	}
}
func TestPersonalWorkBacklogRollbackAndPermission(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	ctx := collaborationContext(f.handler)
	p.Status = "backlog"
	failing := opts
	failing.AfterCreateInTx = func(context.Context, pgx.Tx, *IssueCreateResult) error { return errors.New("injected before commit") }
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, failing); err == nil {
		t.Fatal("missing rollback")
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 || f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 0 {
		t.Fatal("partial commit")
	}
	v, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts)
	if err != nil {
		t.Fatal(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, v.WorkIssue.ID) != 0 {
		t.Fatal("backlog dispatched")
	}
	f.fx.Member(t, util.UUIDToString(p.TargetWorkspaceID), f.outsider, "member")
	for _, actor := range []string{f.creator, f.outsider} {
		if _, err := f.svc.ReadPersonalWorkIssue(collaborationContext(actor), p.IssueID, ""); !collaborationErrorCode(err, "not_found") {
			t.Fatalf("forward leaked to %s: %v", actor, err)
		}
	}
	if _, err := f.svc.ReadWorkIssueCollaboration(collaborationContext(f.creator), p.TargetWorkspaceID, util.MustParseUUID(v.WorkIssue.ID)); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("reverse disclosed a target to a nonmember: %v", err)
	}
	if source, err := f.svc.ReadWorkIssueCollaboration(collaborationContext(f.outsider), p.TargetWorkspaceID, util.MustParseUUID(v.WorkIssue.ID)); err != nil || source != nil {
		t.Fatalf("target-only member must see the same empty association as an unlinked issue: %+v %v", source, err)
	}
	if _, err := f.svc.ReadWorkIssueCollaboration(ctx, p.TargetWorkspaceID, util.MustParseUUID(v.WorkIssue.ID)); err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, p.TargetWorkspaceID, f.handler)
	unavailable, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, "")
	if err != nil || unavailable.State != "unavailable" || unavailable.WorkIssue != nil {
		t.Fatalf("revocation leaked: %+v %v", unavailable, err)
	}
}
func TestPersonalWorkCreateWhileTransferred(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	p.Status = "backlog"
	ctx := collaborationContext(f.handler)
	entered := make(chan struct{})
	release := make(chan struct{})
	original := opts.PrepareInTx
	opts.PrepareInTx = func(ctx context.Context, tx pgx.Tx, p *IssueCreateParams) error {
		close(entered)
		<-release
		return original(ctx, tx, p)
	}
	made := make(chan error, 1)
	go func() { _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); made <- err }()
	<-entered
	transferred := make(chan error, 1)
	go func() {
		_, err := f.svc.Transfer(ctx, CollaborationTransferParams{CollaborationParticipantParams: CollaborationParticipantParams{CollaborationWorkflowRequest: workflowRequest(f, 1), TargetUserID: util.MustParseUUID(f.creator)}, Note: "Transfer while creation commits"})
		transferred <- err
	}()
	select {
	case err := <-transferred:
		t.Fatalf("transfer passed creation's account fence: %v", err)
	case <-time.After(40 * time.Millisecond):
	}
	close(release)
	if err := <-made; err != nil {
		t.Fatal(err)
	}
	if err := <-transferred; err != nil {
		t.Fatal(err)
	}
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("former handler replay: %v", err)
	}
	if _, err := f.svc.ReadPersonalWorkIssue(collaborationContext(f.creator), p.IssueID, ""); err != nil {
		t.Fatal(err)
	}
	back := workflowRequest(f, 2)
	if _, err := f.svc.Transfer(f.ctx, CollaborationTransferParams{CollaborationParticipantParams: CollaborationParticipantParams{CollaborationWorkflowRequest: back, TargetUserID: util.MustParseUUID(f.handler)}}); err != nil {
		t.Fatal(err)
	}
	v, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, "")
	if err != nil || v.State != "available" {
		t.Fatalf("return to original: %+v %v", v, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 1 {
		t.Fatal("transfer replaced association")
	}
}
func TestPersonalWorkOpposingWorkspaceCreation(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	p.Status = "backlog"
	target := util.UUIDToString(p.TargetWorkspaceID)
	f.fx.Member(t, f.workspace, f.handler, "member")
	f.fx.Member(t, target, f.creator, "member")
	// The second source reverses both workspaces and actor. Account locks and
	// sorted workspace fences must work without sharing a single actor mutex.
	second, err := f.svc.Create(collaborationContext(f.handler), CollaborationCreateParams{SourceWorkspaceID: p.TargetWorkspaceID, HandlerID: util.MustParseUUID(f.creator), RequestID: uuid.NewString(), Title: "Opposite source"})
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, second.Issue.ID)
	q := p
	q.CollaborationWorkflowRequest = CollaborationWorkflowRequest{CollaborationQueueRequest: CollaborationQueueRequest{IssueID: second.Issue.ID, RequestID: uuid.NewString(), ExpectedLifecycleEpoch: 1, ExpectedAccountEpoch: 1, ExpectedParticipantEpoch: 1}, ExpectedCollaborationRevision: 1}
	q.TargetWorkspaceID = util.MustParseUUID(f.workspace)
	fx := testutil.New(f.pool, f.workspace, f.creator)
	q.AgentID = util.MustParseUUID(fx.Agent(t, "Other personal Agent", ""))
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	errs := make(chan error, 2)
	go func() {
		_, _, err := f.svc.CreatePersonalWorkIssue(collaborationContext(f.handler), p, opts)
		errs <- err
	}()
	go func() {
		_, _, err := f.svc.CreatePersonalWorkIssue(collaborationContext(f.creator), q, opts)
		errs <- err
	}()
	for range 2 {
		select {
		case err := <-errs:
			if err != nil {
				t.Fatal(err)
			}
		case <-ctx.Done():
			t.Fatal("opposing creation deadlocked")
		}
	}
}

func TestPersonalWorkDifferentRequestsRaceAndSourceCleanup(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	p.Status = "backlog"
	other := f.fx.Workspace(t, "Second target", "work-second-"+uuid.NewString())
	f.fx.Member(t, other, f.handler, "owner")
	fx := testutil.New(f.pool, other, f.handler)
	q := p
	q.RequestID = uuid.NewString()
	q.TargetWorkspaceID = util.MustParseUUID(other)
	q.AgentID = util.MustParseUUID(fx.Agent(t, "Other agent", ""))
	f.fx.Cleanup(t, `DELETE FROM issue WHERE workspace_id=$1`, other)
	type outcome struct {
		v   CollaborationWorkIssueView
		err error
	}
	results := make(chan outcome, 2)
	for _, input := range []CollaborationWorkIssueParams{p, q} {
		go func(input CollaborationWorkIssueParams) {
			v, _, err := f.svc.CreatePersonalWorkIssue(collaborationContext(f.handler), input, opts)
			results <- outcome{v, err}
		}(input)
	}
	successes, conflicts := 0, 0
	var winner CollaborationWorkIssueView
	for range 2 {
		r := <-results
		if r.err == nil {
			successes++
			winner = r.v
		} else if collaborationErrorCode(r.err, "work_issue_exists") {
			conflicts++
		} else {
			t.Fatal(r.err)
		}
	}
	if successes != 1 || conflicts != 1 {
		t.Fatalf("winners=%d conflicts=%d", successes, conflicts)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=ANY($1::uuid[])`, []string{util.UUIDToString(p.TargetWorkspaceID), other}) != 1 {
		t.Fatal("different requests created duplicate tasks")
	}
	if err := f.svc.Queries.DeleteIssue(f.ctx, db.DeleteIssueParams{ID: p.IssueID, WorkspaceID: util.MustParseUUID(f.workspace)}); err != nil {
		t.Fatal(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 0 {
		t.Fatal("source deletion retained private mapping")
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1`, winner.WorkIssue.ID) != 1 {
		t.Fatal("source deletion removed personal work")
	}
}
func TestPersonalWorkTransferFirstAndDuplicateTitle(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	p.Status = "backlog"
	ctx := collaborationContext(f.handler)
	fx := testutil.New(f.pool, util.UUIDToString(p.TargetWorkspaceID), f.handler)
	fx.Issue(t, p.Title, testutil.Cols{"number": 1000})
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); !errors.Is(err, ErrActiveDuplicate) {
		t.Fatalf("duplicate not protected: %v", err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 0 {
		t.Fatal("duplicate warning bound unrelated issue")
	}
	if _, err := f.svc.Transfer(ctx, CollaborationTransferParams{CollaborationParticipantParams: CollaborationParticipantParams{CollaborationWorkflowRequest: workflowRequest(f, 1), TargetUserID: util.MustParseUUID(f.creator)}}); err != nil {
		t.Fatal(err)
	}
	p.AllowDuplicate = true
	p.RequestID = uuid.NewString()
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("stale handler created: %v", err)
	}
	back := workflowRequest(f, 2)
	if _, err := f.svc.Transfer(f.ctx, CollaborationTransferParams{CollaborationParticipantParams: CollaborationParticipantParams{CollaborationWorkflowRequest: back, TargetUserID: util.MustParseUUID(f.handler)}}); err != nil {
		t.Fatal(err)
	}
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "stale_revision") {
		t.Fatalf("stale revision created: %v", err)
	}
	p.ExpectedCollaborationRevision = 3
	if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); err != nil {
		t.Fatal(err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 2 {
		t.Fatal("confirmed duplicate did not create independent work")
	}
}

type personalWorkLostCommit struct{ TxStarter }
type personalWorkLostCommitTx struct{ pgx.Tx }

func (s personalWorkLostCommit) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return personalWorkLostCommitTx{tx}, nil
}
func (tx personalWorkLostCommitTx) Commit(ctx context.Context) error {
	if err := tx.Tx.Commit(ctx); err != nil {
		return err
	}
	return errors.New("injected lost commit acknowledgement")
}
func TestPersonalWorkLostCommitDoesNotReplayDispatch(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	ctx := collaborationContext(f.handler)
	svc := *f.svc
	svc.TxStarter = personalWorkLostCommit{f.pool}
	if _, _, err := svc.CreatePersonalWorkIssue(ctx, p, opts); err == nil {
		t.Fatal("missing injected failure")
	}
	recovered, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
	if err != nil || recovered.State != "available" {
		t.Fatalf("committed work not recovered: %+v %v", recovered, err)
	}
	if _, new, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); err != nil || new {
		t.Fatalf("replay treated lost response as new: %v", err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, recovered.WorkIssue.ID) != 0 {
		t.Fatal("recovery fabricated Agent startup")
	}
	if err := f.svc.Queries.DeleteWorkspace(ctx, p.TargetWorkspaceID); err != nil {
		t.Fatal(err)
	}
	unavailable, new, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts)
	if err != nil || new || unavailable.State != "unavailable" {
		t.Fatalf("deleted workspace replay: %+v %v", unavailable, err)
	}
}

func TestPersonalWorkDeliveryReturnReusesWorkAndRetainsBothResults(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	p.Status = "backlog"
	ctx := collaborationContext(f.handler)
	if err := f.svc.Queries.SeedIssueStatusEntries(ctx, util.MustParseUUID(f.workspace)); err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, f.workspace)
	f.fx.Cleanup(t, `DELETE FROM issue_handoff WHERE issue_id=$1`, p.IssueID)
	work, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts)
	if err != nil {
		t.Fatal(err)
	}
	submit := handoffAcceptance(t, f, 1, "First reviewed result")
	first, err := f.svc.SubmitAcceptance(ctx, submit)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, ""); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("pending delivery still allows work entry: %v", err)
	}
	reason := "Retest the 500 MB export"
	back := deliveryReturnParams(t, f, 2, first.DeliveryConfirmation.SubmissionID, f.handler, reason)
	if _, err := f.svc.ReturnAcceptance(f.ctx, back); err != nil {
		t.Fatal(err)
	}
	restored, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, "")
	if err != nil || restored.WorkIssue.ID != work.WorkIssue.ID {
		t.Fatalf("return did not reuse work: %+v %v", restored, err)
	}
	before := deliverySummaryForTest(t, f, ctx)
	if before.Latest == nil || before.Latest.Decision == nil || before.Latest.Decision.Reason == nil || *before.Latest.Decision.Reason != reason {
		t.Fatalf("return reason lost: %+v", before)
	}
	second, err := f.svc.SubmitAcceptance(ctx, handoffAcceptance(t, f, 3, "Second reviewed result"))
	if err != nil {
		t.Fatal(err)
	}
	if second.DeliveryConfirmation.SubmissionID == first.DeliveryConfirmation.SubmissionID {
		t.Fatal("resubmission replaced original result")
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, p.IssueID) != 1 {
		t.Fatal("delivery changed mapping")
	}
	history, err := f.svc.ListAcceptanceSubmissions(f.ctx, p.IssueID, CollaborationDeliveryHistoryQuery{Limit: 20})
	if err != nil {
		t.Fatal(err)
	}
	if len(history.Items) != 2 || history.Items[0].Result == nil || *history.Items[0].Result != "Second reviewed result" || history.Items[1].Result == nil || *history.Items[1].Result != "First reviewed result" || history.Items[1].Decision.Reason == nil || *history.Items[1].Decision.Reason != reason {
		t.Fatalf("history lost versions: %+v", history)
	}
}
