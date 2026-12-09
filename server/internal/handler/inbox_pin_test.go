package handler

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/events"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func (f snoozeFixture) pinRequest(body any) *http.Request {
	req := testutil.WithHeaders(testutil.JSONRequest(http.MethodPut, "/api/inbox/"+f.item+"/pin", body),
		"X-User-ID", testUserID, "X-Workspace-ID", f.workspace)
	return testutil.WithURLParams(req, "id", f.item)
}

func (f snoozeFixture) pin(t *testing.T, pinned bool, revision int64) InboxPinReceipt {
	t.Helper()
	var receipt InboxPinReceipt
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), f.pinRequest(map[string]any{
		"pinned": pinned, "expected_revision": revision,
	})).Want(http.StatusOK).JSON(&receipt)
	if receipt.WorkspaceID != f.workspace || receipt.PinRevision != revision+1 || (receipt.PinnedAt != nil) != pinned {
		t.Fatalf("pin receipt does not confirm requested operation: %+v", receipt)
	}
	return receipt
}

func TestInboxPinGroupProjectionAndPersonalIsolation(t *testing.T) {
	f := newSnoozeFixture(t, false)
	var beforeStatus string
	dbfx.QueryRow(t, "SELECT status FROM issue WHERE id=$1", f.issue).Scan(&beforeStatus)
	otherUser := dbfx.User(t, "Other pin owner", "pin-other-"+uuid.NewString()+"@example.test")
	dbfx.Member(t, f.workspace, otherUser, "member")
	otherNotice := dbfx.Insert(t, "inbox_item", testutil.Cols{"workspace_id": f.workspace, "recipient_type": "member",
		"recipient_id": otherUser, "issue_id": f.issue, "type": "status_changed", "title": "Same issue, different recipient"})
	standalone := dbfx.Insert(t, "inbox_item", testutil.Cols{"workspace_id": f.workspace, "recipient_type": "member",
		"recipient_id": testUserID, "type": "triage", "title": "Independent notification"})

	first := f.pin(t, true, 0)
	if first.GroupKind != "issue" || first.GroupID != f.issue {
		t.Fatalf("pin is not issue-grouped: %+v", first)
	}
	second := f.pin(t, true, 1)
	if *first.PinnedAt != *second.PinnedAt {
		t.Fatal("repeated pin changed its ordering timestamp")
	}
	newest := dbfx.Insert(t, "inbox_item", testutil.Cols{"workspace_id": f.workspace, "recipient_type": "member",
		"recipient_id": testUserID, "issue_id": f.issue, "type": "new_comment", "title": "New representative"})
	items := f.list(t, testHandler.ListInbox)
	var pinned int
	for _, item := range items {
		if item.IssueID != nil && *item.IssueID == f.issue {
			pinned++
			if item.PinnedAt == nil || *item.PinnedAt != *first.PinnedAt || item.PinRevision != 2 || item.Read {
				t.Fatalf("group projection changed pin or read: %+v", item)
			}
		} else if item.PinnedAt != nil || item.PinRevision != 0 {
			t.Fatalf("unrelated item inherited pin: %+v", item)
		}
	}
	if pinned != 2 || items[0].ID != newest {
		t.Fatal("new notification did not retain pin with existing server activity order")
	}
	var otherItems []InboxItemResponse
	otherRequest := testutil.WithHeaders(inboxRequest(http.MethodGet, "/api/inbox", f.workspace), "X-User-ID", otherUser)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ListInbox), otherRequest).Want(200).JSON(&otherItems)
	if len(otherItems) != 1 || otherItems[0].ID != otherNotice || otherItems[0].PinnedAt != nil {
		t.Fatal("pin leaked to another recipient")
	}
	standaloneFixture := snoozeFixture{workspace: f.workspace, item: standalone}
	standalonePin := standaloneFixture.pin(t, true, 0)
	if standalonePin.GroupKind != "item" || standalonePin.GroupID != standalone {
		t.Fatalf("standalone pin identity: %+v", standalonePin)
	}
	f.pin(t, false, 2)
	for _, item := range f.list(t, testHandler.ListInbox) {
		if item.IssueID != nil && *item.IssueID == f.issue && (item.PinnedAt != nil || item.PinRevision != 3) {
			t.Fatal("unpin did not clear every group sibling")
		}
	}
	var afterStatus string
	dbfx.QueryRow(t, "SELECT status FROM issue WHERE id=$1", f.issue).Scan(&afterStatus)
	if beforeStatus != afterStatus {
		t.Fatal("pin changed issue status")
	}
}

func TestInboxPinValidationOwnershipAndConflict(t *testing.T) {
	f := newSnoozeFixture(t, true)
	for _, body := range []any{
		map[string]any{}, map[string]any{"pinned": true}, map[string]any{"expected_revision": 0},
		map[string]any{"pinned": nil, "expected_revision": 0},
		map[string]any{"pinned": "true", "expected_revision": 0},
		map[string]any{"pinned": true, "expected_revision": -1},
		map[string]any{"pinned": true, "expected_revision": 0.5},
		map[string]any{"pinned": true, "expected_revision": 0, "recipient_id": testUserID},
	} {
		testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), f.pinRequest(body)).Want(400)
	}
	trailing := f.pinRequest(nil)
	trailing.Body = io.NopCloser(strings.NewReader(`{"pinned":true,"expected_revision":0} {}`))
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), trailing).Want(400)
	invalidID := testutil.WithURLParams(f.pinRequest(map[string]any{"pinned": true, "expected_revision": 0}), "id", "not-a-uuid")
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), invalidID).Want(400)
	other := dbfx.User(t, "Other pin recipient", "pin-owner-"+uuid.NewString()+"@example.test")
	dbfx.Member(t, f.workspace, other, "member")
	req := testutil.WithHeaders(f.pinRequest(map[string]any{"pinned": true, "expected_revision": 0}), "X-User-ID", other)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), req).Want(404)
	otherWorkspace := dbfx.Workspace(t, "Other pin workspace", "pin-ws-"+uuid.NewString())
	dbfx.Member(t, otherWorkspace, testUserID, "owner")
	req = testutil.WithHeaders(f.pinRequest(map[string]any{"pinned": true, "expected_revision": 0}), "X-Workspace-ID", otherWorkspace)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), req).Want(404)
	if dbfx.Count(t, "SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1", f.workspace) != 0 {
		t.Fatal("rejected pin created personal state")
	}
	first := f.pin(t, true, 0)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.SetInboxPin), f.pinRequest(map[string]any{"pinned": false, "expected_revision": 0})).Want(409)
	items := f.list(t, testHandler.ListInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || *items[0].PinnedAt != *first.PinnedAt || items[0].PinRevision != 1 || !items[0].Read {
		t.Fatal("stale pin overwrote current state")
	}
}

func TestInboxPinPreservesSnoozeUndoAndOverdueMarker(t *testing.T) {
	f := newSnoozeFixture(t, true)
	snooze := f.snooze(t, 0)
	pin := f.pin(t, true, 0)
	items := f.list(t, testHandler.ListSnoozedInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || *items[0].PinnedAt != *pin.PinnedAt ||
		items[0].SnoozeRevision != snooze.Revision || !items[0].Read {
		t.Fatal("pin changed future snooze or read state")
	}
	testutil.Call(t, inboxWorkspaceHandler(testHandler.UndoInboxSnooze), f.request("snooze/undo", map[string]any{"undo_token": *snooze.UndoToken})).Want(200)
	items = f.list(t, testHandler.ListInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || *items[0].PinnedAt != *pin.PinnedAt || !items[0].Read {
		t.Fatal("snooze undo lost pin or read state")
	}
	second := f.snooze(t, items[0].SnoozeRevision)
	dbfx.Exec(t, "UPDATE inbox_snooze SET snoozed_until=now()-interval '1 minute' WHERE workspace_id=$1", f.workspace)
	f.pin(t, false, 1)
	if dbfx.Count(t, "SELECT count(*) FROM inbox_item WHERE id=$1 AND read=true", f.item) != 1 ||
		dbfx.Count(t, "SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND revision=$2 AND snoozed_until IS NOT NULL AND undo_token IS NOT NULL", f.workspace, second.Revision) != 1 {
		t.Fatal("pin consumed overdue reminder or invalidated its undo")
	}
	f.pin(t, true, 2)
	if err := testHandler.expireInboxSnoozesOnce(context.Background()); err != nil {
		t.Fatal(err)
	}
	items = f.list(t, testHandler.ListInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || items[0].Read || items[0].PinRevision != 3 {
		t.Fatal("reminder expiry did not preserve pin")
	}
}

func TestInboxPinSurvivesArchiveRestoreAndBatchUndo(t *testing.T) {
	f := newSnoozeFixture(t, false)
	pin := f.pin(t, true, 0)
	var archived InboxItemResponse
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ArchiveInboxItem), f.request("archive", nil)).Want(200).JSON(&archived)
	if archived.PinnedAt == nil || *archived.PinnedAt != *pin.PinnedAt || archived.Read || !archived.Archived {
		t.Fatal("single archive projection lost pin or changed read")
	}
	items := f.list(t, testHandler.ListArchivedInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || *items[0].PinnedAt != *pin.PinnedAt {
		t.Fatal("archive list lost pin")
	}
	f.pin(t, false, 1)
	pin = f.pin(t, true, 2)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.UnarchiveInboxItem), f.request("unarchive", nil)).Want(200)
	var receipt struct {
		Token string `json:"undo_token"`
	}
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ArchiveAllInbox), inboxRequest(http.MethodPost, "/api/inbox/archive-all", f.workspace)).Want(200).JSON(&receipt)
	if receipt.Token == "" {
		t.Fatal("pinned message was exempted from archive-all")
	}
	request := testutil.WithURLParams(inboxRequest(http.MethodPost, "/api/inbox/archive-batches/"+receipt.Token+"/undo", f.workspace), "batch", receipt.Token)
	testutil.Call(t, inboxWorkspaceHandler(testHandler.UndoInboxBatchArchive), request).Want(200)
	items = f.list(t, testHandler.ListInbox)
	if len(items) != 1 || items[0].PinnedAt == nil || *items[0].PinnedAt != *pin.PinnedAt || items[0].PinRevision != 3 || items[0].Read {
		t.Fatal("batch archive/undo lost pin or changed read")
	}
}

func TestInboxPinPublishesOnlyCommittedPrivateInvalidation(t *testing.T) {
	f := newSnoozeFixture(t, false)
	h := *testHandler
	h.Bus = events.New()
	var emitted []events.Event
	h.Bus.SubscribeAll(func(event events.Event) {
		emitted = append(emitted, event)
		if count := dbfx.Count(t, "SELECT count(*) FROM inbox_snooze WHERE workspace_id=$1 AND pin_revision=1 AND pinned_at IS NOT NULL", f.workspace); count != 1 {
			t.Error("pin event was published before commit")
		}
	})
	testutil.Call(t, inboxWorkspaceHandler(h.SetInboxPin), f.pinRequest(map[string]any{"pinned": true, "expected_revision": 0})).Want(200)
	testutil.Call(t, inboxWorkspaceHandler(h.SetInboxPin), f.pinRequest(map[string]any{"pinned": false, "expected_revision": 0})).Want(409)
	if len(emitted) != 1 || emitted[0].Type != protocol.EventInboxUpdated || emitted[0].WorkspaceID != f.workspace {
		t.Fatalf("unexpected pin events: %+v", emitted)
	}
	payload, ok := emitted[0].Payload.(map[string]any)
	if !ok || payload["recipient_id"] != testUserID || payload["group_id"] != f.issue ||
		payload["recipient_type"] != "member" || payload["title"] != nil || payload["body"] != nil {
		t.Fatalf("pin event lost private routing or leaked content: %+v", payload)
	}
}
