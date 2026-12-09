package handler

import (
	"net/url"
	"reflect"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestUnifiedInboxEntryFindsCompleteCollaborationMinimum(t *testing.T) {
	reader := dbfx.User(t, "Oldest notification reader", "oldest-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
	base := time.Date(2026, 11, 22, 0, 0, 0, 100000, time.UTC)
	ids := make([]string, 0, 121)
	for i := 0; i < 121; i++ {
		id := dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": i + 1,
			"kind": "assigned", "source_kind": "issue", "created_at": base.Add(time.Duration(i/3) * time.Microsecond)})
		ids = append(ids, id)
	}
	sort.Strings(ids[:3])
	read := dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": 122,
		"kind": "assigned", "source_kind": "issue", "created_at": base.Add(time.Hour), "read_at": base.Add(time.Hour)})
	dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": 123,
		"kind": "assigned", "source_kind": "issue", "created_at": base.Add(-time.Hour), "archived_at": base})
	var entry inboxEntryHTTPResponse
	testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry")).Want(200).JSON(&entry)
	oldest, newest := entry.Collaboration.OldestUnread, entry.Collaboration.NewestActive
	if entry.Collaboration.UnreadCount != 121 || entry.Collaboration.ActiveCount != 122 || oldest == nil || uuidToString(oldest.ID) != ids[0] || oldest.AttentionOrder != strconv.FormatInt(base.UnixMicro(), 10) || !oldest.Notification.CanOpen || newest == nil || uuidToString(newest.ID) != read {
		t.Fatalf("entry selected a truncated or unstable candidate: %+v", entry.Collaboration)
	}
	var page service.CollaborationNotificationWindow
	testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&anchor="+ids[0])).Want(200).JSON(&page)
	if len(page.Items) != 50 || uuidToString(page.Items[49].ID) != ids[0] || page.NewerCursor == nil || page.NextCursor != nil || page.AnchorID == nil || uuidToString(*page.AnchorID) != ids[0] || page.WindowVersion != 1 {
		t.Fatalf("oldest notification beyond the latest 50 did not become visible: %+v", page)
	}
	if dbfx.Count(t, "SELECT count(*) FROM collaboration_notification WHERE recipient_user_id=$1 AND read_at IS NULL AND archived_at IS NULL", reader) != 121 {
		t.Fatal("entry or anchor read mutated notification state")
	}
}

func TestCollaborationNotificationWindowPagesBothDirectionsAndRestoresProcessedAnchor(t *testing.T) {
	reader := dbfx.User(t, "Window reader", "window-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
	type item struct {
		id string
		at time.Time
	}
	rows := make([]item, 0, 23)
	base := time.Date(2026, 11, 22, 0, 0, 0, 0, time.UTC)
	for i := 0; i < 23; i++ {
		at := base.Add(time.Duration(i/3) * time.Microsecond)
		id := dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": i + 1, "kind": "assigned", "source_kind": "issue", "created_at": at})
		rows = append(rows, item{id, at})
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].at.Equal(rows[j].at) {
			return rows[i].id > rows[j].id
		}
		return rows[i].at.After(rows[j].at)
	})
	anchor := rows[11].id
	get := func(selector, token string) service.CollaborationNotificationWindow {
		var page service.CollaborationNotificationWindow
		testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&limit=4&"+selector+"="+url.QueryEscape(token))).Want(200).JSON(&page)
		return page
	}
	first := get("anchor", anchor)
	if first.NewerCursor == nil || first.NextCursor == nil || first.PositionCursor == "" {
		t.Fatalf("center lacks both directions: %+v", first)
	}
	ids := func(page service.CollaborationNotificationWindow) []string {
		result := make([]string, 0, len(page.Items))
		for _, row := range page.Items {
			result = append(result, uuidToString(row.ID))
		}
		return result
	}
	got := ids(first)
	for _, direction := range []string{"newer_cursor", "cursor"} {
		page := first
		for pages := 0; ; pages++ {
			if pages > 20 {
				t.Fatal("window cursor did not terminate")
			}
			cursor := page.NextCursor
			if direction == "newer_cursor" {
				cursor = page.NewerCursor
			}
			if cursor == nil {
				break
			}
			page = get(direction, *cursor)
			if page.PositionCursor != first.PositionCursor || page.AnchorID != nil {
				t.Fatal("page changed stable center or revalidated anchor")
			}
			if direction == "newer_cursor" {
				got = append(ids(page), got...)
			} else {
				got = append(got, ids(page)...)
			}
		}
	}
	want := make([]string, 0, len(rows))
	for _, row := range rows {
		want = append(want, row.id)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("bidirectional windows skipped, duplicated or reordered tuples: got %v want %v", got, want)
	}
	dbfx.Exec(t, "UPDATE collaboration_notification SET read_at=now() WHERE id=$1", anchor)
	testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&anchor="+anchor)).Want(409)
	refreshed := get("position", first.PositionCursor)
	if strings.Contains(strings.Join(ids(refreshed), ","), anchor) || refreshed.UnreadCount != 22 {
		t.Fatal("processed anchor still appears in unread window")
	}
	dbfx.Exec(t, "UPDATE collaboration_notification SET archived_at=now() WHERE recipient_user_id=$1", reader)
	empty := get("position", first.PositionCursor)
	if len(empty.Items) != 0 || empty.NewerCursor != nil || empty.NextCursor != nil || empty.UnreadCount != 0 {
		t.Fatalf("processed window did not become a truthful stable empty window: %+v", empty)
	}
}

func TestCollaborationNotificationWindowRejectsForeignMalformedAndCrossScopeTokens(t *testing.T) {
	reader := dbfx.User(t, "Window token reader", "token-"+uuid.NewString()+"@example.test")
	other := dbfx.User(t, "Other token reader", "token-other-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	base := time.Date(2026, 11, 22, 0, 0, 0, 0, time.UTC)
	var anchor string
	for i := 0; i < 3; i++ {
		id := dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": i + 1, "kind": "assigned", "source_kind": "issue", "created_at": base.Add(time.Duration(i) * time.Second)})
		if i == 1 {
			anchor = id
		}
	}
	var first service.CollaborationNotificationWindow
	testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&limit=1&anchor="+anchor)).Want(200).JSON(&first)
	if first.NextCursor == nil || first.NewerCursor == nil {
		t.Fatal("token fixture lacks directions")
	}
	for _, id := range []string{anchor, uuid.NewString()} {
		var body struct{ Code string }
		testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(other, "/api/me/collaboration-notifications?view=unread&anchor="+id)).Want(404).JSON(&body)
		if body.Code != "not_found" {
			t.Fatalf("foreign and missing anchor rejection differs: %+v", body)
		}
	}
	for _, query := range []string{
		"anchor=" + anchor,
		"view=unread&anchor=" + anchor + "&cursor=" + *first.NextCursor,
		"view=unread&anchor=" + anchor + "&anchor=" + anchor,
		"view=unread&anchor=",
		"view=unread&anchor=" + anchor + "&limit=101",
		"view=unread&anchor=" + anchor + "&limit=0",
		"view=unread&position=" + *first.NextCursor,
		"view=unread&cursor=" + first.PositionCursor,
		"view=unread&newer_cursor=" + *first.NextCursor,
		"view=all&position=" + first.PositionCursor,
		"view=unread&position=" + first.PositionCursor + "x",
		"view=unread&position=" + strings.Repeat("x", 2049),
		"view=unread&position=" + first.PositionCursor + "&unknown=1",
	} {
		t.Run(query[:min(len(query), 50)], func(t *testing.T) {
			testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?"+query)).Want(400)
		})
	}
	testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(other, "/api/me/collaboration-notifications?view=unread&position="+first.PositionCursor)).Want(400)
}

func TestUnifiedInboxAndWindowRedactRevokedNotificationTargets(t *testing.T) {
	reader := dbfx.User(t, "Revoked window reader", "revoked-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
	comment := dbfx.Comment(t, issue, "ENTRY_PRIVATE_COMMENT")
	id := dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": 1, "kind": "comment_created", "source_kind": "comment", "source_id": comment})
	var before service.CollaborationNotificationWindow
	testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&anchor="+id)).Want(200).JSON(&before)
	if len(before.Items) != 1 || !before.Items[0].CanOpen || uuidToString(before.Items[0].SourceID) != comment {
		t.Fatal("authorized window lost exact comment target")
	}
	dbfx.Exec(t, "UPDATE issue_participant SET revoked_at=now(),epoch=epoch+1 WHERE issue_id=$1 AND user_id=$2", issue, reader)
	var entry inboxEntryHTTPResponse
	result := testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry")).Want(200).JSON(&entry)
	if entry.Collaboration.OldestUnread == nil || entry.Collaboration.UnreadCount != 1 {
		t.Fatal("denied notification record vanished")
	}
	var window service.CollaborationNotificationWindow
	windowResult := testutil.Call(t, testHandler.ListCollaborationNotifications, inboxAccountRequest(reader, "/api/me/collaboration-notifications?view=unread&position="+before.PositionCursor)).Want(200).JSON(&window)
	if len(window.Items) != 1 {
		t.Fatal("revoked stable window lost safe notification")
	}
	for _, item := range []service.CollaborationNotificationView{entry.Collaboration.OldestUnread.Notification, window.Items[0]} {
		if item.CanOpen || item.IssueID.Valid || item.SourceID.Valid || item.IssueTitle != nil || item.RunID != nil || item.InformationHandoffID != nil || item.InformationPreview != nil {
			t.Fatalf("denied notification exposed target: %+v", item)
		}
	}
	for _, body := range []string{result.Body.String(), windowResult.Body.String()} {
		if strings.Contains(body, issue) || strings.Contains(body, comment) || strings.Contains(body, "Protected collaboration") {
			t.Fatal("safe entry/window serialized private identifiers or title")
		}
	}
}
