package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/iteration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// These projections deliberately exclude the private association from ordinary
// issue payloads, Agent prompts and collaboration event streams.
type PersonalWorkIssue struct {
	ID            string `json:"id"`
	WorkspaceID   string `json:"workspace_id"`
	WorkspaceSlug string `json:"workspace_slug"`
	Identifier    string `json:"identifier"`
	Title         string `json:"title"`
}
type CollaborationWorkIssueView struct {
	Version   int                `json:"personal_work_issue_version"`
	State     string             `json:"state"`
	RequestID string             `json:"request_id,omitempty"`
	WorkIssue *PersonalWorkIssue `json:"work_issue,omitempty"`
}
type WorkIssueCollaborationView struct {
	Version              int    `json:"personal_work_issue_version"`
	CollaborationIssueID string `json:"collaboration_issue_id"`
	Identifier           string `json:"identifier"`
}
type CollaborationWorkIssueParams struct {
	CollaborationWorkflowRequest
	TargetWorkspaceID pgtype.UUID
	AgentID           pgtype.UUID
	Title             string
	Description       string
	Status            string
	Priority          string
	AllowDuplicate    bool
}

func personalWorkActor(ctx context.Context) (pgtype.UUID, error) {
	p, ok := collaboration.PrincipalFromContext(ctx)
	if !ok || !p.Human() {
		return pgtype.UUID{}, collaborationError(http.StatusNotFound, "not_found")
	}
	return util.ParseUUID(p.UserID)
}
func (s *CollaborationService) personalWorkAccess(ctx context.Context, q *db.Queries, id, actor pgtype.UUID) (CollaborationIssueAccess, error) {
	a, err := s.ResolveIssueAccess(ctx, q, id)
	if err != nil {
		return a, err
	}
	if !a.Participant || a.Issue.AssigneeID != actor || !a.Issue.AssigneeType.Valid || a.Issue.AssigneeType.String != "member" || a.InformationRequestID.Valid || (a.StatusCategory != "backlog" && a.StatusCategory != "todo" && a.StatusCategory != "in_progress") {
		return a, collaborationError(http.StatusNotFound, "not_found")
	}
	summary, err := collaborationDeliverySummary(ctx, q, a)
	if err != nil {
		return a, err
	}
	if summary.Current != nil {
		return a, collaborationError(http.StatusNotFound, "not_found")
	}
	return a, nil
}
func (s *CollaborationService) projectPersonalWork(ctx context.Context, q *db.Queries, row db.CollaborationWorkIssue) (CollaborationWorkIssueView, error) {
	out := CollaborationWorkIssueView{Version: 1, State: "unavailable", RequestID: row.RequestID}
	if _, err := q.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{WorkspaceID: row.TargetWorkspaceID, UserID: row.ActorUserID}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return out, nil
		}
		return out, err
	}
	issue, err := q.GetIssueInWorkspace(ctx, db.GetIssueInWorkspaceParams{ID: row.WorkIssueID, WorkspaceID: row.TargetWorkspaceID})
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	ws, err := q.GetWorkspace(ctx, row.TargetWorkspaceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	out.State = "available"
	out.WorkIssue = &PersonalWorkIssue{ID: util.UUIDToString(issue.ID), WorkspaceID: util.UUIDToString(ws.ID), WorkspaceSlug: ws.Slug, Identifier: fmt.Sprintf("%s-%d", util.ResolveIssuePrefix(ws.IssuePrefix, ws.Name), issue.Number), Title: issue.Title}
	return out, nil
}

// Reads use one snapshot so a handoff cannot splice an old authority read into
// a newly visible private target. Every caller, including recovery, reauthorizes.
func (s *CollaborationService) ReadPersonalWorkIssue(ctx context.Context, id pgtype.UUID, requestID string) (CollaborationWorkIssueView, error) {
	out := CollaborationWorkIssueView{Version: 1, State: "create"}
	actor, err := personalWorkActor(ctx)
	if err != nil {
		return out, err
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); err != nil {
		return out, err
	}
	q := s.Queries.WithTx(tx)
	if _, err = s.personalWorkAccess(ctx, q, id, actor); err != nil {
		return out, err
	}
	row, err := q.GetCollaborationWorkIssue(ctx, db.GetCollaborationWorkIssueParams{CollaborationIssueID: id, ActorUserID: actor})
	if errors.Is(err, pgx.ErrNoRows) && requestID == "" {
		return out, nil
	}
	if errors.Is(err, pgx.ErrNoRows) || err == nil && requestID != "" && row.RequestID != requestID {
		return out, collaborationError(404, "not_found")
	}
	if err != nil {
		return out, err
	}
	return s.projectPersonalWork(ctx, q, row)
}
func (s *CollaborationService) ReadWorkIssueCollaboration(ctx context.Context, ws, id pgtype.UUID) (*WorkIssueCollaborationView, error) {
	out := &WorkIssueCollaborationView{Version: 1}
	actor, err := personalWorkActor(ctx)
	if err != nil {
		return out, err
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); err != nil {
		return out, err
	}
	q := s.Queries.WithTx(tx)
	// An absent personal association is an ordinary successful read, but only
	// after confirming current access to the ordinary issue in this snapshot.
	if _, err = q.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{WorkspaceID: ws, UserID: actor}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, collaborationError(404, "not_found")
		}
		return nil, err
	}
	if _, err = q.GetIssueInWorkspace(ctx, db.GetIssueInWorkspaceParams{ID: id, WorkspaceID: ws}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, collaborationError(404, "not_found")
		}
		return nil, err
	}
	row, err := q.GetWorkIssueCollaboration(ctx, db.GetWorkIssueCollaborationParams{TargetWorkspaceID: ws, WorkIssueID: id, ActorUserID: actor})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return out, err
	}
	a, err := s.personalWorkAccess(ctx, q, row.CollaborationIssueID, actor)
	if err != nil {
		return out, err
	}
	target, err := s.projectPersonalWork(ctx, q, row)
	if err != nil {
		return out, err
	}
	if target.State != "available" {
		return out, collaborationError(404, "not_found")
	}
	source, err := q.GetWorkspace(ctx, a.Issue.WorkspaceID)
	if err != nil {
		return out, err
	}
	out.CollaborationIssueID = util.UUIDToString(a.Issue.ID)
	out.Identifier = fmt.Sprintf("%s-%d", util.ResolveIssuePrefix(source.IssuePrefix, source.Name), a.Issue.Number)
	return out, nil
}

// CreatePersonalWorkIssue borrows ordinary creation steps rather than nesting
// transactions. The actor lock serializes competing tabs and handoffs; sorted
// workspace locks avoid opposing cross-workspace creation deadlocks.
func (s *CollaborationService) CreatePersonalWorkIssue(ctx context.Context, p CollaborationWorkIssueParams, opts IssueCreateOpts) (CollaborationWorkIssueView, bool, error) {
	var out CollaborationWorkIssueView
	actor, err := personalWorkActor(ctx)
	if err != nil {
		return out, false, err
	}
	p.Title = strings.TrimSpace(p.Title)
	if p.Title == "" || len(p.Title) > 1024 || len(p.Description) > 1048576 || p.RequestID == "" || len(p.RequestID) > 128 || !p.TargetWorkspaceID.Valid || !p.AgentID.Valid {
		return out, false, collaborationError(400, "invalid_request")
	}
	if p.Status == "" {
		p.Status = "todo"
	}
	if p.Priority == "" {
		p.Priority = "none"
	}
	raw, err := json.Marshal(p)
	if err != nil {
		return out, false, err
	}
	sum := sha256.Sum256(raw)
	digest := hex.EncodeToString(sum[:])
	policy := ResolveIssueCountPolicy(ctx, s.Issues.Entitlements, p.TargetWorkspaceID)
	var created bool
	var result IssueCreateResult
	err = RetryProjectAssociationTransaction(ctx, func() error {
		created = false
		tx, e := s.TxStarter.Begin(ctx)
		if e != nil {
			return e
		}
		defer tx.Rollback(ctx)
		q := s.Queries.WithTx(tx)
		hint, e := s.ResolveIssueAccess(ctx, q, p.IssueID)
		if e != nil {
			return e
		}
		users, e := q.LockCollaborationUsers(ctx, []pgtype.UUID{actor})
		if e != nil {
			return e
		}
		if len(users) != 1 {
			return collaborationError(404, "not_found")
		}
		if e = authorizeWorkflowAccount(ctx, q, actor, users[0]); e != nil {
			return e
		}
		workspaces := []pgtype.UUID{hint.Issue.WorkspaceID, p.TargetWorkspaceID}
		sort.Slice(workspaces, func(i, j int) bool { return util.UUIDToString(workspaces[i]) < util.UUIDToString(workspaces[j]) })
		targetExists := true
		for i, ws := range workspaces {
			if i > 0 && ws == workspaces[i-1] {
				continue
			}
			if _, e = q.LockWorkspaceForChatSessionCreate(ctx, ws); e != nil {
				if errors.Is(e, pgx.ErrNoRows) && ws == p.TargetWorkspaceID {
					targetExists = false
					continue
				}
				return e
			}
		}
		if e = q.LockSubscriberWrites(ctx, db.LockSubscriberWritesParams{WorkspaceID: p.TargetWorkspaceID, UserID: actor}); e != nil {
			return e
		}
		_, memberErr := q.LockActiveMember(ctx, db.LockActiveMemberParams{WorkspaceID: p.TargetWorkspaceID, UserID: actor})
		if memberErr != nil && !errors.Is(memberErr, pgx.ErrNoRows) {
			return memberErr
		}
		targetMember := targetExists && memberErr == nil
		// Catalog and iteration fences precede all issue locks, as in ordinary create.
		for i, ws := range workspaces {
			if i > 0 && ws == workspaces[i-1] {
				continue
			}
			if e = q.LockIssueStatusCatalogShared(ctx, ws); e != nil {
				return e
			}
			if e = iteration.LockWorkspace(ctx, tx, ws); e != nil {
				return e
			}
		}
		if _, e = q.LockCollaborationIssue(ctx, p.IssueID); e != nil {
			return e
		}
		if _, e = q.LockIssueCollaboration(ctx, p.IssueID); e != nil {
			return e
		}
		a, e := s.personalWorkAccess(ctx, q, p.IssueID, actor)
		if e != nil {
			return e
		}
		row, e := q.GetCollaborationWorkIssue(ctx, db.GetCollaborationWorkIssueParams{CollaborationIssueID: p.IssueID, ActorUserID: actor})
		if e == nil {
			if row.RequestID != p.RequestID {
				return collaborationError(409, "work_issue_exists")
			}
			if row.PayloadHash != digest {
				return collaborationError(409, "idempotency_conflict")
			}
			out, e = s.projectPersonalWork(ctx, q, row)
			return e
		}
		if !errors.Is(e, pgx.ErrNoRows) {
			return e
		}
		if a.Revision != p.ExpectedCollaborationRevision {
			return collaborationError(409, "stale_revision")
		}
		if a.LifecycleEpoch != p.ExpectedLifecycleEpoch || !a.ParticipantEpoch.Valid || a.ParticipantEpoch.Int64 != p.ExpectedParticipantEpoch || !a.AccountEpoch.Valid || a.AccountEpoch.Int64 != p.ExpectedAccountEpoch {
			return collaborationError(409, "stale_authority")
		}
		if !targetMember {
			return ErrIssueCreationForbidden
		}
		params := IssueCreateParams{WorkspaceID: p.TargetWorkspaceID, Title: p.Title, Description: pgtype.Text{String: p.Description, Valid: true}, Status: p.Status, Priority: p.Priority, CreatorType: "member", CreatorID: actor, AssigneeType: pgtype.Text{String: "agent", Valid: true}, AssigneeID: p.AgentID, AllowDuplicate: p.AllowDuplicate}
		if opts.PrepareInTx == nil {
			return collaborationError(403, "target_unavailable")
		}
		if e = opts.PrepareInTx(ctx, tx, &params); e != nil {
			return e
		}
		result, e = s.Issues.CreateInTx(ctx, tx, params, policy)
		if e != nil {
			return e
		}
		if opts.AfterCreateInTx != nil {
			if e = opts.AfterCreateInTx(ctx, tx, &result); e != nil {
				return e
			}
		}
		row, e = q.CreateCollaborationWorkIssue(ctx, db.CreateCollaborationWorkIssueParams{CollaborationIssueID: p.IssueID, SourceWorkspaceID: a.Issue.WorkspaceID, ActorUserID: actor, TargetWorkspaceID: p.TargetWorkspaceID, WorkIssueID: result.Issue.ID, RequestID: p.RequestID, PayloadHash: digest})
		if e != nil {
			return e
		}
		out, e = s.projectPersonalWork(ctx, q, row)
		if e != nil {
			return e
		}
		if e = tx.Commit(ctx); e != nil {
			return e
		}
		created = true
		return nil
	})
	if err != nil {
		return out, false, err
	}
	if created {
		s.Issues.publishIssueCreated(result.Issue, result.Attachments, result.Labels, "member", util.UUIDToString(actor), opts)
		s.Issues.captureCreatedAnalytics(result.Issue, "member", util.UUIDToString(actor), opts)
		s.Issues.maybeEnqueueOnAssign(ctx, result.Issue, "member", util.UUIDToString(actor), time.Time{})
	}
	return out, created, nil
}
