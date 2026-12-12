package service

import (
	"context"
	"os"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/issuestatus"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// FeatureDeliveryGated selects a dedicated software project independently of
// the opt-in reviewer wakeup. Empty, wildcard and noncanonical values do not match.
func FeatureDeliveryGated(project pgtype.UUID) bool {
	return project.Valid && project.Bytes != [16]byte{} && os.Getenv("MULTICA_FEATURE_DELIVERY_GATE_PROJECT") == util.UUIDToString(project)
}

// The caller holds the issue row in the actual status transaction. A supplied
// grant has already passed the existing exact-consumer and artifact checks.
// Historical receipt recovery must return before this point.
func checkFeatureDeliveryAdmission(ctx context.Context, tx pgx.Tx, in DeliveryMutationIntent, from, to string, grant *db.DeliveryCompletionAuthorization) error {
	issue := in.Before
	if in.Collaboration != nil || !FeatureDeliveryGated(issue.ProjectID) || from == to || (to != issuestatus.InReview && to != issuestatus.Done) {
		return nil
	}
	q := db.New(tx)
	if grant == nil {
		kind, _, err := in.Credential.Actor()
		if to == issuestatus.Done && (kind != "human" || in.Webhook != nil) {
			return DeliveryCompletionError{403, "feature_delivery_human_acceptance_required"}
		}
		if err != nil || in.Webhook != nil {
			return DeliveryCompletionError{403, "feature_delivery_review_actor_required"}
		}
		if err = CheckArtifactCredentialInTx(ctx, tx, in.Credential); err != nil {
			return err
		}
		if kind == "agent" {
			if err = checkFeatureReviewLeader(ctx, q, issue, *in.Credential.TaskToken); err != nil {
				return err
			}
		} else if _, err = LockArtifactUsers(ctx, q, issue.WorkspaceID, in.Credential.Principal.UserID); err != nil {
			return err
		}
	}
	if to == issuestatus.Done && from != issuestatus.InReview {
		return DeliveryCompletionError{409, "feature_delivery_review_required"}
	}
	if !completionContentUnchanged(issue, in.Candidate) || in.AuxiliaryChanges {
		return DeliveryCompletionError{409, "feature_delivery_content_changed"}
	}
	target, err := CheckFeatureDeliveryEvidence(ctx, q, issue)
	if err != nil {
		return err
	}
	if grant != nil {
		if !grant.CreatedAt.Valid || target.Candidate.Commit != grant.SourceRevision {
			return DeliveryCompletionError{409, "feature_delivery_authorization_stale"}
		}
		changed, err := FeatureDeliveryEvidenceAfter(ctx, q, issue, grant.CreatedAt.Time)
		if err != nil {
			return err
		}
		if changed {
			return DeliveryCompletionError{409, "feature_delivery_authorization_stale"}
		}
	}
	return nil
}

// A contributor may edit issue fields, but only the current owning leader
// may request review for this issue using a task credential.
func checkFeatureReviewLeader(ctx context.Context, q *db.Queries, issue db.Issue, token db.TaskToken) error {
	denied := DeliveryCompletionError{403, "feature_delivery_leader_required"}
	if token.WorkspaceID != issue.WorkspaceID || issue.AssigneeType.String != "squad" || !issue.AssigneeID.Valid {
		return denied
	}
	task, err := q.LockAgentTaskForStart(ctx, token.TaskID)
	if err != nil {
		return err
	}
	if !task.IsLeaderTask || task.Status != "running" || task.AgentID != token.AgentID || task.IssueID != issue.ID || task.SquadID != issue.AssigneeID {
		return denied
	}
	squad, err := q.LockLifecycleSquad(ctx, db.LockLifecycleSquadParams{ID: issue.AssigneeID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		return err
	}
	if squad.ArchivedAt.Valid || squad.LeaderID != task.AgentID || squad.TemplateKey != "feature-delivery" {
		return denied
	}
	leader, err := q.LockLifecycleAgent(ctx, db.LockLifecycleAgentParams{ID: task.AgentID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		return err
	}
	if leader.ArchivedAt.Valid || leader.TemplateKey != "feature-delivery-lead" || !leader.RuntimeID.Valid || leader.RuntimeID != task.RuntimeID {
		return denied
	}
	return nil
}
