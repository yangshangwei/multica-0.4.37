package service

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type collaborationMentionRef struct {
	Kind       collaboration.TargetKind
	ResourceID pgtype.UUID
}

type collaborationMentionSet struct {
	People  map[pgtype.UUID]bool
	All     bool
	Targets []collaborationMentionRef
}

func parseCollaborationMentions(content string) collaborationMentionSet {
	result := collaborationMentionSet{People: make(map[pgtype.UUID]bool), Targets: make([]collaborationMentionRef, 0)}
	seen := make(map[collaborationMentionRef]bool)
	for _, mention := range util.ParseMentions(util.SanitizeTextForPostgres(content)) {
		if mention.Type == "all" && mention.ID == "all" {
			result.All = true
			continue
		}
		id, err := util.ParseUUID(mention.ID)
		if err != nil {
			continue
		}
		switch mention.Type {
		case "member":
			result.People[id] = true
		case "agent", "squad":
			ref := collaborationMentionRef{Kind: collaboration.TargetKind(mention.Type), ResourceID: id}
			if !seen[ref] {
				seen[ref] = true
				result.Targets = append(result.Targets, ref)
			}
		}
	}
	return result
}

type CollaborationMentionCatalogue struct {
	ExecutionViewVersion int                           `json:"execution_view_version,omitempty"`
	ProtocolVersion      int                           `json:"protocol_version"`
	IssueID              pgtype.UUID                   `json:"issue_id"`
	Participants         []CollaborationContentAccount `json:"participants"`
	Targets              []CollaborationMentionTarget  `json:"targets"`
	CanSubmitCommands    bool                          `json:"can_submit_commands"`
}

type CollaborationCommentWriteContext struct {
	ParticipantEpoch int64 `json:"participant_epoch,string"`
	AccountEpoch     int64 `json:"account_epoch,string"`
}

type CollaborationCommentPreview struct {
	ExecutionViewVersion int                                 `json:"execution_view_version,omitempty"`
	ProtocolVersion      int                                 `json:"protocol_version"`
	IssueID              pgtype.UUID                         `json:"issue_id"`
	LifecycleEpoch       int64                               `json:"lifecycle_epoch,string"`
	WriteContext         *CollaborationCommentWriteContext   `json:"write_context,omitempty"`
	Targets              []CollaborationCommentTargetPreview `json:"targets"`
	Recipients           []CollaborationCommentRecipient     `json:"recipients"`
}

func (s *CollaborationService) MentionTargets(ctx context.Context, issueID pgtype.UUID) (CollaborationMentionCatalogue, error) {
	out := CollaborationMentionCatalogue{ProtocolVersion: CollaborationContentProtocolVersion, IssueID: issueID, Targets: []CollaborationMentionTarget{}}
	if CollaborationExecutionViewVersion(ctx) == 6 {
		out.ExecutionViewVersion = 6
	}
	err := s.readCollaborationContent(ctx, issueID, func(q *db.Queries, access CollaborationIssueAccess) error {
		var err error
		out.Participants, err = collaborationMentionParticipants(ctx, q, access)
		return err
	})
	return out, err
}

// CollaborationCommentMaxBytes bounds a comment's decoded content.
const CollaborationCommentMaxBytes = 64 << 10

func validateCollaborationCommentInput(p CollaborationCommentInput) error {
	if p.InformationRequestID != nil && !informationUUID(p.InformationRequestID) {
		return collaborationError(http.StatusBadRequest, "invalid_information_request")
	}
	if (strings.TrimSpace(util.SanitizeTextForPostgres(p.Content)) == "" && len(p.AttachmentIDs) == 0) || len(p.Content) > CollaborationCommentMaxBytes || len(p.SuppressedTargetIDs) > 256 {
		return collaborationError(http.StatusBadRequest, "invalid_comment_request")
	}
	if err := validateCollaborationAttachmentIDs(p.AttachmentIDs); err != nil {
		return err
	}
	for _, id := range p.SuppressedTargetIDs {
		if !id.Valid {
			return collaborationError(http.StatusBadRequest, "invalid_comment_request")
		}
	}
	if len(parseCollaborationMentions(p.Content).Targets) > 256 {
		return collaborationError(http.StatusBadRequest, "too_many_comment_targets")
	}
	return nil
}

func validateCollaborationCommentParent(ctx context.Context, q *db.Queries, access CollaborationIssueAccess, parent pgtype.UUID) error {
	if !parent.Valid {
		return nil
	}
	_, err := q.GetCollaborationComment(ctx, db.GetCollaborationCommentParams{IssueID: access.Issue.ID, WorkspaceID: access.Issue.WorkspaceID, CommentID: parent})
	if errors.Is(err, pgx.ErrNoRows) {
		return collaborationError(http.StatusNotFound, "parent_comment_not_found")
	}
	return err
}

func (s *CollaborationService) PreviewComment(ctx context.Context, issueID pgtype.UUID, p CollaborationCommentInput) (CollaborationCommentPreview, error) {
	var out CollaborationCommentPreview
	if err := validateCollaborationExecutionRead(ctx); err != nil {
		return out, err
	}
	if err := validateCollaborationCommentInput(p); err != nil {
		return out, err
	}
	err := s.readCollaborationContent(ctx, issueID, func(q *db.Queries, access CollaborationIssueAccess) error {
		if _, err := collaborationCommentInformationRequest(ctx, q, access, p.ParentID, p.InformationRequestID); err != nil {
			return err
		}
		if len(p.SuppressedTargetIDs) != 0 {
			return collaborationError(http.StatusGone, collaborationAIRemoved)
		}
		participants, err := collaborationMentionParticipants(ctx, q, access)
		if err != nil {
			return err
		}
		principal, _ := collaboration.PrincipalFromContext(ctx)
		actor, err := util.ParseUUID(principal.UserID)
		if err != nil {
			return err
		}
		out = CollaborationCommentPreview{ProtocolVersion: CollaborationContentProtocolVersion, IssueID: issueID, LifecycleEpoch: access.LifecycleEpoch,
			Targets: []CollaborationCommentTargetPreview{}, Recipients: collaborationCommentRecipients(participants, actor, parseCollaborationMentions(p.Content))}
		if CollaborationExecutionViewVersion(ctx) == 6 {
			out.ExecutionViewVersion = 6
		}
		if access.ParticipantEpoch.Valid && access.AccountEpoch.Valid {
			out.WriteContext = &CollaborationCommentWriteContext{ParticipantEpoch: access.ParticipantEpoch.Int64, AccountEpoch: access.AccountEpoch.Int64}
		}
		return nil
	})
	return out, err
}
