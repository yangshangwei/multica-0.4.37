package service

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"reflect"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type CollaborationRuntimeCommentParams struct {
	CommentID pgtype.UUID `json:"comment_id"`
	ParentID  pgtype.UUID `json:"parent_id"`
	Content   string      `json:"content"`
}

type CollaborationRuntimeCommentReceipt struct {
	CommentID         pgtype.UUID                  `json:"comment_id"`
	RunIDs            []pgtype.UUID                `json:"run_ids"`
	ContinuationRunID pgtype.UUID                  `json:"continuation_run_id"`
	Attachment        *CollaborationAttachmentView `json:"attachment,omitempty"`
}

type collaborationRuntimeCommentInput struct {
	CollaborationRuntimeCommentParams
	Attachment *collaborationRuntimeOutputFingerprint `json:"attachment,omitempty"`
}

type collaborationRuntimeCommentEvent struct {
	Input   collaborationRuntimeCommentInput   `json:"input"`
	Receipt CollaborationRuntimeCommentReceipt `json:"receipt"`
}

type CollaborationRuntimeMember struct {
	AgentID pgtype.UUID `json:"agent_id"`
	Name    string      `json:"name"`
	Role    string      `json:"role"`
}

type CollaborationRuntimeComment struct {
	ID         pgtype.UUID `json:"id"`
	AuthorType string      `json:"author_type"`
	AuthorID   pgtype.UUID `json:"author_id"`
	AuthorName string      `json:"author_name,omitempty"`
	Content    string      `json:"content"`
	ParentID   pgtype.UUID `json:"parent_id"`
	CreatedAt  time.Time   `json:"created_at"`
}

type CollaborationRuntimeContext struct {
	Identity        protocol.CollaborationRunIdentity `json:"identity"`
	IssueID         pgtype.UUID                       `json:"issue_id"`
	Title           string                            `json:"title"`
	Description     string                            `json:"description"`
	AgentID         pgtype.UUID                       `json:"agent_id"`
	SquadID         pgtype.UUID                       `json:"squad_id"`
	StepKind        string                            `json:"step_kind"`
	Roster          []CollaborationRuntimeMember      `json:"roster"`
	Inputs          []protocol.CollaborationRunInput  `json:"inputs"`
	Comments        []CollaborationRuntimeComment     `json:"comments"`
	DispatchComment string                            `json:"dispatch_comment"`
}

// This lookup never turns the runtime owner's identity into human authority.
// The complete current predicate is checked again inside every business call.
func (s *CollaborationService) ResolveRuntimeBusinessRun(ctx context.Context, token string) (db.CollaborationRun, error) {
	var out db.CollaborationRun
	if !strings.HasPrefix(token, CollaborationBusinessTokenPrefix) || len(token) != 68 {
		return out, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	id, err := s.Queries.GetCollaborationBusinessRunByHash(ctx, collaborationCapabilityHash(token))
	if errors.Is(err, pgx.ErrNoRows) {
		return out, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	if err != nil {
		return out, err
	}
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (db.CollaborationRun, error) {
		r, err := s.lockRuntimeBusiness(ctx, tx, id, token)
		if err != nil {
			return out, err
		}
		return r.run, nil
	})
}

func (s *CollaborationService) lockRuntimeBusiness(ctx context.Context, tx pgx.Tx, runID pgtype.UUID, token string) (*collaborationRuntimeState, error) {
	if !strings.HasPrefix(token, CollaborationBusinessTokenPrefix) || len(token) != 68 {
		return nil, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	if _, err := s.Queries.WithTx(tx).GetCollaborationBusinessCapabilityByHash(ctx, db.GetCollaborationBusinessCapabilityByHashParams{RunID: runID, TokenHash: collaborationCapabilityHash(token)}); err != nil {
		return nil, collaborationError(http.StatusForbidden, "business_capability_required")
	}
	return nil, collaborationError(http.StatusGone, collaborationAIRemoved)
}

func (r *collaborationRuntimeState) requireReservation(ctx context.Context) error {
	reservation, err := r.q.GetCollaborationRuntimeReservation(ctx, r.run.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		return collaborationError(http.StatusConflict, "runtime_reservation_required")
	}
	if err != nil {
		return err
	}
	if reservation.ReleasedAt.Valid || reservation.RuntimeID != r.run.RuntimeID || reservation.AgentID != r.run.AgentID || reservation.BindingID != r.run.BindingID ||
		reservation.InstallationID != r.run.InstallationID || reservation.ExecutionWorkspaceID != r.run.ExecutionWorkspaceID {
		return invalidCollaborationLedger("runtime reservation identity mismatch")
	}
	return nil
}

func (s *CollaborationService) RuntimeContext(ctx context.Context, runID pgtype.UUID, token string) (CollaborationRuntimeContext, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (CollaborationRuntimeContext, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return CollaborationRuntimeContext{}, err
	})
}

func (s *CollaborationService) CreateRuntimeComment(ctx context.Context, runID pgtype.UUID, token string, p CollaborationRuntimeCommentParams) (CollaborationRuntimeCommentReceipt, error) {
	var empty CollaborationRuntimeCommentReceipt
	if !p.CommentID.Valid {
		return empty, collaborationError(http.StatusBadRequest, "invalid_comment_request")
	}
	if err := validateCollaborationCommentInput(CollaborationCommentInput{Content: p.Content, ParentID: p.ParentID}); err != nil {
		return empty, err
	}
	p.Content = util.SanitizeTextForPostgres(p.Content)
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (CollaborationRuntimeCommentReceipt, error) {
		r, err := s.retainedRuntimeReceipt(ctx, s.Queries.WithTx(tx), runID, token)
		if err != nil {
			return empty, err
		}
		input := collaborationRuntimeCommentInput{CollaborationRuntimeCommentParams: p}
		if prior, found, err := r.runtimeCommentReceipt(ctx, input); found || err != nil {
			return prior, err
		}
		return empty, collaborationError(http.StatusGone, collaborationAIRemoved)
	})
}

// The original comment UUID owns both JSON and multipart writes. An output
// fingerprint is present only for multipart, so it cannot alias a no-file event.
func (r *collaborationRuntimeState) runtimeCommentReceipt(ctx context.Context, input collaborationRuntimeCommentInput) (CollaborationRuntimeCommentReceipt, bool, error) {
	var empty CollaborationRuntimeCommentReceipt
	prior, err := r.q.GetCollaborationRuntimeEvent(ctx, db.GetCollaborationRuntimeEventParams{RunID: r.run.ID, ProducerEventID: "comment:" + util.UUIDToString(input.CommentID)})
	if errors.Is(err, pgx.ErrNoRows) {
		return empty, false, nil
	}
	if err != nil {
		return empty, false, err
	}
	var saved collaborationRuntimeCommentEvent
	if prior.Kind != "comment" || json.Unmarshal(prior.Payload, &saved) != nil || !reflect.DeepEqual(saved.Input, input) {
		return empty, false, collaborationError(http.StatusConflict, "comment_conflict")
	}
	if saved.Receipt.CommentID != input.CommentID || (input.Attachment == nil) != (saved.Receipt.Attachment == nil) {
		return empty, false, invalidCollaborationLedger("invalid runtime comment receipt")
	}
	if input.Attachment != nil {
		row, err := r.q.GetCollaborationAttachment(ctx, saved.Receipt.Attachment.ID)
		if err != nil {
			return empty, false, err
		}
		if err = validateCollaborationRuntimeOutput(row, r, *input.Attachment); err != nil {
			return empty, false, err
		}
		current := CollaborationAttachmentMetadata(row)
		expected := *saved.Receipt.Attachment
		if !current.CreatedAt.Equal(expected.CreatedAt) || expected.DeliveredAt == nil || !current.DeliveredAt.Equal(*expected.DeliveredAt) {
			return empty, false, invalidCollaborationLedger("runtime output receipt changed")
		}
		// PostgreSQL and JSON can represent the same instant with different
		// time.Location values; compare those instants before the other fields.
		expected.CreatedAt, expected.DeliveredAt = current.CreatedAt, current.DeliveredAt
		if !reflect.DeepEqual(current, expected) {
			return empty, false, invalidCollaborationLedger("runtime output receipt changed")
		}
		saved.Receipt.Attachment = &current
	}
	return saved.Receipt, true, nil
}

// CollaborationSquadActivityReasonMaxBytes bounds a squad activity reason's
// decoded text.
const CollaborationSquadActivityReasonMaxBytes = 64 << 10

// Shared squad activity is permanently retired, including for old credentials.
func (s *CollaborationService) RuntimeSquadActivity(ctx context.Context, runID pgtype.UUID, token, eventID, outcome, reason string) error {

	if len(eventID) == 0 || len(eventID) > 128 || len(reason) > CollaborationSquadActivityReasonMaxBytes || (outcome != "action" && outcome != "no_action" && outcome != "failed") {
		return collaborationError(http.StatusBadRequest, "invalid_squad_activity")
	}

	_, err := collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (bool, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return false, err
	})
	return err
}
