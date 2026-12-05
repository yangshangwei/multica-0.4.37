package service

import (
	"bytes"
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
)

func informationCommentInput(t *testing.T, f *collaborationQueueFixture, ctx context.Context, requestID *pgtype.UUID, parentID pgtype.UUID, content string) CollaborationCreateCommentParams {
	t.Helper()
	return CollaborationCreateCommentParams{
		CollaborationQueueRequest: informationTestRequest(t, f.svc, f.issue.Issue.ID, ctx).CollaborationQueueRequest,
		CollaborationCommentInput: CollaborationCommentInput{Content: content, InformationRequestID: requestID, ParentID: parentID},
	}
}

func TestCollaborationInformationCommentsRemainInExactRound(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	developer := collaborationContext(f.handler)
	if _, err := f.svc.RequestInformation(developer, handoffAsk(t, f, 1, f.creator, "Which verification code format?")); err != nil {
		t.Fatal(err)
	}
	firstRequest := activeInformationRequest(t, f)
	before, err := f.svc.ResolveIssueAccess(f.ctx, nil, id)
	if err != nil {
		t.Fatal(err)
	}
	input := informationCommentInput(t, f, f.ctx, &firstRequest, pgtype.UUID{}, "Numbers only.")
	created, err := f.svc.CreateComment(f.ctx, input)
	if err != nil || created.InformationRequestID == nil || *created.InformationRequestID != firstRequest {
		t.Fatalf("create must confirm question association: %+v %v", created, err)
	}
	after, err := f.svc.ResolveIssueAccess(f.ctx, nil, id)
	if err != nil || after.InformationRequestID != firstRequest || after.Issue.AssigneeID != before.Issue.AssigneeID || after.Issue.Status != before.Issue.Status || after.Revision != before.Revision {
		t.Fatalf("ordinary reply changed workflow: before %+v, after %+v, error %v", before, after, err)
	}
	inherited, err := f.svc.CreateComment(developer, informationCommentInput(t, f, developer, nil, created.CommentID, "How many digits?"))
	if err != nil || inherited.InformationRequestID == nil || *inherited.InformationRequestID != firstRequest {
		t.Fatalf("nested reply lost question: %+v %v", inherited, err)
	}
	returned := handoffReturn(t, f, 2, firstRequest, "todo")
	returned.Note = "Six digits."
	if _, err = f.svc.ReturnInformation(f.ctx, returned); err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.RequestInformation(developer, handoffAsk(t, f, 3, f.creator, "How long before expiry?")); err != nil {
		t.Fatal(err)
	}
	secondRequest := activeInformationRequest(t, f)
	second, err := f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, &secondRequest, pgtype.UUID{}, "Five minutes."))
	if err != nil {
		t.Fatal(err)
	}
	historical, err := f.svc.CreateComment(developer, informationCommentInput(t, f, developer, &firstRequest, pgtype.UUID{}, "Confirming the earlier format."))
	if err != nil {
		t.Fatalf("returned question must remain open to discussion: %v", err)
	}
	ordinary, err := f.svc.CreateComment(developer, informationCommentInput(t, f, developer, nil, pgtype.UUID{}, "General progress."))
	if err != nil || ordinary.InformationRequestID != nil {
		t.Fatalf("ordinary comment gained a question: %+v %v", ordinary, err)
	}
	want := map[pgtype.UUID]pgtype.UUID{created.CommentID: firstRequest, inherited.CommentID: firstRequest, historical.CommentID: firstRequest, second.CommentID: secondRequest, ordinary.CommentID: {}}
	check := func(label string, items []CollaborationCommentView) {
		t.Helper()
		if len(items) != len(want) {
			t.Fatalf("%s: got %d comments, want %d", label, len(items), len(want))
		}
		for _, item := range items {
			expected, exists := want[item.ID]
			if !exists || expected.Valid && (item.InformationRequestID == nil || *item.InformationRequestID != expected) || !expected.Valid && item.InformationRequestID != nil {
				t.Fatalf("%s: incorrect question association: %+v", label, item)
			}
		}
	}
	listed, err := f.svc.ListComments(f.ctx, id, CollaborationCommentsQuery{Limit: 50})
	if err != nil {
		t.Fatal(err)
	}
	check("list", listed.Items)
	recalled, err := f.svc.RecallComments(f.ctx, id, CollaborationCommentsRecallQuery{Limit: 50, MaxBytes: 65536})
	if err != nil {
		t.Fatal(err)
	}
	check("recall", recalled.Items)
	detail, err := f.svc.GetComment(f.ctx, id, inherited.CommentID)
	if err != nil || detail.InformationRequestID == nil || *detail.InformationRequestID != firstRequest {
		t.Fatalf("detail: %+v %v", detail, err)
	}
	replayed, err := f.svc.CreateComment(f.ctx, input)
	if err != nil || replayed.CommentID != created.CommentID || replayed.InformationRequestID == nil || *replayed.InformationRequestID != firstRequest {
		t.Fatalf("replay lost original association: %+v %v", replayed, err)
	}
	input.InformationRequestID = &secondRequest
	if _, err = f.svc.CreateComment(f.ctx, input); !collaborationErrorCode(err, "idempotency_conflict") {
		t.Fatalf("changed association must not replay original: %v", err)
	}
}

func TestCollaborationInformationCommentsRejectInvalidBinding(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	developer := collaborationContext(f.handler)
	id := f.issue.Issue.ID
	if _, err := f.svc.RequestInformation(developer, handoffAsk(t, f, 1, f.creator, "First question")); err != nil {
		t.Fatal(err)
	}
	first := activeInformationRequest(t, f)
	parent, err := f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, &first, pgtype.UUID{}, "First answer"))
	if err != nil {
		t.Fatal(err)
	}
	returned := handoffReturn(t, f, 2, first, "todo")
	returned.Note = "Information complete."
	if _, err = f.svc.ReturnInformation(f.ctx, returned); err != nil {
		t.Fatal(err)
	}
	exchange, err := f.svc.InformationExchange(f.ctx, id, first)
	if err != nil || exchange.Response == nil {
		t.Fatalf("return: %+v %v", exchange, err)
	}
	returnID := exchange.Response.HandoffID
	if _, err = f.svc.RequestInformation(developer, handoffAsk(t, f, 3, f.creator, "Second question")); err != nil {
		t.Fatal(err)
	}
	second := activeInformationRequest(t, f)
	ordinary, err := f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, nil, pgtype.UUID{}, "Ordinary comment"))
	if err != nil {
		t.Fatal(err)
	}
	foreign := newCollaborationHandoffFixture(t)
	if _, err = foreign.svc.RequestInformation(collaborationContext(foreign.handler), handoffAsk(t, foreign, 1, foreign.creator, "Other issue question")); err != nil {
		t.Fatal(err)
	}
	foreignID, missing, zero := activeInformationRequest(t, foreign), util.MustParseUUID(uuid.NewString()), pgtype.UUID{Valid: true}
	for _, tc := range []struct {
		name    string
		request pgtype.UUID
		parent  pgtype.UUID
		code    string
	}{
		{"foreign issue", foreignID, pgtype.UUID{}, "information_request_not_found"},
		{"missing", missing, pgtype.UUID{}, "information_request_not_found"},
		{"return is not question", returnID, pgtype.UUID{}, "information_request_not_found"},
		{"nil UUID", zero, pgtype.UUID{}, "invalid_information_request"},
		{"parent in other question", second, parent.CommentID, "information_request_mismatch"},
		{"ordinary parent", first, ordinary.CommentID, "information_request_mismatch"},
		{"handoff used as parent", first, first, "parent_comment_not_found"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, err := f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, &tc.request, tc.parent, "Must not be stored"))
			if !collaborationErrorCode(err, tc.code) {
				t.Fatalf("got %v, want %s", err, tc.code)
			}
		})
	}
	f.fx.Exec(t, `UPDATE collaboration_event SET payload=jsonb_set(payload,'{target_user_id}',to_jsonb($2::text)) WHERE issue_id=$1 AND kind='information_requested'`, id, f.handler)
	_, err = f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, &second, pgtype.UUID{}, "Unreadable request"))
	if !collaborationErrorCode(err, "information_context_unavailable") {
		t.Fatalf("unreadable question accepted: %v", err)
	}
	_, err = f.svc.CreateComment(f.ctx, informationCommentInput(t, f, f.ctx, nil, parent.CommentID, "Inherited unreadable request"))
	if !collaborationErrorCode(err, "information_context_unavailable") {
		t.Fatalf("inherited unavailable question accepted: %v", err)
	}
}

func TestCollaborationInformationCommentOmittedBindingPreservesOldHash(t *testing.T) {
	p := CollaborationCommentInput{Content: "old request", ParentID: pgtype.UUID{}}
	old := struct {
		Content             string
		ParentID            pgtype.UUID
		SuppressedTargetIDs []pgtype.UUID
		DraftID             *pgtype.UUID  `json:",omitempty"`
		AttachmentIDs       []pgtype.UUID `json:",omitempty"`
	}{Content: p.Content, ParentID: p.ParentID}
	previous, err := json.Marshal(old)
	if err != nil {
		t.Fatal(err)
	}
	current, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(previous, current) {
		t.Fatalf("ordinary request hash input changed: %s != %s", previous, current)
	}
	view, err := json.Marshal(CollaborationCommentView{})
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(view, []byte("information_request_id")) {
		t.Fatal("ordinary projection must omit new binding")
	}
}
