package service

import (
	"context"
	"errors"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// TaskKnowledgePreparationView is a human projection, independent of the private runtime protocol.
type TaskKnowledgePreparationView struct {
	ProjectionVersion int                        `json:"projection_version"`
	TaskID            string                     `json:"task_id"`
	CheckedAt         time.Time                  `json:"projection_checked_at"`
	ValidUntil        time.Time                  `json:"valid_until"`
	NextExpiryAt      *time.Time                 `json:"next_expiry_at"`
	RecordState       string                     `json:"record_state"`
	Preparations      []TaskKnowledgePreparation `json:"preparations"`
}
type TaskKnowledgePreparation struct {
	ClaimGeneration string                     `json:"claim_generation"`
	State           string                     `json:"state"`
	PreparedAt      *time.Time                 `json:"prepared_at"`
	EntriesAccess   string                     `json:"entries_access"`
	Entries         []TaskKnowledgeEntry       `json:"entries"`
	Attempts        []TaskKnowledgeAttemptView `json:"attempts"`
}
type TaskKnowledgeEntry struct {
	CandidateID   string `json:"candidate_id"`
	Version       string `json:"version"`
	Summary       string `json:"summary"`
	TargetLabel   string `json:"target_label"`
	SourceIssueID string `json:"source_issue_id"`
	CurrentStatus string `json:"current_status"`
}
type TaskKnowledgeAttemptView struct {
	Sequence        int64  `json:"sequence"`
	Authorized      bool   `json:"authorized"`
	ProcessStarted  bool   `json:"process_started"`
	SessionObserved bool   `json:"session_observed"`
	Outcome         string `json:"outcome"`
}

// TaskKnowledgePreparation reads exact history without resolving or authorizing new execution.
func (s *CollaborationService) TaskKnowledgePreparation(ctx context.Context, workspaceID, issueID, taskID pgtype.UUID) (TaskKnowledgePreparationView, error) {
	ctx = WithKnowledgeProtocolVersion(ctx, 2)
	var out TaskKnowledgePreparationView
	err := s.readKnowledge(ctx, func(v *knowledgeViewBuilder) error {
		if _, err := v.q.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{UserID: v.viewer, WorkspaceID: workspaceID}); err != nil {
			return err
		}
		if _, err := v.q.GetIssueInWorkspace(ctx, db.GetIssueInWorkspaceParams{ID: issueID, WorkspaceID: workspaceID}); err != nil {
			return err
		}
		shared, err := v.q.IsCollaborationIssue(ctx, issueID)
		if err != nil {
			return err
		}
		if shared {
			return knowledgeFailure(404, "not_found")
		}
		task, err := v.q.GetAgentTaskInWorkspace(ctx, db.GetAgentTaskInWorkspaceParams{ID: taskID, WorkspaceID: workspaceID})
		if err != nil {
			return err
		}
		if task.IssueID != issueID {
			return knowledgeFailure(404, "not_found")
		}
		out, err = taskKnowledgeProjection(task, time.Now().UTC(), func(entry protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error) {
			id, err := util.ParseUUID(entry.CandidateID)
			if err != nil {
				return nil, nil, err
			}
			row, err := v.q.GetKnowledgeCandidate(ctx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil, nil, nil
			}
			if err != nil {
				return nil, nil, err
			}
			if strconv.FormatInt(row.Version, 10) != entry.Version || util.UUIDToString(row.SourceIssueID) != entry.SourceIssueID || knowledgeTarget(row) != entry.Target {
				return nil, nil, nil
			}
			candidate, err := v.candidate(ctx, row, false)
			if knowledgeErrorCode(err, "knowledge_candidate_not_found") {
				return nil, nil, nil
			}
			if err != nil {
				return nil, nil, err
			}
			if candidate.Availability != "available" || candidate.Material.ContentSHA256 != entry.ContentSHA256 {
				return nil, nil, nil
			}
			status := "active"
			switch {
			case row.State == "withdrawn":
				status = "withdrawn"
			case row.State == "superseded":
				status = "superseded"
			case row.ExpiresAt.Valid && !row.ExpiresAt.Time.After(time.Now()):
				status = "expired"
			case candidate.UsageStatus == "paused_review":
				status = "paused_review"
			case row.State != "approved":
				return nil, nil, nil
			}
			return &TaskKnowledgeEntry{CandidateID: entry.CandidateID, Version: entry.Version, Summary: candidate.Material.Summary, TargetLabel: entry.Target.Kind, SourceIssueID: entry.SourceIssueID, CurrentStatus: status}, knowledgeTime(row.ExpiresAt), nil
		})
		if err != nil {
			return err
		}
		if v.patExpiry != nil && v.patExpiry.Before(out.ValidUntil) {
			out.ValidUntil = *v.patExpiry
		}
		if !time.Now().Before(out.ValidUntil) {
			return knowledgeFailure(409, "knowledge_context_changed")
		}
		return nil
	})
	return out, err
}

type taskKnowledgeEntryReader func(protocol.TaskKnowledgeManifestEntry) (*TaskKnowledgeEntry, *time.Time, error)

func taskKnowledgeProjection(task db.AgentTaskQueue, now time.Time, read taskKnowledgeEntryReader) (TaskKnowledgePreparationView, error) {
	out := TaskKnowledgePreparationView{ProjectionVersion: 1, TaskID: util.UUIDToString(task.ID), CheckedAt: now, ValidUntil: now.Add(30 * time.Second), RecordState: "not_recorded", Preparations: []TaskKnowledgePreparation{}}
	record, err := decodeTaskKnowledge(task.KnowledgeContextVersion, task.KnowledgeDelivery)
	if err != nil {
		out.RecordState = "unavailable"
		return out, nil
	}
	if record == nil {
		return out, nil
	}
	if record.ScopeKind != "issue" || record.ScopeID != util.UUIDToString(task.IssueID) {
		out.RecordState = "unavailable"
		return out, nil
	}
	for _, claim := range record.Claims {
		if claim.Descriptor.TaskID != out.TaskID {
			out.RecordState = "unavailable"
			return out, nil
		}
	}
	out.RecordState = "recorded"
	for _, claim := range record.Claims {
		p := TaskKnowledgePreparation{ClaimGeneration: claim.Descriptor.ClaimGeneration, State: "claimed", EntriesAccess: "available", Entries: []TaskKnowledgeEntry{}, Attempts: []TaskKnowledgeAttemptView{}}
		if claim.Prepared != nil {
			p.State = "prepared"
			at := claim.Prepared.DisclosedAt.UTC()
			p.PreparedAt = &at
			var expiry *time.Time
			for _, entry := range claim.Prepared.Manifest.Entries {
				item, expires, err := read(entry)
				if err != nil {
					return out, err
				}
				if item == nil {
					p.EntriesAccess = "restricted"
					p.Entries = []TaskKnowledgeEntry{}
					break
				}
				p.Entries = append(p.Entries, *item)
				if expires != nil && expires.After(now) && (expiry == nil || expires.Before(*expiry)) {
					expiry = expires
				}
			}
			// A restricted group's candidate count and expiry never escape through metadata.
			if p.EntriesAccess == "available" && expiry != nil && (out.NextExpiryAt == nil || expiry.Before(*out.NextExpiryAt)) {
				out.NextExpiryAt = expiry
				if expiry.Before(out.ValidUntil) {
					out.ValidUntil = *expiry
				}
			}
			for _, a := range claim.Attempts {
				outcome := "open"
				if a.Refused {
					outcome = "refused"
				}
				for _, o := range a.Observations {
					if o.Kind == "terminated" {
						switch o.TerminationKind {
						case "unknown":
							outcome = "unknown"
						case "not_started":
							outcome = "not_started"
						case "managed_launch_ended":
							outcome = "ended"
						}
					}
				}
				if a.Refused && outcome != "unknown" {
					outcome = "refused"
				}
				p.Attempts = append(p.Attempts, TaskKnowledgeAttemptView{Sequence: a.Authorization.AttemptSequence, Authorized: true, ProcessStarted: a.Started, SessionObserved: a.BoundSessionID != "", Outcome: outcome})
			}
		}
		out.Preparations = append(out.Preparations, p)
	}
	return out, nil
}
