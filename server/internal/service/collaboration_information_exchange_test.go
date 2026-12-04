package service

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func TestCollaborationInformationExchangeExactRoundsAndNotifications(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	developer := collaborationContext(f.handler)
	empty, err := f.svc.InformationExchange(f.ctx, id, pgtype.UUID{})
	if err != nil || empty.State != "none" || empty.SelectedHandoffID.Valid || empty.Request != nil || empty.Response != nil || len(empty.Accounts) != 0 {
		t.Fatalf("initial exchange: %+v %v", empty, err)
	}
	if _, err = f.svc.RequestInformation(developer, handoffAsk(t, f, 1, f.creator, "验证码需要支持哪些形式？")); err != nil {
		t.Fatal(err)
	}
	r1 := activeInformationRequest(t, f)
	current, err := f.svc.InformationExchange(f.ctx, id, pgtype.UUID{})
	if err != nil || current.State != "available" || current.SelectedHandoffID != r1 || current.Request == nil || current.Request.row.Note != "验证码需要支持哪些形式？" || current.Response != nil || len(current.Accounts) != 2 {
		t.Fatalf("active request and names: %+v %v", current, err)
	}
	returned := handoffReturn(t, f, 2, r1, "todo")
	returned.Note = "只需要支持数字就可以了。"
	if _, err = f.svc.ReturnInformation(f.ctx, returned); err != nil {
		t.Fatal(err)
	}
	latest, err := f.svc.InformationExchange(developer, id, pgtype.UUID{})
	if err != nil || latest.State != "available" || latest.Request == nil || latest.Request.HandoffID != r1 || latest.Response == nil || latest.Response.row.Note != returned.Note || latest.SelectedHandoffID != latest.Response.HandoffID {
		t.Fatalf("latest pair: %+v %v", latest, err)
	}
	returnID := latest.Response.HandoffID
	if _, err = f.svc.RequestInformation(developer, handoffAsk(t, f, 3, f.creator, "需要几位数字？")); err != nil {
		t.Fatal(err)
	}
	r2 := activeInformationRequest(t, f)
	for _, selected := range []pgtype.UUID{r1, returnID} {
		old, err := f.svc.InformationExchange(developer, id, selected)
		if err != nil || old.SelectedHandoffID != selected || old.Request == nil || old.Request.HandoffID != r1 || old.Response == nil || old.Response.HandoffID != returnID {
			t.Fatalf("later round replaced exact pair: %+v %v", old, err)
		}
	}
	current, err = f.svc.InformationExchange(f.ctx, id, pgtype.UUID{})
	if err != nil || current.Request == nil || current.Request.HandoffID != r2 || current.Response != nil {
		t.Fatalf("default did not prefer active round: %+v %v", current, err)
	}
	for _, actor := range []string{f.handler, f.creator} {
		page, err := f.svc.ListNotifications(collaborationContext(actor), CollaborationNotificationsQuery{Limit: 100})
		if err != nil {
			t.Fatal(err)
		}
		found := 0
		for _, item := range page.Items {
			if item.Kind != "information_requested" && item.Kind != "information_returned" {
				continue
			}
			found++
			if item.InformationHandoffID == nil || item.InformationPreview == nil || item.SourceKind != "issue" || item.SourceID.Valid || item.ReadAt != nil || item.ArchivedAt != nil {
				t.Fatalf("old notification enrichment changed source/state: %+v", item)
			}
			if item.Kind == "information_returned" && (*item.InformationHandoffID != util.UUIDToString(returnID) || *item.InformationPreview != returned.Note) {
				t.Fatalf("reply notification does not target its exact return: %+v", item)
			}
		}
		if found == 0 {
			t.Fatal("information notification fixture missing")
		}
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE issue_id=$1 AND (read_at IS NOT NULL OR archived_at IS NOT NULL)`, id) != 0 {
		t.Fatal("reading content acknowledged a notification")
	}
}

func TestCollaborationInformationExchangeNestedRequestDoesNotConsumeParent(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	if _, err := f.svc.RequestInformation(collaborationContext(f.handler), handoffAsk(t, f, 1, f.creator, "Parent question")); err != nil {
		t.Fatal(err)
	}
	parent := activeInformationRequest(t, f)
	if _, err := f.svc.RequestInformation(f.ctx, handoffAsk(t, f, 2, f.outsider, "Nested question")); err != nil {
		t.Fatal(err)
	}
	child := activeInformationRequest(t, f)
	input := handoffReturn(t, f, 3, child, "blocked")
	input.Note = "Nested answer"
	if _, err := f.svc.ReturnInformation(collaborationContext(f.outsider), input); err != nil {
		t.Fatal(err)
	}
	current, err := f.svc.InformationExchange(f.ctx, id, pgtype.UUID{})
	if err != nil || current.SelectedHandoffID != parent || current.Request == nil || current.Request.HandoffID != parent || current.Response != nil {
		t.Fatalf("nested response paired to ancestor: %+v %v", current, err)
	}
	nested, err := f.svc.InformationExchange(f.ctx, id, child)
	if err != nil || nested.Request == nil || nested.Request.HandoffID != child || nested.Response == nil || nested.Response.row.Note != "Nested answer" {
		t.Fatalf("nested exact response missing: %+v %v", nested, err)
	}
}

func TestCollaborationInformationExchangeUnavailableRelationsAndRepairs(t *testing.T) {
	for _, scenario := range []string{"ambiguous", "cross_issue", "wrong_actor", "broken_event", "repair", "dangling_active"} {
		t.Run(scenario, func(t *testing.T) {
			f := newCollaborationHandoffFixture(t)
			id := f.issue.Issue.ID
			if _, err := f.svc.RequestInformation(collaborationContext(f.handler), handoffAsk(t, f, 1, f.creator, "PRIVATE_QUESTION")); err != nil {
				t.Fatal(err)
			}
			request := activeInformationRequest(t, f)
			input := handoffReturn(t, f, 2, request, "todo")
			input.Note = "PRIVATE_REPLY"
			if _, err := f.svc.ReturnInformation(f.ctx, input); err != nil {
				t.Fatal(err)
			}
			pair, err := f.svc.InformationExchange(f.ctx, id, request)
			if err != nil || pair.Response == nil {
				t.Fatalf("pair fixture: %+v %v", pair, err)
			}
			selected := request
			switch scenario {
			case "ambiguous":
				f.fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": id, "actor_user_id": f.creator, "from_user_id": f.creator, "to_user_id": f.handler, "purpose": "information_return", "parent_request_id": request, "previous_status": "blocked", "note": "Ambiguous reply"})
			case "cross_issue":
				other := f.fx.Issue(t, "Other issue", testutil.Cols{"workspace_id": f.workspace})
				foreign := f.fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": other, "actor_user_id": f.handler, "from_user_id": f.handler, "to_user_id": f.creator, "purpose": "information", "requester_user_id": f.handler, "previous_status": "todo", "note": "FOREIGN_PRIVATE_QUESTION", "resolution": "returned"})
				f.fx.Exec(t, `UPDATE issue_handoff SET parent_request_id=$2 WHERE id=$1`, pair.Response.HandoffID, foreign)
				selected = pair.Response.HandoffID
			case "wrong_actor":
				f.fx.Exec(t, `UPDATE issue_handoff SET from_user_id=$2 WHERE id=$1`, pair.Response.HandoffID, f.handler)
			case "broken_event":
				f.fx.Exec(t, `UPDATE collaboration_event SET payload=jsonb_set(payload,'{information_request_id}',to_jsonb($2::text)) WHERE issue_id=$1 AND kind='information_returned'`, id, uuid.NewString())
			case "repair":
				selected = pgtype.UUID{}
				repair := f.fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": id, "actor_user_id": f.creator, "from_user_id": f.creator, "to_user_id": f.handler, "purpose": "transfer", "previous_status": "blocked", "note": "PRIVATE_REPAIR", "created_at": time.Now().Add(time.Minute)})
				f.fx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": id, "event_seq": int64(100), "kind": "information_repaired", "actor_user_id": f.creator, "payload": map[string]any{"handoff_id": repair, "target_user_id": f.handler}})
			case "dangling_active":
				selected = pgtype.UUID{}
				f.fx.Exec(t, `UPDATE issue_collaboration SET active_information_request_id=$2 WHERE issue_id=$1`, id, uuid.NewString())
			}
			got, err := f.svc.InformationExchange(f.ctx, id, selected)
			if err != nil || got.State != "unavailable" || got.Request != nil || got.Response != nil || len(got.Accounts) != 0 {
				t.Fatalf("invalid exchange leaked pair or chose stale history: %+v %v", got, err)
			}
			encoded, _ := json.Marshal(got)
			if strings.Contains(string(encoded), "PRIVATE") {
				t.Fatal("unavailable exchange leaked prose")
			}
		})
	}
}

func TestCollaborationInformationExchangeLegacyMissingRequestAndAccess(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	legacy := util.MustParseUUID(f.fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": id, "actor_user_id": f.creator, "from_user_id": f.creator, "to_user_id": f.handler, "purpose": "information_return", "previous_status": "blocked", "note": "LEGACY_PRIVATE_REPLY"}))
	got, err := f.svc.InformationExchange(f.ctx, id, legacy)
	if err != nil || got.State != "available" || got.Request != nil || got.Response == nil || got.Response.Provenance.State != "legacy_unlinked" {
		t.Fatalf("legacy reply was invented/lost: %+v %v", got, err)
	}
	if _, err = f.svc.InformationExchange(f.ctx, id, util.MustParseUUID(uuid.NewString())); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("unknown selection: %v", err)
	}
	viewer := f.fx.User(t, "Source reader", "exchange-reader-"+uuid.NewString()+"@example.test")
	f.fx.Member(t, f.workspace, viewer, "member")
	ctx := auth.WithAuthenticatedPrincipal(context.Background(), stageCredential(viewer).Principal)
	if _, err = f.svc.InformationExchange(ctx, id, legacy); err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, f.workspace, viewer)
	if _, err = f.svc.InformationExchange(ctx, id, legacy); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("revoked source access leaked response: %v", err)
	}
}

func TestCollaborationInformationExchangeNotificationMalformedAndDenied(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	if _, err := f.svc.RequestInformation(collaborationContext(f.handler), handoffAsk(t, f, 1, f.creator, "PRIVATE_NOTIFICATION_QUESTION")); err != nil {
		t.Fatal(err)
	}
	request := activeInformationRequest(t, f)
	page, err := f.svc.ListNotifications(f.ctx, CollaborationNotificationsQuery{Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	var notificationID pgtype.UUID
	for _, item := range page.Items {
		if item.Kind == "information_requested" {
			notificationID = item.ID
			if item.InformationHandoffID == nil {
				t.Fatal("valid event missing target")
			}
		}
	}
	if !notificationID.Valid {
		t.Fatal("notification fixture missing")
	}
	f.fx.Exec(t, `UPDATE collaboration_event SET payload=jsonb_set(payload,'{target_user_id}',to_jsonb($2::text)) WHERE issue_id=$1 AND kind='information_requested'`, id, f.handler)
	page, err = f.svc.ListNotifications(f.ctx, CollaborationNotificationsQuery{Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range page.Items {
		if item.ID == notificationID && (item.InformationHandoffID != nil || item.InformationPreview != nil) {
			t.Fatal("malformed event exposed content")
		}
	}
	f.fx.Exec(t, `UPDATE collaboration_event SET payload=jsonb_set(payload,'{target_user_id}',to_jsonb($2::text)) WHERE issue_id=$1 AND kind='information_requested'`, id, f.creator)
	returned := handoffReturn(t, f, 2, request, "todo")
	returned.Note = "PRIVATE_NOTIFICATION_REPLY"
	if _, err = f.svc.ReturnInformation(f.ctx, returned); err != nil {
		t.Fatal(err)
	}
	beforeDenial, err := f.svc.ListNotifications(collaborationContext(f.handler), CollaborationNotificationsQuery{Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	hasReplyPreview := false
	for _, item := range beforeDenial.Items {
		if item.Kind == "information_returned" && item.InformationPreview != nil && *item.InformationPreview == returned.Note {
			hasReplyPreview = true
		}
	}
	if !hasReplyPreview {
		t.Fatal("denial fixture never exposed the permitted reply preview")
	}
	f.fx.Exec(t, `UPDATE issue_participant SET revoked_at=now(),epoch=epoch+1 WHERE issue_id=$1 AND user_id=$2`, id, f.handler)
	if _, err = f.svc.InformationExchange(collaborationContext(f.handler), id, request); !collaborationErrorCode(err, "not_found") {
		t.Fatalf("revoked participant read content: %v", err)
	}
	page, err = f.svc.ListNotifications(collaborationContext(f.handler), CollaborationNotificationsQuery{Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range page.Items {
		if item.CanOpen || item.InformationHandoffID != nil || item.InformationPreview != nil {
			t.Fatal("denied notification exposed extension")
		}
	}
	retained, err := f.svc.InformationExchange(f.ctx, id, request)
	if err != nil || len(retained.Accounts) != 2 {
		t.Fatalf("historical participant names were restricted to the current roster: %+v %v", retained, err)
	}
}

func TestCollaborationInformationExchangeResponseBudget(t *testing.T) {
	f := newCollaborationHandoffFixture(t)
	id := f.issue.Issue.ID
	legacy := util.MustParseUUID(f.fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": id, "actor_user_id": f.creator,
		"from_user_id": f.creator, "to_user_id": f.handler, "purpose": "information_return", "previous_status": "blocked",
		"note": strings.Repeat("<", 65536)}))
	if _, err := f.svc.InformationExchange(f.ctx, id, legacy); !collaborationErrorCode(err, "information_context_unavailable") {
		t.Fatalf("escaped response exceeded complete JSON budget: %v", err)
	}
}

func TestCollaborationInformationExchangeNotificationPreview(t *testing.T) {
	for _, tc := range []struct{ note, want string }{
		{"## 需求\n\n**只需要** [数字](https://private.example) 就可以了。", "需求 只需要 数字 就可以了。"},
		{"第一行\n第二行\n\n`123456` &amp; 字母", "第一行 第二行 123456 & 字母"},
		{"<div>private HTML</div>\n\n可见正文", "可见正文"},
	} {
		if got := informationNotificationPreview(tc.note); got != tc.want {
			t.Errorf("preview %q: got %q want %q", tc.note, got, tc.want)
		}
	}
	got := informationNotificationPreview(strings.Repeat("补😀", 200))
	if utf8.RuneCountInString(got) != 240 || !utf8.ValidString(got) || !strings.HasSuffix(got, "…") {
		t.Fatal("preview split Unicode or exceeded limit")
	}
}
