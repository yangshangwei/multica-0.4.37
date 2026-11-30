package service

import (
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type collaborationOfferFixture struct {
	*collaborationFixture
	issue     CollaborationIssueAccess
	execution string
	resource  collaboration.TargetResource
	identity  CollaborationResourceIdentity
}

func newCollaborationOfferFixture(t *testing.T) *collaborationOfferFixture {
	t.Helper()
	f := newCollaborationFixture(t)
	t.Setenv("MULTICA_DEPLOYMENT_ID", "68150177-594d-45d8-8a84-bc979b498b04")
	issue, err := f.svc.Create(f.ctx, f.params(t))
	if err != nil {
		t.Fatal(err)
	}
	execution := f.fx.Workspace(t, "Private offered resources", "offers-"+uuid.NewString())
	f.fx.Member(t, execution, f.outsider, "owner")
	fx := testutil.New(f.pool, execution, f.outsider)
	runtime := fx.Runtime(t, "Offered offline runtime", testutil.Cols{"owner_id": f.outsider, "status": "offline"})
	agent := fx.Agent(t, "Explicit offered agent", runtime, testutil.Cols{"owner_id": f.outsider, "instructions": "PRIVATE_OFFER_CONFIGURATION"})
	installation := uuid.NewString()
	binding := fx.Insert(t, "collaboration_runtime_enrollment", testutil.Cols{
		"deployment_id": auth.ManagedDeploymentID(), "owner_user_id": f.outsider, "execution_workspace_id": execution,
		"runtime_id": runtime, "installation_id": installation, "public_key": make([]byte, 32),
	})
	for _, table := range []string{"collaboration_resource_offer", "collaboration_grant"} {
		f.fx.Cleanup(t, "DELETE FROM "+table+" WHERE issue_id=$1", issue.Issue.ID)
	}
	for _, table := range []string{"collaboration_target", "collaboration_channel", "collaboration_command"} {
		f.fx.Cleanup(t, "DELETE FROM "+table+" WHERE session_id=$1", issue.SessionID)
	}
	f.fx.Cleanup(t, "DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1", issue.Issue.ID)
	p := CollaborationParticipantParams{CollaborationWorkflowRequest: CollaborationWorkflowRequest{
		CollaborationQueueRequest:     CollaborationQueueRequest{IssueID: issue.Issue.ID, RequestID: uuid.NewString(), ExpectedLifecycleEpoch: 1, ExpectedParticipantEpoch: 1, ExpectedAccountEpoch: 1},
		ExpectedCollaborationRevision: 1}, TargetUserID: util.MustParseUUID(f.outsider)}
	if _, err = f.svc.InviteParticipant(f.ctx, p); err != nil {
		t.Fatal(err)
	}
	return &collaborationOfferFixture{collaborationFixture: f, issue: issue, execution: execution,
		resource: collaboration.TargetResource{Role: "agent", AgentID: agent, RuntimeID: runtime, OwnerUserID: f.outsider, ExecutionWorkspaceID: execution},
		identity: CollaborationResourceIdentity{Kind: "enrolled", InstallationID: util.MustParseUUID(installation), BindingID: util.MustParseUUID(binding), BindingEpoch: 1}}
}

func (f *collaborationOfferFixture) request(t *testing.T, actor string) CollaborationQueueRequest {
	t.Helper()
	access, err := f.svc.ResolveIssueAccess(collaborationContext(actor), nil, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	participant, err := f.svc.Queries.GetCollaborationParticipant(f.ctx, db.GetCollaborationParticipantParams{IssueID: f.issue.Issue.ID, UserID: util.MustParseUUID(actor)})
	if err != nil {
		t.Fatal(err)
	}
	account, err := f.svc.Queries.GetCollaborationAccountFence(f.ctx, util.MustParseUUID(actor))
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationQueueRequest{IssueID: f.issue.Issue.ID, RequestID: uuid.NewString(), ExpectedLifecycleEpoch: access.LifecycleEpoch,
		ExpectedParticipantEpoch: participant.Epoch, ExpectedAccountEpoch: account.Epoch}
}

// Handler tests exercise the real directory predicate. Service tests supply a
// deliberately permissive adapter so actual ownership must be checked here.
func offerVisible(db.Member, db.Agent, db.AgentRuntime, []db.AgentInvocationTarget) bool { return true }

func (f *collaborationOfferFixture) offerParams(t *testing.T) CollaborationOfferResourceParams {
	t.Helper()
	return CollaborationOfferResourceParams{CollaborationQueueRequest: f.request(t, f.outsider), ExecutionWorkspaceID: util.MustParseUUID(f.execution),
		Kind: collaboration.TargetAgent, ResourceID: util.MustParseUUID(f.resource.AgentID), Roster: []collaboration.TargetResource{f.resource}}
}

func (f *collaborationOfferFixture) offer(t *testing.T) CollaborationQueueReceipt {
	t.Helper()
	r, err := f.svc.OfferResource(collaborationContext(f.outsider), f.offerParams(t), offerVisible)
	if err != nil || r.OfferID == nil || r.OfferVersion != 1 {
		t.Fatalf("provide an owned resource: %+v %v", r, err)
	}
	return r
}

func (f *collaborationOfferFixture) adoptParams(t *testing.T, offer CollaborationQueueReceipt, actor string) CollaborationAdoptResourceOfferParams {
	t.Helper()
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationAdoptResourceOfferParams{CollaborationQueueRequest: f.request(t, actor), OfferID: util.MustParseUUID(*offer.OfferID),
		ExpectedOfferVersion: offer.OfferVersion, ExpectedTargetSetVersion: session.TargetSetVersion}
}

func (f *collaborationOfferFixture) workflowRequest(t *testing.T, actor string) CollaborationWorkflowRequest {
	t.Helper()
	access, err := f.svc.ResolveIssueAccess(collaborationContext(actor), nil, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationWorkflowRequest{CollaborationQueueRequest: f.request(t, actor), ExpectedCollaborationRevision: access.Revision}
}

func (f *collaborationOfferFixture) changeLifecycle(t *testing.T, action, status string) {
	t.Helper()
	var submission *pgtype.UUID
	if action == "complete" {
		f.fx.Cleanup(t, `DELETE FROM issue_handoff WHERE issue_id=$1`, f.issue.Issue.ID)
		handlerCtx := collaborationContext(f.handler)
		options, err := f.svc.StatusOptions(handlerCtx, f.issue.Issue.ID, "submit_acceptance")
		if err != nil {
			t.Fatal(err)
		}
		delivered, err := f.svc.SubmitAcceptance(handlerCtx, CollaborationAcceptanceParams{CollaborationWorkflowRequest: f.workflowRequest(t, f.handler),
			Note: "The offered-resource task is complete.", Basis: "The requested resource checks are complete.",
			ExpectedStatus: options.DefaultStatus, StatusOptionsVersion: options.StatusOptionsVersion})
		if err != nil || delivered.DeliveryConfirmation == nil {
			t.Fatalf("prepare formal delivery: %+v %v", delivered, err)
		}
		submission = &delivered.DeliveryConfirmation.SubmissionID
	}
	options, err := f.svc.StatusOptions(f.ctx, f.issue.Issue.ID, action)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.ChangeLifecycle(f.ctx, CollaborationLifecycleParams{CollaborationWorkflowRequest: f.workflowRequest(t, f.creator),
		Action: action, TargetStatus: status, StatusOptionsVersion: options.StatusOptionsVersion, SubmissionID: submission}); err != nil {
		t.Fatal(err)
	}
}
