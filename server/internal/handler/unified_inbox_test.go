package handler

import (
	"net/http"
	"strconv"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

type inboxEntryHTTPResponse struct {
	EntryVersion  int                                                                `json:"entry_version"`
	EvaluatedAt   string                                                             `json:"evaluated_at"`
	Workspace     workspaceInboxEntryResponse                                        `json:"workspace"`
	Collaboration service.InboxEntrySource[service.CollaborationInboxEntryCandidate] `json:"collaboration"`
}

func inboxAccountRequest(actor, path string) *http.Request {
	r := newRequest(http.MethodGet, path, nil)
	r.Header.Set("X-Workspace-ID", "invalid-ambient-workspace")
	return r.WithContext(auth.WithAuthenticatedPrincipal(r.Context(), auth.AuthenticatedPrincipal{UserID: actor, Kind: auth.CredentialJWT}))
}

func TestUnifiedInboxEntryRepresentativesPrecisionSnoozeAndIsolation(t *testing.T) {
	reader := dbfx.User(t, "Entry reader", "entry-"+uuid.NewString()+"@example.test")
	dbfx.Member(t, testWorkspaceID, reader, "member")
	workspace2 := dbfx.Workspace(t, "Other entry workspace", "entry-"+uuid.NewString())
	dbfx.Member(t, workspace2, reader, "member")
	base := time.Now().UTC().Truncate(time.Hour).Add(-24 * time.Hour)
	insert := func(cols testutil.Cols) string {
		values := testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader, "type": "new_comment", "title": "Entry fixture", "created_at": base}
		for k, v := range cols {
			values[k] = v
		}
		return dbfx.Insert(t, "inbox_item", values)
	}
	covered := dbfx.Issue(t, "New read representative covers old unread")
	insert(testutil.Cols{"issue_id": covered, "created_at": base.Add(-time.Hour)})
	insert(testutil.Cols{"issue_id": covered, "read": true})
	// Select the newest representative before filtering by its read state.
	tied := dbfx.Issue(t, "Identical timestamp representative")
	insert(testutil.Cols{"id": "00000000-0000-4000-8000-000000000001", "issue_id": tied, "created_at": base.Add(-time.Hour)})
	insert(testutil.Cols{"id": "00000000-0000-4000-8000-000000000002", "issue_id": tied, "created_at": base.Add(-time.Hour), "read": true})
	precise := base.Add(100 * time.Microsecond)
	target := insert(testutil.Cols{"created_at": precise})
	later := insert(testutil.Cols{"created_at": base.Add(200 * time.Microsecond)})
	dbfx.InsertNoID(t, "inbox_snooze", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader, "group_kind": "item", "group_id": later, "pinned_at": base.Add(time.Hour), "pin_revision": 1}, "workspace_id=$1 AND recipient_id=$2 AND group_id=$3", testWorkspaceID, reader, later)
	due := insert(testutil.Cols{"created_at": base.Add(-time.Hour), "read": true})
	dueAt := base.Add(time.Hour)
	dbfx.InsertNoID(t, "inbox_snooze", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader, "group_kind": "item", "group_id": due, "snoozed_until": dueAt, "revision": 1}, "workspace_id=$1 AND recipient_id=$2 AND group_id=$3", testWorkspaceID, reader, due)
	future := insert(testutil.Cols{"created_at": base.Add(-2 * time.Hour)})
	dbfx.InsertNoID(t, "inbox_snooze", testutil.Cols{"workspace_id": testWorkspaceID, "recipient_type": "member", "recipient_id": reader, "group_kind": "item", "group_id": future, "snoozed_until": time.Now().Add(time.Hour), "revision": 1}, "workspace_id=$1 AND recipient_id=$2 AND group_id=$3", testWorkspaceID, reader, future)
	insert(testutil.Cols{"archived": true, "created_at": base.Add(-3 * time.Hour)})
	insert(testutil.Cols{"recipient_id": testUserID, "created_at": base.Add(-4 * time.Hour)})
	other := insert(testutil.Cols{"workspace_id": workspace2, "created_at": base.Add(-5 * time.Hour)})
	for i := 0; i < 2; i++ {
		var entry inboxEntryHTTPResponse
		result := testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry?workspace_id="+testWorkspaceID)).Want(200).JSON(&entry)
		if entry.EntryVersion != 1 || entry.Workspace.Status != "ready" || entry.Workspace.WorkspaceID == nil || *entry.Workspace.WorkspaceID != testWorkspaceID || entry.Workspace.ActiveCount != 5 || entry.Workspace.UnreadCount != 3 {
			t.Fatalf("wrong grouped entry projection: %+v", entry)
		}
		oldest, newest := entry.Workspace.OldestUnread, entry.Workspace.NewestActive
		if oldest == nil || oldest.Item.ID != target || oldest.GroupKind != "item" || uuidToString(oldest.GroupID) != target || oldest.AttentionOrder != strconv.FormatInt(precise.UnixMicro(), 10) {
			t.Fatalf("entry lost precision or selected a pinned/covered notice: %+v", oldest)
		}
		created, err := time.Parse(time.RFC3339Nano, oldest.Item.CreatedAt)
		if err != nil || !created.Equal(precise) {
			t.Fatalf("canonical inbox row truncated database precision: %q", oldest.Item.CreatedAt)
		}
		if newest == nil || newest.Item.ID != due || newest.Item.Read || newest.AttentionOrder != strconv.FormatInt(dueAt.UnixMicro(), 10) {
			t.Fatalf("overdue projection did not use reappearance time: %+v", newest)
		}
		if result.Header().Get("Cache-Control") != "no-store" || result.Header().Get("Referrer-Policy") != "no-referrer" {
			t.Fatal("entry lost private-response headers")
		}
		if _, err := time.Parse(time.RFC3339Nano, entry.EvaluatedAt); err != nil {
			t.Fatal(err)
		}
	}
	var count struct {
		Count int64 `json:"count"`
	}
	testutil.Call(t, inboxWorkspaceHandler(testHandler.CountUnreadInbox), testutil.WithHeaders(inboxRequest(http.MethodGet, "/api/inbox/count", testWorkspaceID), "X-User-ID", reader)).Want(200).JSON(&count)
	if count.Count != 3 {
		t.Fatalf("entry and existing unread count disagree: %+v", count)
	}
	if dbfx.Count(t, "SELECT count(*) FROM inbox_item WHERE id=$1 AND read=true", due) != 1 || dbfx.Count(t, "SELECT count(*) FROM inbox_snooze WHERE group_id=$1 AND snoozed_until IS NOT NULL", due) != 1 {
		t.Fatal("entry read consumed overdue state")
	}
	var second inboxEntryHTTPResponse
	testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry?workspace_id="+workspace2)).Want(200).JSON(&second)
	if second.Workspace.UnreadCount != 1 || second.Workspace.OldestUnread == nil || second.Workspace.OldestUnread.Item.ID != other {
		t.Fatalf("explicit workspace did not isolate source: %+v", second.Workspace)
	}
}

func TestUnifiedInboxEntryAccountOnlyAndInvalidWorkspace(t *testing.T) {
	reader := dbfx.User(t, "Account-only entry reader", "entry-only-"+uuid.NewString()+"@example.test")
	var entry inboxEntryHTTPResponse
	testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry")).Want(200).JSON(&entry)
	if entry.Workspace.Status != "not_applicable" || entry.Workspace.WorkspaceID != nil || entry.Workspace.OldestUnread != nil || entry.Workspace.NewestActive != nil || entry.Workspace.ActiveCount != 0 || entry.Workspace.UnreadCount != 0 || entry.Collaboration.Status != "ready" || entry.Collaboration.UnreadCount != 0 || entry.Collaboration.ActiveCount != 0 || entry.Collaboration.OldestUnread != nil {
		t.Fatalf("account-only empty sources are not explicit: %+v", entry)
	}
	for _, workspace := range []string{testWorkspaceID, uuid.NewString()} {
		var body struct{ Code string }
		testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry?workspace_id="+workspace)).Want(403).JSON(&body)
		if body.Code != "workspace_unavailable" {
			t.Fatalf("workspace rejection changed: %+v", body)
		}
	}
	for _, query := range []string{"workspace_id=", "workspace_id=bad", "workspace_id=" + testWorkspaceID + "&workspace_id=" + testWorkspaceID, "unexpected=1"} {
		testutil.Call(t, testHandler.GetUnifiedInboxEntry, inboxAccountRequest(reader, "/api/me/inbox-entry?"+query)).Want(400)
	}
}
