package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// Attribution is resolved from the admitted run, never supplied by the caller.
type CollaborationRuntimeCommentAttachmentParams struct {
	CollaborationRuntimeCommentParams
	Name string
	Data []byte
}

type collaborationRuntimeOutputFingerprint struct {
	Name          string `json:"name"`
	ContentType   string `json:"content_type"`
	SizeBytes     int64  `json:"size_bytes"`
	ContentSHA256 string `json:"content_sha256"`
	AttemptSeq    string `json:"attempt_seq"`
}

// The Provider's original request stays flat and unchanged. Only the server
// appends the output IDs committed by this attempt at the first outcome write.
type collaborationStoredOutcome struct {
	protocol.CollaborationRunOutcome
	OutputAttachmentIDs []string `json:"output_attachment_ids,omitempty"`
}

func decodeCollaborationStoredOutcome(raw []byte) (collaborationStoredOutcome, error) {
	var out collaborationStoredOutcome
	if decodeCollaborationPreparationJSON(raw, &out) != nil {
		return out, invalidCollaborationLedger("invalid stored runtime outcome")
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil {
		return out, invalidCollaborationLedger("invalid stored runtime outcome")
	}
	if refs, present := fields["output_attachment_ids"]; present && strings.TrimSpace(string(refs)) == "null" || len(out.OutputAttachmentIDs) > collaborationMaxSelectedAttachments {
		return out, invalidCollaborationLedger("invalid stored output references")
	}
	seen := make(map[string]bool, len(out.OutputAttachmentIDs))
	for _, value := range out.OutputAttachmentIDs {
		id, err := uuid.Parse(value)
		if err != nil || id == uuid.Nil || id.String() != value || seen[value] {
			return out, invalidCollaborationLedger("invalid stored output references")
		}
		seen[value] = true
	}
	return out, nil
}

func validateCollaborationRuntimeOutput(row db.CollaborationAttachment, r *collaborationRuntimeState, p collaborationRuntimeOutputFingerprint) error {
	if row.UploaderUserID.Valid || row.DraftID.Valid || row.IntendedIssueID.Valid || row.UploadRequestID.Valid || row.UploaderAgentID != r.run.AgentID || row.RunID != r.run.ID || !row.AttemptSeq.Valid || row.AttemptSeq.Int64 != r.run.AuthorizedAttemptSeq || row.IssueID != r.access.Issue.ID || row.SourceWorkspaceID != r.access.Issue.WorkspaceID || !row.DeliveredAt.Valid || row.DiscardedAt.Valid ||
		row.Name != p.Name || row.ContentType != p.ContentType || row.SizeBytes != p.SizeBytes || row.ContentSha256.String != p.ContentSHA256 || strconv.FormatInt(row.AttemptSeq.Int64, 10) != p.AttemptSeq {
		return invalidCollaborationLedger("runtime output identity mismatch")
	}
	return validateCollaborationStoredAttachment(row)
}

func (r *collaborationRuntimeState) runtimeOutputAttempt(ctx context.Context) (int64, error) {
	attempt, err := r.q.GetCollaborationAttempt(ctx, db.GetCollaborationAttemptParams{RunID: r.run.ID, AttemptSeq: r.run.AuthorizedAttemptSeq})
	if err != nil {
		return 0, err
	}
	if attempt.AttemptSeq < 1 || attempt.AttemptSeq != r.run.AuthorizedAttemptSeq || attempt.ClaimGeneration != r.run.ClaimGeneration || !attempt.AuthorizedAt.Valid {
		return 0, invalidCollaborationLedger("runtime output attempt mismatch")
	}
	return attempt.AttemptSeq, nil
}

// External encryption/storage never holds runtime locks. Both the preflight
// and the final transaction require the current mcb, grant, input and attempt.
func (s *CollaborationService) CreateRuntimeCommentAttachment(ctx context.Context, runID pgtype.UUID, token string, p CollaborationRuntimeCommentAttachmentParams) (CollaborationRuntimeCommentReceipt, error) {
	var empty CollaborationRuntimeCommentReceipt
	if !runID.Valid || runID.Bytes == [16]byte{} || !p.CommentID.Valid || p.CommentID.Bytes == [16]byte{} || p.ParentID.Valid && p.ParentID.Bytes == [16]byte{} || strings.TrimSpace(p.Name) == "" || p.Name == "." || p.Name == ".." || len(p.Name) > 1024 || !utf8.ValidString(p.Name) || strings.ContainsAny(p.Name, "\x00/\\") {
		return empty, collaborationError(http.StatusBadRequest, "invalid_attachment_upload")
	}
	if len(p.Data) > CollaborationAttachmentMaxBytes {
		return empty, collaborationError(http.StatusRequestEntityTooLarge, "attachment_too_large")
	}
	if err := validateCollaborationCommentInput(CollaborationCommentInput{Content: p.Content, ParentID: p.ParentID}); err != nil {
		return empty, err
	}
	p.Content = util.SanitizeTextForPostgres(p.Content)
	sum := sha256.Sum256(p.Data)
	fingerprint := collaborationRuntimeOutputFingerprint{Name: p.Name, ContentType: http.DetectContentType(p.Data), SizeBytes: int64(len(p.Data)), ContentSHA256: hex.EncodeToString(sum[:])}
	type preflight struct {
		receipt CollaborationRuntimeCommentReceipt
		found   bool
	}
	prior, err := collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (preflight, error) {
		r, err := s.retainedRuntimeReceipt(ctx, s.Queries.WithTx(tx), runID, token)
		if err != nil {
			return preflight{}, err
		}
		attempt, err := r.runtimeOutputAttempt(ctx)
		if err != nil {
			return preflight{}, err
		}
		fingerprint.AttemptSeq = strconv.FormatInt(attempt, 10)
		input := collaborationRuntimeCommentInput{CollaborationRuntimeCommentParams: p.CollaborationRuntimeCommentParams, Attachment: &fingerprint}
		receipt, found, err := r.runtimeCommentReceipt(ctx, input)
		if found || err != nil {
			return preflight{receipt, found}, err
		}
		return preflight{}, collaborationError(http.StatusGone, collaborationAIRemoved)
	})
	return prior.receipt, err
}
