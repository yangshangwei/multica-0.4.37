package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/middleware"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func inboxRequest(method, path, workspaceID string) *http.Request {
	return testutil.WithHeaders(
		testutil.JSONRequest(method, path, nil),
		"X-User-ID", testUserID,
		"X-Workspace-ID", workspaceID,
	)
}

func inboxWorkspaceHandler(handler http.HandlerFunc) http.HandlerFunc {
	return middleware.RequireWorkspaceMember(testHandler.Queries)(handler).ServeHTTP
}

func TestListInboxProjectsCurrentIssueStatusAndPriority(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Inbox filter projections", "inbox-filter-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	issueID := dbfx.Issue(t, "Filtered issue", testutil.Cols{
		"workspace_id": workspaceID,
		"status":       "in_review",
		"priority":     "high",
	})
	agentID := dbfx.Agent(t, "Inbox projection agent", "")
	dbfx.Task(t, agentID, testutil.Cols{
		"issue_id":   issueID,
		"runtime_id": testRuntimeID,
		"status":     "failed",
		"created_at": testutil.Raw("now() - interval '1 minute'"),
	})
	dbfx.Task(t, agentID, testutil.Cols{
		"id":         "00000000-0000-4000-8000-000000000001",
		"issue_id":   issueID,
		"runtime_id": testRuntimeID,
		"status":     "failed",
		"created_at": testutil.Raw("now()"),
	})
	dbfx.Task(t, agentID, testutil.Cols{
		"id":         "00000000-0000-4000-8000-000000000002",
		"issue_id":   issueID,
		"runtime_id": testRuntimeID,
		"status":     "completed",
		"created_at": testutil.Raw("now()"),
	})
	dbfx.Task(t, agentID, testutil.Cols{
		"issue_id":   issueID,
		"runtime_id": testRuntimeID,
		"status":     "cancelled",
		"created_at": testutil.Raw("now() + interval '1 minute'"),
	})
	dbfx.Insert(t, "inbox_item", testutil.Cols{
		"workspace_id":   workspaceID,
		"recipient_type": "member",
		"recipient_id":   testUserID,
		"type":           "status_changed",
		"severity":       "info",
		"issue_id":       issueID,
		"title":          "Projected issue",
	})

	var items []map[string]json.RawMessage
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ListInbox),
		inboxRequest(http.MethodGet, "/api/inbox", workspaceID)).
		Want(http.StatusOK).
		JSON(&items)

	if len(items) != 1 {
		t.Fatalf("inbox items = %d, want 1: %+v", len(items), items)
	}
	var issueStatus string
	if err := json.Unmarshal(items[0]["issue_status"], &issueStatus); err != nil || issueStatus != "in_review" {
		t.Errorf("issue_status = %q (error %v), want in_review", issueStatus, err)
	}
	var issuePriority string
	if err := json.Unmarshal(items[0]["issue_priority"], &issuePriority); err != nil || issuePriority != "high" {
		t.Errorf("issue_priority = %q (error %v), want high", issuePriority, err)
	}
	var latestTaskStatus string
	if err := json.Unmarshal(items[0]["issue_latest_task_status"], &latestTaskStatus); err != nil || latestTaskStatus != "completed" {
		t.Errorf("issue_latest_task_status = %q (error %v), want latest completed run", latestTaskStatus, err)
	}
}

func TestInboxAttentionStatusProjectedAcrossReadSurfaces(t *testing.T) {
	f := newSnoozeFixture(t, false)
	agentID := dbfx.Agent(t, "Inbox attention projection agent", "")
	dbfx.Task(t, agentID, testutil.Cols{
		"issue_id":   f.issue,
		"runtime_id": testRuntimeID,
		"status":     "completed",
	})

	assertStatus := func(label string, item InboxItemResponse) {
		t.Helper()
		if item.IssueLatestTaskStatus == nil || *item.IssueLatestTaskStatus != "completed" {
			t.Errorf("%s issue_latest_task_status = %v, want completed", label, item.IssueLatestTaskStatus)
		}
	}

	active := f.list(t, testHandler.ListInbox)
	if len(active) != 1 {
		t.Fatalf("active items = %d, want 1", len(active))
	}
	assertStatus("active list", active[0])

	var entry inboxEntryHTTPResponse
	testutil.Call(t, testHandler.GetUnifiedInboxEntry,
		inboxAccountRequest(testUserID, "/api/me/inbox-entry?workspace_id="+f.workspace)).
		Want(http.StatusOK).
		JSON(&entry)
	if entry.Workspace.OldestUnread == nil {
		t.Fatal("unified inbox entry omitted the unread fixture")
	}
	assertStatus("unified inbox entry", entry.Workspace.OldestUnread.Item)

	mutate := func(action string, handler http.HandlerFunc) InboxItemResponse {
		t.Helper()
		var item InboxItemResponse
		testutil.Call(t, inboxWorkspaceHandler(handler), f.request(action, nil)).
			Want(http.StatusOK).
			JSON(&item)
		assertStatus(action+" response", item)
		return item
	}
	mutate("read", testHandler.MarkInboxRead)
	mutate("unread", testHandler.MarkInboxUnread)
	mutate("archive", testHandler.ArchiveInboxItem)
	archived := f.list(t, testHandler.ListArchivedInbox)
	if len(archived) != 1 {
		t.Fatalf("archived items = %d, want 1", len(archived))
	}
	assertStatus("archived list", archived[0])
	mutate("unarchive", testHandler.UnarchiveInboxItem)

	active = f.list(t, testHandler.ListInbox)
	if len(active) != 1 {
		t.Fatalf("active items after restore = %d, want 1", len(active))
	}
	f.snooze(t, active[0].SnoozeRevision)
	snoozed := f.list(t, testHandler.ListSnoozedInbox)
	if len(snoozed) != 1 {
		t.Fatalf("snoozed items = %d, want 1", len(snoozed))
	}
	assertStatus("snoozed list", snoozed[0])
}

func TestUnreadInboxCountUsesNewestGroupProjection(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Unread inbox group count", "unread-groups-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	issueID := dbfx.Issue(t, "Already read newest notification", testutil.Cols{"workspace_id": workspaceID})
	for index, read := range []bool{false, false, true} {
		dbfx.Insert(t, "inbox_item", testutil.Cols{
			"workspace_id": workspaceID, "recipient_type": "member", "recipient_id": testUserID,
			"issue_id": issueID, "type": "new_comment", "severity": "info", "title": "Grouped count",
			"read": read, "created_at": time.Now().Add(time.Duration(index-3) * time.Minute),
		})
	}
	var count struct {
		Count int64 `json:"count"`
	}
	testutil.Call(t, inboxWorkspaceHandler(testHandler.CountUnreadInbox),
		inboxRequest(http.MethodGet, "/api/inbox/unread-count", workspaceID)).Want(http.StatusOK).JSON(&count)
	if count.Count != 0 {
		t.Fatalf("unread count = %d, want 0 for the rendered read group", count.Count)
	}
}

func TestListArchivedInboxLimitsIssueGroupsNotRows(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Archived inbox groups", "archived-groups-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	noisyIssueID := dbfx.Issue(t, "Noisy archived issue", testutil.Cols{"workspace_id": workspaceID})
	olderIssueID := dbfx.Issue(t, "Older archived issue", testutil.Cols{"workspace_id": workspaceID})

	base := time.Now().UTC().Add(-time.Minute)
	for i := 0; i < 200; i++ {
		cols := testutil.Cols{
			"workspace_id":   workspaceID,
			"recipient_type": "member",
			"recipient_id":   testUserID,
			"type":           "status_changed",
			"severity":       "info",
			"issue_id":       noisyIssueID,
			"title":          fmt.Sprintf("noisy-%03d", i),
			"archived":       true,
			"created_at":     base.Add(-time.Duration(i) * time.Millisecond),
		}
		if i == 199 {
			// The bounded response keeps this row as the group's comment anchor,
			// even though the newest status row is the one the UI renders.
			cols["details"] = testutil.Raw(`'{"comment_id":"comment-1"}'::jsonb`)
		}
		dbfx.Insert(t, "inbox_item", cols)
	}
	dbfx.Insert(t, "inbox_item", testutil.Cols{
		"workspace_id":   workspaceID,
		"recipient_type": "member",
		"recipient_id":   testUserID,
		"type":           "new_comment",
		"severity":       "info",
		"issue_id":       olderIssueID,
		"title":          "older-group",
		"archived":       true,
		"created_at":     base.Add(-time.Hour),
	})

	var items []InboxItemResponse
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ListArchivedInbox),
		inboxRequest(http.MethodGet, "/api/inbox/archived", workspaceID)).
		Want(http.StatusOK).
		JSON(&items)

	var noisyRows int
	var sawNoisyNewest, sawCommentAnchor, sawOlderGroup bool
	for _, item := range items {
		switch {
		case item.IssueID != nil && *item.IssueID == noisyIssueID:
			noisyRows++
			sawNoisyNewest = sawNoisyNewest || item.Title == "noisy-000"
			sawCommentAnchor = sawCommentAnchor || strings.Contains(string(item.Details), `"comment_id":"comment-1"`)
		case item.IssueID != nil && *item.IssueID == olderIssueID:
			sawOlderGroup = true
		}
	}
	if noisyRows != 2 || !sawNoisyNewest || !sawCommentAnchor {
		t.Fatalf("noisy group rows = %d, newest=%v anchor=%v; items=%+v",
			noisyRows, sawNoisyNewest, sawCommentAnchor, items)
	}
	if !sawOlderGroup {
		t.Fatal("raw-row limit let one issue hide another archived issue group")
	}
}

func TestArchiveAllReadInboxUsesNewestIssueRow(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Archive read groups", "archive-read-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	readIssueID := dbfx.Issue(t, "Newest row is read", testutil.Cols{"workspace_id": workspaceID})
	unreadIssueID := dbfx.Issue(t, "Newest row is unread", testutil.Cols{"workspace_id": workspaceID})

	insert := func(issueID, title string, read bool, createdAt testutil.Raw) {
		t.Helper()
		dbfx.Insert(t, "inbox_item", testutil.Cols{
			"workspace_id":   workspaceID,
			"recipient_type": "member",
			"recipient_id":   testUserID,
			"type":           "status_changed",
			"severity":       "info",
			"issue_id":       issueID,
			"title":          title,
			"read":           read,
			"archived":       false,
			"created_at":     createdAt,
		})
	}
	insert(readIssueID, "older unread", false, "now() - interval '2 minutes'")
	insert(readIssueID, "newest read", true, "now() - interval '1 minute'")
	insert(unreadIssueID, "older read", true, "now() - interval '2 minutes'")
	insert(unreadIssueID, "newest unread", false, "now() - interval '1 minute'")

	testutil.Call(t, inboxWorkspaceHandler(testHandler.ArchiveAllReadInbox),
		inboxRequest(http.MethodPost, "/api/inbox/archive-all-read", workspaceID)).
		Want(http.StatusOK)

	if got := dbfx.Count(t,
		"SELECT count(*) FROM inbox_item WHERE issue_id = $1 AND archived = true", readIssueID); got != 2 {
		t.Fatalf("archived rows in read issue = %d, want the whole two-row group", got)
	}
	if got := dbfx.Count(t,
		"SELECT count(*) FROM inbox_item WHERE issue_id = $1 AND archived = true", unreadIssueID); got != 0 {
		t.Fatalf("archived rows in unread issue = %d, want the whole group untouched", got)
	}
}

func TestArchiveCompletedInboxExpandsCustomTerminalStatuses(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Archive custom completed", "archive-custom-completed-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	dbfx.Insert(t, "issue_status", testutil.Cols{
		"workspace_id": workspaceID,
		"key":          "verified_complete",
		"name":         "Verified complete",
		"category":     "done",
		"color":        "#22c55e",
		"is_system":    false,
		"position":     1,
	})
	completedIssueID := dbfx.Issue(t, "Custom completed issue", testutil.Cols{
		"workspace_id": workspaceID,
		"status":       "verified_complete",
	})
	openIssueID := dbfx.Issue(t, "Open issue", testutil.Cols{
		"workspace_id": workspaceID,
		"status":       "todo",
	})
	for _, issueID := range []string{completedIssueID, openIssueID} {
		dbfx.Insert(t, "inbox_item", testutil.Cols{
			"workspace_id":   workspaceID,
			"recipient_type": "member",
			"recipient_id":   testUserID,
			"type":           "status_changed",
			"severity":       "info",
			"issue_id":       issueID,
			"title":          "Status changed",
			"archived":       false,
		})
	}

	testutil.Call(t, inboxWorkspaceHandler(testHandler.ArchiveCompletedInbox),
		inboxRequest(http.MethodPost, "/api/inbox/archive-completed", workspaceID)).
		Want(http.StatusOK)

	if got := dbfx.Count(t,
		"SELECT count(*) FROM inbox_item WHERE issue_id = $1 AND archived = true", completedIssueID); got != 1 {
		t.Fatalf("archived rows for custom completed issue = %d, want 1", got)
	}
	if got := dbfx.Count(t,
		"SELECT count(*) FROM inbox_item WHERE issue_id = $1 AND archived = true", openIssueID); got != 0 {
		t.Fatalf("archived rows for open issue = %d, want 0", got)
	}
}

func TestInboxListBodyPreview(t *testing.T) {
	issue := pgtype.UUID{Bytes: uuid.New(), Valid: true}
	text := func(s string) pgtype.Text { return pgtype.Text{String: s, Valid: true} }
	long := strings.Repeat("a", 5000)
	// Every CJK character is three bytes in UTF-8: a byte-based cut would land
	// mid-character and produce invalid UTF-8.
	longCJK := strings.Repeat("评论内容", 500)

	cases := []struct {
		name      string
		notifType string
		issueID   pgtype.UUID
		body      pgtype.Text
		want      *string
	}{
		{"null body stays null", "new_comment", issue, pgtype.Text{}, nil},
		{"short comment is untouched", "new_comment", issue, text("looks good"), ptr("looks good")},
		{"exactly at the limit is untouched", "new_comment", issue,
			text(strings.Repeat("a", inboxListBodyPreviewLimit)),
			ptr(strings.Repeat("a", inboxListBodyPreviewLimit))},
		{"one past the limit is cut, ellipsis included", "new_comment", issue,
			text(strings.Repeat("a", inboxListBodyPreviewLimit+1)),
			ptr(strings.Repeat("a", inboxListBodyPreviewLimit-1) + "…")},
		{"long comment is cut to the limit", "new_comment", issue, text(long),
			ptr(strings.Repeat("a", inboxListBodyPreviewLimit-1) + "…")},
		// Issue-less notifications render their body in the detail pane from
		// the list cache, so shortening them would lose content.
		{"comment without an issue keeps its full body", "new_comment", pgtype.UUID{}, text(long), ptr(long)},
		// Other types are out of scope even when issue-backed: their body is
		// not merely a preview of something the issue page shows.
		{"other types keep their full body", "task_failed", issue, text(long), ptr(long)},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := inboxListBody(tc.notifType, tc.issueID, tc.body)
			switch {
			case tc.want == nil && got != nil:
				t.Fatalf("body = %q, want nil", *got)
			case tc.want != nil && got == nil:
				t.Fatalf("body = nil, want %d characters", utf8.RuneCountInString(*tc.want))
			case tc.want != nil && *got != *tc.want:
				t.Fatalf("body = %d characters %q…, want %d characters",
					utf8.RuneCountInString(*got), truncateForLog(*got),
					utf8.RuneCountInString(*tc.want))
			}
		})
	}

	t.Run("multi-byte text is cut on a character boundary", func(t *testing.T) {
		got := inboxListBody("new_comment", issue, text(longCJK))
		if got == nil {
			t.Fatal("body = nil")
		}
		if !utf8.ValidString(*got) {
			t.Fatalf("preview is not valid UTF-8: %q", truncateForLog(*got))
		}
		if n := utf8.RuneCountInString(*got); n != inboxListBodyPreviewLimit {
			t.Fatalf("preview = %d characters, want %d", n, inboxListBodyPreviewLimit)
		}
		if !strings.HasSuffix(*got, "…") {
			t.Fatalf("preview does not end with an ellipsis: %q", truncateForLog(*got))
		}
	})
}

// Both inbox lists ship the preview, the stored row keeps the whole comment,
// and a notification that needs its full body still gets it.
func TestInboxListsShipCommentPreviewNotFullComment(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Inbox body preview", "inbox-preview-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	activeIssue := dbfx.Issue(t, "Active comment issue", testutil.Cols{"workspace_id": workspaceID})
	archivedIssue := dbfx.Issue(t, "Archived comment issue", testutil.Cols{"workspace_id": workspaceID})
	fullComment := strings.Repeat("A long agent reply. ", 300)
	issueLessBody := strings.Repeat("An issue-less notice. ", 300)
	commentIDs := map[string]string{
		activeIssue:   dbfx.Comment(t, activeIssue, fullComment),
		archivedIssue: dbfx.Comment(t, archivedIssue, fullComment),
	}

	insert := func(cols testutil.Cols) {
		base := testutil.Cols{
			"workspace_id":   workspaceID,
			"recipient_type": "member",
			"recipient_id":   testUserID,
			"severity":       "info",
			"title":          "Notification",
		}
		for k, v := range cols {
			base[k] = v
		}
		dbfx.Insert(t, "inbox_item", base)
	}
	insert(testutil.Cols{
		"type": "new_comment", "issue_id": activeIssue, "body": fullComment,
		"details": testutil.Raw(fmt.Sprintf(`'{"comment_id":%q}'::jsonb`, commentIDs[activeIssue])),
	})
	insert(testutil.Cols{
		"type": "new_comment", "issue_id": archivedIssue, "body": fullComment, "archived": true,
		"details": testutil.Raw(fmt.Sprintf(`'{"comment_id":%q}'::jsonb`, commentIDs[archivedIssue])),
	})
	insert(testutil.Cols{"type": "autopilot_paused", "body": issueLessBody})

	wantPreview := string([]rune(fullComment)[:inboxListBodyPreviewLimit-1]) + "…"
	bodyOf := func(items []InboxItemResponse, issueID string) string {
		t.Helper()
		for _, item := range items {
			if item.IssueID != nil && *item.IssueID == issueID {
				var details struct {
					CommentID string `json:"comment_id"`
				}
				if err := json.Unmarshal(item.Details, &details); err != nil {
					t.Fatalf("decode comment anchor: %v", err)
				}
				if details.CommentID != commentIDs[issueID] {
					t.Fatalf("comment anchor = %q, want %q for issue %s", details.CommentID, commentIDs[issueID], issueID)
				}
				if item.Body == nil {
					t.Fatalf("item for issue %s has no body", issueID)
				}
				return *item.Body
			}
		}
		t.Fatalf("no item for issue %s in %d items", issueID, len(items))
		return ""
	}

	var active []InboxItemResponse
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ListInbox),
		inboxRequest(http.MethodGet, "/api/inbox", workspaceID)).
		Want(http.StatusOK).
		JSON(&active)
	if got := bodyOf(active, activeIssue); got != wantPreview {
		t.Errorf("main list body = %d characters, want the %d-character preview",
			utf8.RuneCountInString(got), inboxListBodyPreviewLimit)
	}
	var issueLess *string
	for _, item := range active {
		if item.IssueID == nil {
			issueLess = item.Body
		}
	}
	if issueLess == nil || *issueLess != issueLessBody {
		t.Errorf("issue-less notification lost its full body (its detail pane renders it)")
	}

	var archived []InboxItemResponse
	testutil.Call(t, inboxWorkspaceHandler(testHandler.ListArchivedInbox),
		inboxRequest(http.MethodGet, "/api/inbox/archived", workspaceID)).
		Want(http.StatusOK).
		JSON(&archived)
	if got := bodyOf(archived, archivedIssue); got != wantPreview {
		t.Errorf("archived list body = %d characters, want the %d-character preview",
			utf8.RuneCountInString(got), inboxListBodyPreviewLimit)
	}

	// Only the response is shortened; the stored comment is whole.
	if got := dbfx.Count(t,
		`SELECT count(*) FROM inbox_item WHERE workspace_id = $1 AND type = 'new_comment' AND body = $2`,
		workspaceID, fullComment); got != 2 {
		t.Errorf("stored full comments = %d, want 2", got)
	}
}

func TestInboxStateChangesReturnFullCommentBody(t *testing.T) {
	workspaceID := dbfx.Workspace(t, "Inbox full comment responses", "inbox-full-body-"+uuid.NewString())
	dbfx.Member(t, workspaceID, testUserID, "owner")
	fullComment := strings.Repeat("完整的评论内容🙂 ", 100)
	for _, tc := range []struct {
		name     string
		handler  http.HandlerFunc
		read     bool
		archived bool
	}{
		{"read", testHandler.MarkInboxRead, true, false},
		{"archive", testHandler.ArchiveInboxItem, false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			issueID := dbfx.Issue(t, "Full comment response", testutil.Cols{"workspace_id": workspaceID})
			commentID := dbfx.Comment(t, issueID, fullComment)
			itemID := dbfx.Insert(t, "inbox_item", testutil.Cols{
				"workspace_id": workspaceID, "recipient_type": "member", "recipient_id": testUserID,
				"type": "new_comment", "severity": "info", "issue_id": issueID,
				"title": "New comment", "body": fullComment,
				"details": testutil.Raw(fmt.Sprintf(`'{"comment_id":%q}'::jsonb`, commentID)),
			})
			t.Cleanup(func() {
				for _, table := range []string{"inbox_critical_source", "inbox_snooze"} {
					if _, err := testPool.Exec(context.Background(), "DELETE FROM "+table+`
						WHERE workspace_id=$1 AND recipient_type='member' AND recipient_id=$2
						AND group_kind='issue' AND group_id=$3`, workspaceID, testUserID, issueID); err != nil {
						t.Errorf("clean up full-comment %s: %v", table, err)
					}
				}
			})
			req := withURLParam(inboxRequest(http.MethodPost, "/api/inbox/"+itemID+"/"+tc.name, workspaceID), "id", itemID)
			var item InboxItemResponse
			testutil.Call(t, inboxWorkspaceHandler(tc.handler), req).Want(http.StatusOK).JSON(&item)
			if item.ID != itemID || item.Read != tc.read || item.Archived != tc.archived {
				t.Fatalf("state response = %+v, want id=%s read=%v archived=%v", item, itemID, tc.read, tc.archived)
			}
			if item.Body == nil || *item.Body != fullComment {
				t.Fatal("single-item state response lost the full comment body")
			}
			var details struct {
				CommentID string `json:"comment_id"`
			}
			if err := json.Unmarshal(item.Details, &details); err != nil {
				t.Fatalf("decode comment anchor: %v", err)
			}
			if details.CommentID != commentID {
				t.Fatalf("comment anchor = %q, want %q", details.CommentID, commentID)
			}
			if got := dbfx.Count(t, "SELECT count(*) FROM inbox_item WHERE id = $1 AND body = $2", itemID, fullComment); got != 1 {
				t.Fatal("state change altered the stored comment body")
			}
		})
	}
}

func truncateForLog(s string) string {
	if r := []rune(s); len(r) > 40 {
		return string(r[:40])
	}
	return s
}
