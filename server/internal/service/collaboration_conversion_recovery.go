package service

import (
	"context"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
)

// RunConversionRecovery only resumes already claimed batches. It cannot create
// preparations, select another batch, or convert an issue. GET never invokes it.
func (s *CollaborationService) RunConversionRecovery(ctx context.Context) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if e := s.RecoverConversionBatch(ctx); e != nil {
				slog.Warn("conversion batch recovery deferred", "code", "conversion_recovery_unavailable")
			}
			if e := s.CleanupConversionOrphan(ctx); e != nil {
				slog.Warn("conversion orphan cleanup deferred", "code", "storage_unavailable")
			}
			if e := s.CleanupConversionPreparation(ctx); e != nil {
				slog.Warn("conversion preparation cleanup deferred", "code", "storage_unavailable")
			}
		}
	}
}
func (s *CollaborationService) RecoverConversionBatch(ctx context.Context) error {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	rows, e := tx.Query(ctx, `SELECT actor_user_id,source_workspace_id,issue_id,request_id,preparation_id,lease_generation,batch_ids FROM collaboration_conversion_operation WHERE kind='preparation_advance' AND result IS NULL AND lease_until<clock_timestamp() ORDER BY lease_until LIMIT 1 FOR UPDATE SKIP LOCKED`)
	if e != nil {
		return e
	}
	var id ConversionIdentity
	id.ProtocolVersion = 1
	var prep pgtype.UUID
	var generation int64
	var batch []pgtype.UUID
	if !rows.Next() {
		rows.Close()
		return rows.Err()
	}
	e = rows.Scan(&id.ActorUserID, &id.SourceWorkspaceID, &id.IssueID, &id.RequestID, &prep, &generation, &batch)
	rows.Close()
	if e != nil {
		return e
	}
	generation++
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_operation SET lease_generation=$5,lease_until=clock_timestamp()+interval '5 minutes' WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID, id.RequestID, generation)
	if e != nil {
		return e
	}
	if e = tx.Commit(ctx); e != nil {
		return e
	}
	_, _, e = s.processConversionBatch(ctx, id, prep, generation, batch)
	return e
}
func (s *CollaborationService) CleanupConversionPreparation(ctx context.Context) error {
	if s.Storage == nil {
		return nil
	}
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	// A persisted cleaning claim is retained on storage errors. Successful commit
	// and cleanup compete on preparation locks, so bound files are never eligible.
	var prep, source pgtype.UUID
	var key string
	rows, e := tx.Query(ctx, `SELECT f.preparation_id,f.source_attachment_id,f.storage_key FROM collaboration_conversion_file f JOIN collaboration_conversion_preparation p ON p.id=f.preparation_id WHERE p.state<>'consumed' AND p.active_request_id IS NULL AND (p.state='cancelled' OR p.expires_at<clock_timestamp()) AND f.state<>'cleaned' ORDER BY p.expires_at,f.ordinal LIMIT 1 FOR UPDATE OF p,f SKIP LOCKED`)
	if e != nil {
		return e
	}
	if !rows.Next() {
		rows.Close()
		return rows.Err()
	}
	e = rows.Scan(&prep, &source, &key)
	rows.Close()
	if e != nil {
		return e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_file SET state='cleaning' WHERE preparation_id=$1 AND source_attachment_id=$2`, prep, source)
	if e != nil {
		return e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_preparation SET state=CASE WHEN state='cancelled' THEN state ELSE 'stale' END,confirmed_token=NULL WHERE id=$1`, prep)
	if e != nil {
		return e
	}
	if e = tx.Commit(ctx); e != nil {
		return e
	}
	if e = s.Storage.DeleteObject(ctx, key); e != nil {
		return e
	}
	tx, e = s.TxStarter.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_file SET state='cleaned',cleaned_at=clock_timestamp() WHERE preparation_id=$1 AND source_attachment_id=$2 AND state='cleaning'`, prep, source)
	if e != nil {
		return e
	}
	return tx.Commit(ctx)
}

// CleanupConversionOrphan retries superseded and permanently abandoned attempt
// objects. A late uploader can recreate either key after its first cleanup;
// consumed attachments and active current mappings are never eligible.
func (s *CollaborationService) CleanupConversionOrphan(ctx context.Context) error {
	if s.Storage == nil {
		return nil
	}
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	rows, e := tx.Query(ctx, `SELECT a.preparation_id,a.source_attachment_id,a.generation,a.storage_key FROM collaboration_conversion_object_attempt a JOIN collaboration_conversion_file f ON f.preparation_id=a.preparation_id AND f.source_attachment_id=a.source_attachment_id JOIN collaboration_conversion_preparation p ON p.id=f.preparation_id WHERE (a.cleaned_at IS NULL OR a.cleaned_at<clock_timestamp()-interval '10 minutes') AND (a.target_attachment_id<>f.target_attachment_id OR (f.state='cleaned' AND p.state<>'consumed' AND p.active_request_id IS NULL)) AND NOT EXISTS(SELECT 1 FROM collaboration_attachment x WHERE x.id=a.target_attachment_id AND x.issue_id IS NOT NULL) ORDER BY a.cleaned_at ASC NULLS FIRST,a.preparation_id,a.source_attachment_id,a.generation LIMIT 1 FOR UPDATE OF a SKIP LOCKED`)
	if e != nil {
		return e
	}
	var prep, source pgtype.UUID
	var generation int64
	var key string
	if !rows.Next() {
		rows.Close()
		return rows.Err()
	}
	e = rows.Scan(&prep, &source, &generation, &key)
	rows.Close()
	if e != nil {
		return e
	}
	if e = tx.Commit(ctx); e != nil {
		return e
	}
	if e = s.Storage.DeleteObject(ctx, key); e != nil {
		return e
	}
	tx, e = s.TxStarter.Begin(ctx)
	if e != nil {
		return e
	}
	defer tx.Rollback(ctx)
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_object_attempt SET cleaned_at=clock_timestamp() WHERE preparation_id=$1 AND source_attachment_id=$2 AND generation=$3`, prep, source, generation)
	if e != nil {
		return e
	}
	return tx.Commit(ctx)
}
