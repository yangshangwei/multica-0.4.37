package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestPersonalWorkInputsExactSourcesAndRecovery(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	f.fx.Cleanup(t, `DELETE FROM collaboration_memory_version WHERE issue_id=$1`, p.IssueID)
	f.memoryUpdate(t, f.handler, 0, "Selected historical text")
	f.memoryUpdate(t, f.handler, 1, "Newer text must not replace selected text")
	comment := f.fx.Comment(t, util.UUIDToString(p.IssueID), "Selected comment")
	targetFX := testutil.New(f.pool, util.UUIDToString(p.TargetWorkspaceID), f.handler)
	project := targetFX.Project(t, "Explicit target")
	input := PersonalWorkInputs{ProjectID: util.MustParseUUID(project), SourceRefs: []PersonalWorkSourceRef{
		{Kind: "memory", Version: "1", SHA256: protocol.CollaborationKnowledgeHash("Selected historical text")},
		{Kind: "comment", CommentID: comment, Version: "1", SHA256: protocol.CollaborationKnowledgeHash("Selected comment")},
	}}
	p.Status = "backlog"
	ctx := collaborationContext(f.handler)
	view, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
	if err != nil || !created || view.InputsReceipt == nil || view.InputsReceipt.Outcome != "created" || view.InputSummary == nil || view.InputSummary.Sources[0].Version != "1" {
		t.Fatalf("create exact old sources: %+v %t %v", view, created, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND project_id=$2 AND description=$3`, view.WorkIssue.ID, project, p.Description) != 1 {
		t.Fatal("confirmed project/text not saved exactly")
	}
	row, err := f.svc.Queries.GetCollaborationWorkIssue(ctx, db.GetCollaborationWorkIssueParams{CollaborationIssueID: p.IssueID, ActorUserID: util.MustParseUUID(f.handler)})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(row)
	if err != nil || strings.Contains(string(encoded), "source_refs") || strings.Contains(string(encoded), "input_snapshot") {
		t.Fatalf("private snapshot serialized: %s %v", encoded, err)
	}
	if strings.Contains(string(row.InputSnapshot), "Selected historical text") || strings.Contains(string(row.InputSnapshot), "Selected comment") {
		t.Fatal("snapshot duplicated source bodies")
	}
	_, err = f.svc.PurgeMemoryVersion(f.ctx, CollaborationMemoryPurgeParams{IssueID: p.IssueID, RequestID: uuid.NewString(), Version: 1, Reason: "Remove historical source"})
	if err != nil {
		t.Fatal(err)
	}
	recovered, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
	if err != nil || recovered.WorkIssue == nil || recovered.WorkIssue.ID != view.WorkIssue.ID || recovered.InputSummary != nil || recovered.InputsReceipt == nil {
		t.Fatalf("recovery after purge: %+v %v", recovered, err)
	}
	replayed, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
	if err != nil || created || replayed.WorkIssue.ID != view.WorkIssue.ID || replayed.InputSummary != nil {
		t.Fatalf("replay revalidated purged source: %+v %v", replayed, err)
	}
	if _, _, err = f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("v1 reinterpreted extension success: %v", err)
	}
	changed := input
	changed.SourceRefs = append([]PersonalWorkSourceRef(nil), input.SourceRefs...)
	changed.SourceRefs[0], changed.SourceRefs[1] = changed.SourceRefs[1], changed.SourceRefs[0]
	if _, _, err = f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, changed, opts); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("reordered source refs reused digest: %v", err)
	}
}

func TestPersonalWorkInputsSealedRefusalFencesV1AndLateRetry(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	ctx := collaborationContext(f.handler)
	input := PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{{Kind: "memory", Version: "1", SHA256: protocol.CollaborationKnowledgeHash("Missing source")}}}
	refused, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
	if err != nil || created || refused.InputsReceipt == nil || refused.InputsReceipt.Code != "source_unavailable" || refused.InputsReceipt.Outcome != "refused" {
		t.Fatalf("missing sealed refusal: %+v %v", refused, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
		t.Fatal("refusal left product rows")
	}
	if _, _, err = f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("no-header v1 bypassed refusal: %v", err)
	}
	recovered, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
	if err != nil || recovered.InputsReceipt == nil || *recovered.InputsReceipt != *refused.InputsReceipt {
		t.Fatalf("lost refusal recovery: %+v %v", recovered, err)
	}
	next := p
	next.RequestID = uuid.NewString()
	next.Status = "backlog"
	accepted, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, next, PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}, opts)
	if err != nil || !created {
		t.Fatalf("new explicit request: %+v %v", accepted, err)
	}
	late, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
	if err != nil || created || late.InputsReceipt == nil || *late.InputsReceipt != *refused.InputsReceipt {
		t.Fatalf("late original did not retain refusal: %+v %v", late, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 1 {
		t.Fatal("late request created extra task")
	}
}

func TestPersonalWorkInputsProjectRefusalAndLegacySuccessFence(t *testing.T) {
	t.Run("enforced project forbids create done and seals", func(t *testing.T) {
		f, p, opts := personalWorkFixture(t)
		p.Status = "done"
		targetFX := testutil.New(f.pool, util.UUIDToString(p.TargetWorkspaceID), f.handler)
		project := targetFX.Project(t, "Enforced project")
		targetFX.InsertNoID(t, "project_delivery_policy", testutil.Cols{"workspace_id": p.TargetWorkspaceID, "project_id": project, "revision": 1, "policy_version": DeliveryEvidencePolicy, "mode": "enforce", "stage": "done", "reason": "Require reviewed completion", "created_by": f.handler}, "project_id=$1", project)
		view, created, err := f.svc.CreatePersonalWorkIssueWithInputs(collaborationContext(f.handler), p, PersonalWorkInputs{ProjectID: util.MustParseUUID(project), SourceRefs: []PersonalWorkSourceRef{}}, opts)
		if err != nil || created || view.InputsReceipt == nil || view.InputsReceipt.Code != "delivery_create_done_forbidden" {
			t.Fatalf("project completion gate: %+v %v", view, err)
		}
		if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
			t.Fatal("completion refusal left partial task")
		}
	})
	t.Run("foreign project seals without fallback", func(t *testing.T) {
		f, p, opts := personalWorkFixture(t)
		project := f.fx.Project(t, "Source-only project")
		view, created, err := f.svc.CreatePersonalWorkIssueWithInputs(collaborationContext(f.handler), p, PersonalWorkInputs{ProjectID: util.MustParseUUID(project), SourceRefs: []PersonalWorkSourceRef{}}, opts)
		if err != nil || created || view.InputsReceipt == nil || view.InputsReceipt.Code != "project_unavailable" {
			t.Fatalf("foreign project: %+v %v", view, err)
		}
		if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
			t.Fatal("project refusal fell back to no project")
		}
	})
	t.Run("v1 success cannot be upgraded under same key", func(t *testing.T) {
		f, p, opts := personalWorkFixture(t)
		p.Status = "backlog"
		ctx := collaborationContext(f.handler)
		if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); err != nil {
			t.Fatal(err)
		}
		if _, _, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}, opts); !collaborationErrorCode(err, "idempotency_conflict") {
			t.Fatalf("legacy key upgraded: %v", err)
		}
	})
	t.Run("unrelated operation blocks both protocols", func(t *testing.T) {
		f, p, opts := personalWorkFixture(t)
		ctx := collaborationContext(f.handler)
		f.fx.Insert(t, "collaboration_operation", testutil.Cols{"scope_kind": "issue", "scope_id": p.IssueID, "actor_user_id": f.handler, "request_id": p.RequestID, "kind": "memory_update", "payload_hash": "different"})
		if _, _, err := f.svc.CreatePersonalWorkIssue(ctx, p, opts); !collaborationErrorCode(err, "idempotency_conflict") {
			t.Fatalf("v1 ignored unrelated key: %v", err)
		}
		if _, _, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}, opts); !collaborationErrorCode(err, "idempotency_conflict") {
			t.Fatalf("extension ignored unrelated key: %v", err)
		}
		if _, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID); !collaborationErrorCode(err, "not_found") {
			t.Fatalf("private recovery read other kind: %v", err)
		}
	})
}

func TestPersonalWorkInputsConcurrentOneTaskAndDispatch(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	ctx := collaborationContext(f.handler)
	input := PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}
	var wg sync.WaitGroup
	var created atomic.Int32
	errs := make(chan error, 8)
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			view, fresh, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
			if fresh {
				created.Add(1)
			}
			if err == nil && (view.InputsReceipt == nil || view.InputsReceipt.Outcome != "created") {
				err = errors.New("missing exact success receipt")
			}
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	if created.Load() != 1 || f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 1 || f.fx.Count(t, `SELECT count(*) FROM agent_task_queue q JOIN issue i ON i.id=q.issue_id WHERE i.workspace_id=$1`, p.TargetWorkspaceID) != 1 {
		t.Fatal("concurrent extension did not create/dispatch exactly once")
	}
}

func TestPersonalWorkInputsDatabaseFailureDoesNotSeal(t *testing.T) {
	f, p, opts := personalWorkFixture(t)
	opts.AfterCreateInTx = func(context.Context, pgx.Tx, *IssueCreateResult) error { return errors.New("injected storage failure") }
	_, _, err := f.svc.CreatePersonalWorkIssueWithInputs(collaborationContext(f.handler), p, PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}, opts)
	if err == nil {
		t.Fatal("injected error disappeared")
	}
	if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 || f.fx.Count(t, `SELECT count(*) FROM collaboration_operation WHERE scope_id=$1 AND request_id=$2`, p.IssueID, p.RequestID) != 0 {
		t.Fatal("storage failure sealed or left partial product")
	}
}

func TestPersonalWorkInputsSourceRefusals(t *testing.T) {
	for _, mode := range []string{"deleted_comment", "wrong_hash"} {
		t.Run(mode, func(t *testing.T) {
			f, p, opts := personalWorkFixture(t)
			comment := f.fx.Comment(t, util.UUIDToString(p.IssueID), "Source body")
			hash := protocol.CollaborationKnowledgeHash("Source body")
			if mode == "deleted_comment" {
				f.fx.Exec(t, `UPDATE comment SET content='',deleted_at=now(),revision=revision+1 WHERE id=$1`, comment)
			} else {
				hash = protocol.CollaborationKnowledgeHash("Different text")
			}
			view, created, err := f.svc.CreatePersonalWorkIssueWithInputs(collaborationContext(f.handler), p, PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{{Kind: "comment", CommentID: comment, Version: "1", SHA256: hash}}}, opts)
			if err != nil || created || view.InputsReceipt == nil || view.InputsReceipt.Code != "source_unavailable" {
				t.Fatalf("source refusal: %+v %v", view, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
				t.Fatal("invalid source copied")
			}
		})
	}
}

func TestPersonalWorkInputsLostCommitRetainsOriginalOutcome(t *testing.T) {
	for _, refused := range []bool{false, true} {
		name := "created"
		if refused {
			name = "refused"
		}
		t.Run(name, func(t *testing.T) {
			f, p, opts := personalWorkFixture(t)
			ctx := collaborationContext(f.handler)
			input := PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{}}
			if refused {
				input.SourceRefs = append(input.SourceRefs, PersonalWorkSourceRef{Kind: "memory", Version: "1", SHA256: protocol.CollaborationKnowledgeHash("absent")})
			}
			svc := *f.svc
			svc.TxStarter = personalWorkLostCommit{f.pool}
			if _, _, err := svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts); err == nil {
				t.Fatal("missing lost commit acknowledgement")
			}
			recovered, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
			if err != nil || recovered.InputsReceipt == nil || recovered.InputsReceipt.Outcome != name {
				t.Fatalf("original outcome missing: %+v %v", recovered, err)
			}
			replay, created, err := f.svc.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
			if err != nil || created || replay.InputsReceipt == nil || *replay.InputsReceipt != *recovered.InputsReceipt {
				t.Fatalf("lost commit replay changed result: %+v %v", replay, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM agent_task_queue q JOIN issue i ON i.id=q.issue_id WHERE i.workspace_id=$1`, p.TargetWorkspaceID) != 0 {
				t.Fatal("replay fabricated a dispatch")
			}
		})
	}
}

func TestPersonalWorkInputsPurgeCommitOrders(t *testing.T) {
	for _, first := range []string{"create", "purge"} {
		t.Run(first+"_first", func(t *testing.T) {
			f, p, opts := personalWorkFixture(t)
			p.Status = "backlog"
			f.fx.Cleanup(t, `DELETE FROM collaboration_memory_version WHERE issue_id=$1`, p.IssueID)
			f.memoryUpdate(t, f.handler, 0, "Historical source")
			f.memoryUpdate(t, f.handler, 1, "Current source")
			input := PersonalWorkInputs{SourceRefs: []PersonalWorkSourceRef{{Kind: "memory", Version: "1", SHA256: protocol.CollaborationKnowledgeHash("Historical source")}}}
			ctx, cancel := context.WithTimeout(collaborationContext(f.handler), 15*time.Second)
			defer cancel()
			type outcome struct {
				view    CollaborationWorkIssueView
				created bool
				err     error
			}
			create := func(s *CollaborationService) outcome {
				v, c, e := s.CreatePersonalWorkIssueWithInputs(ctx, p, input, opts)
				return outcome{v, c, e}
			}
			purge := func(s *CollaborationService) outcome {
				_, e := s.PurgeMemoryVersion(f.ctx, CollaborationMemoryPurgeParams{IssueID: p.IssueID, RequestID: uuid.NewString(), Version: 1, Reason: "Remove source"})
				return outcome{err: e}
			}
			leading, following := create, purge
			if first == "purge" {
				leading, following = purge, create
			}
			release := make(chan struct{})
			var once sync.Once
			unblock := func() { once.Do(func() { close(release) }) }
			defer unblock()
			barrier := recipientCommitStarter{TxStarter: f.pool, reached: make(chan int, 1), release: release}
			svc := *f.svc
			svc.TxStarter = barrier
			leadDone := make(chan outcome, 1)
			go func() { leadDone <- leading(&svc) }()
			var blocker int
			select {
			case blocker = <-barrier.reached:
			case result := <-leadDone:
				t.Fatalf("leading operation failed before commit: %+v", result)
			case <-ctx.Done():
				t.Fatal("leading operation never reached commit")
			}
			followDone := make(chan outcome, 1)
			blockedDone := make(chan error, 1)
			go func() { result := following(f.svc); followDone <- result; blockedDone <- result.err }()
			waitFIFOBlocked(t, f, blocker, blockedDone)
			unblock()
			lead, follow := <-leadDone, <-followDone
			if lead.err != nil || follow.err != nil {
				t.Fatalf("commit order errors: %v / %v", lead.err, follow.err)
			}
			if first == "create" {
				if !lead.created || lead.view.WorkIssue == nil {
					t.Fatalf("legal first creation missing: %+v", lead)
				}
				view, err := f.svc.ReadPersonalWorkIssue(ctx, p.IssueID, p.RequestID)
				if err != nil || view.WorkIssue == nil || view.InputSummary != nil {
					t.Fatalf("post-purge recovery: %+v %v", view, err)
				}
			} else if follow.created || follow.view.InputsReceipt == nil || follow.view.InputsReceipt.Code != "source_unavailable" || f.fx.Count(t, `SELECT count(*) FROM issue WHERE workspace_id=$1`, p.TargetWorkspaceID) != 0 {
				t.Fatalf("purged source created target: %+v", follow)
			}
		})
	}
}
