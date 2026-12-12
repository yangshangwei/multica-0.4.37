package service

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// The queue owns the immutable assignment. Only server-side dispatch code can
// set this part of context. Retries keep the original target and scope.
type deliveryBinding struct {
	Role       string                               `json:"role"`
	Scope      string                               `json:"scope"`
	ResourceID string                               `json:"resource_id"`
	Target     *protocol.DeliveryVerificationTarget `json:"target,omitempty"`
}

type deliveryFacts struct {
	Attested   bool                                 `json:"feature_delivery_attested"`
	Candidate  *protocol.LocalWorktreeCandidate     `json:"local_worktree_candidate"`
	ResourceID string                               `json:"local_worktree_resource_id"`
	Verified   *protocol.DeliveryVerificationTarget `json:"local_worktree_verified"`
	Report     *featureReport                       `json:"feature_delivery_report"`
}

func deliveryHold(code string) error { return DeliveryCompletionError{409, "feature_delivery_" + code} }

func deliveryScope(ctx context.Context, q *db.Queries, i db.Issue) (deliveryBinding, error) {
	resources, err := q.ListProjectResourcesInWorkspace(ctx, db.ListProjectResourcesInWorkspaceParams{ProjectID: i.ProjectID, WorkspaceID: i.WorkspaceID})
	if err != nil {
		return deliveryBinding{}, err
	}
	var resource db.ProjectResource
	for _, r := range resources {
		if r.ResourceType != "local_directory" {
			continue
		}
		if resource.ID.Valid {
			return deliveryBinding{}, deliveryHold("resource_ambiguous")
		}
		resource = r
	}
	var ref struct {
		Mode   string `json:"execution_mode"`
		Daemon string `json:"daemon_id"`
		Path   string `json:"local_path"`
	}
	if !resource.ID.Valid || json.Unmarshal(resource.ResourceRef, &ref) != nil || ref.Mode != "worktree" || ref.Daemon == "" || ref.Path == "" {
		return deliveryBinding{}, deliveryHold("resource_missing")
	}
	// Include requirements and repository identity, excluding unrelated schedule,
	// priority and discussion changes. The raw path stays out of the binding.
	raw, err := json.Marshal([]any{i.WorkspaceID, i.ID, i.ProjectID, i.AssigneeID, i.AssigneeType, i.Description, i.AcceptanceCriteria, resource.ID, resource.ResourceRef})
	if err != nil {
		return deliveryBinding{}, err
	}
	return deliveryBinding{ResourceID: util.UUIDToString(resource.ID), Scope: fmt.Sprintf("%x", sha256.Sum256(raw))}, nil
}

type deliveryState struct {
	current                protocol.DeliveryVerificationTarget
	producer, qa, reviewer pgtype.UUID
	outstanding            map[string]bool
	last                   time.Time
}

func featureDeliveryState(ctx context.Context, q *db.Queries, issue db.Issue) (deliveryState, error) {
	rows, err := q.ListFeatureDeliveryRuns(ctx, db.ListFeatureDeliveryRunsParams{IssueID: issue.ID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		return deliveryState{}, err
	}
	if len(rows) == 0 {
		return deliveryState{}, nil
	}
	scope, err := deliveryScope(ctx, q, issue)
	if err != nil {
		return deliveryState{}, err
	}
	return foldDeliveryRuns(rows, scope)
}

func foldDeliveryRuns(rows []db.ListFeatureDeliveryRunsRow, scope deliveryBinding) (deliveryState, error) {
	state := deliveryState{outstanding: make(map[string]bool)}
	for _, row := range rows {
		var binding deliveryBinding
		var facts deliveryFacts
		if json.Unmarshal(row.Binding, &binding) != nil || json.Unmarshal(row.Facts, &facts) != nil {
			return deliveryState{}, deliveryHold("evidence_invalid")
		}
		if row.CompletedAt.Time.After(state.last) {
			state.last = row.CompletedAt.Time
		}
		// Historical findings survive changes to the requirements, resource or
		// commit. Only a reviewed, attested decision may close an earlier ID.
		if binding.Role == "code-reviewer" && row.Status == "completed" && facts.Attested &&
			binding.Target.Valid() && facts.Verified != nil && *facts.Verified == *binding.Target &&
			facts.Report != nil && facts.Report.Commit == binding.Target.Candidate.Commit {
			for _, id := range facts.Report.MustFix {
				state.outstanding[id] = true
			}
			for _, id := range facts.Report.Resolved {
				delete(state.outstanding, id)
			}
		}
		if binding.Role == "implementer" {
			// A newer implementation delegation immediately invalidates a green run.
			// A late callback for an older task cannot take its place.
			state.current = protocol.DeliveryVerificationTarget{}
			state.producer = row.AgentID
			state.qa, state.reviewer = pgtype.UUID{}, pgtype.UUID{}
			if row.Status == "completed" && facts.Attested && binding.Scope == scope.Scope && facts.Candidate.Valid() && facts.ResourceID == scope.ResourceID && binding.ResourceID == scope.ResourceID {
				state.current = protocol.DeliveryVerificationTarget{SourceTaskID: util.UUIDToString(row.ID), Candidate: *facts.Candidate, ResourceID: facts.ResourceID}
			}
			continue
		}
		if binding.Target == nil || binding.Scope != scope.Scope || *binding.Target != state.current || !state.current.Valid() {
			continue
		}
		valid := row.Status == "completed" && facts.Attested && facts.Verified != nil && *facts.Verified == state.current && facts.Report != nil && facts.Report.Commit == state.current.Candidate.Commit && row.AgentID != state.producer
		switch binding.Role {
		case "qa-engineer":
			state.qa, state.reviewer = pgtype.UUID{}, pgtype.UUID{}
			if valid && facts.Report.Verdict == "pass" {
				state.qa = row.AgentID
			}
		case "code-reviewer":
			state.reviewer = pgtype.UUID{}
			if !valid {
				continue
			}
			if facts.Report.Verdict == "pass" && row.AgentID != state.qa {
				state.reviewer = row.AgentID
			}
		}
	}
	return state, nil
}

func CheckFeatureDeliveryEvidence(ctx context.Context, q *db.Queries, issue db.Issue) (protocol.DeliveryVerificationTarget, error) {
	// Project resource writers take the same project fence. Keep the resource
	// behind the scope digest fixed through the subsequent state transition.
	if _, err := q.LockProjectForAssociationNowait(ctx, db.LockProjectForAssociationNowaitParams{ID: issue.ProjectID, WorkspaceID: issue.WorkspaceID}); err != nil {
		return protocol.DeliveryVerificationTarget{}, err
	}
	state, err := featureDeliveryState(ctx, q, issue)
	if err != nil {
		return state.current, err
	}
	switch {
	case !state.current.Valid():
		return state.current, deliveryHold("candidate_missing")
	case len(state.outstanding) > 0:
		return state.current, deliveryHold("must_fix_open")
	case !state.qa.Valid:
		return state.current, deliveryHold("qa_missing")
	case !state.reviewer.Valid:
		return state.current, deliveryHold("review_missing")
	}
	actors, err := q.LockFeatureDeliveryActors(ctx, db.LockFeatureDeliveryActorsParams{
		WorkspaceID: issue.WorkspaceID, SquadID: issue.AssigneeID, ActorIds: []pgtype.UUID{state.producer, state.qa, state.reviewer},
	})
	if err != nil {
		return state.current, err
	}
	roles := map[pgtype.UUID]string{}
	for _, a := range actors {
		roles[a.ID] = a.TemplateKey
	}
	if roles[state.producer] != "implementer" || roles[state.qa] != "qa-engineer" || roles[state.reviewer] != "code-reviewer" {
		return state.current, deliveryHold("evidence_actor_changed")
	}
	checks, err := q.ListFeatureDeliveryChecks(ctx, db.ListFeatureDeliveryChecksParams{WorkspaceID: issue.WorkspaceID, IssueID: issue.ID})
	if err != nil {
		return state.current, err
	}
	if !deliveryChecksPassed(checks, state.current.Candidate.Commit, time.Now()) {
		return state.current, deliveryHold("checks_unverified")
	}
	return state.current, nil
}

func FeatureDeliveryEvidenceAfter(ctx context.Context, q *db.Queries, issue db.Issue, cutoff time.Time) (bool, error) {
	state, err := featureDeliveryState(ctx, q, issue)
	return !state.last.Before(cutoff), err
}

// A green display rollup can include neutral or skipped jobs. Require a fresh
// complete snapshot from one working PR and an explicit success for each job.
func deliveryChecksPassed(rows []db.ListFeatureDeliveryChecksRow, commit string, now time.Time) bool {
	repo := strings.TrimSpace(os.Getenv("MULTICA_FEATURE_DELIVERY_GITHUB_REPOSITORY"))
	if len(rows) == 0 || repo == "" {
		return false
	}
	required := map[string]bool{}
	for _, item := range strings.Split(os.Getenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS"), ",") {
		name := strings.TrimSpace(item)
		if name == "" {
			return false
		}
		required[name] = false
	}
	for _, c := range rows {
		if c.ID != rows[0].ID || !strings.EqualFold(c.RepoOwner+"/"+c.RepoName, repo) || !c.SnapshotComplete || !c.SnapshotFetchedAt.Valid || c.SnapshotFetchedAt.Time.After(now) || now.Sub(c.SnapshotFetchedAt.Time) > 15*time.Minute || c.HeadSha != commit || c.SnapshotHeadSha != commit {
			return false
		}
		seen, needed := required[c.Name.String]
		if !needed {
			continue
		}
		if seen || !c.IsStatusContext.Valid || c.IsStatusContext.Bool || c.Status.String != "completed" || c.Conclusion.String != "success" || strings.TrimSpace(c.DetailsUrl.String) == "" {
			return false
		}
		required[c.Name.String] = true
	}
	for _, passed := range required {
		if !passed {
			return false
		}
	}
	return true
}
