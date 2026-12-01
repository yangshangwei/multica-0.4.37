package service

import (
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

// The retained project policy and execution session are historical facts. Neither
// may require an AI report, a target, a grant, or a running queue for delivery.
func TestCollaborationHumanDeliveryIgnoresRetiredStageAndQueue(t *testing.T) {
	for _, self := range []bool{false, true} {
		name := "assigned"
		if self {
			name = "self"
		}
		t.Run(name, func(t *testing.T) {
			f := newCollaborationFixture(t)
			project := f.fx.Project(t, "Retained managed project")
			if err := f.svc.Queries.SeedIssueStatusEntries(f.ctx, util.MustParseUUID(f.workspace)); err != nil {
				t.Fatal(err)
			}
			f.fx.Cleanup(t, `DELETE FROM issue_status WHERE workspace_id=$1`, f.workspace)
			f.fx.InsertNoID(t, "project_stage_policy", testutil.Cols{
				"workspace_id": f.workspace, "project_id": project, "revision": 1,
				"contract": "collaboration-stage-v1", "enabled": true, "reason": "Retained policy before shared AI retirement",
				"created_by": f.creator, "request_id": uuid.NewString(), "request_digest": strings.Repeat("a", 64),
			}, "project_id=$1", project)
			p := f.params(t)
			p.ProjectID = util.MustParseUUID(project)
			if self {
				p.HandlerID = util.MustParseUUID(f.creator)
			}
			created, err := f.svc.Create(f.ctx, p)
			if err != nil {
				t.Fatal(err)
			}
			id := created.Issue.ID
			f.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, id)
			f.fx.Cleanup(t, `DELETE FROM issue_handoff WHERE issue_id=$1`, id)
			f.fx.Exec(t, `UPDATE collaboration_session SET queue_state='closed' WHERE issue_id=$1`, id)
			f.fx.Exec(t, `UPDATE collaboration_execution_gate SET enabled=false, host_execution_enabled=false WHERE id=1`)
			var submission *pgtype.UUID
			if !self {
				handler := collaborationContext(f.handler)
				options, err := f.svc.StatusOptions(handler, id, "submit_acceptance")
				if err != nil {
					t.Fatal(err)
				}
				request := CollaborationAcceptanceParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, id, handler),
					ExpectedStatus: options.DefaultStatus, StatusOptionsVersion: options.StatusOptionsVersion,
					Note: "Delivered the agreed result", Basis: "Reviewed the result and supporting files"}
				receipt, err := f.svc.SubmitAcceptance(handler, request)
				if err != nil || receipt.DeliveryConfirmation == nil {
					t.Fatalf("human submit still depends on managed execution: %+v %v", receipt, err)
				}
				submission = &receipt.DeliveryConfirmation.SubmissionID
				if replay, err := f.svc.SubmitAcceptance(handler, request); err != nil || replay.DeliveryConfirmation == nil || replay.DeliveryConfirmation.SubmissionID != *submission {
					t.Fatalf("original submit identity did not recover: %+v %v", replay, err)
				}
			}
			options, err := f.svc.StatusOptions(f.ctx, id, "complete")
			if err != nil {
				t.Fatal(err)
			}
			request := CollaborationLifecycleParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, id, f.ctx),
				Action: "complete", TargetStatus: "done", StatusOptionsVersion: options.StatusOptionsVersion, SubmissionID: submission}
			if self {
				request.Note, request.Basis = "Completed the requested work", "Checked the acceptance criteria manually"
			}
			closed, err := f.svc.ChangeLifecycle(f.ctx, request)
			if err != nil || closed.Code != "completed" {
				t.Fatalf("human completion still requires retired execution: %+v %v", closed, err)
			}
			if n := f.fx.Count(t, `SELECT count(*) FROM collaboration_target WHERE session_id=$1`, created.SessionID); n != 0 {
				t.Fatalf("human delivery created %d execution targets", n)
			}
			if n := f.fx.Count(t, `SELECT count(*) FROM collaboration_stage_submission WHERE issue_id=$1`, id); n != 0 {
				t.Fatalf("human delivery manufactured %d managed stage proofs", n)
			}
			if replay, err := f.svc.ChangeLifecycle(f.ctx, request); err != nil || replay.Code != closed.Code || replay.CollaborationRevision != closed.CollaborationRevision {
				t.Fatalf("completed request did not recover unchanged: %+v %v", replay, err)
			}
			options, err = f.svc.StatusOptions(f.ctx, id, "reopen")
			if err != nil {
				t.Fatal(err)
			}
			if reopened, err := f.svc.ChangeLifecycle(f.ctx, CollaborationLifecycleParams{CollaborationWorkflowRequest: informationTestRequest(t, f.svc, id, f.ctx),
				Action: "reopen", TargetStatus: "todo", StatusOptionsVersion: options.StatusOptionsVersion}); err != nil || reopened.Code != "reopened" {
				t.Fatalf("human reopen failed: %+v %v", reopened, err)
			}
			if n := f.fx.Count(t, `SELECT count(*) FROM collaboration_session WHERE issue_id=$1 AND queue_state='closed'`, id); n != 1 {
				t.Fatal("reopening human work reopened the retired execution queue")
			}
		})
	}
}

func TestCollaborationRetiredStageWritesCannotMutateHumanTask(t *testing.T) {
	f := newCollaborationFixture(t)
	created, err := f.svc.Create(f.ctx, f.params(t))
	if err != nil {
		t.Fatal(err)
	}
	request := CollaborationWorkflowRequest{CollaborationQueueRequest: CollaborationQueueRequest{IssueID: created.Issue.ID}}
	writes := map[string]func() error{
		"roles": func() error {
			_, e := f.svc.ConfigureStageRoles(f.ctx, CollaborationStageRolesParams{CollaborationWorkflowRequest: request})
			return e
		},
		"proposal": func() error {
			_, e := f.svc.CreateStageProposal(f.ctx, CollaborationStageProposalParams{CollaborationWorkflowRequest: request})
			return e
		},
		"proposal_revision": func() error {
			_, e := f.svc.ReviseStageProposal(f.ctx, CollaborationStageProposalParams{CollaborationWorkflowRequest: request})
			return e
		},
		"proposal_decision": func() error {
			_, e := f.svc.DecideStageProposal(f.ctx, CollaborationStageDecisionParams{CollaborationWorkflowRequest: request})
			return e
		},
		"scope": func() error {
			_, e := f.svc.ConfirmStageScope(f.ctx, CollaborationStageScopeParams{CollaborationWorkflowRequest: request})
			return e
		},
		"code": func() error {
			_, e := f.svc.CreateStageCodeCandidate(f.ctx, CollaborationStageCodeParams{CollaborationWorkflowRequest: request})
			return e
		},
		"decision": func() error {
			_, e := f.svc.DecideStage(f.ctx, CollaborationStageReviewParams{CollaborationWorkflowRequest: request})
			return e
		},
		"revoke": func() error {
			_, e := f.svc.RevokeStageDecision(f.ctx, CollaborationStageRevocationParams{CollaborationWorkflowRequest: request})
			return e
		},
		"advance": func() error {
			_, e := f.svc.AdvanceStage(f.ctx, CollaborationStageAdvanceParams{CollaborationWorkflowRequest: request})
			return e
		},
		"rollback_observation": func() error {
			_, e := f.svc.RecordStageRollbackObservation(f.ctx, created.Issue.ID, StageExecutionProof{})
			return e
		},
		"execution": func() error {
			_, e := f.svc.PrepareStageExecution(f.ctx, StageExecutionRequest{IssueID: created.Issue.ID}, StageExecutionProof{})
			return e
		},
	}
	before := f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, created.Issue.ID)
	for name, write := range writes {
		t.Run(name, func(t *testing.T) {
			if err := write(); !collaborationErrorCode(err, "collaboration_ai_removed") {
				t.Fatalf("retired stage writer admitted: %v", err)
			}
		})
	}
	if after := f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, created.Issue.ID); after != before {
		t.Fatal("retired writer changed task history")
	}
	if _, err := f.svc.ConfigureStageRoles(collaborationContext(f.outsider), CollaborationStageRolesParams{CollaborationWorkflowRequest: request}); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("retired writer disclosed inaccessible task: %v", err)
	}
}

func TestCollaborationRetiredStageHistoryOffersNoActions(t *testing.T) {
	f := newStageCompletionFixture(t)
	view, err := f.svc.StageView(f.ctx, f.issue.Issue.ID)
	if err != nil || view.Capabilities != (CollaborationStageCapabilities{}) {
		t.Fatalf("retained stage history exposed workflow controls: %+v %v", view.Capabilities, err)
	}
	evidence, err := f.svc.StageCodeEvidence(f.ctx, f.issue.Issue.ID, f.candidate.CandidateID)
	if err != nil || len(evidence.Signable) != 0 || len(evidence.ExecutionTargets) != 0 || evidence.Candidate.CandidateID != util.UUIDToString(f.candidate.CandidateID) {
		t.Fatalf("retained evidence exposed signing/execution or lost the original source: %+v %v", evidence, err)
	}
}
