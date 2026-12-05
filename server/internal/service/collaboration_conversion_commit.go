package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/issuestatus"
	"github.com/multica-ai/multica/server/internal/iteration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type conversionAcceptanceValues struct {
	Status                    string        `json:"status"`
	Priority                  string        `json:"priority"`
	ProjectID                 pgtype.UUID   `json:"project_id"`
	LabelIDs                  []pgtype.UUID `json:"label_ids"`
	StartDate                 *string       `json:"start_date"`
	DueDate                   *string       `json:"due_date"`
	CurrentIterationID        pgtype.UUID   `json:"current_iteration_id"`
	ExpectedIterationRevision string        `json:"expected_iteration_revision,omitempty"`
}

type conversionFieldRejection struct{ field, reason string }

func (e *conversionFieldRejection) Error() string { return "invalid conversion acceptance field" }
func (e *conversionFieldRejection) Unwrap() error { return collaborationError(400, "invalid_request") }
func conversionFieldError(field, reason string) error {
	return &conversionFieldRejection{field, reason}
}

func validateConversionCommit(input ConversionCommitInput) error {
	if input.ProtocolVersion != 1 || input.ShareScope != "whole_task" || !input.SharingConfirmed || !input.HandlerUserID.Valid || !input.PreparationID.Valid || input.ConfirmedSnapshotToken == "" {
		return collaborationError(400, "invalid_request")
	}
	if _, err := conversionVersion(input.ExpectedIssueRevision); err != nil {
		return err
	}
	if _, err := conversionVersion(input.ExpectedPreparationRevision); err != nil {
		return err
	}
	if input.Mode != "convert" && input.Mode != "accept_and_convert" || input.Mode == "convert" && input.AcceptanceFields != nil || input.Mode == "accept_and_convert" && input.AcceptanceFields == nil {
		return collaborationError(400, "invalid_request")
	}
	allowed := map[string]bool{"status": true, "priority": true, "project_id": true, "label_ids": true, "start_date": true, "due_date": true, "current_iteration_id": true, "expected_iteration_revision": true}
	for field, raw := range input.AcceptanceFields {
		if !allowed[field] || (string(raw) == "null" && (field == "status" || field == "priority" || field == "label_ids" || field == "expected_iteration_revision")) {
			return collaborationError(400, "invalid_request")
		}
	}
	return nil
}

// Normalize set and UUID inputs once before computing the immutable fingerprint,
// while retaining the distinction between omitted and explicit null fields.
func normalizeConversionCommit(input ConversionCommitInput) (ConversionCommitInput, error) {
	if input.AcceptanceFields == nil {
		return input, nil
	}
	normalized := make(map[string]json.RawMessage, len(input.AcceptanceFields))
	for key, raw := range input.AcceptanceFields {
		var value any
		switch key {
		case "project_id", "current_iteration_id":
			var id pgtype.UUID
			if json.Unmarshal(raw, &id) != nil || id.Valid && id.Bytes == [16]byte{} {
				return input, collaborationError(400, "invalid_request")
			}
			value = id
		case "label_ids":
			var ids []pgtype.UUID
			if json.Unmarshal(raw, &ids) != nil || ids == nil {
				return input, collaborationError(400, "invalid_request")
			}
			seen := map[pgtype.UUID]bool{}
			for _, id := range ids {
				if !id.Valid || id.Bytes == [16]byte{} || seen[id] {
					return input, collaborationError(400, "invalid_request")
				}
				seen[id] = true
			}
			sort.Slice(ids, func(i, j int) bool { return util.UUIDToString(ids[i]) < util.UUIDToString(ids[j]) })
			value = ids
		default:
			var text *string
			if json.Unmarshal(raw, &text) != nil {
				return input, collaborationError(400, "invalid_request")
			}
			value = text
		}
		encoded, err := json.Marshal(value)
		if err != nil {
			return input, err
		}
		normalized[key] = encoded
	}
	input.AcceptanceFields = normalized
	return input, nil
}

// CommitConversion owns the complete transition. No storage IO or ordinary
// execution admission occurs inside this transaction.
func (s *CollaborationService) CommitConversion(ctx context.Context, source, issue, request pgtype.UUID, input ConversionCommitInput) (ConversionReceipt, int, error) {
	var r ConversionReceipt
	if !source.Valid || !issue.Valid || !request.Valid {
		return r, 0, collaborationError(400, "invalid_request")
	}
	if err := validateConversionCommit(input); err != nil {
		return r, 0, err
	}
	var normalizeErr error
	input, normalizeErr = normalizeConversionCommit(input)
	if normalizeErr != nil {
		return r, 0, normalizeErr
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return r, 0, err
	}
	defer tx.Rollback(ctx)
	q := s.Queries.WithTx(tx)
	actor, err := collaborationNotificationViewer(ctx, q)
	if err != nil {
		return r, 0, err
	}
	ids := []pgtype.UUID{actor}
	if input.HandlerUserID != actor {
		ids = append(ids, input.HandlerUserID)
	}
	users, err := q.LockCollaborationUsers(ctx, ids)
	if err != nil {
		return r, 0, err
	}
	var actorRow db.User
	for _, user := range users {
		if user.ID == actor {
			actorRow = user
		}
	}
	if err = authorizeWorkflowAccount(ctx, q, actor, actorRow); err != nil {
		return r, 0, err
	}
	var status int
	var replay bool
	r, status, replay, err = claimConversionOperation(ctx, tx, conversionIdentity(actor, source, issue, request), "conversion_commit", input.PreparationID, input)
	if err != nil || replay {
		return r, status, err
	}
	r.PreparationID = &input.PreparationID
	r.Mode = input.Mode
	// Authorization failures roll back the reservation and reveal no source facts.
	if _, err = s.conversionIssue(ctx, tx, source, issue, actor); err != nil {
		return r, 0, err
	}
	gate, err := q.LockCollaborationGateShared(ctx)
	if err != nil {
		return r, 0, err
	}
	if !gate.CreationEnabled {
		return r, 0, collaborationError(503, "collaboration_unavailable")
	}
	if _, err = q.LockWorkspaceForChatSessionCreate(ctx, source); err != nil {
		return r, 0, err
	}
	if input.Mode == "accept_and_convert" {
		if _, err = tx.Exec(ctx, `INSERT INTO workspace_triage_settings(workspace_id) VALUES($1) ON CONFLICT(workspace_id) DO NOTHING`, source); err != nil {
			return r, 0, err
		}
		if _, err = tx.Exec(ctx, `SELECT 1 FROM workspace_triage_settings WHERE workspace_id=$1 FOR UPDATE`, source); err != nil {
			return r, 0, err
		}
	}
	if err = q.LockSubscriberWrites(ctx, db.LockSubscriberWritesParams{WorkspaceID: source, UserID: actor}); err != nil {
		return r, 0, err
	}
	if _, err = q.LockActiveMember(ctx, db.LockActiveMemberParams{WorkspaceID: source, UserID: actor}); err != nil {
		return r, 0, err
	}
	if err = q.LockIssueStatusCatalogShared(ctx, source); err != nil {
		return r, 0, err
	}
	if err = iteration.LockWorkspace(ctx, tx, source); err != nil {
		return r, 0, err
	}
	// Read-only preparation hints select iteration locks before the Issue lock.
	hint, err := loadConversionPreparation(ctx, tx, input.PreparationID, false)
	if err != nil {
		return r, 0, err
	}
	if hint.Actor != actor || hint.Source != source || hint.Issue != issue {
		return r, 0, collaborationError(404, "not_found")
	}
	acceptance, err := conversionAcceptanceInput(hint, input)
	if err != nil {
		return rejectConversion(ctx, tx, r, "invalid_request")
	}
	var current, target db.Iteration
	if input.Mode == "convert" {
		current, err = iteration.LockIssueIteration(ctx, tx, source, issue)
	} else if acceptance.CurrentIterationID.Valid {
		if err = q.EnsureIterationSettings(ctx, source); err == nil {
			var settings db.WorkspaceIterationSetting
			settings, err = q.LockIterationSettings(ctx, source)
			if err == nil && !settings.Enabled {
				return rejectConversion(ctx, tx, r, "invalid_request")
			}
		}
		if err == nil {
			var periods []db.Iteration
			periods, err = q.LockIterations(ctx, db.LockIterationsParams{WorkspaceID: source, Column2: []pgtype.UUID{acceptance.CurrentIterationID}})
			if err == nil {
				if len(periods) != 1 {
					return rejectConversion(ctx, tx, r, "invalid_request")
				}
				target = periods[0]
			}
		}
		if err == nil && (strconv.FormatInt(target.Revision, 10) != acceptance.ExpectedIterationRevision || target.Status != "planned" && target.Status != "active") {
			return rejectConversion(ctx, tx, r, "revision_conflict")
		}
	}
	if err != nil {
		return r, 0, err
	}
	if _, err = tx.Exec(ctx, `SELECT id FROM issue WHERE id=$1 AND workspace_id=$2 FOR UPDATE`, issue, source); err != nil {
		return r, 0, err
	}
	// I1 already fences insert/reparent/delete and standard title writers in
	// this workspace. Also hold existing child rows against direct title writes;
	// NOWAIT avoids reversing a child writer's parent/child lock order.
	if _, err = tx.Exec(ctx, "SAVEPOINT conversion_child_snapshot"); err != nil {
		return r, 0, err
	}
	if _, err = tx.Exec(ctx, `SELECT id FROM issue WHERE workspace_id=$1 AND parent_issue_id=$2 ORDER BY id FOR SHARE NOWAIT`, source, issue); err != nil {
		var busy *pgconn.PgError
		if errors.As(err, &busy) && busy.Code == "55P03" {
			if _, err = tx.Exec(ctx, "ROLLBACK TO SAVEPOINT conversion_child_snapshot"); err != nil {
				return r, 0, err
			}
			return rejectConversion(ctx, tx, r, "revision_conflict")
		}
		return r, 0, err
	}
	if _, err = tx.Exec(ctx, "RELEASE SAVEPOINT conversion_child_snapshot"); err != nil {
		return r, 0, err
	}
	before, err := s.conversionIssue(ctx, tx, source, issue, actor)
	if err != nil {
		return r, 0, err
	}
	p, err := loadConversionPreparation(ctx, tx, input.PreparationID, true)
	if err != nil {
		return r, 0, err
	}
	if p.Actor != actor || p.Source != source || p.Issue != issue {
		return r, 0, collaborationError(404, "not_found")
	}
	if p.Active.Valid {
		return rejectConversion(ctx, tx, r, "preparation_operation_pending")
	}
	if p.State == "consumed" {
		return rejectConversion(ctx, tx, r, "preparation_consumed")
	}
	if p.State == "cancelled" {
		return rejectConversion(ctx, tx, r, "preparation_cancelled")
	}
	if !p.Expires.After(time.Now()) {
		return rejectConversion(ctx, tx, r, "preparation_expired")
	}
	if p.State != "ready" {
		return rejectConversion(ctx, tx, r, "preparation_not_ready")
	}
	if strconv.FormatInt(p.Revision, 10) != input.ExpectedPreparationRevision || strconv.FormatInt(before.Revision, 10) != input.ExpectedIssueRevision {
		return rejectConversion(ctx, tx, r, "revision_conflict")
	}
	token, err := readConversionToken(input.ConfirmedSnapshotToken, actor, source, issue)
	if err != nil || token.Preparation != p.ID || p.ConfirmedToken == nil || *p.ConfirmedToken != input.ConfirmedSnapshotToken || token.Digest != p.Digest {
		return rejectConversion(ctx, tx, r, "preparation_stale")
	}
	blockers, err := s.conversionBlockers(ctx, tx, before)
	if err != nil {
		return r, 0, err
	}
	if len(blockers) > 0 {
		if blockers[0] == "collaboration_unavailable" {
			return r, 0, collaborationError(503, blockers[0])
		}
		return rejectConversion(ctx, tx, r, blockers[0])
	}
	if (before.AdmissionStatus == "pending") != (input.Mode == "accept_and_convert") || input.Mode == "accept_and_convert" && before.CurrentIterationID.Valid {
		return rejectConversion(ctx, tx, r, "triage_review_required")
	}
	snap, err := s.conversionSnapshot(ctx, tx, before)
	if err != nil {
		return r, 0, err
	}
	digest, err := conversionDigest(snap)
	if err != nil {
		return r, 0, err
	}
	if digest != p.Digest {
		oldAcceptance, _ := conversionDigest(p.Snapshot.Acceptance)
		newAcceptance, _ := conversionDigest(snap.Acceptance)
		if oldAcceptance != newAcceptance {
			return rejectConversion(ctx, tx, r, "revision_conflict")
		}
		return rejectConversion(ctx, tx, r, "preparation_stale")
	}
	eligible, err := collaborationRecipientEligible(ctx, q, input.HandlerUserID, source)
	if err != nil {
		return r, 0, err
	}
	if len(users) != len(ids) || !eligible {
		return rejectConversion(ctx, tx, r, "recipient_unavailable")
	}
	if _, err = tx.Exec(ctx, "SAVEPOINT conversion_business"); err != nil {
		return r, 0, err
	}
	r, err = s.applyConversionCommit(ctx, tx, r, before, p, input, acceptance, current, target, users)
	if err != nil {
		var field *conversionFieldRejection
		if errors.As(err, &field) {
			fields := []ConversionFieldError{{Field: field.field, Code: field.reason}}
			r.FieldErrors = &fields
		}
		var domain *CollaborationError
		if !errors.As(err, &domain) {
			return r, 0, err
		}
		if _, e := tx.Exec(ctx, "ROLLBACK TO SAVEPOINT conversion_business"); e != nil {
			return r, 0, e
		}
		return rejectConversion(ctx, tx, r, domain.Code)
	}
	if err = saveConversionReceipt(ctx, tx, r, 200); err != nil {
		return r, 0, err
	}
	return r, 200, tx.Commit(ctx)
}

func conversionAcceptanceInput(p conversionPreparation, input ConversionCommitInput) (conversionAcceptanceValues, error) {
	var out conversionAcceptanceValues
	if input.Mode == "convert" {
		return out, nil
	}
	values := map[string]json.RawMessage{}
	raw, err := json.Marshal(p.Snapshot.Acceptance["defaults"])
	if err != nil {
		return out, err
	}
	if err = json.Unmarshal(raw, &values); err != nil {
		return out, err
	}
	for key, v := range input.AcceptanceFields {
		values[key] = v
	}
	raw, err = json.Marshal(values)
	if err != nil {
		return out, err
	}
	if err = DecodeConversionInput(raw, &out); err != nil {
		return out, err
	}
	if out.Status == "" || out.Priority == "" || out.LabelIDs == nil {
		return out, collaborationError(400, "invalid_request")
	}
	seen := map[pgtype.UUID]bool{}
	for _, id := range out.LabelIDs {
		if !id.Valid || seen[id] {
			return out, collaborationError(400, "invalid_request")
		}
		seen[id] = true
	}
	if out.CurrentIterationID.Valid {
		if _, err = conversionVersion(out.ExpectedIterationRevision); err != nil {
			return out, err
		}
	} else if out.ExpectedIterationRevision != "" {
		return out, collaborationError(400, "invalid_request")
	}
	return out, nil
}

func (s *CollaborationService) applyConversionCommit(ctx context.Context, tx pgx.Tx, r ConversionReceipt, before db.Issue, p conversionPreparation, input ConversionCommitInput, a conversionAcceptanceValues, current, target db.Iteration, users []db.User) (ConversionReceipt, error) {
	q := s.Queries.WithTx(tx)
	after := before
	record, err := iteration.PrepareIssueRecord(ctx, tx, before, current)
	if err != nil {
		return r, err
	}
	var triageBefore []byte
	if input.Mode == "accept_and_convert" {
		triageBefore, err = conversionTriageSnapshot(ctx, tx, before)
		if err != nil {
			return r, err
		}
		setting, err := q.GetTriageSettings(ctx, before.WorkspaceID)
		if err != nil {
			return r, err
		}
		if setting.RequirePriority && a.Priority == "none" {
			return r, conversionFieldError("acceptance_fields.priority", "required")
		}
		selected, err := issuestatus.Resolve(ctx, q, before.WorkspaceID, a.Status)
		if err != nil || selected.Category != "backlog" && selected.Category != "todo" {
			return r, conversionFieldError("acceptance_fields.status", "unavailable")
		}
		after.Status, after.Priority, after.ProjectID, after.AdmissionStatus = a.Status, a.Priority, a.ProjectID, "accepted"
		for _, date := range []struct {
			input *string
			out   *pgtype.Date
			field string
		}{{a.StartDate, &after.StartDate, "acceptance_fields.start_date"}, {a.DueDate, &after.DueDate, "acceptance_fields.due_date"}} {
			*date.out = pgtype.Date{}
			if date.input != nil {
				*date.out, err = util.ParseCalendarDate(*date.input)
				if err != nil {
					return r, conversionFieldError(date.field, "invalid")
				}
			}
		}
		if after.StartDate.Valid && after.DueDate.Valid && after.StartDate.Time.After(after.DueDate.Time) {
			return r, conversionFieldError("acceptance_fields.due_date", "date_order")
		}
		w := &collaborationWorkflowTx{q: q, tx: tx, access: CollaborationIssueAccess{Issue: before}}
		if _, code, err := w.prepareFieldEdit(ctx, CollaborationEditParams{Priority: &a.Priority, LabelIDs: &a.LabelIDs}, &after); err != nil {
			return r, err
		} else if code != "" {
			field := "acceptance_fields.label_ids"
			if code == "invalid_priority" {
				field = "acceptance_fields.priority"
			}
			return r, conversionFieldError(field, "invalid")
		}
		if code, err := w.prepareSourceStructure(ctx, CollaborationEditParams{ProjectID: &a.ProjectID}, &after); err != nil {
			return r, err
		} else if code != "" {
			return r, conversionFieldError("acceptance_fields.project_id", "unavailable")
		}
		if _, err = tx.Exec(ctx, `DELETE FROM issue_to_label WHERE issue_id=$1`, before.ID); err != nil {
			return r, err
		}
		for _, label := range a.LabelIDs {
			if _, err = tx.Exec(ctx, `INSERT INTO issue_to_label(issue_id,label_id) VALUES($1,$2)`, before.ID, label); err != nil {
				return r, err
			}
		}
	}
	after.AssigneeType = pgtype.Text{String: "member", Valid: true}
	after.AssigneeID = input.HandlerUserID
	_, err = tx.Exec(ctx, `UPDATE issue SET admission_status=$2,status=$3,priority=$4,project_id=$5,start_date=$6,due_date=$7,assignee_type='member',assignee_id=$8,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1`, before.ID, after.AdmissionStatus, after.Status, after.Priority, after.ProjectID, after.StartDate, after.DueDate, after.AssigneeID)
	if err != nil {
		return r, err
	}
	after, err = q.GetIssue(ctx, before.ID)
	if err != nil {
		return r, err
	}
	actorJSON, err := json.Marshal(map[string]any{"type": "member", "id": r.ActorUserID, "user_id": r.ActorUserID})
	if err != nil {
		return r, err
	}
	if target.ID.Valid {
		change, e := iteration.PrepareMembershipChange(ctx, tx, after, db.Iteration{}, target, false)
		if e != nil {
			return r, e
		}
		at, e := iteration.SampleBusinessTime(ctx, tx, nil)
		if e != nil {
			return r, e
		}
		after, err = iteration.CommitMembershipChange(ctx, tx, change, actorJSON, r.RequestID, at)
	} else {
		err = iteration.RecordIssueChange(ctx, tx, record, after, actorJSON, r.RequestID)
	}
	if err != nil {
		return r, err
	}
	if _, err = q.CreateIssueCollaboration(ctx, db.CreateIssueCollaborationParams{IssueID: before.ID, InitiatorUserID: r.ActorUserID}); err != nil {
		return r, err
	}
	for _, user := range users {
		if _, err = q.EnsureCollaborationAccountFence(ctx, user.ID); err != nil {
			return r, err
		}
		if _, err = q.CreateCollaborationParticipant(ctx, db.CreateCollaborationParticipantParams{IssueID: before.ID, UserID: user.ID}); err != nil {
			return r, err
		}
	}
	if _, err = q.CreateCollaborationSession(ctx, before.ID); err != nil {
		return r, err
	}
	if err = bindConversionFiles(ctx, tx, p); err != nil {
		return r, err
	}
	if input.Mode == "accept_and_convert" {
		if _, err = tx.Exec(ctx, `UPDATE issue_triage SET snoozed_until=NULL WHERE issue_id=$1`, before.ID); err != nil {
			return r, err
		}
		afterJSON, e := conversionTriageSnapshot(ctx, tx, after)
		if e != nil {
			return r, e
		}
		action := util.MustParseUUID(uuid.NewString())
		hash, e := conversionDigest(input)
		if e != nil {
			return r, e
		}
		_, err = tx.Exec(ctx, `INSERT INTO triage_action(id,workspace_id,issue_id,actor_id,request_id,payload_hash,action,round,before_snapshot,after_snapshot) SELECT $1,$2,$3,$4,$1,$5,'accept',round,$6,$7 FROM issue_triage WHERE issue_id=$3`, action, before.WorkspaceID, before.ID, r.ActorUserID, hash, triageBefore, afterJSON)
		if err != nil {
			return r, err
		}
		if err = conversionTriageNotifications(ctx, tx, before, r.ActorUserID, input.HandlerUserID, action); err != nil {
			return r, err
		}
	}
	seq, err := q.AdvanceCollaborationEventSequence(ctx, before.ID)
	if err != nil {
		return r, err
	}
	payload, err := json.Marshal(map[string]any{"handler_user_id": input.HandlerUserID, "conversion_mode": input.Mode, "original_creator_type": before.CreatorType, "original_creator_id": before.CreatorID})
	if err != nil {
		return r, err
	}
	event, err := q.CreateCollaborationEvent(ctx, db.CreateCollaborationEventParams{IssueID: before.ID, EventSeq: seq, ActorUserID: r.ActorUserID, Kind: "created", Payload: payload})
	if err != nil {
		return r, err
	}
	if input.HandlerUserID != r.ActorUserID {
		if _, err = q.CreateCollaborationNotification(ctx, db.CreateCollaborationNotificationParams{RecipientUserID: input.HandlerUserID, IssueID: before.ID, EventSeq: seq, Kind: "assigned"}); err != nil {
			return r, err
		}
	}
	if _, err = tx.Exec(ctx, `UPDATE collaboration_conversion_preparation SET state='consumed',revision=revision+1,confirmed_token=NULL,reason_code='preparation_consumed' WHERE id=$1`, p.ID); err != nil {
		return r, err
	}
	r.Outcome = "converted"
	r.Code = "issue_converted"
	r.EventID = &event.ID
	r.EventSeq = strconv.FormatInt(seq, 10)
	r.IssueRevision = strconv.FormatInt(after.Revision, 10)
	r.CollaborationRevision = "1"
	return r, nil
}

func bindConversionFiles(ctx context.Context, tx pgx.Tx, p conversionPreparation) error {
	q := db.New(tx)
	ids := []pgtype.UUID{}
	type binding struct {
		source, target, draft pgtype.UUID
		hash                  string
	}
	bindings := []binding{}
	rows, err := tx.Query(ctx, `SELECT source_attachment_id,target_attachment_id,draft_id,sha256 FROM collaboration_conversion_file WHERE preparation_id=$1 AND state='prepared' ORDER BY draft_id,target_attachment_id FOR UPDATE`, p.ID)
	if err != nil {
		return err
	}
	for rows.Next() {
		var b binding
		if err = rows.Scan(&b.source, &b.target, &b.draft, &b.hash); err != nil {
			break
		}
		bindings = append(bindings, b)
		ids = append(ids, b.target)
	}
	rows.Close()
	if err != nil {
		return err
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if len(bindings) != len(p.Snapshot.Files) {
		return collaborationError(409, "preparation_not_ready")
	}
	files, err := q.LockCollaborationAttachments(ctx, ids)
	if err != nil {
		return err
	}
	if len(files) != len(ids) {
		return collaborationError(409, "attachment_unavailable")
	}
	byID := map[pgtype.UUID]db.CollaborationAttachment{}
	for _, file := range files {
		byID[file.ID] = file
	}
	bySource := map[pgtype.UUID]conversionSourceFile{}
	for _, file := range p.Snapshot.Files {
		bySource[file.View.SourceAttachmentID] = file
	}
	counts := map[pgtype.UUID]int{}
	for _, b := range bindings {
		file := byID[b.target]
		source, ok := bySource[b.source]
		if !ok || file.DraftID != b.draft || file.UploaderUserID != p.Actor || file.SourceWorkspaceID != p.Source || file.IntendedIssueID.Valid || file.IssueID.Valid || file.DiscardedAt.Valid || file.ContentSha256.String != b.hash || file.SizeBytes != source.View.SizeBytes {
			return collaborationError(409, "attachment_unavailable")
		}
		if err = validateCollaborationStoredAttachment(file); err != nil {
			return collaborationError(409, "attachment_unavailable")
		}
		counts[b.draft]++
	}
	drafts := []pgtype.UUID{}
	for draft, count := range counts {
		if count > 32 {
			return collaborationError(409, "attachment_unavailable")
		}
		drafts = append(drafts, draft)
	}
	sort.Slice(drafts, func(i, j int) bool { return util.UUIDToString(drafts[i]) < util.UUIDToString(drafts[j]) })
	for _, draft := range drafts {
		var total int
		if err = tx.QueryRow(ctx, `SELECT count(*) FROM collaboration_attachment WHERE draft_id=$1`, draft).Scan(&total); err != nil {
			return err
		}
		if total != counts[draft] {
			return collaborationError(409, "attachment_unavailable")
		}
	}
	for _, b := range bindings {
		file, err := q.DeliverCollaborationAttachment(ctx, db.DeliverCollaborationAttachmentParams{IssueID: p.Issue, ID: b.target})
		if err != nil {
			return err
		}
		if err = q.CreateCollaborationAttachmentReference(ctx, db.CreateCollaborationAttachmentReferenceParams{AttachmentID: file.ID, ReferenceKind: "issue", ReferenceID: p.Issue, ReferenceRevision: file.Version}); err != nil {
			return err
		}
		for _, ref := range bySource[b.source].View.References {
			if ref.Kind == "comment" {
				var revision int64
				for _, c := range p.Snapshot.Comments {
					if c.ID == ref.ID {
						revision, _ = conversionVersion(c.Revision)
					}
				}
				if revision < 1 {
					return collaborationError(409, "attachment_unavailable")
				}
				if err = q.CreateCollaborationAttachmentReference(ctx, db.CreateCollaborationAttachmentReferenceParams{AttachmentID: file.ID, ReferenceKind: "comment", ReferenceID: ref.ID, ReferenceRevision: revision}); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

func conversionTriageSnapshot(ctx context.Context, tx pgx.Tx, issue db.Issue) ([]byte, error) {
	q := db.New(tx)
	ws, err := q.GetWorkspace(ctx, issue.WorkspaceID)
	if err != nil {
		return nil, err
	}
	var raw []byte
	err = tx.QueryRow(ctx, `SELECT to_jsonb(t)||jsonb_build_object('reviewer_valid',EXISTS(SELECT 1 FROM member m WHERE m.workspace_id=t.workspace_id AND m.user_id=t.reviewer_id)) FROM issue_triage t WHERE issue_id=$1 AND workspace_id=$2`, issue.ID, issue.WorkspaceID).Scan(&raw)
	if err != nil {
		return nil, err
	}
	item := map[string]any{}
	if err = json.Unmarshal(raw, &item); err != nil {
		return nil, err
	}
	projection := IssueToMapResolved(ctx, q, issue, ws.IssuePrefix)
	labels, err := q.ListLabelsByIssue(ctx, db.ListLabelsByIssueParams{IssueID: issue.ID, WorkspaceID: issue.WorkspaceID})
	if err != nil {
		return nil, err
	}
	projection["labels"] = labels
	item["issue"] = projection
	return json.Marshal(item)
}

// Preserve ordinary acceptance notices for current source readers, excluding
// the handler who receives the collaboration assignment instead.
func conversionTriageNotifications(ctx context.Context, tx pgx.Tx, issue db.Issue, actor, handler, action pgtype.UUID) error {
	rows, err := tx.Query(ctx, `SELECT user_id FROM issue_subscriber WHERE issue_id=$1 AND user_type='member' AND unsubscribed_at IS NULL AND reason<>'delegated' UNION SELECT creator_id FROM issue WHERE id=$1 AND creator_type='member'`, issue.ID)
	if err != nil {
		return err
	}
	ids := []pgtype.UUID{}
	for rows.Next() {
		var id pgtype.UUID
		if err = rows.Scan(&id); err != nil {
			break
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err != nil {
		return err
	}
	if err = rows.Err(); err != nil {
		return err
	}
	key := "action:" + util.UUIDToString(action)
	details, err := json.Marshal(map[string]string{"action": "accept", "actor_id": util.UUIDToString(actor), "issue_id": util.UUIDToString(issue.ID), "triage_event": key})
	if err != nil {
		return err
	}
	for _, id := range ids {
		if id == actor || id == handler {
			continue
		}
		_, err = tx.Exec(ctx, `INSERT INTO triage_notification(id,workspace_id,recipient_id,event_key,issue_id,title,details) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(workspace_id,recipient_id,event_key) DO NOTHING`, util.MustParseUUID(uuid.NewString()), issue.WorkspaceID, id, key, issue.ID, fmt.Sprintf("Triage: accept — %s", issue.Title), details)
		if err != nil {
			return err
		}
	}
	return nil
}
