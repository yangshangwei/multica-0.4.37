package service

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/storage"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/internal/util/secretbox"
)

func (s *CollaborationService) CreateConversionPreparation(ctx context.Context, source, issue, request pgtype.UUID, input ConversionCreateInput) (ConversionReceipt, int, error) {
	r, status, err := s.createConversionPreparationOnce(ctx, source, issue, request, input)
	var conflict *pgconn.PgError
	if status == 0 && errors.As(err, &conflict) && conflict.Code == "23505" && conflict.ConstraintName == "collaboration_conversion_operation_identity" {
		// The repeatable-read snapshot can precede a competing request's commit
		// while this transaction waits for the actor lock. Its failed INSERT is
		// rolled back before one fresh snapshot recovers the exact original key.
		// Never retry an uncertain commit or an unrelated uniqueness failure.
		return s.createConversionPreparationOnce(ctx, source, issue, request, input)
	}
	return r, status, err
}

func (s *CollaborationService) createConversionPreparationOnce(ctx context.Context, source, issue, request pgtype.UUID, input ConversionCreateInput) (ConversionReceipt, int, error) {
	if _, e := conversionVersion(input.ExpectedIssueRevision); e != nil {
		return ConversionReceipt{}, 0, e
	}
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"); e != nil {
		return ConversionReceipt{}, 0, e
	}

	q := s.Queries.WithTx(tx)
	actor, e := lockConversionActor(ctx, q)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	id := conversionIdentity(actor, source, issue, request)
	r, status, replay, e := claimConversionOperation(ctx, tx, id, "preparation_create", pgtype.UUID{}, input)
	if e != nil {
		return r, 0, e
	}
	if replay {
		if r.Outcome == "preparation_created" {
			status = 200
		}
		return r, status, nil
	}
	row, e := s.conversionIssue(ctx, tx, source, issue, actor)
	if e != nil {
		return r, 0, e
	}
	token, e := readConversionToken(input.SnapshotToken, actor, source, issue)
	if e != nil {
		return rejectConversion(ctx, tx, r, "preparation_stale")
	}
	if token.Preparation.Valid || token.Section != "" {
		return rejectConversion(ctx, tx, r, "invalid_request")
	}
	blockers, e := s.conversionBlockers(ctx, tx, row)
	if e != nil {
		return r, 0, e
	}
	if len(blockers) > 0 {
		if blockers[0] == "collaboration_unavailable" {
			return r, 0, collaborationError(503, "collaboration_unavailable")
		}
		return rejectConversion(ctx, tx, r, blockers[0])
	}
	snap, e := s.conversionSnapshot(ctx, tx, row)
	if e != nil {
		return r, 0, e
	}
	digest, e := conversionDigest(snap)
	if e != nil {
		return r, 0, e
	}
	if snap.IssueRevision != input.ExpectedIssueRevision {
		return rejectConversion(ctx, tx, r, "revision_conflict")
	}
	if digest != token.Digest {
		return rejectConversion(ctx, tx, r, "preparation_stale")
	}
	prep := util.MustParseUUID(uuid.NewString())
	state := "preparing"
	var confirmed *string
	expires := time.Now().Add(24 * time.Hour)
	if len(snap.Files) == 0 {
		state = "ready"
		token.Preparation = prep
		token.Expires = expires.Unix()
		v, e := signConversionToken(token)
		if e != nil {
			return r, 0, e
		}
		confirmed = &v
	}
	b, e := json.Marshal(snap)
	if e != nil {
		return r, 0, e
	}
	_, e = tx.Exec(ctx, `INSERT INTO collaboration_conversion_preparation(id,actor_user_id,source_workspace_id,issue_id,state,source_token,confirmed_token,snapshot,digest,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, prep, actor, source, issue, state, input.SnapshotToken, confirmed, b, digest, expires)
	if e != nil {
		return r, 0, e
	}
	var draft pgtype.UUID
	for i, f := range snap.Files {
		if i%32 == 0 {
			draft = util.MustParseUUID(uuid.NewString())
		}
		key := make([]byte, secretbox.KeySize)
		if _, e = rand.Read(key); e != nil {
			return r, 0, e
		}
		target := util.MustParseUUID(uuid.NewString())
		_, e = tx.Exec(ctx, `INSERT INTO collaboration_conversion_file(preparation_id,source_attachment_id,ordinal,draft_id,target_attachment_id,upload_request_id,storage_key,encryption_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, prep, f.View.SourceAttachmentID, i, draft, target, util.MustParseUUID(uuid.NewString()), storage.CollaborationPrivatePrefix+util.UUIDToString(target), key)
		if e != nil {
			return r, 0, e
		}
	}
	r.Outcome = "preparation_created"
	r.Code = r.Outcome
	r.PreparationID = &prep
	r.PreparationRevision = "1"
	r.PreparationState = state
	if e = saveConversionReceipt(ctx, tx, r, 201); e != nil {
		return r, 0, e
	}
	return r, 201, tx.Commit(ctx)
}
func (s *CollaborationService) authorizedConversionPreparation(ctx context.Context, tx pgx.Tx, source, issue, prep pgtype.UUID, lock bool) (conversionPreparation, error) {
	actor, e := collaborationNotificationViewer(ctx, s.Queries.WithTx(tx))
	if e != nil {
		return conversionPreparation{}, e
	}
	if _, e = s.conversionIssue(ctx, tx, source, issue, actor); e != nil {
		return conversionPreparation{}, e
	}
	p, e := loadConversionPreparation(ctx, tx, prep, lock)
	if e != nil {
		return p, e
	}
	if p.Actor != actor || p.Source != source || p.Issue != issue {
		return p, collaborationError(404, "not_found")
	}
	return p, nil
}
func (s *CollaborationService) ConversionPreparation(ctx context.Context, source, issue, prep pgtype.UUID) (map[string]any, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); e != nil {
		return nil, e
	}

	p, e := s.authorizedConversionPreparation(ctx, tx, source, issue, prep, false)
	if e != nil {
		return nil, e
	}
	var ready, blocked, pending int
	var preparedBytes int64
	e = tx.QueryRow(ctx, `SELECT count(*) FILTER(WHERE f.state='prepared'),count(*) FILTER(WHERE f.state='blocked'),count(*) FILTER(WHERE f.state NOT IN ('prepared','blocked')),COALESCE(sum(a.size_bytes) FILTER(WHERE f.state='prepared'),0) FROM collaboration_conversion_file f LEFT JOIN collaboration_attachment a ON a.id=f.target_attachment_id WHERE f.preparation_id=$1`, prep).Scan(&ready, &blocked, &pending, &preparedBytes)
	if e != nil {
		return nil, e
	}
	if p.State != "consumed" && p.Expires.Before(time.Now()) {
		reason := "preparation_expired"
		p.State = "stale"
		p.Reason = &reason
		p.ConfirmedToken = nil
	}
	return map[string]any{"protocol_version": 1, "actor_user_id": p.Actor, "source_workspace_id": source, "issue_id": issue, "preparation_id": prep, "preparation_revision": strconv.FormatInt(p.Revision, 10), "state": p.State, "expected_issue_revision": p.Snapshot.IssueRevision, "source_snapshot_token": p.SourceToken, "expires_at": p.Expires, "material_totals": conversionTotals(p.Snapshot), "prepared_files": ready, "blocked_files": blocked, "pending_files": pending, "prepared_bytes": preparedBytes, "confirmed_snapshot_token": p.ConfirmedToken, "active_operation_request_id": p.Active, "reason_code": p.Reason}, nil
}
func (s *CollaborationService) ConversionPreparationFiles(ctx context.Context, source, issue, prep pgtype.UUID, cursor string) (map[string]any, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); e != nil {
		return nil, e
	}

	p, e := s.authorizedConversionPreparation(ctx, tx, source, issue, prep, false)
	if e != nil {
		return nil, e
	}
	offset := 0
	digest := strconv.FormatInt(p.Revision, 10)
	if cursor != "" {
		t, e := readConversionToken(cursor, p.Actor, source, issue)
		if e != nil {
			return nil, e
		}
		if t.Preparation != prep || t.Section != "prepared_files" {
			return nil, collaborationError(400, "invalid_request")
		}
		if t.Digest != digest {
			return nil, collaborationError(409, "revision_conflict")
		}
		offset = t.Offset
	}
	if offset < 0 || offset > len(p.Snapshot.Files) {
		return nil, collaborationError(400, "invalid_request")
	}
	end := min(offset+100, len(p.Snapshot.Files))
	items := []ConversionFile{}
	for _, f := range p.Snapshot.Files[offset:end] {
		var state string
		var failure *string
		e = tx.QueryRow(ctx, `SELECT state,failure_code FROM collaboration_conversion_file WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, f.View.SourceAttachmentID).Scan(&state, &failure)
		if e != nil {
			return nil, e
		}
		if state == "cleaning" || state == "cleaned" {
			state = "blocked"
			code := "source_unavailable"
			failure = &code
		}
		f.View.Prepared = &ConversionPreparedFile{State: state, FailureCode: failure}
		if state == "prepared" {
			path := fmt.Sprintf("/api/issues/%s/collaboration-conversion/preparations/%s/files/%s/content", util.UUIDToString(issue), util.UUIDToString(prep), util.UUIDToString(f.View.SourceAttachmentID))
			f.View.Prepared.ContentPath = &path
		}
		items = append(items, f.View)
	}
	var next any
	if end < len(p.Snapshot.Files) {
		next, e = signConversionToken(conversionToken{Actor: p.Actor, Source: source, Issue: issue, Preparation: prep, Digest: digest, Expires: p.Expires.Unix(), Section: "prepared_files", Offset: end})
		if e != nil {
			return nil, e
		}
	}
	return map[string]any{"protocol_version": 1, "actor_user_id": p.Actor, "source_workspace_id": source, "issue_id": issue, "preparation_id": prep, "preparation_revision": digest, "total": len(p.Snapshot.Files), "items": items, "next_cursor": next, "complete": next == nil}, nil
}
func (s *CollaborationService) CancelConversionPreparation(ctx context.Context, source, issue, request, prep pgtype.UUID, input ConversionAdvanceInput) (ConversionReceipt, int, error) {
	revision, e := conversionVersion(input.ExpectedPreparationRevision)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	defer tx.Rollback(ctx)
	actor, e := lockConversionActor(ctx, s.Queries.WithTx(tx))
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	r, status, replay, e := claimConversionOperation(ctx, tx, conversionIdentity(actor, source, issue, request), "preparation_cancel", prep, input)
	if e != nil {
		return r, 0, e
	}
	if replay {
		return r, status, nil
	}
	r.PreparationID = &prep
	p, e := s.authorizedConversionPreparation(ctx, tx, source, issue, prep, true)
	if e != nil {
		return r, 0, e
	}
	if p.Active.Valid {
		return rejectConversion(ctx, tx, r, "preparation_operation_pending")
	}
	if p.State == "consumed" {
		return rejectConversion(ctx, tx, r, "preparation_consumed")
	}
	if p.Revision != revision {
		return rejectConversion(ctx, tx, r, "revision_conflict")
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_preparation SET state='cancelled',revision=revision+1,reason_code='preparation_cancelled',confirmed_token=NULL WHERE id=$1`, prep)
	if e != nil {
		return r, 0, e
	}
	r.Outcome = "preparation_cancelled"
	r.Code = r.Outcome
	r.PreparationRevision = strconv.FormatInt(p.Revision+1, 10)
	r.PreparationState = "cancelled"
	if e = saveConversionReceipt(ctx, tx, r, 200); e != nil {
		return r, 0, e
	}
	return r, 200, tx.Commit(ctx)
}
