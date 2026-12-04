package service

import (
	"context"
	"net/http"
	"slices"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// CreateComment is the sole human comment/input transaction. A domain refusal
// belongs to its target; a database failure rolls back the entire operation.
func (s *CollaborationService) CreateComment(ctx context.Context, p CollaborationCreateCommentParams) (CollaborationCommentReceipt, error) {
	if err := validateCollaborationCommentInput(p.CollaborationCommentInput); err != nil {
		return CollaborationCommentReceipt{}, err
	}
	if p.ExpectedLifecycleEpoch < 1 || p.ExpectedParticipantEpoch < 0 || p.ExpectedAccountEpoch < 0 || len(p.TargetVersions) > 256 || p.ExecutionViewVersion != 0 && p.ExecutionViewVersion != 6 {
		return CollaborationCommentReceipt{}, collaborationError(http.StatusBadRequest, "invalid_comment_request")
	}
	return s.mutateCollaborationContent(ctx, p.IssueID, p.RequestID, "create_comment", p, func(t *collaborationContentTx) (CollaborationCommentReceipt, error) {
		if p.TestSubject != nil || len(p.TargetVersions) != 0 || len(p.SuppressedTargetIDs) != 0 {
			return t.result(collaborationAIRemoved, http.StatusGone), nil
		}
		informationRequestID, err := collaborationCommentInformationRequest(ctx, t.q, t.access, p.ParentID, p.InformationRequestID)
		if err != nil {
			return CollaborationCommentReceipt{}, err
		}
		if _, err := bindCollaborationAttachments(ctx, t.q, p.IssueID, t.access.Issue.WorkspaceID, t.actor, p.DraftID, p.AttachmentIDs, false); err != nil {
			return CollaborationCommentReceipt{}, err
		}
		comment, err := t.q.CreateCollaborationComment(ctx, db.CreateCollaborationCommentParams{
			CommentID: util.MustParseUUID(uuid.NewString()), IssueID: p.IssueID, WorkspaceID: t.access.Issue.WorkspaceID,
			AuthorID: t.actor, ParentID: p.ParentID, InformationRequestID: informationRequestID, Content: util.SanitizeTextForPostgres(p.Content)})
		if err != nil {
			return CollaborationCommentReceipt{}, err
		}
		receipt := t.result("comment_created", http.StatusCreated)
		receipt.CommentID, receipt.CommentRevision, receipt.EventID = comment.ID, comment.Revision, util.MustParseUUID(uuid.NewString())
		if informationRequestID.Valid {
			receipt.InformationRequestID = &informationRequestID
		}
		receipt.AttachmentIDs = slices.Clone(p.AttachmentIDs)
		if err = recordCollaborationAttachmentReferences(ctx, t.q, "comment", comment.ID, comment.Revision, p.AttachmentIDs); err != nil {
			return CollaborationCommentReceipt{}, err
		}
		receipt.Targets = []CollaborationCommentTargetResult{}
		if err = t.recordCommentEvent(ctx, &receipt, nil, comment.Content, nil); err != nil {
			return CollaborationCommentReceipt{}, err
		}
		participants, err := collaborationMentionParticipants(ctx, t.q, t.access)
		if err != nil {
			return CollaborationCommentReceipt{}, err
		}
		recipients := collaborationCommentRecipients(participants, t.actor, parseCollaborationMentions(comment.Content))
		if err = writeCollaborationCommentNotifications(ctx, t.q, p.IssueID, comment.ID, receipt.EventSeq, "comment_created", "comment", recipients); err != nil {
			return CollaborationCommentReceipt{}, err
		}
		return receipt, nil
	})
}
