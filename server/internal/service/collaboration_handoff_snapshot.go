package service

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type collaborationStoredHandoff struct {
	Identity      protocol.CollaborationRunIdentity     `json:"identity"`
	MemoryVersion string                                `json:"memory_version"`
	Envelope      protocol.CollaborationHandoffEnvelope `json:"envelope"`
}

func (s *CollaborationService) RuntimeHandoffSnapshot(ctx context.Context, runID pgtype.UUID, token string, p protocol.CollaborationHandoffSnapshotRequest) (protocol.CollaborationHandoffEnvelope, error) {
	var empty protocol.CollaborationHandoffEnvelope
	if _, err := util.ParseUUID(p.RequestID); err != nil || p.MemoryVersion != "" && !protocol.HandoffDecimal(p.MemoryVersion, true) {
		return empty, collaborationError(http.StatusBadRequest, "invalid_handoff_snapshot")
	}

	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationHandoffEnvelope, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationHandoffEnvelope{}, err
	})
}
func loadStoredHandoff(ctx context.Context, q *db.Queries, runID pgtype.UUID, id string) (collaborationStoredHandoff, error) {
	var saved collaborationStoredHandoff
	e, err := q.GetCollaborationRuntimeEvent(ctx, db.GetCollaborationRuntimeEventParams{RunID: runID, ProducerEventID: "handoff:" + id})
	if err != nil {
		return saved, err
	}
	if e.Kind != "handoff_snapshot" || json.Unmarshal(e.Payload, &saved) != nil || saved.Envelope.SnapshotID != id {
		return saved, invalidCollaborationLedger("invalid saved handoff")
	}
	return saved, nil
}
func restoreStoredHandoff(ctx context.Context, q *db.Queries, a CollaborationIssueAccess, run db.CollaborationRun, saved collaborationStoredHandoff) (protocol.CollaborationHandoffEnvelope, error) {
	out := saved.Envelope
	out.Sources = append([]protocol.CollaborationHandoffSource{}, saved.Envelope.Sources...)
	if out.Memory.Availability == "available" {
		version, _ := strconv.ParseInt(out.Memory.Version, 10, 64)
		m, err := q.GetCollaborationMemoryVersion(ctx, db.GetCollaborationMemoryVersionParams{IssueID: a.Issue.ID, Version: version})
		if err != nil {
			return out, err
		}
		if m.PurgedAt.Valid || protocol.CollaborationHandoffHash(m.Content) != out.Memory.SHA256 {
			return out, collaborationError(http.StatusConflict, "handoff_source_unavailable")
		}
	}
	for i, source := range out.Sources {
		body, err := readHandoffSource(ctx, q, a, run, source)
		if err != nil {
			return out, err
		}
		limit := 4096
		if source.Kind == "delegation" {
			limit = 64 << 10
		}
		restored := handoffSource(source.Kind, source.ID, source.RunID, source.Version, body, limit)
		if restored.SHA256 != source.SHA256 {
			return out, collaborationError(http.StatusConflict, "stale_handoff_source")
		}
		out.Sources[i] = restored
	}
	return out, boundCollaborationHandoff(&out)
}
func readHandoffSource(ctx context.Context, q *db.Queries, a CollaborationIssueAccess, run db.CollaborationRun, s protocol.CollaborationHandoffSource) (string, error) {
	id, err := util.ParseUUID(s.ID)
	if err != nil {
		return "", collaborationError(http.StatusBadRequest, "invalid_handoff_source")
	}
	if s.Kind == "handoff" {
		if s.RunID != "" || s.Version != "" {
			return "", collaborationError(http.StatusBadRequest, "invalid_handoff_source")
		}
		h, err := q.GetCollaborationHandoffByID(ctx, db.GetCollaborationHandoffByIDParams{IssueID: a.Issue.ID, ID: id})
		return h.Note, err
	}
	e, err := q.GetCollaborationHandoffSourceEvent(ctx, db.GetCollaborationHandoffSourceEventParams{IssueID: a.Issue.ID, ID: id})
	if err != nil {
		return "", err
	}
	if handoffID(e.RunID) != s.RunID || handoffDecimal(e.Seq) != s.Version {
		return "", collaborationError(http.StatusConflict, "stale_handoff_source")
	}
	if s.Kind == "delegation" {
		d, err := q.GetCollaborationHandoffDelegation(ctx, db.GetCollaborationHandoffDelegationParams{GroupID: run.GroupID, RunID: run.ID})
		if err != nil {
			return "", err
		}
		body, source, err := immutableHandoffDelegation(ctx, q, a.Issue.ID, d)
		if err != nil {
			return "", err
		}
		if source.ID != e.ID {
			return "", collaborationError(http.StatusNotFound, "handoff_source_not_found")
		}
		return body, nil
	}
	body, kind, err := handoffResultText(e)
	if err != nil {
		return "", err
	}
	if kind != s.Kind {
		return "", collaborationError(http.StatusBadRequest, "invalid_handoff_source")
	}
	return body, nil
}
func (s *CollaborationService) BindRuntimeHandoff(ctx context.Context, runID pgtype.UUID, token string, p protocol.CollaborationHandoffBinding) (protocol.CollaborationHandoffBindingReceipt, error) {
	empty := protocol.CollaborationHandoffBindingReceipt{}
	if _, err := util.ParseUUID(p.SnapshotID); err != nil || !protocol.HandoffDigest(p.PromptSHA256) || !protocol.HandoffDecimal(p.AttemptSeq, false) {
		return empty, collaborationError(http.StatusBadRequest, "invalid_handoff_binding")
	}
	if _, err := util.ParseUUID(p.AttemptNonce); err != nil {
		return empty, collaborationError(http.StatusBadRequest, "invalid_handoff_binding")
	}

	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationHandoffBindingReceipt, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationHandoffBindingReceipt{}, err
	})
}

func (s *CollaborationService) RuntimeHandoffSource(ctx context.Context, runID pgtype.UUID, token string, source protocol.CollaborationHandoffSource, offset int) (protocol.CollaborationHandoffSourcePage, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationHandoffSourcePage, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationHandoffSourcePage{}, err
	})
}
