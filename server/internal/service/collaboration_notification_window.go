package service

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// A cursor carries a stable center as well as a page boundary. Neither is an
// authority grant: every read rechecks the authenticated recipient and content.
type notificationWindowCursor struct {
	Version   int         `json:"version"`
	ViewerID  pgtype.UUID `json:"viewer_id"`
	View      string      `json:"view"`
	Direction string      `json:"direction"`
	CreatedAt string      `json:"created_at"`
	ID        pgtype.UUID `json:"id"`
	CenterAt  string      `json:"center_at"`
	CenterID  pgtype.UUID `json:"center_id"`
}

type CollaborationNotificationWindow struct {
	WindowVersion  int                             `json:"window_version"`
	View           string                          `json:"view"`
	AnchorID       *pgtype.UUID                    `json:"anchor_id"`
	PositionCursor string                          `json:"position_cursor"`
	NewerCursor    *string                         `json:"newer_cursor"`
	NextCursor     *string                         `json:"next_cursor"`
	Items          []CollaborationNotificationView `json:"items"`
	PinnedItems    []CollaborationNotificationView `json:"pinned_items,omitempty"`
	UnreadCount    int64                           `json:"unread_count"`
}

type CollaborationNotificationWindowQuery struct {
	Limit       int
	View        string
	AnchorID    pgtype.UUID
	Position    string
	NewerCursor string
	Cursor      string
}

func notificationWindowKey() ([]byte, error) {
	secret := auth.JWTSecret()
	if auth.ValidateJWTSecret(string(secret)) != nil {
		return nil, collaborationError(http.StatusServiceUnavailable, "notification_window_unavailable")
	}
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte("collaboration-notification-window-v1"))
	return mac.Sum(nil), nil
}

func notificationWindowCursorValid(c notificationWindowCursor) bool {
	if c.Version != 1 || !informationUUID(&c.ViewerID) || !informationUUID(&c.ID) || !informationUUID(&c.CenterID) {
		return false
	}
	if c.View != "unread" && c.View != "all" && c.View != "archived" && c.View != "snoozed" {
		return false
	}
	if c.Direction != "position" && c.Direction != "newer" && c.Direction != "older" {
		return false
	}
	for _, value := range []string{c.CreatedAt, c.CenterAt} {
		instant, err := time.Parse(time.RFC3339Nano, value)
		if err != nil || inboxEntryTimestamp(instant) != value {
			return false
		}
	}
	return c.Direction != "position" || c.CreatedAt == c.CenterAt && c.ID == c.CenterID
}

func encodeNotificationWindowCursor(c notificationWindowCursor) (string, error) {
	if !notificationWindowCursorValid(c) {
		return "", collaborationError(http.StatusServiceUnavailable, "notification_window_unavailable")
	}
	key, err := notificationWindowKey()
	if err != nil {
		return "", err
	}
	payload, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(payload)
	return "ni1." + base64.RawURLEncoding.EncodeToString(payload) + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}

func decodeNotificationWindowCursor(raw string, viewer pgtype.UUID, view, direction string) (notificationWindowCursor, error) {
	invalid := func() (notificationWindowCursor, error) {
		return notificationWindowCursor{}, collaborationError(http.StatusBadRequest, "invalid_notification_window")
	}
	if len(raw) > 2048 {
		return invalid()
	}
	parts := strings.Split(raw, ".")
	if len(parts) != 3 || parts[0] != "ni1" {
		return invalid()
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || base64.RawURLEncoding.EncodeToString(payload) != parts[1] {
		return invalid()
	}
	signature, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(signature) != sha256.Size || base64.RawURLEncoding.EncodeToString(signature) != parts[2] {
		return invalid()
	}
	var c notificationWindowCursor
	if !strictInformationJSON(payload, &c, "version", "viewer_id", "view", "direction", "created_at", "id", "center_at", "center_id") || !notificationWindowCursorValid(c) || c.ViewerID != viewer || c.View != view || c.Direction != direction {
		return invalid()
	}
	canonical, err := json.Marshal(c)
	if err != nil || !bytes.Equal(payload, canonical) {
		return invalid()
	}
	key, err := notificationWindowKey()
	if err != nil {
		return notificationWindowCursor{}, err
	}
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write(payload)
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return invalid()
	}
	return c, nil
}

func notificationMatchesView(n db.CollaborationNotification, view string, snoozed bool) bool {
	switch view {
	case "unread":
		return !n.ReadAt.Valid && !n.ArchivedAt.Valid && !snoozed
	case "all":
		return !n.ArchivedAt.Valid && !snoozed
	case "archived":
		return n.ArchivedAt.Valid
	case "snoozed":
		return !n.ArchivedAt.Valid && snoozed
	default:
		return false
	}
}

func (s *CollaborationService) NotificationWindow(ctx context.Context, p CollaborationNotificationWindowQuery) (CollaborationNotificationWindow, error) {
	out := CollaborationNotificationWindow{WindowVersion: 1, View: p.View, Items: []CollaborationNotificationView{}}
	selectors := 0
	for _, present := range []bool{p.AnchorID.Valid, p.Position != "", p.NewerCursor != "", p.Cursor != ""} {
		if present {
			selectors++
		}
	}
	if selectors != 1 || p.Limit < 1 || p.Limit > 100 || p.View != "unread" && p.View != "all" && p.View != "archived" && p.View != "snoozed" {
		return out, collaborationError(http.StatusBadRequest, "invalid_notification_query")
	}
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
	var cursor notificationWindowCursor
	if p.AnchorID.Valid {
		anchor, err := q.GetOwnedCollaborationNotification(ctx, db.GetOwnedCollaborationNotificationParams{NotificationID: p.AnchorID, RecipientID: viewer})
		if errors.Is(err, pgx.ErrNoRows) {
			return out, collaborationError(http.StatusNotFound, "not_found")
		}
		if err != nil {
			return out, err
		}
		if !notificationMatchesView(anchor.CollaborationNotification, p.View, anchor.IsSnoozed) {
			return out, collaborationError(http.StatusConflict, "anchor_unavailable")
		}
		at := inboxEntryTimestamp(anchor.CollaborationNotification.CreatedAt.Time)
		cursor = notificationWindowCursor{Version: 1, ViewerID: viewer, View: p.View, Direction: "position", CreatedAt: at, ID: anchor.CollaborationNotification.ID, CenterAt: at, CenterID: anchor.CollaborationNotification.ID}
		out.AnchorID = &anchor.CollaborationNotification.ID
	} else {
		raw, direction := p.Position, "position"
		if p.NewerCursor != "" {
			raw, direction = p.NewerCursor, "newer"
		}
		if p.Cursor != "" {
			raw, direction = p.Cursor, "older"
		}
		cursor, err = decodeNotificationWindowCursor(raw, viewer, p.View, direction)
		if err != nil {
			return out, err
		}
	}
	center := cursor
	center.Direction, center.CreatedAt, center.ID = "position", cursor.CenterAt, cursor.CenterID
	out.PositionCursor, err = encodeNotificationWindowCursor(center)
	if err != nil {
		return out, err
	}
	instant, _ := time.Parse(time.RFC3339Nano, cursor.CreatedAt)
	boundary := pgtype.Timestamptz{Time: instant, Valid: true}
	rows := []db.ListCollaborationNotificationsRow{}
	after := func(at pgtype.Timestamptz, id pgtype.UUID, limit int) ([]db.ListCollaborationNotificationsRow, error) {
		values, err := q.ListCollaborationNotificationsAfter(ctx, db.ListCollaborationNotificationsAfterParams{RecipientID: viewer, View: p.View, AfterAt: at, AfterID: id, RowLimit: int32(limit)})
		converted := make([]db.ListCollaborationNotificationsRow, len(values))
		for i, row := range values {
			converted[i] = db.ListCollaborationNotificationsRow(row)
		}
		return converted, err
	}
	before := func(at pgtype.Timestamptz, id pgtype.UUID, limit int) ([]db.ListCollaborationNotificationsRow, error) {
		return q.ListCollaborationNotifications(ctx, db.ListCollaborationNotificationsParams{RecipientID: viewer, View: p.View, BeforeAt: at, BeforeID: id, RowLimit: int32(limit)})
	}
	switch cursor.Direction {
	case "newer":
		rows, err = after(boundary, cursor.ID, p.Limit)
		slices.Reverse(rows)
	case "older":
		rows, err = before(boundary, cursor.ID, p.Limit)
	default:
		newer, queryErr := after(boundary, cursor.ID, p.Limit+1)
		if queryErr != nil {
			return out, queryErr
		}
		older, queryErr := q.ListCollaborationNotificationsAtOrBefore(ctx, db.ListCollaborationNotificationsAtOrBeforeParams{RecipientID: viewer, View: p.View, CenterAt: boundary, CenterID: cursor.ID, RowLimit: int32(p.Limit + 1)})
		if queryErr != nil {
			return out, queryErr
		}
		olderCount := min((p.Limit+1)/2, len(older))
		newerCount := min(p.Limit-olderCount, len(newer))
		olderCount = min(p.Limit-newerCount, len(older))
		for i := newerCount - 1; i >= 0; i-- {
			rows = append(rows, newer[i])
		}
		for _, row := range older[:olderCount] {
			rows = append(rows, db.ListCollaborationNotificationsRow(row))
		}
	}
	if err != nil {
		return out, err
	}
	if len(rows) > 0 {
		first, last := rows[0].CollaborationNotification, rows[len(rows)-1].CollaborationNotification
		newer, queryErr := after(first.CreatedAt, first.ID, 1)
		if queryErr != nil {
			return out, queryErr
		}
		older, queryErr := before(last.CreatedAt, last.ID, 1)
		if queryErr != nil {
			return out, queryErr
		}
		if len(newer) > 0 {
			next := center
			next.Direction, next.CreatedAt, next.ID = "newer", inboxEntryTimestamp(first.CreatedAt.Time), first.ID
			token, err := encodeNotificationWindowCursor(next)
			if err != nil {
				return out, err
			}
			out.NewerCursor = &token
		}
		if len(older) > 0 {
			next := center
			next.Direction, next.CreatedAt, next.ID = "older", inboxEntryTimestamp(last.CreatedAt.Time), last.ID
			token, err := encodeNotificationWindowCursor(next)
			if err != nil {
				return out, err
			}
			out.NextCursor = &token
		}
	}
	out.UnreadCount, err = q.CountUnreadCollaborationNotifications(ctx, viewer)
	if err != nil {
		return out, err
	}
	fences := make(map[pgtype.UUID]*informationState)
	for _, row := range rows {
		item, err := s.projectNotification(ctx, q, row.CollaborationNotification, row.IssueTitle, row.IssueStatus, row.WorkspaceName, row.CanOpen, collaborationNotificationState{
			workspaceID: row.WorkspaceID, pinnedAt: row.PinnedAt, pinRevision: row.PinRevision,
			snoozedUntil: row.SnoozedUntil, snoozeRevision: row.SnoozeRevision, snoozeNote: row.SnoozeNote,
		}, fences)
		if err != nil {
			return out, err
		}
		out.Items = append(out.Items, item)
	}
	if cursor.Direction == "position" && (p.View == "all" || p.View == "unread") {
		out.PinnedItems, err = s.listPinnedNotifications(ctx, q, viewer, p.View, fences)
		if err != nil {
			return out, err
		}
	}
	if err = tx.Commit(ctx); err != nil {
		return CollaborationNotificationWindow{}, err
	}
	for _, fence := range fences {
		if err = s.informationReadFence(ctx, fence); err != nil {
			return CollaborationNotificationWindow{}, err
		}
	}
	return out, nil
}
