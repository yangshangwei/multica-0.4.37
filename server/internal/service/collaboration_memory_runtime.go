package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/redact"
)

func currentCollaborationMemory(ctx context.Context, q *db.Queries, issueID pgtype.UUID) (*db.CollaborationMemoryVersion, error) {
	row, err := q.GetCollaborationMemoryCurrent(ctx, issueID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// Retired machine reads preserve the old credential boundary without exposing
// current human context or freezing a new execution baseline.
func (s *CollaborationService) RuntimeMemoryBase(ctx context.Context, runID pgtype.UUID, token string) (protocol.CollaborationRunMemory, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationRunMemory, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationRunMemory{}, err
	})
}

func (s *CollaborationService) RuntimeMemory(ctx context.Context, runID pgtype.UUID, token string) (protocol.CollaborationRunMemory, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationRunMemory, error) {
		_, err := s.lockRuntimeBusiness(ctx, tx, runID, token)
		return protocol.CollaborationRunMemory{}, err
	})
}

type CollaborationRuntimeMemoryParams struct {
	RequestID   pgtype.UUID
	BaseVersion int64
	Content     string
}

// Keep the replay identity after a historical version's text is purged. The
// decimal base and NUL separator unambiguously frame the redacted UTF-8 text.
func collaborationRuntimeMemoryHash(baseVersion int64, content string) string {
	digest := sha256.Sum256([]byte(strconv.FormatInt(baseVersion, 10) + "\x00" + content))
	return hex.EncodeToString(digest[:])
}

// UpdateRuntimeMemory confirms only an immutable original write receipt.
// Its redacted fingerprint survives purged text; no new version is written.
func (s *CollaborationService) UpdateRuntimeMemory(ctx context.Context, runID pgtype.UUID, token string, p CollaborationRuntimeMemoryParams) (protocol.CollaborationRunMemoryReceipt, int, error) {
	if !p.RequestID.Valid || p.BaseVersion < 0 {
		return protocol.CollaborationRunMemoryReceipt{}, 0, collaborationError(http.StatusBadRequest, "invalid_memory_request")
	}
	content := redact.Text(p.Content)
	requestHash := collaborationRuntimeMemoryHash(p.BaseVersion, content)
	requestID := util.UUIDToString(p.RequestID)
	type result struct {
		receipt protocol.CollaborationRunMemoryReceipt
		status  int
	}
	out, err := collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (result, error) {
		r, err := s.retainedRuntimeReceipt(ctx, s.Queries.WithTx(tx), runID, token)
		if err != nil {
			return result{}, err
		}
		maxBytes := s.MemoryLimit()
		receipt := protocol.CollaborationRunMemoryReceipt{IssueID: util.UUIDToString(r.access.Issue.ID), RunID: util.UUIDToString(runID), RequestID: requestID, MaxBytes: maxBytes}
		// Replay precedes the version check: the original write already moved
		// the current version, so a lost response must not look stale.
		prior, err := r.q.GetCollaborationMemoryRunWrite(ctx, db.GetCollaborationMemoryRunWriteParams{RunID: runID, RequestID: requestID})
		if err == nil {
			current, err := r.q.GetCollaborationMemoryMaxVersion(ctx, r.access.Issue.ID)
			if err != nil {
				return result{}, err
			}
			receipt.CurrentVersion = strconv.FormatInt(current, 10)
			// The fingerprint survives a purge; equal lengths do not prove that
			// the original base and redacted content were resubmitted.
			same := prior.IssueID == r.access.Issue.ID && prior.Version == p.BaseVersion+1 &&
				prior.RequestHash.Valid && prior.RequestHash.String == requestHash
			if !same {
				receipt.Code, receipt.Error = "memory_write_conflict", "memory_write_conflict"
				return result{receipt, http.StatusConflict}, nil
			}
			version, bytes := strconv.FormatInt(prior.Version, 10), int(prior.Bytes)
			receipt.Code, receipt.Version, receipt.Bytes = "memory_updated", &version, &bytes
			return result{receipt, http.StatusOK}, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return result{}, err
		}
		return result{}, collaborationError(http.StatusGone, collaborationAIRemoved)
	})
	return out.receipt, out.status, err
}

// CollaborationRunMemoryView marks one recorded run's shared-context use. It is
// absent for runs created before shared context existed.
type CollaborationRunMemoryView struct {
	Support        string  `json:"support"`
	BaseVersion    *string `json:"base_version"`
	WrittenVersion *string `json:"written_version"`
}

func collaborationRunMemoryMarker(ctx context.Context, q *db.Queries, run db.CollaborationRun) (*CollaborationRunMemoryView, error) {
	if !run.MemoryMode.Valid {
		return nil, nil
	}
	if run.MemoryMode.String != "supported" && run.MemoryMode.String != "unsupported" {
		return nil, invalidCollaborationLedger("run shared-context mode invalid")
	}
	out := &CollaborationRunMemoryView{Support: run.MemoryMode.String}
	if run.MemoryMode.String == "unsupported" {
		// The write route refuses unsupported runs, so there is nothing to look up.
		return out, nil
	}
	if run.MemoryBaseVersion.Valid {
		base := strconv.FormatInt(run.MemoryBaseVersion.Int64, 10)
		out.BaseVersion = &base
	}
	written, err := q.GetCollaborationMemoryRunWrittenVersion(ctx, run.ID)
	if err != nil {
		return nil, err
	}
	if written > 0 {
		value := strconv.FormatInt(written, 10)
		out.WrittenVersion = &value
	}
	return out, nil
}
