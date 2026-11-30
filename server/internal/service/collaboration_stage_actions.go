package service

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// CollaborationStageRoleSet names the real accounts of one configuration.
type CollaborationStageRoleSet struct {
	BusinessOwner   pgtype.UUID
	Implementer     pgtype.UUID
	ProductApprover pgtype.UUID
	CodeReviewer    pgtype.UUID
	QAApprover      pgtype.UUID
	ReleaseApprover pgtype.UUID
}

func (r CollaborationStageRoleSet) rules() collaboration.StageRoles {
	id := func(value pgtype.UUID) string {
		if !value.Valid || value.Bytes == [16]byte{} {
			return ""
		}
		return util.UUIDToString(value)
	}
	return collaboration.StageRoles{BusinessOwner: id(r.BusinessOwner), Implementer: id(r.Implementer), ProductApprover: id(r.ProductApprover),
		CodeReviewer: id(r.CodeReviewer), QAApprover: id(r.QAApprover), ReleaseApprover: id(r.ReleaseApprover)}
}

func (r CollaborationStageRoleSet) holders() []pgtype.UUID {
	seen := map[pgtype.UUID]bool{}
	var out []pgtype.UUID
	for _, id := range []pgtype.UUID{r.BusinessOwner, r.Implementer, r.ProductApprover, r.CodeReviewer, r.QAApprover, r.ReleaseApprover} {
		if !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}

type CollaborationStageRolesParams struct {
	CollaborationWorkflowRequest
	ExpectedPolicyRevision int64
	ExpectedRoleRevision   int64
	Roles                  CollaborationStageRoleSet
}

// CollaborationStageCandidateRef is the exact version a request acts on.
type CollaborationStageCandidateRef struct {
	CandidateID   pgtype.UUID
	Version       int64
	ContentDigest string
}

func (r CollaborationStageCandidateRef) valid() bool {
	return r.CandidateID.Valid && r.CandidateID.Bytes != [16]byte{} && r.Version > 0 && stageDigest(r.ContentDigest)
}

func (r CollaborationStageCandidateRef) matches(c db.CollaborationStageCandidate) bool {
	return r.CandidateID == c.CandidateID && r.Version == c.Version && r.ContentDigest == c.ContentDigest
}

// CollaborationStageProposalSource is what the human states about the origin.
// The server verifies it and records its own run/agent/comment facts.
type CollaborationStageProposalSource struct {
	Kind            string
	CommentID       pgtype.UUID
	CommentRevision int64
	RunID           pgtype.UUID
}

func (s CollaborationStageProposalSource) valid() bool {
	switch s.Kind {
	case "manual":
		return !s.CommentID.Valid && s.CommentRevision == 0 && !s.RunID.Valid
	case "comment":
		return s.CommentID.Valid && s.CommentRevision > 0 && !s.RunID.Valid
	case "run":
		return s.RunID.Valid && !s.CommentID.Valid && s.CommentRevision == 0
	default:
		return false
	}
}

type CollaborationStageProposalParams struct {
	CollaborationWorkflowRequest
	ExpectedPolicyRevision int64
	// ProposalID and ExpectedCandidate are set only for a revision.
	ProposalID        pgtype.UUID
	ExpectedCandidate *CollaborationStageCandidateRef
	Content           collaboration.StageProposalContent
	Source            CollaborationStageProposalSource
}

type CollaborationStageDecisionParams struct {
	CollaborationWorkflowRequest
	ExpectedPolicyRevision int64
	ExpectedRoleRevision   int64
	ProposalID             pgtype.UUID
	Candidate              CollaborationStageCandidateRef
	Decision               string
	Reason                 string
}

// CollaborationStageCodeRef names the pull request head a confirmation carries
// forward. It is a claim until the server finds that pull request linked to the
// child with exactly this head.
type CollaborationStageCodeRef struct {
	Provider      string
	PullRequestID pgtype.UUID
	HeadSHA       string
}

// stageHeadSHA accepts a full lowercase SHA-1 or SHA-256 commit id only.
func stageHeadSHA(value string) bool {
	return (len(value) == 40 || len(value) == 64) && stageHex(value)
}

func (r *CollaborationStageCodeRef) valid() bool {
	return r == nil || ((r.Provider == "github" || r.Provider == "vcs") && r.PullRequestID.Valid && r.PullRequestID.Bytes != [16]byte{} && stageHeadSHA(r.HeadSHA))
}

type stagePullRequestKey struct {
	issue    pgtype.UUID
	provider string
	id       pgtype.UUID
}

// stageLinkedPullRequests reads the server-observed heads of the pull requests
// really linked to these issues. Reference-only links are not code versions.
func stageLinkedPullRequests(ctx context.Context, q *db.Queries, workspace pgtype.UUID, issues []pgtype.UUID) (map[stagePullRequestKey]string, []db.ListCollaborationStageChildPullRequestsRow, error) {
	heads := map[stagePullRequestKey]string{}
	if len(issues) == 0 {
		return heads, nil, nil
	}
	rows, err := q.ListCollaborationStageChildPullRequests(ctx, db.ListCollaborationStageChildPullRequestsParams{IssueIds: issues, WorkspaceID: workspace})
	if err != nil {
		return nil, nil, err
	}
	for _, row := range rows {
		heads[stagePullRequestKey{row.IssueID, row.Provider, row.PullRequestID}] = row.HeadSha
	}
	return heads, rows, nil
}

type CollaborationStageScopeChild struct {
	IssueID       pgtype.UUID
	ContentDigest string
	// Code is nil for an explicit "no code version is carried forward".
	Code *CollaborationStageCodeRef
}

type CollaborationStageScopeParams struct {
	CollaborationWorkflowRequest
	ExpectedPolicyRevision int64
	ExpectedRoleRevision   int64
	ExpectedScopeRevision  int64
	Children               []CollaborationStageScopeChild
	Reason                 string
}

// The legacy stage mutation methods retain their object authorization boundary
// and permanently refuse new collaboration stage work.
func (s *CollaborationService) ConfigureStageRoles(ctx context.Context, p CollaborationStageRolesParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
func (s *CollaborationService) CreateStageProposal(ctx context.Context, p CollaborationStageProposalParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
func (s *CollaborationService) ReviseStageProposal(ctx context.Context, p CollaborationStageProposalParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
func (s *CollaborationService) DecideStageProposal(ctx context.Context, p CollaborationStageDecisionParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
func (s *CollaborationService) ConfirmStageScope(ctx context.Context, p CollaborationStageScopeParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
