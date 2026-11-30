package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func stageCompletionSubmit(t *testing.T, fixture *stageExecutionFixture) pgtype.UUID {
	t.Helper()
	options, err := fixture.svc.StatusOptions(fixture.stage.handlerCtx, fixture.issue.Issue.ID, "submit_acceptance")
	if err != nil {
		t.Fatal(err)
	}
	params := CollaborationAcceptanceParams{CollaborationWorkflowRequest: fixture.stage.req(t, fixture.stage.handlerCtx), ExpectedStatus: options.DefaultStatus,
		StatusOptionsVersion: options.StatusOptionsVersion, Note: "An exact frozen submission", Basis: "The retained controlled evidence"}
	receipt, err := fixture.svc.SubmitAcceptance(fixture.stage.handlerCtx, params)
	if err != nil || receipt.DeliveryConfirmation == nil {
		t.Fatalf("verified submission: %+v %v", receipt, err)
	}
	return receipt.DeliveryConfirmation.SubmissionID
}

func stageCompletionAcceptParams(t *testing.T, fixture *stageExecutionFixture, submission pgtype.UUID) CollaborationLifecycleParams {
	t.Helper()
	options, err := fixture.svc.StatusOptions(fixture.ctx, fixture.issue.Issue.ID, "complete")
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationLifecycleParams{CollaborationWorkflowRequest: fixture.stage.req(t, fixture.ctx), Action: "complete", TargetStatus: options.DefaultStatus,
		StatusOptionsVersion: options.StatusOptionsVersion, SubmissionID: &submission, Note: "Accept only this exact result"}
}

func stageCompletionM1Policy(t *testing.T, fixture *stageExecutionFixture, mode string) {
	t.Helper()
	fixture.fx.InsertNoID(t, "project_delivery_policy", testutil.Cols{"workspace_id": fixture.workspace, "project_id": fixture.stage.project, "revision": int64(1), "policy_version": DeliveryEvidencePolicy, "mode": mode, "stage": DeliveryPolicyStage, "reason": "Synthetic combined stage and M1 policy", "created_by": fixture.creator}, "project_id=$1", fixture.stage.project)
}

// The grant is created by the existing M1 issuer service from the real child
// artifact. Synthetic stage signatures and packager bytes are not S4 evidence.
func stageCompletionM1Grant(t *testing.T, fixture *stageExecutionFixture, ctx context.Context, operation string, target DeliveryCompletionTarget, consumer DeliveryCompletionConsumer) DeliveryCompletionBinding {
	t.Helper()
	transaction, err := fixture.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer transaction.Rollback(ctx)
	queries := db.New(transaction)
	issue, err := queries.GetIssue(ctx, fixture.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	project, err := queries.GetProjectInWorkspace(ctx, db.GetProjectInWorkspaceParams{ID: issue.ProjectID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		t.Fatal(err)
	}
	candidate, err := queries.GetCollaborationStageCodeCandidate(ctx, db.GetCollaborationStageCodeCandidateParams{IssueID: issue.ID, CandidateID: fixture.candidate.CandidateID})
	if err != nil {
		t.Fatal(err)
	}
	content, err := decodeStageCode(candidate)
	if err != nil || content.Baseline.Artifact == nil || content.Source.ArtifactObservation == nil {
		t.Fatalf("original frozen artifact: %+v %v", content, err)
	}
	child, err := queries.GetIssue(ctx, util.MustParseUUID(content.Baseline.ChildIssueID))
	if err != nil {
		t.Fatal(err)
	}
	now, err := queries.ArtifactExecutionDatabaseTime(ctx)
	if err != nil {
		t.Fatal(err)
	}
	request := DeliveryCompletionAuthorizationRequest{ContractVersion: DeliveryCompletionContract, SourceWorkspaceID: fixture.workspace, OperationID: operation,
		Target: target, Consumer: consumer, Project: DeliveryCompletionProject{ID: fixture.stage.project, ExpectedRevision: project.Revision, ExpectedPolicyRevision: 1},
		Evidence: DeliveryCompletionEvidence{IssueID: util.UUIDToString(child.ID), ExpectedIssueRevision: child.Revision, ApprovalID: content.Baseline.Artifact.ApprovalID,
			ExpectedSourceRevision: content.Baseline.PullRequest.HeadSHA, ExpectedSpecDigest: content.Source.ArtifactObservation.SpecDigest, ExpectedArtifactDigest: content.Baseline.Artifact.ArtifactDigest},
		Reason: "Synthetic human accepts this exact source for the original operation", ExpiresAt: now.Time.Add(30 * time.Second).UTC().Truncate(time.Microsecond)}
	view, err := CreateDeliveryCompletionAuthorizationInTx(ctx, transaction, ArtifactAccess{Credential: completionRequestCredential(ctx), RequestedWorkspaceID: fixture.workspace, CollaborationAdministrationEnabled: true}, util.MustParseUUID(uuid.NewString()), request)
	if err != nil {
		t.Fatalf("actual M1 authorization: %v", err)
	}
	if err = transaction.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	fixture.fx.Cleanup(t, `DELETE FROM delivery_completion_authorization WHERE id=$1`, view.AuthorizationID)
	fixture.fx.Cleanup(t, `DELETE FROM delivery_completion_terminal WHERE authorization_id=$1`, view.AuthorizationID)
	return DeliveryCompletionBinding{AuthorizationID: view.AuthorizationID, OperationID: operation, ExpectedIssueRevision: target.ExpectedIssueRevision}
}

func stageCompletionM1ForLifecycle(t *testing.T, fixture *stageExecutionFixture, ctx context.Context, p CollaborationLifecycleParams) DeliveryCompletionBinding {
	t.Helper()
	access, err := fixture.svc.ResolveIssueAccess(fixture.ctx, nil, fixture.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	writer := &collaborationWorkflowTx{actor: util.MustParseUUID(fixture.creator), access: access}
	return stageCompletionM1Grant(t, fixture, ctx, p.RequestID, completionCollaborationTargetFromWorkflow(writer, p), DeliveryCompletionConsumer{Kind: "human", UserID: fixture.creator})
}

// The ordinary artifact's real packager binding is owned by the independent
// source reviewer. Copy fixture wrappers so the collaboration creator itself
// remains unchanged, and retain the original source fixture contract.
func stageCompletionIndependentArtifact(t *testing.T, fixture *stageReviewFixture) {
	t.Helper()
	copy := *fixture
	stage := *fixture.collaborationStageFixture
	queue := *stage.collaborationQueueFixture
	base := *queue.collaborationFixture
	base.creator = fixture.reviewer
	queue.collaborationFixture = &base
	stage.collaborationQueueFixture = &queue
	copy.collaborationStageFixture = &stage
	stageArtifactReadFixture(t, &copy)
	fixture.artifact = copy.artifact
}

func stageCompletionAdmin(t *testing.T, fixture *stageExecutionFixture) *adminCollaborationFixture {
	t.Helper()
	t.Setenv("MULTICA_AUTH_MODE", "password")
	admin := util.MustParseUUID(fixture.fx.User(t, "Synthetic independent completion administrator", "stage-admin-"+uuid.NewString()+"@example.invalid"))
	hash, err := auth.HashPassword(fixture.stage.reviewerCtx, platformAdminTestPassword)
	if err != nil {
		t.Fatal(err)
	}
	fixture.fx.InsertNoID(t, "user_password_credential", testutil.Cols{"user_id": admin, "username": strings.ReplaceAll(uuid.NewString(), "-", ""), "password_hash": hash}, "user_id=$1", admin)
	fixture.fx.InsertNoID(t, "platform_role_binding", testutil.Cols{"user_id": admin, "role": PlatformRoleSuperAdmin}, "user_id=$1", admin)
	org, err := fixture.svc.Queries.GetInternalOrganization(fixture.stage.reviewerCtx)
	if err != nil {
		t.Fatal(err)
	}
	var mapped pgtype.UUID
	fixture.fx.QueryRow(t, `SELECT organization_id FROM organization_workspace WHERE workspace_id=$1`, fixture.workspace).Scan(&mapped)
	if mapped != org.ID {
		t.Fatal("managed fixture must already belong to the current internal organization")
	}
	for _, target := range []pgtype.UUID{fixture.issue.Issue.ID, util.MustParseUUID(fixture.creator)} {
		for _, table := range []string{"admin_operation", "admin_audit_event"} {
			fixture.fx.Cleanup(t, "DELETE FROM "+table+" WHERE target_id=$1", target)
		}
	}
	for _, table := range []string{"collaboration_account_invalidation", "collaboration_account_fence"} {
		fixture.fx.Cleanup(t, "DELETE FROM "+table+" WHERE user_id=$1", util.MustParseUUID(fixture.creator))
	}
	context := auth.WithAuthenticatedPrincipal(adminCollaborationContext(admin, 1), stageCredential(util.UUIDToString(admin)).Principal)
	actions := NewAdminCollaborationService(fixture.svc.Queries, fixture.pool, true)
	return &adminCollaborationFixture{collaborationQueueFixture: fixture.collaborationQueueFixture, actions: actions, org: org.ID, admin: admin, adminCtx: context}
}

func stageCompletionDisableCreator(t *testing.T, fixture *stageExecutionFixture, admin *adminCollaborationFixture) {
	t.Helper()
	_, err := NewPlatformAdminService(fixture.svc.Queries, fixture.pool).ChangeAccount(admin.adminCtx, PlatformAccountChangeParams{OrganizationID: admin.org,
		TargetUserID: util.MustParseUUID(fixture.creator), IdempotencyKey: util.MustParseUUID(uuid.NewString()), Action: "disable", ExpectedAuthVersion: 1,
		Reason: "Synthetic R38 creator disable with actual credential revocation", Password: platformAdminTestPassword, RequestID: uuid.NewString()})
	if err != nil {
		t.Fatalf("actual creator disable: %v", err)
	}
}

func TestStageCompletionIndependentConsumerAuthorityAndMinimalReceipt(t *testing.T) {
	for _, refusal := range []string{"wrong_consumer", "agent_actor", "issuer_revoked", "consumer_revoked"} {
		t.Run(refusal, func(t *testing.T) {
			fixture := newStageCompletionFixture(t, stageCompletionIndependentArtifact)
			stageCompletionM1Policy(t, fixture, "enforce")
			submission := stageCompletionSubmit(t, fixture)
			member, err := fixture.svc.Queries.GetMemberByUserAndWorkspace(fixture.ctx, db.GetMemberByUserAndWorkspaceParams{WorkspaceID: util.MustParseUUID(fixture.workspace), UserID: util.MustParseUUID(fixture.creator)})
			if err != nil {
				t.Fatal(err)
			}
			if err = fixture.svc.Queries.DeleteMember(fixture.ctx, member.ID); err != nil {
				t.Fatal(err)
			}
			params := stageCompletionAcceptParams(t, fixture, submission)
			issuer := fixture.stage.reviewerCtx
			var pat string
			if refusal == "issuer_revoked" {
				hash := hexHash([]byte(uuid.NewString()))
				pat = fixture.fx.Insert(t, "personal_access_token", testutil.Cols{"user_id": fixture.stage.reviewer, "name": "Synthetic separately revoked M1 issuer", "token_hash": hash, "token_prefix": "synthetic", "auth_version": int64(1), "expires_at": time.Now().Add(time.Hour)})
				issuer = auth.WithAuthenticatedPrincipal(issuer, auth.AuthenticatedPrincipal{UserID: fixture.stage.reviewer, Kind: auth.CredentialPAT, PATTokenHash: hash})
				issuer = auth.WithPasswordSession(issuer, auth.PasswordSession{UserID: fixture.stage.reviewer, Kind: "pat", Version: 1})
			}
			binding := stageCompletionM1ForLifecycle(t, fixture, issuer, params)
			params.Completion = &binding
			read, err := fixture.pool.Begin(fixture.ctx)
			if err != nil {
				t.Fatal(err)
			}
			view, readErr := GetDeliveryCompletionAuthorizationInTx(fixture.ctx, read, ArtifactAccess{Credential: completionRequestCredential(fixture.ctx), RequestedWorkspaceID: fixture.workspace}, util.MustParseUUID(binding.AuthorizationID))
			if err = read.Rollback(fixture.ctx); err != nil {
				t.Fatal(err)
			}
			if readErr != nil || view.AuthorizationID != binding.AuthorizationID || view.OperationID != params.RequestID || view.IssueID != util.UUIDToString(fixture.issue.Issue.ID) {
				t.Fatalf("outside consumer could not recover its minimal original grant: %+v %v", view, readErr)
			}
			encoded, _ := json.Marshal(view)
			for _, privateField := range []string{"artifact", "spec_digest", "source_revision", "issuer", "request_json", "token_hash"} {
				if strings.Contains(string(encoded), privateField) {
					t.Fatalf("minimal consumer receipt exposed %s", privateField)
				}
			}
			ctx := fixture.ctx
			switch refusal {
			case "wrong_consumer":
				ctx = fixture.stage.handlerCtx
			case "agent_actor":
				principal := completionRequestCredential(ctx).Principal
				principal.AgentActor = true
				ctx = auth.WithAuthenticatedPrincipal(ctx, principal)
			case "issuer_revoked":
				fixture.fx.Exec(t, `UPDATE personal_access_token SET revoked=true WHERE id=$1`, pat)
			case "consumer_revoked":
				revocation, err := fixture.pool.Begin(fixture.stage.reviewerCtx)
				if err != nil {
					t.Fatal(err)
				}
				defer revocation.Rollback(fixture.stage.reviewerCtx)
				if _, err = db.New(revocation).LockCollaborationUsers(fixture.stage.reviewerCtx, []pgtype.UUID{util.MustParseUUID(fixture.creator)}); err != nil {
					t.Fatal(err)
				}
				if _, err = auth.RevokePasswordCredentials(fixture.stage.reviewerCtx, revocation, util.MustParseUUID(fixture.creator), "admin:"+uuid.NewString()); err != nil {
					t.Fatal(err)
				}
				if err = revocation.Commit(fixture.stage.reviewerCtx); err != nil {
					t.Fatal(err)
				}
			}
			beforeEvents := fixture.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, fixture.issue.Issue.ID)
			receipt, err := fixture.svc.ChangeLifecycle(ctx, params)
			issue, readErr := fixture.svc.Queries.GetIssue(fixture.stage.reviewerCtx, fixture.issue.Issue.ID)
			if err == nil || readErr != nil || issue.Status == "done" || receipt.DeliveryConfirmation != nil || fixture.fx.Count(t, `SELECT count(*) FROM delivery_completion_terminal WHERE authorization_id=$1`, binding.AuthorizationID) != 0 || fixture.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, issue.ID) != beforeEvents {
				t.Fatalf("independent %s authority permitted effects: receipt=%+v issue=%+v err=%v read=%v", refusal, receipt, issue, err, readErr)
			}
			if refusal == "issuer_revoked" {
				original, recoveryErr := fixture.svc.GetWorkflowOperation(fixture.ctx, issue.ID, params.RequestID)
				if recoveryErr != nil || original.Code != receipt.Code || original.Status != receipt.Status || original.DeliveryConfirmation != nil {
					t.Fatalf("original refused-key recovery fabricated a confirmation: %+v %v", original, recoveryErr)
				}
				fixture.fx.Exec(t, `UPDATE personal_access_token SET revoked=false WHERE id=$1`, pat)
				replay, replayErr := fixture.svc.ChangeLifecycle(fixture.ctx, params)
				if replayErr == nil || replay.Code != receipt.Code || replay.Status != receipt.Status || replay.DeliveryConfirmation != nil || fixture.fx.Count(t, `SELECT count(*) FROM delivery_completion_terminal WHERE authorization_id=$1`, binding.AuthorizationID) != 0 || fixture.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, issue.ID) != beforeEvents {
					t.Fatalf("a restored issuer transformed the old refusal into completion: %+v %v", replay, replayErr)
				}
			}
		})
	}
}
