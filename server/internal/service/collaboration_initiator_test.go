package service

import (
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestCollaborationInitiatorPreservesOriginalAttribution(t *testing.T) {
	for _, originalType := range []string{"member", "agent"} {
		t.Run(originalType, func(t *testing.T) {
			f := newCollaborationFixture(t)
			if err := f.svc.Queries.SeedIssueStatusEntries(f.ctx, util.MustParseUUID(f.workspace)); err != nil {
				t.Fatal(err)
			}
			f.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, f.workspace)
			created, err := f.svc.Create(f.ctx, f.params(t))
			if err != nil {
				t.Fatal(err)
			}
			f.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, created.Issue.ID)
			f.fx.Cleanup(t, `DELETE FROM issue_handoff WHERE issue_id=$1`, created.Issue.ID)
			original := util.MustParseUUID(f.outsider)
			if originalType == "agent" {
				original = util.MustParseUUID(f.fx.Agent(t, "Original author", ""))
			}
			f.fx.Exec(t, `UPDATE issue SET creator_type=$2, creator_id=$3 WHERE id=$1`, created.Issue.ID, originalType, original)
			f.fx.Member(t, f.workspace, f.outsider, "member")
			f.fx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": created.Issue.ID, "user_id": f.outsider}, "issue_id=$1 AND user_id=$2", created.Issue.ID, f.outsider)
			initiator, err := f.svc.ResolveIssueAccess(f.ctx, nil, created.Issue.ID)
			if err != nil || !initiator.Creator || !initiator.Capabilities.Complete {
				t.Fatalf("dispatcher lost authority: %+v %v", initiator, err)
			}
			historical, err := f.svc.ResolveIssueAccess(collaborationContext(f.outsider), nil, created.Issue.ID)
			if err != nil || historical.Creator || historical.Capabilities.Complete {
				t.Fatalf("historical author gained acceptance authority: %+v %v", historical, err)
			}
			ids, err := f.svc.Queries.GetCollaborationWorkflowUserIDs(f.ctx, db.GetCollaborationWorkflowUserIDsParams{IssueID: created.Issue.ID, ActorID: util.MustParseUUID(f.handler)})
			if err != nil {
				t.Fatal(err)
			}
			found := false
			for _, id := range ids {
				if id == util.MustParseUUID(f.creator) {
					found = true
				}
				if originalType == "agent" && id == original {
					t.Fatal("Agent author used as human account lock")
				}
			}
			if !found {
				t.Fatal("initiator absent from workflow account locks")
			}
			if originalType == "member" {
				f.fx.Exec(t, `UPDATE "user" SET disabled_at=now() WHERE id=$1`, f.outsider)
			}
			handlerCtx := collaborationContext(f.handler)
			options, err := f.svc.StatusOptions(handlerCtx, created.Issue.ID, "submit_acceptance")
			if err != nil {
				t.Fatal(err)
			}
			receipt, err := f.svc.SubmitAcceptance(handlerCtx, CollaborationAcceptanceParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, created.Issue.ID, handlerCtx), ExpectedStatus: options.DefaultStatus, StatusOptionsVersion: options.StatusOptionsVersion, Note: "Done", Basis: "Checked"})
			if err != nil || receipt.DeliveryConfirmation == nil {
				t.Fatalf("submit to independent initiator: %+v %v", receipt, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue_handoff WHERE issue_id=$1 AND purpose='acceptance' AND to_user_id=$2`, created.Issue.ID, f.creator) != 1 {
				t.Fatal("acceptance sent to historical author")
			}
			completeOptions, err := f.svc.StatusOptions(f.ctx, created.Issue.ID, "complete")
			if err != nil {
				t.Fatal(err)
			}
			submission := receipt.DeliveryConfirmation.SubmissionID
			completed, err := f.svc.ChangeLifecycle(f.ctx, CollaborationLifecycleParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, created.Issue.ID, f.ctx), Action: "complete", TargetStatus: "done", StatusOptionsVersion: completeOptions.StatusOptionsVersion, SubmissionID: &submission})
			if err != nil || completed.Code != "completed" {
				t.Fatalf("dispatcher acceptance with disabled/different author: %+v %v", completed, err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND creator_type=$2 AND creator_id=$3`, created.Issue.ID, originalType, original) != 1 {
				t.Fatal("original attribution changed")
			}
		})
	}
}

func TestCollaborationInitiatorSelfAcceptanceAndKnowledgeRole(t *testing.T) {
	f := newCollaborationFixture(t)
	if err := f.svc.Queries.SeedIssueStatusEntries(f.ctx, util.MustParseUUID(f.workspace)); err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, f.workspace)
	p := f.params(t)
	p.HandlerID = util.MustParseUUID(f.creator)
	created, err := f.svc.Create(f.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, created.Issue.ID)
	f.fx.Cleanup(t, `DELETE FROM issue_handoff WHERE issue_id=$1`, created.Issue.ID)
	f.fx.Exec(t, `UPDATE issue SET creator_id=$2 WHERE id=$1`, created.Issue.ID, f.outsider)
	access, err := f.svc.ResolveIssueAccess(f.ctx, nil, created.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !knowledgeManager(access.Issue, access.InitiatorUserID, util.MustParseUUID(f.creator), true) || knowledgeManager(access.Issue, access.InitiatorUserID, util.MustParseUUID(f.outsider), true) {
		t.Fatal("knowledge authority follows historical creator")
	}
	options, err := f.svc.StatusOptions(f.ctx, created.Issue.ID, "complete")
	if err != nil {
		t.Fatal(err)
	}
	result, err := f.svc.ChangeLifecycle(f.ctx, CollaborationLifecycleParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, created.Issue.ID, f.ctx), Action: "complete", TargetStatus: "done", StatusOptionsVersion: options.StatusOptionsVersion, Note: "Self delivered", Basis: "Checked criteria"})
	if err != nil || result.Code != "completed" {
		t.Fatalf("independent initiator self acceptance: %+v %v", result, err)
	}
}

func TestCollaborationInitiatorAdminDisabledCheck(t *testing.T) {
	f := newAdminCollaborationFixture(t)
	f.fx.Exec(t, `UPDATE issue SET creator_id=$2 WHERE id=$1`, f.issue.Issue.ID, f.outsider)
	f.fx.Exec(t, `UPDATE "user" SET disabled_at=now() WHERE id=$1`, f.outsider)
	p := f.params(t, "cancel")
	if _, err := f.actions.ChangeLifecycle(f.adminCtx, p); err == nil {
		t.Fatal("disabled historical author authorized administration")
	}
	f.fx.Exec(t, `UPDATE "user" SET disabled_at=now() WHERE id=$1`, f.creator)
	p = f.params(t, "cancel")
	result, err := f.actions.ChangeLifecycle(f.adminCtx, p)
	if err != nil || result.Result.CreatorUserID != util.MustParseUUID(f.creator) {
		t.Fatalf("disabled initiator administration: %+v %v", result, err)
	}
}
