package service

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestCollaborationRecallPublicAgentNamesCountTowardBudgetAndKeepIdentity(t *testing.T) {
	f := newCollaborationContentFixture(t)
	name := strings.Repeat("支付 <>&\" Agent ", 20)
	agentID := f.fx.Agent(t, name, "")
	issueID := util.UUIDToString(f.issue.Issue.ID)
	at := time.Now().UTC().Truncate(time.Second)
	want := make(map[pgtype.UUID]string)
	for n := 0; n < 9; n++ {
		body := "agent result"
		if n == 8 {
			body = strings.Repeat("<>&中文🙂\n", 1000)
		}
		id := util.MustParseUUID(f.fx.Comment(t, issueID, body, testutil.Cols{"author_type": "agent", "author_id": agentID, "created_at": at.Add(time.Duration(n) * time.Second)}))
		want[id] = body
	}
	query := CollaborationCommentsRecallQuery{Limit: 5, MaxBytes: 4096}
	seen := make(map[pgtype.UUID]bool)
	omitted := false
	for pageNumber := 0; pageNumber < 12; pageNumber++ {
		page, err := f.svc.RecallComments(f.ctx, f.issue.Issue.ID, query)
		if err != nil {
			t.Fatal(err)
		}
		raw, err := json.Marshal(page)
		if err != nil {
			t.Fatal(err)
		}
		if len(page.Items) == 0 || page.Total != int64(len(want)) || page.Bytes != len(raw)+1 || page.Bytes > query.MaxBytes {
			t.Fatalf("public Agent name escaped the wire budget: returned=%d total=%d wire=%d bytes=%d", len(page.Items), page.Total, len(raw)+1, page.Bytes)
		}
		for _, item := range page.Items {
			body, exists := want[item.ID]
			if !exists || seen[item.ID] {
				t.Fatalf("Agent pagination returned an unknown or duplicate comment: %s", util.UUIDToString(item.ID))
			}
			seen[item.ID] = true
			agent := commentAgentProjection(t, item)
			if len(agent) != 2 || agent["agent_id"] != agentID || agent["name"] != name || item.Author != nil || item.CanEdit {
				t.Fatalf("public recall changed Agent identity or human authority: %+v", agent)
			}
			detail, err := f.svc.GetComment(f.ctx, f.issue.Issue.ID, item.ID)
			if err != nil || detail.Content != body || !reflect.DeepEqual(agent, commentAgentProjection(t, detail)) {
				t.Fatalf("detail read lost full text or changed the recall author's identity: %v", err)
			}
			if item.ContentState == "omitted" {
				omitted = true
				if item.Content != "" || item.ContentRef != "/api/collaboration/issues/"+issueID+"/comments/"+util.UUIDToString(item.ID) {
					t.Fatal("Agent placeholder has no exact authorized detail reference")
				}
			}
		}
		if page.NextCursor == nil {
			break
		}
		if *page.NextCursor == query.Cursor {
			t.Fatal("Agent comment cursor did not progress")
		}
		query.Cursor = *page.NextCursor
	}
	if len(seen) != len(want) || !omitted {
		t.Fatalf("public Agent pagination lost comments or skipped the placeholder case: seen=%d want=%d omitted=%v", len(seen), len(want), omitted)
	}
	legacy, err := f.svc.ListComments(f.ctx, f.issue.Issue.ID, CollaborationCommentsQuery{Limit: 50})
	if err != nil || len(legacy.Items) != len(want) {
		t.Fatalf("ordinary list lost Agent comments: %v", err)
	}
	for _, item := range legacy.Items {
		if item.Content != want[item.ID] || commentAgentProjection(t, item)["name"] != name {
			t.Fatal("ordinary list changed full text or the Agent display name")
		}
	}
}

func recallTestIdentity() protocol.CollaborationRunIdentity {
	return protocol.CollaborationRunIdentity{DeploymentID: uuid.NewString(), InstallationID: uuid.NewString(), IssueID: uuid.NewString(), SessionID: uuid.NewString(),
		TargetID: uuid.NewString(), ChannelID: uuid.NewString(), BatchID: uuid.NewString(), GroupID: uuid.NewString(), RunID: uuid.NewString(), LaunchNonce: uuid.NewString(), Fence: "1", ClaimGeneration: "1"}
}

func TestCollaborationRecallBudgetCountsEscapingEnvelopeAndAdvances(t *testing.T) {
	id := recallTestIdentity()
	makeComment := func(body string) protocol.CollaborationRecallComment {
		return protocol.CollaborationRecallComment{ID: uuid.NewString(), IssueID: id.IssueID, AuthorType: "agent", AuthorID: uuid.NewString(), Content: body, CommentRevision: "1", CreatedAt: time.Now().UTC(),
			CollaborationCommentContent: protocol.CollaborationCommentContent{Trust: "data_only", ContentState: "complete", ContentBytes: len(body), AuthorAuthority: protocol.CollaborationCommentAuthorAuthority{Role: "agent", EvaluatedAt: time.Now().UTC()}}}
	}
	giant := makeComment(strings.Repeat("<>&你🙂\n", 2000))
	small := makeComment("older")
	p := CollaborationCommentsRecallQuery{Limit: 50, MaxBytes: 4096}
	page, err := budgetCollaborationComments(id.IssueID, &id, []protocol.CollaborationRecallComment{giant, small}, 2, false, p,
		func(c protocol.CollaborationRecallComment) string {
			return protocol.EncodeCollaborationCommentCursor(c.CreatedAt, c.ID)
		},
		func(c protocol.CollaborationRecallComment) protocol.CollaborationRecallComment {
			c.Content = ""
			c.ContentState = "omitted"
			c.OmissionReason = "byte_budget"
			c.ContentRef = "/api/collaboration/runtime/runs/" + id.RunID + "/comments/" + c.ID + "/content?revision=1"
			return c
		})
	if err != nil || page.Returned != 1 || page.Items[0].ID != giant.ID || page.Items[0].ContentState != "omitted" || page.NextCursor == nil || !page.Truncated {
		t.Fatalf("oversized first row did not make explicit progress: %+v %v", page, err)
	}
	raw, _ := json.Marshal(page)
	if len(raw)+1 != page.Bytes || page.Bytes > p.MaxBytes {
		t.Fatalf("page budget mismatch: %d/%d", len(raw)+1, page.Bytes)
	}
	if _, err := protocol.DecodeCollaborationCommentsRecall(raw); err != nil {
		t.Fatal(err)
	}
	cursor, err := protocol.DecodeCollaborationCommentCursor(*page.NextCursor)
	if err != nil || cursor.ID != giant.ID {
		t.Fatal("page did not advance past its placeholder")
	}
	page, err = budgetCollaborationComments(id.IssueID, &id, []protocol.CollaborationRecallComment{small, small}, 2, false, p, func(c protocol.CollaborationRecallComment) string { return c.ID }, func(c protocol.CollaborationRecallComment) protocol.CollaborationRecallComment { return c })
	if err != nil || page.NextCursor != nil || page.Truncated {
		t.Fatal("final page retained an earlier next cursor", err)
	}
	// Even an empty page must respect its envelope budget.
	id.DeploymentID = strings.Repeat("x", 5000)
	_, err = budgetCollaborationComments(id.IssueID, &id, []protocol.CollaborationRecallComment{}, 0, false, p, func(c protocol.CollaborationRecallComment) string { return c.ID }, func(c protocol.CollaborationRecallComment) protocol.CollaborationRecallComment { return c })
	if !collaborationErrorCode(err, "budget_too_small") {
		t.Fatalf("metadata escaped budget: %v", err)
	}
}

func TestCollaborationRecallChunksReassembleUTF8AndRejectCrossBinding(t *testing.T) {
	identity := recallTestIdentity()
	comment := uuid.NewString()
	body := strings.Repeat("中文🙂 <>&\n\\\"", 3000)
	p := CollaborationCommentContentQuery{Revision: "9007199254740993", MaxBytes: 4096}
	var assembled strings.Builder
	var first string
	for n := 0; n < 200; n++ {
		chunk, err := chunkCollaborationComment(identity, comment, body, p)
		if err != nil {
			t.Fatal(err)
		}
		raw, _ := json.Marshal(chunk)
		if chunk.Bytes != len(raw)+1 || chunk.Bytes > p.MaxBytes || chunk.Offset != assembled.Len() || !utf8.ValidString(chunk.Content) {
			t.Fatal("incorrect content chunk boundary/budget")
		}
		if _, err := protocol.DecodeCollaborationCommentContent(raw); err != nil {
			t.Fatal(err)
		}
		assembled.WriteString(chunk.Content)
		if chunk.Complete {
			break
		}
		if chunk.NextCursor == nil || *chunk.NextCursor == p.Cursor {
			t.Fatal("chunk did not progress")
		}
		p.Cursor = *chunk.NextCursor
		if first == "" {
			first = p.Cursor
		}
	}
	if assembled.String() != body {
		t.Fatalf("UTF8 body lost bytes: %d/%d", assembled.Len(), len(body))
	}
	p.Cursor = first
	p.Revision = "2"
	if _, err := chunkCollaborationComment(identity, comment, body, p); !collaborationErrorCode(err, "invalid_cursor") {
		t.Fatal("mixed revisions accepted")
	}
	p.Revision = "9007199254740993"
	if _, err := chunkCollaborationComment(identity, uuid.NewString(), body, p); !collaborationErrorCode(err, "invalid_cursor") {
		t.Fatal("another comment accepted")
	}
}
