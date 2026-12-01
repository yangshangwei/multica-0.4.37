package service

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const collaborationKnowledgeClaimKey = "knowledge:claim:v1"
const collaborationKnowledgePrepareKey = "knowledge:prepare:v1"

type collaborationKnowledgePreparation struct {
	Request        protocol.CollaborationRunKnowledgePrepare `json:"request"`
	Manifest       KnowledgeManifest                         `json:"manifest"`
	ManifestSHA256 string                                    `json:"manifest_sha256"`
	Targets        []KnowledgeTargetRevision                 `json:"targets"`
}

func (v *collaborationKnowledgePreparation) UnmarshalJSON(raw []byte) error {
	type wire collaborationKnowledgePreparation
	var w wire
	if decodeCollaborationPreparationJSON(raw, &w) != nil || protocol.ValidateCollaborationRunKnowledgePrepare(w.Request) != nil || w.Manifest.ProtocolVersion != w.Request.ProtocolVersion || protocol.ValidateTaskKnowledgeManifest(w.Manifest) != nil || w.Targets == nil || len(w.Targets) > 2 {
		return knowledgeFailure(503, "knowledge_unavailable")
	}
	manifest, err := json.Marshal(w.Manifest)
	if err != nil || protocol.CollaborationKnowledgeHash(string(manifest)) != w.ManifestSHA256 {
		return knowledgeFailure(503, "knowledge_unavailable")
	}
	*v = collaborationKnowledgePreparation(w)
	return nil
}

func loadCollaborationKnowledge[T any](ctx context.Context, q *db.Queries, run pgtype.UUID, key, kind string) (T, error) {
	var out T
	e, err := q.GetCollaborationRuntimeEvent(ctx, db.GetCollaborationRuntimeEventParams{RunID: run, ProducerEventID: key})
	if err != nil {
		return out, err
	}
	if e.Kind != kind || decodeCollaborationPreparationJSON(e.Payload, &out) != nil {
		return out, knowledgeFailure(503, "knowledge_unavailable")
	}
	return out, nil
}

func (s *CollaborationService) PrepareRuntimeKnowledge(ctx context.Context, runID pgtype.UUID, tokenHash string, p protocol.CollaborationRunKnowledgePrepare) (protocol.CollaborationRunKnowledgeBundle, error) {
	var empty protocol.CollaborationRunKnowledgeBundle
	if protocol.ValidateCollaborationRunKnowledgePrepare(p) != nil || p.Identity.RunID != util.UUIDToString(runID) {
		return empty, knowledgeFailure(400, "invalid_knowledge_request")
	}
	if !s.KnowledgeContextEnabled {
		return empty, knowledgeFailure(409, "knowledge_invocation_unsupported")
	}
	run, err := s.Queries.GetCollaborationRuntimeRun(ctx, runID)
	if err != nil {
		return empty, collaborationError(404, "not_found")
	}
	if _, _, err = s.authorizeCollaborationDaemon(ctx, s.Queries, run.RuntimeID); err != nil {
		return empty, err
	}
	return empty, collaborationError(410, collaborationAIRemoved)
}

func (s *CollaborationService) AuthorizeRuntimeKnowledge(ctx context.Context, runID pgtype.UUID, tokenHash string, p protocol.CollaborationRunKnowledgeAuthorization) (protocol.CollaborationRunKnowledgeAuthorization, error) {
	var empty protocol.CollaborationRunKnowledgeAuthorization
	seq, valid := collaborationRuntimeVersion(p.AttemptSeq, false)
	if protocol.ValidateCollaborationRunKnowledgePrepare(p.CollaborationRunKnowledgePrepare) != nil || !valid || seq > protocol.CollaborationHostMaxLaunches || !protocol.HandoffDigest(p.PromptSHA256) || !protocol.HandoffDigest(p.ManifestSHA256) {
		return empty, knowledgeFailure(400, "invalid_knowledge_request")
	}
	if _, err := util.ParseUUID(p.AttemptNonce); err != nil {
		return empty, knowledgeFailure(400, "invalid_knowledge_request")
	}
	if !s.KnowledgeContextEnabled {
		return empty, knowledgeFailure(409, "knowledge_invocation_unsupported")
	}
	run, err := s.Queries.GetCollaborationRuntimeRun(ctx, runID)
	if err != nil {
		return empty, collaborationError(404, "not_found")
	}
	if _, _, err = s.authorizeCollaborationDaemon(ctx, s.Queries, run.RuntimeID); err != nil {
		return empty, err
	}
	return empty, collaborationError(410, collaborationAIRemoved)
}

func (s *CollaborationService) RuntimeKnowledgeStatus(ctx context.Context, runID pgtype.UUID, token string) (protocol.CollaborationRunKnowledgeStatus, error) {
	var out protocol.CollaborationRunKnowledgeStatus
	term, err := authorizeCollaborationTermination(ctx, s.Queries, runID, token)
	if err != nil {
		return out, err
	}
	identity, err := collaborationFrozenIdentity(term)
	if err != nil {
		return out, err
	}
	out = protocol.CollaborationRunKnowledgeStatus{ProtocolVersion: 1, Identity: identity}
	stored, err := loadCollaborationKnowledge[collaborationKnowledgePreparation](ctx, s.Queries, runID, collaborationKnowledgePrepareKey, "knowledge_preparation")
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	if stored.Request.Identity != identity {
		return out, knowledgeFailure(409, "knowledge_context_changed")
	}
	out.ProtocolVersion, out.Prepared, out.RequestID = stored.Request.ProtocolVersion, true, stored.Request.RequestID
	return out, nil
}
