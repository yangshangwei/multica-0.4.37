package service

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/issuestatus"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func conversionOrigin(ctx context.Context, tx pgx.Tx, kind string, id pgtype.UUID) (ConversionOrigin, error) {
	o := ConversionOrigin{Type: kind, ID: id}
	var e error
	switch kind {
	case "member":
		e = tx.QueryRow(ctx, `SELECT name,avatar_url FROM "user" WHERE id=$1`, id).Scan(&o.Name, &o.AvatarURL)
	case "agent":
		e = tx.QueryRow(ctx, `SELECT name,NULL::text FROM agent WHERE id=$1`, id).Scan(&o.Name, &o.AvatarURL)
	}
	if errors.Is(e, pgx.ErrNoRows) {
		e = nil
	}
	return o, e
}
func (s *CollaborationService) conversionIssue(ctx context.Context, tx pgx.Tx, source, issue, actor pgtype.UUID) (db.Issue, error) {
	q := s.Queries.WithTx(tx)
	if _, e := q.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{WorkspaceID: source, UserID: actor}); e != nil {
		if errors.Is(e, pgx.ErrNoRows) {
			e = collaborationError(404, "not_found")
		}
		return db.Issue{}, e
	}
	row, e := q.GetIssueInWorkspace(ctx, db.GetIssueInWorkspaceParams{ID: issue, WorkspaceID: source})
	if errors.Is(e, pgx.ErrNoRows) {
		e = collaborationError(404, "not_found")
	}
	return row, e
}
func (s *CollaborationService) conversionBlockers(ctx context.Context, tx pgx.Tx, issue db.Issue) ([]string, error) {
	q := s.Queries.WithTx(tx)
	out := []string{}
	gate, e := q.GetCollaborationGate(ctx)
	if e != nil {
		return nil, e
	}
	if !gate.CreationEnabled {
		out = append(out, "collaboration_unavailable")
	}
	shared, e := q.IsCollaborationIssue(ctx, issue.ID)
	if e != nil {
		return nil, e
	}
	if shared {
		out = append(out, "issue_already_collaboration")
	}
	status, e := issuestatus.Resolve(ctx, q, issue.WorkspaceID, issue.Status)
	if e != nil {
		return nil, e
	}
	if status.Category == "done" || status.Category == "cancelled" {
		out = append(out, "conversion_state_unsupported")
	}
	if issue.AdmissionStatus != "pending" && issue.AdmissionStatus != "accepted" && issue.AdmissionStatus != "not_required" {
		out = append(out, "triage_review_required")
	}
	var pending, private bool
	e = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM agent_task_queue t WHERE (t.issue_id=$1 OR t.context->>'source_context_id' IN (SELECT id::text FROM issue_source_context WHERE source_issue_id=$1)) AND t.status NOT IN ('completed','failed','cancelled')), EXISTS(SELECT 1 FROM collaboration_work_issue WHERE work_issue_id=$1)`, issue.ID).Scan(&pending, &private)
	if e != nil {
		return nil, e
	}
	if pending {
		out = append(out, "conversion_execution_pending")
	}
	if private {
		out = append(out, "conversion_unavailable")
	}
	return out, nil
}
func (s *CollaborationService) conversionSnapshot(ctx context.Context, tx pgx.Tx, issue db.Issue) (conversionSnapshot, error) {
	snap := conversionSnapshot{Description: ConversionDescription{issue.ID, issue.Title, issue.Description.String}, Comments: []ConversionComment{}, Files: []conversionSourceFile{}, Children: []ConversionChild{}, IssueRevision: strconv.FormatInt(issue.Revision, 10)}
	rows, e := tx.Query(ctx, `SELECT id,revision,author_type,author_id,content,type,parent_id,created_at,updated_at FROM comment WHERE issue_id=$1 AND workspace_id=$2 AND deleted_at IS NULL ORDER BY created_at,id`, issue.ID, issue.WorkspaceID)
	if e != nil {
		return snap, e
	}
	for rows.Next() {
		var c ConversionComment
		var revision int64
		c.AttachmentIDs = []pgtype.UUID{}
		if e = rows.Scan(&c.ID, &revision, &c.Author.Type, &c.Author.ID, &c.Content, &c.Type, &c.ParentID, &c.CreatedAt, &c.UpdatedAt); e != nil {
			break
		}
		c.Revision = strconv.FormatInt(revision, 10)
		snap.Comments = append(snap.Comments, c)
	}
	rows.Close()
	if e != nil {
		return snap, e
	}
	if e = rows.Err(); e != nil {
		return snap, e
	}
	for i := range snap.Comments {
		o, e := conversionOrigin(ctx, tx, snap.Comments[i].Author.Type, snap.Comments[i].Author.ID)
		if e != nil {
			return snap, e
		}
		snap.Comments[i].Author = o
	}
	rows, e = tx.Query(ctx, `SELECT a.id,a.filename,a.content_type,a.size_bytes,a.uploader_type,a.uploader_id,a.created_at,a.url,a.comment_id FROM attachment a WHERE a.workspace_id=$2 AND a.issue_id=$1 AND a.source_context_id IS NULL AND a.chat_session_id IS NULL AND (a.comment_id IS NULL OR EXISTS(SELECT 1 FROM comment c WHERE c.id=a.comment_id AND c.issue_id=$1 AND c.deleted_at IS NULL)) ORDER BY a.id`, issue.ID, issue.WorkspaceID)
	if e != nil {
		return snap, e
	}
	for rows.Next() {
		var f conversionSourceFile
		var comment pgtype.UUID
		if e = rows.Scan(&f.View.SourceAttachmentID, &f.View.Filename, &f.View.ContentType, &f.View.SizeBytes, &f.View.OriginalUploader.Type, &f.View.OriginalUploader.ID, &f.View.OriginalCreatedAt, &f.URL, &comment); e != nil {
			break
		}
		ref := ConversionFileReference{"issue", issue.ID}
		if comment.Valid {
			ref = ConversionFileReference{"comment", comment}
			for i := range snap.Comments {
				if snap.Comments[i].ID == comment {
					snap.Comments[i].AttachmentIDs = append(snap.Comments[i].AttachmentIDs, f.View.SourceAttachmentID)
				}
			}
		}
		f.View.References = []ConversionFileReference{ref}
		snap.Files = append(snap.Files, f)
	}
	rows.Close()
	if e != nil {
		return snap, e
	}
	if e = rows.Err(); e != nil {
		return snap, e
	}
	for i := range snap.Files {
		f := &snap.Files[i]
		mentioned := func(content string) bool {
			id := util.UUIDToString(f.View.SourceAttachmentID)
			for _, link := range []string{f.URL, "/api/attachments/" + id + "/content", "/api/attachments/" + id + "/download"} {
				if strings.Contains(content, "]("+link+")") || strings.Contains(content, "](<"+link+">)") {
					return true
				}
			}
			return false
		}
		add := func(ref ConversionFileReference) {
			for _, old := range f.View.References {
				if old == ref {
					return
				}
			}
			f.View.References = append(f.View.References, ref)
		}
		if mentioned(snap.Description.Description) {
			add(ConversionFileReference{"issue", issue.ID})
		}
		for n := range snap.Comments {
			c := &snap.Comments[n]
			if mentioned(c.Content) {
				add(ConversionFileReference{"comment", c.ID})
				seen := false
				for _, id := range c.AttachmentIDs {
					seen = seen || id == f.View.SourceAttachmentID
				}
				if !seen {
					c.AttachmentIDs = append(c.AttachmentIDs, f.View.SourceAttachmentID)
				}
			}
		}
	}
	for i := range snap.Files {
		o, e := conversionOrigin(ctx, tx, snap.Files[i].View.OriginalUploader.Type, snap.Files[i].View.OriginalUploader.ID)
		if e != nil {
			return snap, e
		}
		snap.Files[i].View.OriginalUploader = o
	}
	q := s.Queries.WithTx(tx)
	children, e := q.ListCollaborationOrdinaryChildren(ctx, db.ListCollaborationOrdinaryChildrenParams{WorkspaceID: issue.WorkspaceID, ParentIssueID: issue.ID})
	if e != nil {
		return snap, e
	}
	ws, e := q.GetWorkspace(ctx, issue.WorkspaceID)
	if e != nil {
		return snap, e
	}
	for _, c := range children {
		snap.Children = append(snap.Children, ConversionChild{ID: c.ID, Identifier: fmt.Sprintf("%s-%d", util.ResolveIssuePrefix(ws.IssuePrefix, ws.Name), c.Number), Title: c.Title})
	}
	if issue.AdmissionStatus == "pending" {
		snap.Acceptance, e = s.conversionAcceptance(ctx, tx, issue)
	}
	return snap, e
}
func (s *CollaborationService) conversionAcceptance(ctx context.Context, tx pgx.Tx, issue db.Issue) (map[string]any, error) {
	q := s.Queries.WithTx(tx)
	settings, e := q.GetTriageSettings(ctx, issue.WorkspaceID)
	if errors.Is(e, pgx.ErrNoRows) {
		settings = db.WorkspaceTriageSetting{Enabled: true, AcceptanceStatus: "todo", Revision: 1, ResponsibilityMode: "none"}
	} else if e != nil {
		return nil, e
	}
	var project pgtype.UUID
	e = tx.QueryRow(ctx, `SELECT candidate_project_id FROM issue_triage WHERE issue_id=$1 AND workspace_id=$2`, issue.ID, issue.WorkspaceID).Scan(&project)
	if e != nil {
		return nil, e
	}
	labels := []string{}
	rows, e := tx.Query(ctx, `SELECT label_id::text FROM issue_to_label WHERE issue_id=$1 ORDER BY label_id`, issue.ID)
	if e != nil {
		return nil, e
	}
	for rows.Next() {
		var id string
		if e = rows.Scan(&id); e != nil {
			break
		}
		labels = append(labels, id)
	}
	rows.Close()
	if e != nil {
		return nil, e
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	date := func(d pgtype.Date) any {
		if !d.Valid {
			return nil
		}
		return d.Time.Format("2006-01-02")
	}
	return map[string]any{"settings": map[string]any{"supported": true, "enabled": settings.Enabled, "acceptance_status": settings.AcceptanceStatus, "require_priority": settings.RequirePriority, "responsibility_mode": settings.ResponsibilityMode, "responsibility_member_id": settings.ResponsibilityMemberID, "revision": settings.Revision}, "defaults": map[string]any{"status": settings.AcceptanceStatus, "priority": issue.Priority, "project_id": project, "label_ids": labels, "start_date": date(issue.StartDate), "due_date": date(issue.DueDate), "current_iteration_id": nil}}, nil
}
func conversionTotals(snap conversionSnapshot) ConversionTotals {
	t := ConversionTotals{Description: 1, Comments: len(snap.Comments), Files: len(snap.Files), ChildSummaries: len(snap.Children)}
	for _, f := range snap.Files {
		t.FileBytes += f.View.SizeBytes
	}
	return t
}
func (s *CollaborationService) ConversionOptions(ctx context.Context, source, issue pgtype.UUID) (map[string]any, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); e != nil {
		return nil, e
	}
	q := s.Queries.WithTx(tx)
	actor, e := collaborationNotificationViewer(ctx, q)
	if e != nil {
		return nil, e
	}
	row, e := s.conversionIssue(ctx, tx, source, issue, actor)
	if e != nil {
		return nil, e
	}
	blockers, e := s.conversionBlockers(ctx, tx, row)
	if e != nil {
		return nil, e
	}
	status, e := issuestatus.Resolve(ctx, q, source, row.Status)
	if e != nil {
		return nil, e
	}
	ws, e := q.GetWorkspace(ctx, source)
	if e != nil {
		return nil, e
	}
	origin, e := conversionOrigin(ctx, tx, row.CreatorType, row.CreatorID)
	if e != nil {
		return nil, e
	}
	user, e := q.GetUser(ctx, actor)
	if e != nil {
		return nil, e
	}
	structure, e := collaborationSourceStructure(ctx, q, row)
	if e != nil {
		return nil, e
	}
	var mode any
	if row.AdmissionStatus == "pending" {
		mode = "accept_and_convert"
	} else if row.AdmissionStatus == "accepted" || row.AdmissionStatus == "not_required" {
		mode = "convert"
	}
	out := map[string]any{"protocol_version": 1, "conversion_version": 1, "human_delivery_version": 1, "source_workspace_id": source, "issue_id": issue, "actor_user_id": actor, "source": CollaborationCreationSource{source, ws.Name, ws.Slug}, "expected_issue_revision": strconv.FormatInt(row.Revision, 10), "admission_status": row.AdmissionStatus, "status": row.Status, "status_category": status.Category, "eligible": len(blockers) == 0, "mode": mode, "blockers": blockers, "snapshot_token": nil, "snapshot_expires_at": nil, "original_creator": origin, "initiator": map[string]any{"user_id": actor, "name": user.Name, "avatar_url": user.AvatarUrl, "external": false}, "source_structure": structure, "material_totals": nil, "acceptance_context": nil}
	if len(blockers) == 0 {
		snap, e := s.conversionSnapshot(ctx, tx, row)
		if e != nil {
			return nil, e
		}
		digest, e := conversionDigest(snap)
		if e != nil {
			return nil, e
		}
		expires := time.Now().Add(30 * time.Minute)
		token, e := signConversionToken(conversionToken{Actor: actor, Source: source, Issue: issue, Digest: digest, Expires: expires.Unix()})
		if e != nil {
			return nil, e
		}
		out["snapshot_token"] = token
		out["snapshot_expires_at"] = expires
		out["material_totals"] = conversionTotals(snap)
		if snap.Acceptance != nil {
			fields, e := collaborationCreationFields(ctx, q, source, "")
			if e != nil {
				return nil, e
			}
			filtered := []CollaborationStatusOption{}
			for _, st := range fields.Statuses {
				if st.Category == "backlog" || st.Category == "todo" {
					filtered = append(filtered, st)
				}
			}
			fields.Statuses = filtered
			fields.DefaultStatus = snap.Acceptance["defaults"].(map[string]any)["status"].(string)
			validDefault := false
			for _, st := range fields.Statuses {
				validDefault = validDefault || st.Key == fields.DefaultStatus
			}
			if !validDefault {
				out["eligible"] = false
				out["blockers"] = []string{"conversion_state_unsupported"}
				out["snapshot_token"] = nil
				out["snapshot_expires_at"] = nil
				out["material_totals"] = nil
				return out, tx.Commit(ctx)
			}
			snap.Acceptance["fields"] = fields
			out["acceptance_context"] = snap.Acceptance
		}
	}
	return out, tx.Commit(ctx)
}
func (s *CollaborationService) ConversionMaterials(ctx context.Context, source, issue pgtype.UUID, token, section, cursor string) (map[string]any, error) {
	tx, e := s.TxStarter.Begin(ctx)
	if e != nil {
		return nil, e
	}
	defer tx.Rollback(ctx)
	if _, e = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); e != nil {
		return nil, e
	}
	actor, e := collaborationNotificationViewer(ctx, s.Queries.WithTx(tx))
	if e != nil {
		return nil, e
	}
	row, e := s.conversionIssue(ctx, tx, source, issue, actor)
	if e != nil {
		return nil, e
	}
	t, e := readConversionToken(token, actor, source, issue)
	if e != nil {
		return nil, e
	}
	snap, e := s.conversionSnapshot(ctx, tx, row)
	if e != nil {
		return nil, e
	}
	digest, e := conversionDigest(snap)
	if e != nil {
		return nil, e
	}
	if digest != t.Digest {
		return nil, collaborationError(409, "preparation_stale")
	}
	if t.Preparation.Valid {
		p, e := loadConversionPreparation(ctx, tx, t.Preparation, false)
		if e != nil {
			return nil, e
		}
		if p.Actor != actor || p.Issue != issue || p.State != "ready" || p.ConfirmedToken == nil || *p.ConfirmedToken != token {
			return nil, collaborationError(409, "preparation_stale")
		}
		snap = p.Snapshot
		links := map[string]string{}
		for i := range snap.Files {
			path := fmt.Sprintf("/api/issues/%s/collaboration-conversion/preparations/%s/files/%s/content", util.UUIDToString(issue), util.UUIDToString(p.ID), util.UUIDToString(snap.Files[i].View.SourceAttachmentID))
			snap.Files[i].View.Prepared = &ConversionPreparedFile{State: "prepared", ContentPath: &path}
			links[snap.Files[i].URL] = path
			id := util.UUIDToString(snap.Files[i].View.SourceAttachmentID)
			links["/api/attachments/"+id+"/content"] = path
			links["/api/attachments/"+id+"/download"] = path
		}
		snap.Description.Description = projectConversionMarkdown(snap.Description.Description, links)
		for i := range snap.Comments {
			snap.Comments[i].Content = projectConversionMarkdown(snap.Comments[i].Content, links)
		}
	}
	var items []any
	switch section {
	case "description":
		items = []any{snap.Description}
	case "comments":
		for _, c := range snap.Comments {
			items = append(items, c)
		}
	case "files":
		for _, f := range snap.Files {
			items = append(items, f.View)
		}
	case "child_summaries":
		for _, c := range snap.Children {
			items = append(items, c)
		}
	default:
		return nil, collaborationError(400, "invalid_request")
	}
	offset := 0
	if cursor != "" {
		c, e := readConversionToken(cursor, actor, source, issue)
		if e != nil {
			return nil, e
		}
		if c.Digest != t.Digest || c.Preparation != t.Preparation || c.Section != section {
			return nil, collaborationError(400, "invalid_request")
		}
		offset = c.Offset
	}
	if offset < 0 || offset > len(items) {
		return nil, collaborationError(400, "invalid_request")
	}
	end := min(offset+100, len(items))
	var next any
	if end < len(items) {
		t.Section = section
		t.Offset = end
		next, e = signConversionToken(t)
		if e != nil {
			return nil, e
		}
	}
	page := items[offset:end]
	if page == nil {
		page = []any{}
	}
	return map[string]any{"protocol_version": 1, "actor_user_id": actor, "source_workspace_id": source, "issue_id": issue, "snapshot_token": token, "section": section, "total": len(items), "items": page, "next_cursor": next, "complete": next == nil}, tx.Commit(ctx)
}
