package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net/url"
	"os"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/storage"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/internal/util/secretbox"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// A known object URL must round-trip through the configured store exactly.
// KeyFromURL alone is unsafe because its basename fallback accepts other hosts.
func conversionStorageKey(store storage.Storage, raw string) (string, error) {
	if store == nil {
		return "", collaborationError(503, "storage_unavailable")
	}
	u, e := url.Parse(raw)
	if e != nil || u.User != nil || u.RawQuery != "" || u.Fragment != "" || u.Opaque != "" {
		return "", collaborationError(409, "attachment_unavailable")
	}
	key := store.KeyFromURL(raw)
	if key == "" || strings.Contains(key, "\\") || strings.HasPrefix(key, "/") || path.Clean(key) != key || strings.Contains(key, "..") || strings.HasPrefix(key, storage.CollaborationPrivatePrefix) {
		return "", collaborationError(409, "attachment_unavailable")
	}
	expected, e := url.Parse(store.ObjectURL(key))
	if e != nil || u.String() != expected.String() {
		return "", collaborationError(409, "attachment_unavailable")
	}
	return key, nil
}

type conversionImportItem struct {
	Source, Draft, Target, Upload pgtype.UUID
	Key                           string
	EncryptionKey                 []byte
	SHA                           *string
	State                         string
}

func loadConversionImportItem(ctx context.Context, tx pgx.Tx, prep, source pgtype.UUID) (conversionImportItem, error) {
	var i conversionImportItem
	e := tx.QueryRow(ctx, `SELECT source_attachment_id,draft_id,target_attachment_id,upload_request_id,storage_key,encryption_key,sha256,state FROM collaboration_conversion_file WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, source).Scan(&i.Source, &i.Draft, &i.Target, &i.Upload, &i.Key, &i.EncryptionKey, &i.SHA, &i.State)
	return i, e
}
func (s *CollaborationService) AdvanceConversionPreparation(ctx context.Context, source, issue, request, prep pgtype.UUID, input ConversionAdvanceInput) (ConversionReceipt, int, error) {
	revision, e := conversionVersion(input.ExpectedPreparationRevision)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	defer tx.Rollback(ctx)
	q := s.Queries.WithTx(tx)
	actor, e := lockConversionActor(ctx, q)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	id := conversionIdentity(actor, source, issue, request)
	r, status, replay, e := claimConversionOperation(ctx, tx, id, "preparation_advance", prep, input)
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
	if p.Revision != revision {
		return rejectConversion(ctx, tx, r, "revision_conflict")
	}
	if p.State != "preparing" {
		return rejectConversion(ctx, tx, r, "preparation_not_ready")
	}
	if time.Now().After(p.Expires) {
		return rejectConversion(ctx, tx, r, "preparation_expired")
	}
	row, e := s.conversionIssue(ctx, tx, source, issue, actor)
	if e != nil {
		return r, 0, e
	}
	snap, e := s.conversionSnapshot(ctx, tx, row)
	if e != nil {
		return r, 0, e
	}
	digest, e := conversionDigest(snap)
	if e != nil {
		return r, 0, e
	}
	if digest != p.Digest {
		return rejectConversion(ctx, tx, r, "preparation_stale")
	}
	rows, e := tx.Query(ctx, `SELECT source_attachment_id FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='pending' ORDER BY ordinal LIMIT 32`, prep)
	if e != nil {
		return r, 0, e
	}
	batch := []pgtype.UUID{}
	var batchBytes int64
	for rows.Next() {
		var id pgtype.UUID
		if e = rows.Scan(&id); e != nil {
			break
		}
		var size int64
		for _, f := range p.Snapshot.Files {
			if f.View.SourceAttachmentID == id {
				size = f.View.SizeBytes
				break
			}
		}
		if len(batch) > 0 && batchBytes+size > 128<<20 {
			break
		}
		batchBytes += size
		batch = append(batch, id)
	}
	rows.Close()
	if e != nil {
		return r, 0, e
	}
	if e = rows.Err(); e != nil {
		return r, 0, e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_operation SET batch_ids=$5,lease_generation=1,lease_until=clock_timestamp()+interval '5 minutes' WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4`, actor, source, issue, request, batch)
	if e != nil {
		return r, 0, e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_preparation SET active_request_id=$2 WHERE id=$1`, prep, request)
	if e != nil {
		return r, 0, e
	}
	if e = tx.Commit(ctx); e != nil {
		return r, 0, e
	}
	return s.processConversionBatch(ctx, id, prep, 1, batch)
}
func (s *CollaborationService) processConversionBatch(ctx context.Context, id ConversionIdentity, prep pgtype.UUID, generation int64, batch []pgtype.UUID) (ConversionReceipt, int, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	r := ConversionReceipt{ConversionIdentity: id, OperationKind: "preparation_advance", PreparationID: &prep}
	for _, source := range batch {
		tx, e := s.TxStarter.Begin(ctx)
		if e != nil {
			return r, 0, e
		}
		p, e := loadConversionPreparation(ctx, tx, prep, false)
		if e != nil {
			tx.Rollback(ctx)
			return r, 0, e
		}
		item, e := loadConversionImportItem(ctx, tx, prep, source)
		tx.Rollback(ctx)
		if e != nil {
			return r, 0, e
		}
		if item.State == "prepared" {
			continue
		}
		var f conversionSourceFile
		for _, v := range p.Snapshot.Files {
			if v.View.SourceAttachmentID == source {
				f = v
				break
			}
		}
		authorityTx, e := s.conversionImportAuthority(ctx, id, prep, generation)
		if e != nil {
			var denied *CollaborationError
			if errors.As(e, &denied) {
				if denied.Code == "authorization_changed" || denied.Code == "not_found" {
					return s.finishConversionBatch(ctx, id, prep, generation, "authorization_changed")
				}
				if denied.Code == "preparation_stale" {
					return s.finishConversionBatch(ctx, id, prep, generation, "preparation_stale")
				}
			}
			return r, 0, e
		}
		item, e = reserveConversionObject(ctx, authorityTx, prep, source, generation, item)
		if e != nil {
			authorityTx.Rollback(ctx)
			return r, 0, e
		}
		if e = authorityTx.Commit(ctx); e != nil {
			return r, 0, e
		}
		key, e := conversionStorageKey(s.Storage, f.URL)
		if e != nil {
			return s.failConversionFile(ctx, id, prep, generation, source, "source_unowned")
		}
		if f.View.SizeBytes < 0 || f.View.SizeBytes > CollaborationAttachmentMaxBytes {
			return s.failConversionFile(ctx, id, prep, generation, source, "file_too_large")
		}
		reader, e := s.Storage.GetReader(ctx, key)
		if e != nil {
			var missing *types.NoSuchKey
			if errors.Is(e, os.ErrNotExist) || errors.As(e, &missing) {
				return s.failConversionFile(ctx, id, prep, generation, source, "source_unavailable")
			}
			return r, 0, collaborationError(503, "storage_unavailable")
		}
		data, e := io.ReadAll(io.LimitReader(reader, CollaborationAttachmentMaxBytes+1))
		closeErr := reader.Close()
		if e != nil || closeErr != nil {
			return r, 0, collaborationError(503, "storage_unavailable")
		}
		if int64(len(data)) != f.View.SizeBytes {
			return s.failConversionFile(ctx, id, prep, generation, source, "length_mismatch")
		}
		sum := sha256.Sum256(data)
		digest := hex.EncodeToString(sum[:])
		box, e := secretbox.New(item.EncryptionKey)
		if e != nil {
			return r, 0, e
		}
		sealed, e := box.Seal(data)
		if e != nil {
			return r, 0, e
		}
		// Each lease generation owns a persisted object identity. A stale writer
		// can only upload its orphan object, never overwrite the winning bytes.
		if _, e = s.Storage.Upload(ctx, item.Key, sealed, "application/octet-stream", ""); e != nil {
			return r, 0, collaborationError(503, "storage_unavailable")
		}
		tx, e = s.conversionImportAuthority(ctx, id, prep, generation)
		if e != nil {
			var denied *CollaborationError
			if errors.As(e, &denied) {
				if denied.Code == "authorization_changed" || denied.Code == "not_found" {
					return s.finishConversionBatch(ctx, id, prep, generation, "authorization_changed")
				}
				if denied.Code == "preparation_stale" {
					return s.finishConversionBatch(ctx, id, prep, generation, "preparation_stale")
				}
			}
			return r, 0, e
		}
		q := s.Queries.WithTx(tx)
		_, e = q.CreateCollaborationAttachment(ctx, db.CreateCollaborationAttachmentParams{ID: item.Target, DraftID: item.Draft, UploaderUserID: id.ActorUserID, SourceWorkspaceID: id.SourceWorkspaceID, UploadRequestID: pgtype.Text{String: util.UUIDToString(item.Upload), Valid: true}, StorageKey: item.Key, ContentSha256: pgtype.Text{String: digest, Valid: true}, EncryptionKey: item.EncryptionKey, Name: f.View.Filename, ContentType: f.View.ContentType, SizeBytes: int64(len(data))})
		if e == nil {
			_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_file SET state='prepared',sha256=$3 WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, source, digest)
		}
		if e == nil {
			e = tx.Commit(ctx)
		} else {
			tx.Rollback(ctx)
		}
		if e != nil {
			return r, 0, e
		}
	}
	return s.finishConversionBatch(ctx, id, prep, generation, "")
}

// Internal recovery checks current account/membership facts without fabricating
// a user login/session. The claim itself retains the authenticated human intent.
func (s *CollaborationService) conversionImportAuthority(ctx context.Context, id ConversionIdentity, prep pgtype.UUID, generation int64) (pgx.Tx, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	fail := func(e error) (pgx.Tx, error) { tx.Rollback(ctx); return nil, e }
	q := s.Queries.WithTx(tx)
	users, e := q.LockCollaborationUsers(ctx, []pgtype.UUID{id.ActorUserID})
	if e != nil {
		return fail(e)
	}
	if len(users) != 1 || users[0].DisabledAt.Valid || auth.IsTemporarilyDisabledUser(util.UUIDToString(id.ActorUserID), users[0].Email.String) {
		return fail(collaborationError(403, "authorization_changed"))
	}
	if _, e = q.LockWorkspaceForChatSessionCreate(ctx, id.SourceWorkspaceID); e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			e = collaborationError(403, "authorization_changed")
		}
		return fail(e)
	}
	if _, e = q.LockCollaborationSourceMember(ctx, db.LockCollaborationSourceMemberParams{WorkspaceID: id.SourceWorkspaceID, UserID: id.ActorUserID}); e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			e = collaborationError(403, "authorization_changed")
		}
		return fail(e)
	}
	if _, e = tx.Exec(ctx, `SELECT id FROM issue WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE`, id.IssueID, id.SourceWorkspaceID); e != nil {
		return fail(e)
	}
	var allowed bool
	e = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM "user" u JOIN member m ON m.user_id=u.id JOIN issue i ON i.workspace_id=m.workspace_id WHERE u.id=$1 AND u.disabled_at IS NULL AND m.workspace_id=$2 AND i.id=$3)`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID).Scan(&allowed)
	if e != nil {
		return fail(e)
	}
	if !allowed {
		return fail(collaborationError(403, "authorization_changed"))
	}
	var current int64
	e = tx.QueryRow(ctx, `SELECT lease_generation FROM collaboration_conversion_operation WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4 AND result IS NULL AND lease_until>clock_timestamp() FOR UPDATE`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID, id.RequestID).Scan(&current)
	if e != nil {
		return fail(e)
	}
	if current != generation {
		return fail(collaborationError(409, "operation_identity_mismatch"))
	}
	p, e := loadConversionPreparation(ctx, tx, prep, true)
	if e != nil {
		return fail(e)
	}
	if p.Active != id.RequestID || p.State != "preparing" || p.Expires.Before(time.Now()) {
		return fail(collaborationError(409, "preparation_stale"))
	}
	return tx, nil
}
func (s *CollaborationService) failConversionFile(ctx context.Context, id ConversionIdentity, prep pgtype.UUID, generation int64, source pgtype.UUID, reason string) (ConversionReceipt, int, error) {
	tx, e := s.conversionImportAuthority(ctx, id, prep, generation)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_file SET state='blocked',failure_code=$3 WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, source, reason)
	if e != nil {
		tx.Rollback(ctx)
		return ConversionReceipt{}, 0, e
	}
	if e = tx.Commit(ctx); e != nil {
		return ConversionReceipt{}, 0, e
	}
	return s.finishConversionBatch(ctx, id, prep, generation, "attachment_unavailable")
}
func (s *CollaborationService) finishConversionBatch(ctx context.Context, id ConversionIdentity, prep pgtype.UUID, generation int64, code string) (ConversionReceipt, int, error) {
	r := ConversionReceipt{ConversionIdentity: id, OperationKind: "preparation_advance", PreparationID: &prep}
	var tx pgx.Tx
	var e error
	if code == "" {
		tx, e = s.conversionImportAuthority(ctx, id, prep, generation)
		if e != nil {
			var denied *CollaborationError
			if errors.As(e, &denied) && (denied.Code == "authorization_changed" || denied.Code == "not_found") {
				return s.finishConversionBatch(ctx, id, prep, generation, "authorization_changed")
			}
			if errors.As(e, &denied) && denied.Code == "preparation_stale" {
				return s.finishConversionBatch(ctx, id, prep, generation, "preparation_stale")
			}
			return r, 0, e
		}
	} else {
		tx, e = s.TxStarter.Begin(ctx)
		if e != nil {
			return r, 0, e
		}
	}

	defer tx.Rollback(ctx)
	var current int64
	e = tx.QueryRow(ctx, `SELECT lease_generation FROM collaboration_conversion_operation WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4 AND result IS NULL AND lease_until>clock_timestamp() FOR UPDATE`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID, id.RequestID).Scan(&current)
	if e != nil {
		return r, 0, e
	}
	if current != generation {
		return r, 0, collaborationError(409, "operation_identity_mismatch")
	}
	p, e := loadConversionPreparation(ctx, tx, prep, true)
	if e != nil {
		return r, 0, e
	}
	state := "preparing"
	var token *string
	if code != "" {
		state = "blocked"
		if code == "preparation_stale" || code == "preparation_expired" {
			state = "stale"
		}
	} else {
		var pending int
		e = tx.QueryRow(ctx, `SELECT count(*) FROM collaboration_conversion_file WHERE preparation_id=$1 AND state<>'prepared'`, prep).Scan(&pending)
		if e != nil {
			return r, 0, e
		}
		if pending == 0 {
			state = "ready"
			v, e := signConversionToken(conversionToken{Actor: p.Actor, Source: p.Source, Issue: p.Issue, Digest: p.Digest, Expires: p.Expires.Unix(), Preparation: prep})
			if e != nil {
				return r, 0, e
			}
			token = &v
		}
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_preparation SET state=$2,confirmed_token=$3,active_request_id=NULL,revision=revision+1,reason_code=CASE WHEN $4 IN ('preparation_stale','preparation_expired','attachment_unavailable') THEN $4 ELSE NULL END WHERE id=$1`, prep, state, token, code)
	if e != nil {
		return r, 0, e
	}
	if code != "" {
		return rejectConversion(ctx, tx, r, code)
	}
	r.Outcome = "preparation_advanced"
	r.Code = r.Outcome
	r.PreparationRevision = strconv.FormatInt(p.Revision+1, 10)
	r.PreparationState = state
	if e = saveConversionReceipt(ctx, tx, r, 200); e != nil {
		return r, 0, e
	}
	return r, 200, tx.Commit(ctx)
}
func (s *CollaborationService) ConversionPreparationContent(ctx context.Context, source, issue, prep, file pgtype.UUID) ([]byte, string, string, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, "", "", e
	}
	defer tx.Rollback(ctx)
	p, e := s.authorizedConversionPreparation(ctx, tx, source, issue, prep, false)
	if e != nil {
		return nil, "", "", e
	}
	if (p.State != "ready" && p.State != "preparing") || p.Expires.Before(time.Now()) {
		return nil, "", "", collaborationError(409, "preparation_stale")
	}
	row, e := s.conversionIssue(ctx, tx, source, issue, p.Actor)
	if e != nil {
		return nil, "", "", e
	}
	snap, e := s.conversionSnapshot(ctx, tx, row)
	if e != nil {
		return nil, "", "", e
	}
	digest, e := conversionDigest(snap)
	if e != nil || digest != p.Digest {
		return nil, "", "", collaborationError(409, "preparation_stale")
	}
	item, e := loadConversionImportItem(ctx, tx, prep, file)
	if e != nil {
		return nil, "", "", e
	}
	if item.State != "prepared" {
		return nil, "", "", collaborationError(409, "preparation_not_ready")
	}
	a, e := s.Queries.WithTx(tx).GetCollaborationAttachment(ctx, item.Target)
	if e != nil {
		return nil, "", "", e
	}
	if e = tx.Commit(ctx); e != nil {
		return nil, "", "", e
	}
	data, e := s.ReadAttachmentBytes(ctx, a)
	if e != nil {
		return nil, "", "", e
	}
	// Recheck after storage I/O before handing bytes to the HTTP adapter.
	tx, e = s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, "", "", e
	}
	defer tx.Rollback(ctx)
	p, e = s.authorizedConversionPreparation(ctx, tx, source, issue, prep, false)
	if e != nil {
		return nil, "", "", e
	}
	if (p.State != "ready" && p.State != "preparing") || p.Expires.Before(time.Now()) {
		return nil, "", "", collaborationError(409, "preparation_stale")
	}
	return data, a.Name, a.ContentType, nil
}

func reserveConversionObject(ctx context.Context, tx pgx.Tx, prep, source pgtype.UUID, generation int64, item conversionImportItem) (conversionImportItem, error) {
	var old int64
	if err := tx.QueryRow(ctx, `SELECT attempt_generation FROM collaboration_conversion_file WHERE preparation_id=$1 AND source_attachment_id=$2 FOR UPDATE`, prep, source).Scan(&old); err != nil {
		return item, err
	}
	if old == generation {
		return item, nil
	}
	item.Target = util.MustParseUUID(uuid.NewString())
	item.Key = storage.CollaborationPrivatePrefix + util.UUIDToString(item.Target)
	item.EncryptionKey = make([]byte, secretbox.KeySize)
	if _, err := rand.Read(item.EncryptionKey); err != nil {
		return item, err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO collaboration_conversion_object_attempt(preparation_id,source_attachment_id,generation,target_attachment_id,storage_key) VALUES($1,$2,$3,$4,$5)`, prep, source, generation, item.Target, item.Key); err != nil {
		return item, err
	}
	_, err := tx.Exec(ctx, `UPDATE collaboration_conversion_file SET target_attachment_id=$3,storage_key=$4,encryption_key=$5,attempt_generation=$6 WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, source, item.Target, item.Key, item.EncryptionKey, generation)
	return item, err
}
