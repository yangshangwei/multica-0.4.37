package service

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type conversionPreparation struct {
	ID, Actor, Source, Issue   pgtype.UUID
	Revision                   int64
	State, SourceToken, Digest string
	ConfirmedToken             *string
	Snapshot                   conversionSnapshot
	Expires                    time.Time
	Reason                     *string
	Active                     pgtype.UUID
}

func loadConversionPreparation(ctx context.Context, tx pgx.Tx, id pgtype.UUID, lock bool) (conversionPreparation, error) {
	var p conversionPreparation
	var b []byte
	sql := `SELECT id,actor_user_id,source_workspace_id,issue_id,revision,state,source_token,confirmed_token,snapshot,digest,expires_at,reason_code,active_request_id FROM collaboration_conversion_preparation WHERE id=$1`
	if lock {
		sql += " FOR UPDATE"
	}
	e := tx.QueryRow(ctx, sql, id).Scan(&p.ID, &p.Actor, &p.Source, &p.Issue, &p.Revision, &p.State, &p.SourceToken, &p.ConfirmedToken, &b, &p.Digest, &p.Expires, &p.Reason, &p.Active)
	if errors.Is(e, pgx.ErrNoRows) {
		return p, collaborationError(404, "not_found")
	}
	if e != nil {
		return p, e
	}
	e = json.Unmarshal(b, &p.Snapshot)
	return p, e
}
func conversionIdentity(actor, source, issue, request pgtype.UUID) ConversionIdentity {
	return ConversionIdentity{1, request, actor, source, issue}
}
func conversionOriginal(ctx context.Context, tx pgx.Tx, id ConversionIdentity, kind string, prep pgtype.UUID, hash string) (ConversionReceipt, int, bool, error) {
	var receipt ConversionReceipt
	var oldKind, oldHash string
	var target pgtype.UUID
	var raw []byte
	var status *int
	e := tx.QueryRow(ctx, `SELECT kind,preparation_id,input_hash,result,result_status FROM collaboration_conversion_operation WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID, id.RequestID).Scan(&oldKind, &target, &oldHash, &raw, &status)
	if errors.Is(e, pgx.ErrNoRows) {
		return receipt, 0, false, nil
	}
	if e != nil {
		return receipt, 0, false, e
	}
	if hash != "" && (hash != oldHash || oldKind != kind || (kind != "preparation_create" && prep != target)) {
		return receipt, 0, true, collaborationError(409, "idempotency_conflict")
	}
	if len(raw) == 0 {
		receipt = ConversionReceipt{ConversionIdentity: id, OperationKind: oldKind, Code: "operation_incomplete"}
		if oldKind != "preparation_create" {
			receipt.PreparationID = &target
		}
		return receipt, 202, true, nil
	}
	if e = json.Unmarshal(raw, &receipt); e != nil {
		return receipt, 0, true, e
	}
	if status == nil {
		return receipt, 0, true, errors.New("conversion receipt status missing")
	}
	return receipt, *status, true, nil
}
func saveConversionReceipt(ctx context.Context, tx pgx.Tx, r ConversionReceipt, status int) error {
	b, e := json.Marshal(r)
	if e != nil {
		return e
	}
	_, e = tx.Exec(ctx, `UPDATE collaboration_conversion_operation SET result=$5,result_status=$6,completed_at=clock_timestamp(),lease_until=NULL WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4 AND result IS NULL`, r.ActorUserID, r.SourceWorkspaceID, r.IssueID, r.RequestID, b, status)
	return e
}
func claimConversionOperation(ctx context.Context, tx pgx.Tx, id ConversionIdentity, kind string, prep pgtype.UUID, input any) (ConversionReceipt, int, bool, error) {
	hash, e := conversionDigest(struct {
		Kind        string
		Preparation pgtype.UUID
		Input       any
	}{kind, prep, input})
	if e != nil {
		return ConversionReceipt{}, 0, false, e
	}
	r, status, found, e := conversionOriginal(ctx, tx, id, kind, prep, hash)
	if e != nil || found {
		return r, status, found, e
	}
	b, e := json.Marshal(input)
	if e != nil {
		return r, 0, false, e
	}
	_, e = tx.Exec(ctx, `INSERT INTO collaboration_conversion_operation(actor_user_id,source_workspace_id,issue_id,request_id,kind,preparation_id,input_hash,input) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, id.ActorUserID, id.SourceWorkspaceID, id.IssueID, id.RequestID, kind, prep, hash, b)
	return ConversionReceipt{ConversionIdentity: id, OperationKind: kind}, 0, false, e
}
func rejectConversion(ctx context.Context, tx pgx.Tx, r ConversionReceipt, code string) (ConversionReceipt, int, error) {
	r.Outcome = "rejected"
	r.Code = code
	fields := []ConversionFieldError{}
	if r.FieldErrors == nil {
		r.FieldErrors = &fields
	}
	status := 409
	if code == "invalid_request" {
		status = 400
	}
	if e := saveConversionReceipt(ctx, tx, r, status); e != nil {
		return r, 0, e
	}
	return r, status, tx.Commit(ctx)
}
func (s *CollaborationService) ConversionResult(ctx context.Context, source, issue, request, preparation pgtype.UUID, kind string) (ConversionReceipt, int, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	defer tx.Rollback(ctx)
	actor, e := collaborationNotificationViewer(ctx, s.Queries.WithTx(tx))
	if e != nil {
		return ConversionReceipt{}, 0, e
	}
	id := conversionIdentity(actor, source, issue, request)
	r, _, found, e := conversionOriginal(ctx, tx, id, "", pgtype.UUID{}, "")
	if e != nil {
		return r, 0, e
	}
	if !found {
		return ConversionReceipt{ConversionIdentity: id, Code: "operation_not_found"}, 404, nil
	}
	if (kind == "preparation_create" && r.OperationKind != kind) || (kind == "preparation_operation" && (r.OperationKind != "preparation_advance" && r.OperationKind != "preparation_cancel")) || (preparation.Valid && (r.PreparationID == nil || *r.PreparationID != preparation)) {
		return r, 0, collaborationError(http.StatusConflict, "operation_identity_mismatch")
	}
	if r.Code == "operation_incomplete" {
		return r, 202, nil
	}
	return r, 200, nil
}
func lockConversionActor(ctx context.Context, q *db.Queries) (pgtype.UUID, error) {
	actor, e := collaborationNotificationViewer(ctx, q)
	if e != nil {
		return actor, e
	}
	users, e := q.LockCollaborationUsers(ctx, []pgtype.UUID{actor})
	if e != nil {
		return actor, e
	}
	if len(users) != 1 {
		return actor, collaborationError(404, "not_found")
	}
	return actor, authorizeWorkflowAccount(ctx, q, actor, users[0])
}
