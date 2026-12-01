package service

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func (s *CollaborationService) RuntimePreparation(ctx context.Context, runID pgtype.UUID, token string) (protocol.CollaborationPreparation, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationPreparation, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationPreparation{}, err
	})
}

// The result is private storage data, never an HTTP projection. Authorization
// belongs to the exact mcb run and manifest, without a human viewer fallback.
func (s *CollaborationService) RuntimeAttachment(ctx context.Context, runID, attachmentID pgtype.UUID, version int64, token string) (db.CollaborationAttachment, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (db.CollaborationAttachment, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return db.CollaborationAttachment{}, err
	})
}

func (s *CollaborationService) RecordRuntimePreparation(ctx context.Context, runID pgtype.UUID, token string, p protocol.CollaborationPreparationObservation) (protocol.CollaborationPreparationObservationReceipt, error) {
	var empty protocol.CollaborationPreparationObservationReceipt
	if protocol.ValidateCollaborationPreparationObservation(p) != nil {
		return empty, collaborationError(http.StatusBadRequest, "invalid_preparation_observation")
	}

	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationPreparationObservationReceipt, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationPreparationObservationReceipt{}, err
	})
}
