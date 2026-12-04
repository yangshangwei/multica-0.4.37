package handler

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationActivityHTTPPaginationAndPrivateBoundary(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	external := dbfx.User(t, "External history viewer", "activity-"+uuid.NewString()+"@example.test")
	dbfx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": external}, "issue_id=$1 AND user_id=$2", issue, external)
	for _, seq := range []int64{9007199254740993, 9007199254740994} {
		dbfx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": issue, "event_seq": seq, "actor_user_id": external, "kind": "created", "payload": json.RawMessage(`{"secret":"PRIVATE_ACTIVITY_BODY"}`)})
	}
	request := collaborationContentRequest(http.MethodGet, issue, "", external, "", nil)
	request.URL.RawQuery = "limit=1"
	var first struct {
		Items []service.CollaborationActivityEntry `json:"items"`
		Next  *string                              `json:"next_cursor"`
	}
	response := testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusOK)
	response.JSON(&first)
	if len(first.Items) != 1 || first.Next == nil || first.Items[0].EventSeq != 9007199254740994 || first.Items[0].Actor == nil || !first.Items[0].Actor.External {
		t.Fatalf("page lost identity or actor projection: %+v", first)
	}
	if response.Header().Get("Cache-Control") != "no-store" || request.Header.Get("X-Workspace-ID") != "" || strings.Contains(response.Body.String(), "PRIVATE_ACTIVITY_BODY") || strings.Contains(response.Body.String(), "@example.test") {
		t.Fatal("activity leaked stored data or ambient workspace")
	}
	request = collaborationContentRequest(http.MethodGet, issue, "", external, "", nil)
	request.URL.RawQuery = "limit=1&cursor=" + *first.Next
	var next struct {
		Items []service.CollaborationActivityEntry `json:"items"`
	}
	testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusOK).JSON(&next)
	if len(next.Items) != 1 || next.Items[0].EventSeq != 9007199254740993 {
		t.Fatalf("page duplicated or rounded events: %+v", next)
	}
	other := collaborationBoundaryIssue(t, testWorkspaceID)
	request = collaborationContentRequest(http.MethodGet, other, "", testUserID, "", nil)
	request.URL.RawQuery = "cursor=" + *first.Next
	testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusBadRequest)
	dbfx.Exec(t, `UPDATE issue_participant SET revoked_at=now() WHERE issue_id=$1 AND user_id=$2`, issue, external)
	testutil.Call(t, testHandler.ListCollaborationActivity, collaborationContentRequest(http.MethodGet, issue, "", external, "", nil)).Want(http.StatusNotFound)
}

func TestCollaborationActivityHTTPRejectsInvalidCursors(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	for _, cursor := range []string{
		`{"issue_id":"` + issue + `","before_seq":"01"}`,
		`{"issue_id":"` + issue + `","before_seq":3}`,
		`{"issue_id":"` + issue + `","before_seq":"3","before_seq":"4"}`,
		`{"issue_id":"` + issue + `","before_seq":"3","secret":"hidden"}`,
	} {
		request := collaborationContentRequest(http.MethodGet, issue, "", testUserID, "", nil)
		request.URL.RawQuery = "cursor=" + base64.RawURLEncoding.EncodeToString([]byte(cursor))
		testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusBadRequest)
	}
}

func TestCollaborationActivityHTTPNegotiatesDiscussionDetails(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	comment := dbfx.Comment(t, issue, "Discussion activity", nil)
	dbfx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": issue, "event_seq": int64(1), "actor_user_id": testUserID, "kind": "created", "payload": json.RawMessage(`{}`)})
	kinds := []string{"discussion_comment_add_reaction", "discussion_comment_remove_reaction", "discussion_issue_add_reaction", "discussion_issue_remove_reaction", "discussion_comment_resolve", "discussion_comment_unresolve"}
	for i, kind := range kinds {
		payload := map[string]any{"comment_id": nil, "action": strings.TrimPrefix(kind, "discussion_issue_")}
		if strings.HasPrefix(kind, "discussion_comment_") {
			payload["comment_id"], payload["action"] = comment, strings.TrimPrefix(kind, "discussion_comment_")
		}
		if strings.HasSuffix(kind, "_reaction") {
			payload["emoji"] = "👍"
		}
		encoded, err := json.Marshal(payload)
		if err != nil {
			t.Fatal(err)
		}
		dbfx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": issue, "event_seq": int64(i + 2), "actor_user_id": testUserID, "kind": kind, "payload": json.RawMessage(encoded)})
	}
	var originalCursor string
	for _, test := range []struct {
		name, capabilities string
		supported          bool
	}{
		{"legacy client", "", false},
		{"unrelated capability", "chat-draft-restore-v1", false},
		{"near-match capability", "collaboration-discussion-activity-v10", false},
		{"capable client", "collaboration-discussion-activity-v1", true},
		{"capability list", "chat-draft-restore-v1, collaboration-discussion-activity-v1 ,", true},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := collaborationContentRequest(http.MethodGet, issue, "", testUserID, "", nil)
			request.URL.RawQuery = "limit=6"
			request.Header.Set("X-Client-Capabilities", test.capabilities)
			var page struct {
				Items []service.CollaborationActivityEntry `json:"items"`
				Next  *string                              `json:"next_cursor"`
			}
			response := testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusOK)
			response.JSON(&page)
			if response.Header().Get("Cache-Control") != "no-store" || len(page.Items) != len(kinds) || page.Next == nil {
				t.Fatalf("activity lost privacy/pagination: %+v", page)
			}
			if originalCursor == "" {
				originalCursor = *page.Next
			} else if *page.Next != originalCursor {
				t.Fatal("capability changed pagination identity")
			}
			for i, item := range page.Items {
				if item.Actor == nil || item.EventSeq != int64(len(kinds)+1-i) {
					t.Fatalf("capability lost event/actor identity: %+v", item)
				}
				if !test.supported {
					if item.Kind != "other" || item.DetailsAvailable || item.Emoji != "" || item.CommentID.Valid || item.Target != nil || item.Handoff != nil || len(item.Changes) != 0 || item.Note != "" || item.InformationRepair != nil || string(item.Stage) != "null" {
						t.Fatalf("legacy client received unsupported discussion details: %+v", item)
					}
					continue
				}
				kind := kinds[len(kinds)-1-i]
				if item.Kind != kind || !item.DetailsAvailable || item.CommentID.Valid != strings.HasPrefix(kind, "discussion_comment_") || (item.Emoji == "👍") != strings.HasSuffix(kind, "_reaction") {
					t.Fatalf("capable client lost discussion details: %+v", item)
				}
			}
			request = collaborationContentRequest(http.MethodGet, issue, "", testUserID, "", nil)
			request.URL.RawQuery = "cursor=" + *page.Next
			request.Header.Set("X-Client-Capabilities", test.capabilities)
			testutil.Call(t, testHandler.ListCollaborationActivity, request).Want(http.StatusOK).JSON(&page)
			if len(page.Items) != 1 || page.Items[0].Kind != "created" || !page.Items[0].DetailsAvailable || page.Next != nil {
				t.Fatalf("negotiation changed existing event shape: %+v", page)
			}
		})
	}
}
