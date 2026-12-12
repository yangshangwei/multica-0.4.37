package handler

import (
	"net/http"
	"net/url"
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationIssueInboxPinAndSnoozeSharePersonalIssueState(t *testing.T) {
	reader := dbfx.User(t, "External inbox state reader", "external-state-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
	notification := dbfx.Insert(t, "collaboration_notification", testutil.Cols{
		"recipient_user_id": reader, "issue_id": issue, "event_seq": 1, "kind": "assigned", "source_kind": "issue",
		"read_at": testutil.Raw("now()-interval '1 hour'"),
	})

	request := func(method, suffix string, body any) *http.Request {
		r := newRequest(method, "/api/me/collaboration-notifications/issues/"+issue+suffix, body)
		r = withURLParam(r, "issueId", issue)
		return r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: reader, Kind: auth.CredentialJWT}))
	}

	var pin InboxPinReceipt
	testutil.Call(t, testHandler.SetCollaborationIssueInboxPin, request(http.MethodPut, "/pin", map[string]any{
		"pinned": true, "expected_revision": 0,
	})).Want(http.StatusOK).JSON(&pin)
	if pin.WorkspaceID != testWorkspaceID || pin.GroupKind != "issue" || pin.GroupID != issue || pin.PinnedAt == nil || pin.PinRevision != 1 {
		t.Fatalf("unexpected collaboration pin receipt: %+v", pin)
	}
	if dbfx.Count(t, `SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND recipient_id=$2 AND group_kind='issue' AND group_id=$3 AND pin_revision=1 AND pinned_at IS NOT NULL`, testWorkspaceID, reader, issue) != 1 {
		t.Fatal("collaboration pin was not stored in the shared inbox issue state")
	}

	until := time.Now().Add(time.Hour).UTC().Truncate(time.Microsecond)
	var snooze InboxSnoozeReceipt
	testutil.Call(t, testHandler.SnoozeCollaborationIssueInbox, request(http.MethodPost, "/snooze", map[string]any{
		"snoozed_until": until.Format(time.RFC3339Nano), "expected_revision": 0, "note": "Review later",
	})).Want(http.StatusOK).JSON(&snooze)
	if snooze.WorkspaceID != testWorkspaceID || snooze.GroupKind != "issue" || snooze.GroupID != issue || snooze.Revision != 1 ||
		snooze.UndoToken == nil || snooze.SnoozedUntil == nil || snooze.SnoozeNote == nil || *snooze.SnoozeNote != "Review later" {
		t.Fatalf("unexpected collaboration snooze receipt: %+v", snooze)
	}
	if dbfx.Count(t, `SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND recipient_id=$2 AND group_kind='issue' AND group_id=$3 AND pin_revision=1 AND revision=1 AND pinned_at IS NOT NULL AND snoozed_until IS NOT NULL`, testWorkspaceID, reader, issue) != 1 {
		t.Fatal("collaboration snooze changed pin state or missed the shared issue state")
	}

	var unsnoozed InboxSnoozeReceipt
	testutil.Call(t, testHandler.UnsnoozeCollaborationIssueInbox, request(http.MethodPost, "/unsnooze", map[string]any{"expected_revision": 1})).Want(http.StatusOK).JSON(&unsnoozed)
	if unsnoozed.SnoozedUntil != nil || unsnoozed.Revision != 2 || unsnoozed.UndoToken == nil {
		t.Fatalf("unexpected manual reminder receipt: %+v", unsnoozed)
	}
	if dbfx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE id=$1 AND read_at IS NULL`, notification) != 1 {
		t.Fatal("manual reminder did not restore collaboration task as unread")
	}

	var undone InboxSnoozeReceipt
	testutil.Call(t, testHandler.UndoCollaborationIssueInboxSnooze, request(http.MethodPost, "/snooze/undo", map[string]any{"undo_token": *unsnoozed.UndoToken})).Want(http.StatusOK).JSON(&undone)
	if undone.SnoozedUntil == nil || undone.Revision != 3 {
		t.Fatalf("undo did not restore the prior snooze: %+v", undone)
	}
	if dbfx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE id=$1 AND read_at IS NOT NULL`, notification) != 1 {
		t.Fatal("undo did not restore the prior collaboration read state")
	}
	if dbfx.Count(t, `SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND recipient_id=$2 AND group_id=$3 AND pinned_at IS NOT NULL AND pin_revision=1`, testWorkspaceID, reader, issue) != 1 {
		t.Fatal("snooze and undo lost the shared task pin")
	}
}

func TestCollaborationIssueInboxStateRequiresActiveOwnedTask(t *testing.T) {
	reader := dbfx.User(t, "Removed inbox state reader", "removed-state-"+uuid.NewString()+"@example.test")
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
	dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": 1, "kind": "assigned", "source_kind": "issue"})
	dbfx.Exec(t, `UPDATE issue_participant SET revoked_at=now(),epoch=epoch+1 WHERE issue_id=$1 AND user_id=$2`, issue, reader)
	r := withURLParam(newRequest(http.MethodPut, "/api/me/collaboration-notifications/issues/"+issue+"/pin", map[string]any{"pinned": true, "expected_revision": 0}), "issueId", issue)
	r = r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: reader, Kind: auth.CredentialJWT}))
	testutil.Call(t, testHandler.SetCollaborationIssueInboxPin, r).Want(http.StatusNotFound)
	if dbfx.Count(t, `SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND recipient_id=$2 AND group_id=$3`, testWorkspaceID, reader, issue) != 0 {
		t.Fatal("rejected participant created shared inbox state")
	}
}

// The list, badge and bulk actions treat a snoozed collaboration task like the
// workspace inbox does: hidden from Unread/All, counted only in Snoozed.
func TestCollaborationNotificationListsHonorSharedPinAndSnooze(t *testing.T) {
	reader := dbfx.User(t, "Pinned list reader", "pinned-list-"+uuid.NewString()+"@example.test")
	pinned, snoozed, plain := collaborationBoundaryIssue(t, testWorkspaceID), collaborationBoundaryIssue(t, testWorkspaceID), collaborationBoundaryIssue(t, testWorkspaceID)
	at := time.Date(2026, time.November, 22, 0, 0, 0, 0, time.UTC)
	ids := map[string]string{}
	for index, issue := range []string{pinned, snoozed, plain} {
		dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": reader}, "issue_id=$1 AND user_id=$2", issue, reader)
		ids[issue] = dbfx.Insert(t, "collaboration_notification", testutil.Cols{"recipient_user_id": reader, "issue_id": issue, "event_seq": 1,
			"kind": "assigned", "source_kind": "issue", "created_at": at.Add(time.Duration(index) * time.Minute)})
	}
	dbfx.Insert(t, "inbox_snooze", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader,
		"group_kind": "issue", "group_id": pinned, "pinned_at": at, "pin_revision": 1})
	dbfx.Insert(t, "inbox_snooze", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader,
		"group_kind": "issue", "group_id": snoozed, "revision": 2, "snoozed_until": testutil.Raw("now()+interval '1 day'"), "note": "After launch"})

	type listPage struct {
		collaborationNotificationHTTPPage
		PinnedItems []service.CollaborationNotificationView `json:"pinned_items"`
	}
	list := func(query string) listPage {
		r := newRequest(http.MethodGet, "/api/me/collaboration-notifications?"+query, nil)
		r = r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: reader, Kind: auth.CredentialJWT}))
		var page listPage
		testutil.Call(t, testHandler.ListCollaborationNotifications, r).Want(http.StatusOK).JSON(&page)
		return page
	}
	itemIDs := func(items []service.CollaborationNotificationView) []string {
		out := make([]string, 0, len(items))
		for _, item := range items {
			out = append(out, uuidToString(item.ID))
		}
		return out
	}

	unread := list("view=unread&limit=1")
	if unread.UnreadCount != 2 {
		t.Fatalf("snoozed task stayed in the unread badge: %d", unread.UnreadCount)
	}
	if got := itemIDs(unread.Items); !reflect.DeepEqual(got, []string{ids[plain]}) {
		t.Fatalf("unread page = %v, want only the newest unsnoozed task", got)
	}
	if got := itemIDs(unread.PinnedItems); !reflect.DeepEqual(got, []string{ids[pinned]}) {
		t.Fatalf("first page did not carry the pin beyond its limit: %v", got)
	}
	if item := unread.PinnedItems[0]; item.PinnedAt == nil || item.PinRevision == nil || *item.PinRevision != 1 || item.SnoozedUntil != nil {
		t.Fatalf("pinned representative lost its personal state: %+v", item)
	}
	if next := list("view=unread&limit=1&cursor=" + url.QueryEscape(*unread.NextCursor)); len(next.PinnedItems) != 0 {
		t.Fatal("older pages repeated the pinned representatives")
	}

	all := list("view=all")
	if got := itemIDs(all.Items); !reflect.DeepEqual(got, []string{ids[plain], ids[pinned]}) {
		t.Fatalf("all view = %v, want the snoozed task hidden", got)
	}
	parked := list("view=snoozed")
	if got := itemIDs(parked.Items); !reflect.DeepEqual(got, []string{ids[snoozed]}) {
		t.Fatalf("snoozed view = %v", got)
	}
	if item := parked.Items[0]; item.SnoozedUntil == nil || item.SnoozeRevision == nil || *item.SnoozeRevision != 2 ||
		item.SnoozeNote == nil || *item.SnoozeNote != "After launch" || len(parked.PinnedItems) != 0 {
		t.Fatalf("snoozed row lost its reminder state: %+v", item)
	}

	r := newRequest(http.MethodPost, "/api/me/collaboration-notifications/read-all", nil)
	r = r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: reader, Kind: auth.CredentialJWT}))
	testutil.Call(t, testHandler.ReadAllCollaborationNotifications, r).Want(http.StatusOK)
	if dbfx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE id=$1 AND read_at IS NULL`, ids[snoozed]) != 1 {
		t.Fatal("mark all read consumed a snoozed task before its reminder")
	}

	// Personal state never describes a row its recipient can no longer open.
	dbfx.Exec(t, `UPDATE issue_participant SET revoked_at=now(),epoch=epoch+1 WHERE issue_id=$1 AND user_id=$2`, pinned, reader)
	if after := list("view=all"); len(after.PinnedItems) != 0 {
		t.Fatalf("revoked participant still received a pinned representative: %+v", after.PinnedItems)
	}
}
