package service

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type WorkspaceInboxEntryCandidate struct {
	ID             pgtype.UUID             `json:"id"`
	AttentionAt    string                  `json:"attention_at"`
	AttentionOrder string                  `json:"attention_order"`
	WorkspaceID    pgtype.UUID             `json:"workspace_id"`
	GroupKind      string                  `json:"group_kind"`
	GroupID        pgtype.UUID             `json:"group_id"`
	Item           db.GetInboxEntryItemRow `json:"-"`
}

type CollaborationInboxEntryCandidate struct {
	ID             pgtype.UUID                   `json:"id"`
	AttentionAt    string                        `json:"attention_at"`
	AttentionOrder string                        `json:"attention_order"`
	Notification   CollaborationNotificationView `json:"notification"`
}

type InboxEntrySource[T any] struct {
	Status       string `json:"status"`
	UnreadCount  int64  `json:"unread_count"`
	ActiveCount  int64  `json:"active_count"`
	OldestUnread *T     `json:"oldest_unread"`
	NewestActive *T     `json:"newest_active"`
}

type WorkspaceInboxEntrySource struct {
	InboxEntrySource[WorkspaceInboxEntryCandidate]
	WorkspaceID *string `json:"workspace_id"`
}

type UnifiedInboxEntry struct {
	EntryVersion  int                                                `json:"entry_version"`
	EvaluatedAt   string                                             `json:"evaluated_at"`
	Workspace     WorkspaceInboxEntrySource                          `json:"workspace"`
	Collaboration InboxEntrySource[CollaborationInboxEntryCandidate] `json:"collaboration"`
}

func inboxEntryTimestamp(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05.000000Z")
}

func inboxEntryOrder(t time.Time) string {
	return strconv.FormatInt(t.UnixMicro(), 10)
}

func (s *CollaborationService) UnifiedInboxEntry(ctx context.Context, workspaceID pgtype.UUID) (UnifiedInboxEntry, error) {
	out := UnifiedInboxEntry{EntryVersion: 1}
	ctx, cancel := context.WithTimeout(ctx, informationReadTimeout)
	defer cancel()
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	if _, err = tx.Exec(ctx, "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"); err != nil {
		return out, err
	}
	q := s.Queries.WithTx(tx)
	viewer, err := collaborationNotificationViewer(ctx, q)
	if err != nil {
		return out, err
	}
	clock, err := q.InboxEntryClock(ctx)
	if err != nil {
		return out, err
	}
	out.EvaluatedAt = inboxEntryTimestamp(clock.Time)
	out.Workspace = WorkspaceInboxEntrySource{InboxEntrySource: InboxEntrySource[WorkspaceInboxEntryCandidate]{Status: "not_applicable"}}
	if workspaceID.Valid {
		_, err = q.GetMemberByUserAndWorkspace(ctx, db.GetMemberByUserAndWorkspaceParams{UserID: viewer, WorkspaceID: workspaceID})
		if errors.Is(err, pgx.ErrNoRows) {
			return out, collaborationError(http.StatusForbidden, "workspace_unavailable")
		}
		if err != nil {
			return out, err
		}
		summary, err := q.GetInboxEntrySummary(ctx, db.GetInboxEntrySummaryParams{WorkspaceID: workspaceID, ViewerID: viewer})
		if err != nil {
			return out, err
		}
		out.Workspace = WorkspaceInboxEntrySource{WorkspaceID: util.UUIDToPtr(workspaceID), InboxEntrySource: InboxEntrySource[WorkspaceInboxEntryCandidate]{Status: "ready", UnreadCount: summary.UnreadCount, ActiveCount: summary.ActiveCount}}
		candidate := func(id pgtype.UUID) (*WorkspaceInboxEntryCandidate, error) {
			if !id.Valid {
				return nil, nil
			}
			row, err := q.GetInboxEntryItem(ctx, db.GetInboxEntryItemParams{ItemID: id, WorkspaceID: workspaceID, ViewerID: viewer})
			if err != nil {
				return nil, err
			}
			attention := row.CreatedAt.Time
			if row.RemindedAt.Valid && row.RemindedAt.Time.After(attention) {
				attention = row.RemindedAt.Time
			}
			kind, group := "item", row.ID
			if row.IssueID.Valid {
				kind, group = "issue", row.IssueID
			}
			return &WorkspaceInboxEntryCandidate{ID: row.ID, AttentionAt: inboxEntryTimestamp(attention), AttentionOrder: inboxEntryOrder(attention), WorkspaceID: workspaceID, GroupKind: kind, GroupID: group, Item: row}, nil
		}
		out.Workspace.OldestUnread, err = candidate(summary.OldestUnreadID)
		if err != nil {
			return out, err
		}
		out.Workspace.NewestActive, err = candidate(summary.NewestActiveID)
		if err != nil {
			return out, err
		}
	}
	active, err := q.CountActiveCollaborationNotifications(ctx, viewer)
	if err != nil {
		return out, err
	}
	unread, err := q.CountUnreadCollaborationNotifications(ctx, viewer)
	if err != nil {
		return out, err
	}
	fences := make(map[pgtype.UUID]*informationState)
	collab := InboxEntrySource[CollaborationInboxEntryCandidate]{Status: "ready", UnreadCount: unread, ActiveCount: active}
	oldest, err := q.GetOldestUnreadCollaborationNotification(ctx, viewer)
	if err == nil {
		item, projectErr := s.projectNotification(ctx, q, oldest.CollaborationNotification, oldest.IssueTitle, oldest.IssueStatus, oldest.WorkspaceName, oldest.CanOpen, collaborationNotificationState{
			workspaceID: oldest.WorkspaceID, pinnedAt: oldest.PinnedAt, pinRevision: oldest.PinRevision,
			snoozedUntil: oldest.SnoozedUntil, snoozeRevision: oldest.SnoozeRevision, snoozeNote: oldest.SnoozeNote,
		}, fences)
		if projectErr != nil {
			return out, projectErr
		}
		t := oldest.CollaborationNotification.CreatedAt.Time
		collab.OldestUnread = &CollaborationInboxEntryCandidate{ID: oldest.CollaborationNotification.ID, AttentionAt: inboxEntryTimestamp(t), AttentionOrder: inboxEntryOrder(t), Notification: item}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	newest, err := q.GetNewestActiveCollaborationNotification(ctx, viewer)
	if err == nil {
		item, projectErr := s.projectNotification(ctx, q, newest.CollaborationNotification, newest.IssueTitle, newest.IssueStatus, newest.WorkspaceName, newest.CanOpen, collaborationNotificationState{
			workspaceID: newest.WorkspaceID, pinnedAt: newest.PinnedAt, pinRevision: newest.PinRevision,
			snoozedUntil: newest.SnoozedUntil, snoozeRevision: newest.SnoozeRevision, snoozeNote: newest.SnoozeNote,
		}, fences)
		if projectErr != nil {
			return out, projectErr
		}
		t := newest.CollaborationNotification.CreatedAt.Time
		collab.NewestActive = &CollaborationInboxEntryCandidate{ID: newest.CollaborationNotification.ID, AttentionAt: inboxEntryTimestamp(t), AttentionOrder: inboxEntryOrder(t), Notification: item}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	if err = tx.Commit(ctx); err != nil {
		return UnifiedInboxEntry{}, err
	}
	for _, fence := range fences {
		if err = s.informationReadFence(ctx, fence); err != nil {
			return UnifiedInboxEntry{}, err
		}
	}
	out.Collaboration = collab
	return out, nil
}

func (s *CollaborationService) projectNotification(ctx context.Context, q *db.Queries, notification db.CollaborationNotification, title, issueStatus, workspaceName string, canOpen bool, state collaborationNotificationState, fences map[pgtype.UUID]*informationState) (CollaborationNotificationView, error) {
	item := CollaborationNotificationView{ID: notification.ID, EventSeq: notification.EventSeq, Kind: notification.Kind, IsMention: notification.IsMention,
		SourceKind: "issue", CreatedAt: notification.CreatedAt.Time, ReadAt: collaborationContentTime(notification.ReadAt), ArchivedAt: collaborationContentTime(notification.ArchivedAt)}
	if canOpen && notification.Kind != "removed" {
		item.CanOpen, item.IssueID, item.IssueTitle, item.SourceKind, item.SourceID = true, notification.IssueID, &title, notification.SourceKind, notification.SourceID
		item.WorkspaceID = util.UUIDToPtr(state.workspaceID)
		item.PinnedAt = collaborationContentTime(state.pinnedAt)
		pinRevision := state.pinRevision
		item.PinRevision = &pinRevision
		item.SnoozedUntil = collaborationContentTime(state.snoozedUntil)
		snoozeRevision := state.snoozeRevision
		item.SnoozeRevision = &snoozeRevision
		if state.snoozedUntil.Valid && state.snoozeNote != "" {
			note := state.snoozeNote
			item.SnoozeNote = &note
		}
		if issueStatus != "" {
			statusCopy := issueStatus
			item.IssueStatus = &statusCopy
		}
		if workspaceName != "" {
			workspaceCopy := workspaceName
			item.WorkspaceName = &workspaceCopy
		}
		if notification.RunID.Valid && (notification.Kind == "ai_completed" || notification.Kind == "ai_failed" || notification.Kind == "ai_stopped") {
			item.RunID = util.UUIDToPtr(notification.RunID)
		}
		if err := s.projectInformationNotification(ctx, q, notification, &item, fences); err != nil {
			return CollaborationNotificationView{}, err
		}
	}
	return item, nil
}

func (s *CollaborationService) listPinnedNotifications(ctx context.Context, q *db.Queries, viewer pgtype.UUID, view string, fences map[pgtype.UUID]*informationState) ([]CollaborationNotificationView, error) {
	rows, err := q.ListPinnedCollaborationNotifications(ctx, db.ListPinnedCollaborationNotificationsParams{RecipientID: viewer, UnreadOnly: view == "unread"})
	if err != nil {
		return nil, err
	}
	items := make([]CollaborationNotificationView, 0, len(rows))
	for _, row := range rows {
		item, err := s.projectNotification(ctx, q, row.CollaborationNotification, row.IssueTitle, row.IssueStatus, row.WorkspaceName, true, collaborationNotificationState{
			workspaceID: row.WorkspaceID, pinnedAt: row.PinnedAt, pinRevision: row.PinRevision, snoozeRevision: row.SnoozeRevision,
		}, fences)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, nil
}
