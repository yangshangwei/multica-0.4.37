package service

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type CollaborationContentAccount struct {
	UserID    pgtype.UUID `json:"user_id"`
	Name      string      `json:"name"`
	AvatarURL string      `json:"avatar_url"`
	External  bool        `json:"external"`
}

type CollaborationCommentRecipient struct {
	Recipient CollaborationContentAccount `json:"recipient"`
	IsMention bool                        `json:"is_mention"`
}

func collaborationMentionParticipants(ctx context.Context, q *db.Queries, access CollaborationIssueAccess) ([]CollaborationContentAccount, error) {
	rows, err := q.ListCollaborationMentionParticipants(ctx, db.ListCollaborationMentionParticipantsParams{
		IssueID: access.Issue.ID, WorkspaceID: access.Issue.WorkspaceID})
	if err != nil {
		return nil, err
	}
	out := make([]CollaborationContentAccount, 0, len(rows))
	for _, row := range rows {
		if auth.IsTemporarilyDisabledUser(util.UUIDToString(row.UserID), row.Email.String) {
			continue
		}
		out = append(out, CollaborationContentAccount{UserID: row.UserID, Name: row.Name, AvatarURL: row.AvatarUrl, External: row.External.Bool})
	}
	return out, nil
}

func collaborationCommentRecipients(participants []CollaborationContentAccount, actor pgtype.UUID, mentions collaborationMentionSet) []CollaborationCommentRecipient {
	out := make([]CollaborationCommentRecipient, 0, len(participants))
	for _, person := range participants {
		if person.UserID != actor {
			out = append(out, CollaborationCommentRecipient{Recipient: person, IsMention: mentions.All || mentions.People[person.UserID]})
		}
	}
	return out
}

func writeCollaborationCommentNotifications(ctx context.Context, q *db.Queries, issue, source pgtype.UUID, seq int64, kind, sourceKind string, recipients []CollaborationCommentRecipient) error {
	for _, recipient := range recipients {
		if _, err := q.CreateCollaborationContentNotification(ctx, db.CreateCollaborationContentNotificationParams{
			RecipientID: recipient.Recipient.UserID, IssueID: issue, EventSeq: seq, Kind: kind,
			IsMention: recipient.IsMention, SourceKind: sourceKind, SourceID: source}); err != nil {
			return err
		}
	}
	return nil
}

// Both sides expand against the same locked participant set. Editing an old
// @all after somebody joins must not turn that old mention into a new event.
func notifyAddedCollaborationMentions(ctx context.Context, q *db.Queries, access CollaborationIssueAccess, actor, source pgtype.UUID, seq int64, sourceKind, before, after string) error {
	oldMentions, newMentions := parseCollaborationMentions(before), parseCollaborationMentions(after)
	participants, err := collaborationMentionParticipants(ctx, q, access)
	if err != nil {
		return err
	}
	added := make([]CollaborationCommentRecipient, 0)
	for _, person := range participants {
		if person.UserID != actor && (newMentions.All || newMentions.People[person.UserID]) && !(oldMentions.All || oldMentions.People[person.UserID]) {
			added = append(added, CollaborationCommentRecipient{Recipient: person, IsMention: true})
		}
	}
	return writeCollaborationCommentNotifications(ctx, q, access.Issue.ID, source, seq, "mention_added", sourceKind, added)
}

type CollaborationNotificationsQuery struct {
	Limit           int
	View            string
	IncludeArchived bool
	BeforeAt        pgtype.Timestamptz
	BeforeID        pgtype.UUID
}

type CollaborationNotificationView struct {
	ID                   pgtype.UUID `json:"id"`
	IssueID              pgtype.UUID `json:"issue_id"`
	WorkspaceID          *string     `json:"workspace_id,omitempty"`
	EventSeq             int64       `json:"event_seq,string"`
	Kind                 string      `json:"kind"`
	IsMention            bool        `json:"is_mention"`
	SourceKind           string      `json:"source_kind"`
	SourceID             pgtype.UUID `json:"source_id"`
	RunID                *string     `json:"run_id,omitempty"`
	IssueTitle           *string     `json:"issue_title"`
	IssueStatus          *string     `json:"issue_status,omitempty"`
	WorkspaceName        *string     `json:"workspace_name,omitempty"`
	CanOpen              bool        `json:"can_open"`
	CreatedAt            time.Time   `json:"created_at"`
	ReadAt               *time.Time  `json:"read_at"`
	ArchivedAt           *time.Time  `json:"archived_at"`
	PinnedAt             *time.Time  `json:"pinned_at,omitempty"`
	PinRevision          *int64      `json:"pin_revision,omitempty"`
	SnoozedUntil         *time.Time  `json:"snoozed_until,omitempty"`
	SnoozeRevision       *int64      `json:"snooze_revision,omitempty"`
	SnoozeNote           *string     `json:"snooze_note,omitempty"`
	InformationHandoffID *string     `json:"information_handoff_id,omitempty"`
	InformationPreview   *string     `json:"information_preview,omitempty"`
}

type CollaborationNotificationsPage struct {
	Items       []CollaborationNotificationView
	PinnedItems []CollaborationNotificationView
	UnreadCount int64
	HasMore     bool
}

type CollaborationNotificationState struct {
	ID         pgtype.UUID `json:"id"`
	ReadAt     *time.Time  `json:"read_at"`
	ArchivedAt *time.Time  `json:"archived_at"`
}

type CollaborationNotificationBatchResult struct {
	UpdatedCount int64 `json:"updated_count"`
	UnreadCount  int64 `json:"unread_count"`
}

type collaborationNotificationState struct {
	workspaceID    pgtype.UUID
	pinnedAt       pgtype.Timestamptz
	pinRevision    int64
	snoozedUntil   pgtype.Timestamptz
	snoozeRevision int64
	snoozeNote     string
}

func collaborationContentTime(value pgtype.Timestamptz) *time.Time {
	if !value.Valid {
		return nil
	}
	return &value.Time
}

func collaborationNotificationViewer(ctx context.Context, q *db.Queries) (pgtype.UUID, error) {
	principal, ok := collaboration.PrincipalFromContext(ctx)
	if !ok || !principal.Human() {
		return pgtype.UUID{}, collaborationError(http.StatusForbidden, "forbidden")
	}
	viewer, err := util.ParseUUID(principal.UserID)
	if err != nil {
		return pgtype.UUID{}, collaborationError(http.StatusForbidden, "forbidden")
	}
	user, err := q.GetUser(ctx, viewer)
	if errors.Is(err, pgx.ErrNoRows) {
		return pgtype.UUID{}, collaborationError(http.StatusForbidden, "forbidden")
	}
	if err != nil {
		return pgtype.UUID{}, err
	}
	if err = authorizeWorkflowAccount(ctx, q, viewer, user); err != nil {
		return pgtype.UUID{}, err
	}
	return viewer, nil
}

func (s *CollaborationService) ListNotifications(ctx context.Context, p CollaborationNotificationsQuery) (CollaborationNotificationsPage, error) {
	var out CollaborationNotificationsPage
	ctx, cancel := context.WithTimeout(ctx, informationReadTimeout)
	defer cancel()
	switch p.View {
	case "", "all", "unread", "archived", "snoozed":
	default:
		return out, collaborationError(http.StatusBadRequest, "invalid_notification_query")
	}
	if p.Limit < 1 || p.Limit > 100 || p.BeforeAt.Valid != p.BeforeID.Valid || p.View != "" && p.IncludeArchived {
		return out, collaborationError(http.StatusBadRequest, "invalid_notification_query")
	}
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
	rows, err := q.ListCollaborationNotifications(ctx, db.ListCollaborationNotificationsParams{
		RecipientID: viewer, View: p.View, IncludeArchived: p.IncludeArchived, BeforeAt: p.BeforeAt, BeforeID: p.BeforeID, RowLimit: int32(p.Limit + 1)})
	if err != nil {
		return out, err
	}
	out.UnreadCount, err = q.CountUnreadCollaborationNotifications(ctx, viewer)
	if err != nil {
		return out, err
	}
	out.Items = make([]CollaborationNotificationView, 0, p.Limit)
	informationFences := make(map[pgtype.UUID]*informationState)
	for _, row := range rows {
		if len(out.Items) == p.Limit {
			out.HasMore = true
			break
		}
		item, projectErr := s.projectNotification(ctx, q, row.CollaborationNotification, row.IssueTitle, row.IssueStatus, row.WorkspaceName, row.CanOpen, collaborationNotificationState{
			workspaceID: row.WorkspaceID, pinnedAt: row.PinnedAt, pinRevision: row.PinRevision,
			snoozedUntil: row.SnoozedUntil, snoozeRevision: row.SnoozeRevision, snoozeNote: row.SnoozeNote,
		}, informationFences)
		if projectErr != nil {
			return out, projectErr
		}
		// Installed clients expect the legacy list's retained issue identity.
		// Entry/window reads use the content-free projection for denied rows.
		item.IssueID = row.CollaborationNotification.IssueID
		out.Items = append(out.Items, item)
	}
	if !p.BeforeAt.Valid && (p.View == "all" || p.View == "unread") {
		out.PinnedItems, err = s.listPinnedNotifications(ctx, q, viewer, p.View, informationFences)
		if err != nil {
			return out, err
		}
	}
	if err = tx.Commit(ctx); err != nil {
		return CollaborationNotificationsPage{}, err
	}
	for _, fence := range informationFences {
		if err = s.informationReadFence(ctx, fence); err != nil {
			return CollaborationNotificationsPage{}, err
		}
	}
	return out, nil
}

func (s *CollaborationService) SetNotificationState(ctx context.Context, id pgtype.UUID, action string) (CollaborationNotificationState, error) {
	var out CollaborationNotificationState
	if !id.Valid || (action != "read" && action != "archive" && action != "unarchive") {
		return out, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	q := s.Queries.WithTx(tx)
	viewer, err := collaborationNotificationViewer(ctx, q)
	if err != nil {
		return out, err
	}
	users, err := q.LockCollaborationUsers(ctx, []pgtype.UUID{viewer})
	if err != nil {
		return out, err
	}
	if len(users) != 1 {
		return out, collaborationError(http.StatusForbidden, "forbidden")
	}
	if err = authorizeWorkflowAccount(ctx, q, viewer, users[0]); err != nil {
		return out, err
	}
	var row db.CollaborationNotification
	switch action {
	case "read":
		row, err = q.MarkCollaborationNotificationRead(ctx, db.MarkCollaborationNotificationReadParams{NotificationID: id, RecipientID: viewer})
	case "archive":
		row, err = q.ArchiveCollaborationNotification(ctx, db.ArchiveCollaborationNotificationParams{NotificationID: id, RecipientID: viewer})
	case "unarchive":
		row, err = q.UnarchiveCollaborationNotification(ctx, db.UnarchiveCollaborationNotificationParams{NotificationID: id, RecipientID: viewer})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return out, collaborationError(http.StatusNotFound, "not_found")
	}
	if err != nil {
		return out, err
	}
	if err = tx.Commit(ctx); err != nil {
		return out, err
	}
	return CollaborationNotificationState{ID: row.ID, ReadAt: collaborationContentTime(row.ReadAt), ArchivedAt: collaborationContentTime(row.ArchivedAt)}, nil
}

func (s *CollaborationService) runBatchNotificationMutation(ctx context.Context, mutate func(context.Context, *db.Queries, pgtype.UUID) (int64, error)) (CollaborationNotificationBatchResult, error) {
	var out CollaborationNotificationBatchResult
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer rollbackCollaborationQueue(ctx, tx)
	q := s.Queries.WithTx(tx)
	viewer, err := collaborationNotificationViewer(ctx, q)
	if err != nil {
		return out, err
	}
	users, err := q.LockCollaborationUsers(ctx, []pgtype.UUID{viewer})
	if err != nil {
		return out, err
	}
	if len(users) != 1 {
		return out, collaborationError(http.StatusForbidden, "forbidden")
	}
	if err = authorizeWorkflowAccount(ctx, q, viewer, users[0]); err != nil {
		return out, err
	}
	updated, err := mutate(ctx, q, viewer)
	if err != nil {
		return out, err
	}
	unread, err := q.CountUnreadCollaborationNotifications(ctx, viewer)
	if err != nil {
		return out, err
	}
	if err = tx.Commit(ctx); err != nil {
		return out, err
	}
	return CollaborationNotificationBatchResult{UpdatedCount: updated, UnreadCount: unread}, nil
}

func (s *CollaborationService) SetIssueNotificationsState(ctx context.Context, issueID pgtype.UUID, action string) (CollaborationNotificationBatchResult, error) {
	if !issueID.Valid || (action != "read" && action != "archive" && action != "unarchive") {
		return CollaborationNotificationBatchResult{}, collaborationError(http.StatusBadRequest, "invalid_notification_request")
	}
	return s.runBatchNotificationMutation(ctx, func(ctx context.Context, q *db.Queries, viewer pgtype.UUID) (int64, error) {
		switch action {
		case "read":
			return q.MarkCollaborationIssueNotificationsRead(ctx, db.MarkCollaborationIssueNotificationsReadParams{RecipientID: viewer, IssueID: issueID})
		case "archive":
			return q.ArchiveCollaborationIssueNotifications(ctx, db.ArchiveCollaborationIssueNotificationsParams{RecipientID: viewer, IssueID: issueID})
		default:
			return q.UnarchiveCollaborationIssueNotifications(ctx, db.UnarchiveCollaborationIssueNotificationsParams{RecipientID: viewer, IssueID: issueID})
		}
	})
}

func (s *CollaborationService) MarkAllNotificationsRead(ctx context.Context) (CollaborationNotificationBatchResult, error) {
	return s.runBatchNotificationMutation(ctx, func(ctx context.Context, q *db.Queries, viewer pgtype.UUID) (int64, error) {
		return q.MarkAllCollaborationNotificationsRead(ctx, viewer)
	})
}

func (s *CollaborationService) ArchiveReadNotifications(ctx context.Context) (CollaborationNotificationBatchResult, error) {
	return s.runBatchNotificationMutation(ctx, func(ctx context.Context, q *db.Queries, viewer pgtype.UUID) (int64, error) {
		return q.ArchiveReadCollaborationNotifications(ctx, viewer)
	})
}
