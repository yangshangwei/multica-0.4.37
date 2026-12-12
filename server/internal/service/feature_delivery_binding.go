package service

import (
	"context"
	"encoding/json"
	"errors"
	"os"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func deliveryWorker(role string) bool {
	return role == "implementer" || role == "qa-engineer" || role == "code-reviewer"
}

// Match server-owned identities, never display names or role claims in text.
func deliveryDelegation(ctx context.Context, q *db.Queries, issue db.Issue, agent db.Agent, sourceID pgtype.UUID) error {
	denied := deliveryHold("delegation_required")
	if !sourceID.Valid || issue.AssigneeType.String != "squad" || !issue.AssigneeID.Valid || agent.ArchivedAt.Valid || agent.WorkspaceID != issue.WorkspaceID {
		return denied
	}
	source, err := q.GetAgentTask(ctx, sourceID)
	if err != nil {
		return err
	}
	if !source.IsLeaderTask || source.AgentID == agent.ID || source.SquadID != issue.AssigneeID || source.IssueID != issue.ID || source.Status == "cancelled" {
		return denied
	}
	squad, err := q.GetSquadInWorkspace(ctx, db.GetSquadInWorkspaceParams{ID: source.SquadID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		return err
	}
	if squad.TemplateKey != "feature-delivery" || squad.LeaderID != source.AgentID || squad.ArchivedAt.Valid {
		return denied
	}
	leader, err := q.GetAgent(ctx, source.AgentID)
	if err != nil {
		return err
	}
	if leader.WorkspaceID != issue.WorkspaceID || leader.ArchivedAt.Valid || leader.TemplateKey != "feature-delivery-lead" {
		return denied
	}
	member, err := q.IsSquadMember(ctx, db.IsSquadMemberParams{SquadID: squad.ID, MemberType: "agent", MemberID: agent.ID})
	if err != nil {
		return err
	}
	if !member {
		return denied
	}
	return nil
}

func bindFeatureDelivery(ctx context.Context, q *db.Queries, i db.Issue, a db.Agent, sourceID pgtype.UUID) ([]byte, error) {
	if !FeatureDeliveryGated(i.ProjectID) || !deliveryWorker(a.TemplateKey) {
		return nil, nil
	}
	if err := deliveryDelegation(ctx, q, i, a, sourceID); err != nil {
		return nil, err
	}
	binding, err := deliveryScope(ctx, q, i)
	if err != nil {
		return nil, err
	}
	binding.Role = a.TemplateKey
	if a.TemplateKey != "implementer" {
		state, err := featureDeliveryState(ctx, q, i)
		if err != nil {
			return nil, err
		}
		if !state.current.Valid() || state.producer == a.ID {
			return nil, deliveryHold("candidate_missing")
		}
		binding.Target = &state.current
	}
	return json.Marshal(binding)
}

func readFeatureBinding(task db.AgentTaskQueue) *deliveryBinding {
	var envelope struct {
		Binding *deliveryBinding `json:"feature_delivery"`
	}
	if !task.IssueID.Valid || len(task.Context) == 0 || json.Unmarshal(task.Context, &envelope) != nil {
		return nil
	}
	return envelope.Binding
}

// FeatureDeliveryResourceID is set for producers as well as verifiers.
// Both must advertise a daemon that reports immutable Git identities.
func FeatureDeliveryResourceID(task db.AgentTaskQueue) string {
	if b := readFeatureBinding(task); b != nil {
		return b.ResourceID
	}
	return ""
}

// Recheck the immutable dispatch on every claim and start. Reassignment,
// project or requirements changes never silently retarget a queued verifier.
func FeatureDeliveryTarget(ctx context.Context, q *db.Queries, task db.AgentTaskQueue) (*protocol.DeliveryVerificationTarget, error) {
	if !task.IssueID.Valid {
		return nil, nil
	}
	binding := readFeatureBinding(task)
	if binding == nil && os.Getenv("MULTICA_FEATURE_DELIVERY_GATE_PROJECT") == "" {
		return nil, nil
	}
	issue, err := q.GetIssue(ctx, task.IssueID)
	if err != nil {
		return nil, err
	}
	stale := deliveryHold("target_changed")
	if !FeatureDeliveryGated(issue.ProjectID) {
		if binding != nil {
			return nil, stale
		}
		return nil, nil
	}
	agent, err := q.GetAgent(ctx, task.AgentID)
	if err != nil {
		return nil, err
	}
	if !deliveryWorker(agent.TemplateKey) && binding == nil {
		return nil, nil
	}
	if binding == nil || binding.Role != agent.TemplateKey || agent.RuntimeID != task.RuntimeID {
		return nil, stale
	}
	if err := deliveryDelegation(ctx, q, issue, agent, task.DelegatedFromTaskID); err != nil {
		return nil, err
	}
	scope, err := deliveryScope(ctx, q, issue)
	if err != nil {
		return nil, err
	}
	if binding.Scope != scope.Scope || binding.ResourceID != scope.ResourceID {
		return nil, stale
	}
	if binding.Role == "implementer" {
		return nil, nil
	}
	state, err := featureDeliveryState(ctx, q, issue)
	if err != nil {
		return nil, err
	}
	if !binding.Target.Valid() || *binding.Target != state.current || state.producer == task.AgentID {
		return nil, stale
	}
	return binding.Target, nil
}

// Seal only a single explicit, author- and execution-bound report. The HTTP
// request has no field for this server-owned observation. Fallback comments
// written after completion and late edits cannot create or alter a verdict.
func sealFeatureDelivery(ctx context.Context, q *db.Queries, id pgtype.UUID, raw []byte) ([]byte, error) {
	if os.Getenv("MULTICA_FEATURE_DELIVERY_GATE_PROJECT") == "" {
		return raw, nil
	}
	task, err := q.GetAgentTask(ctx, id)
	if err != nil {
		return nil, err
	}
	binding := readFeatureBinding(task)
	if binding == nil || task.Status != "running" {
		return raw, nil
	}
	agent, err := q.GetAgent(ctx, task.AgentID)
	if err != nil {
		return nil, err
	}
	issue, err := q.LockLifecycleIssue(ctx, db.LockLifecycleIssueParams{ID: task.IssueID, WorkspaceID: agent.WorkspaceID})
	if err != nil {
		return nil, err
	}
	if !FeatureDeliveryGated(issue.ProjectID) {
		return raw, nil
	}
	target, err := FeatureDeliveryTarget(ctx, q, task)
	var hold DeliveryCompletionError
	if errors.As(err, &hold) || errors.Is(err, pgx.ErrNoRows) {
		return raw, nil
	}
	if err != nil {
		return nil, err
	}
	var facts deliveryFacts
	if json.Unmarshal(raw, &facts) != nil {
		return raw, nil
	}
	var payload map[string]json.RawMessage
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, err
	}
	if target == nil {
		if binding.Role != "implementer" || !facts.Candidate.Valid() || binding.ResourceID != facts.ResourceID {
			return raw, nil
		}
	} else {
		if facts.Verified == nil || *facts.Verified != *target {
			return raw, nil
		}
		comments, err := q.ListFeatureDeliveryReports(ctx, db.ListFeatureDeliveryReportsParams{IssueID: issue.ID, WorkspaceID: issue.WorkspaceID, AgentID: task.AgentID, TaskID: id})
		if err != nil || len(comments) != 1 {
			return raw, err
		}
		report := parseFeatureReport(comments[0].Content, binding.Role, target.Candidate.Commit)
		if report == nil {
			return raw, nil
		}
		proof, err := json.Marshal(report)
		if err != nil {
			return nil, err
		}
		payload["feature_delivery_report"] = proof
		payload["feature_delivery_comment_id"], _ = json.Marshal(util.UUIDToString(comments[0].ID))
	}
	payload["feature_delivery_attested"] = json.RawMessage("true")
	return json.Marshal(payload)
}
