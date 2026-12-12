package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestSnoozeAndUnsnoozeChatSession(t *testing.T) {
	agentID := createHandlerTestAgent(t, "ChatSnoozeAgent", []byte("[]"))
	sessionID := createHandlerTestChatSession(t, agentID)

	future := time.Now().UTC().Add(2 * time.Hour).Truncate(time.Second)
	req := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/snooze", map[string]any{
		"snoozed_until": future.Format(time.RFC3339),
		"note":          "Follow up after lunch",
	})
	req = withURLParam(req, "sessionId", sessionID)
	req = withChatTestWorkspaceCtx(t, req)
	w := httptest.NewRecorder()
	testHandler.SnoozeChatSession(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("SnoozeChatSession: expected 200, got %d: %s", w.Code, w.Body.String())
	}
	var snoozed ChatSessionResponse
	if err := json.Unmarshal(w.Body.Bytes(), &snoozed); err != nil {
		t.Fatalf("decode snooze response: %v", err)
	}
	if snoozed.SnoozedUntil == nil {
		t.Fatalf("expected snoozed_until to be set")
	}
	if snoozed.SnoozeNote == nil || *snoozed.SnoozeNote != "Follow up after lunch" {
		t.Fatalf("expected snooze_note=%q, got %v", "Follow up after lunch", snoozed.SnoozeNote)
	}

	// Past timestamp is rejected.
	pastReq := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/snooze", map[string]any{
		"snoozed_until": time.Now().UTC().Add(-time.Hour).Format(time.RFC3339),
	})
	pastReq = withURLParam(pastReq, "sessionId", sessionID)
	pastReq = withChatTestWorkspaceCtx(t, pastReq)
	pastW := httptest.NewRecorder()
	testHandler.SnoozeChatSession(pastW, pastReq)
	if pastW.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for past snoozed_until, got %d", pastW.Code)
	}

	// Note > 200 runes is rejected.
	longReq := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/snooze", map[string]any{
		"snoozed_until": future.Format(time.RFC3339),
		"note":          strings.Repeat("a", 201),
	})
	longReq = withURLParam(longReq, "sessionId", sessionID)
	longReq = withChatTestWorkspaceCtx(t, longReq)
	longW := httptest.NewRecorder()
	testHandler.SnoozeChatSession(longW, longReq)
	if longW.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for >200 char note, got %d", longW.Code)
	}

	// Unsnooze immediately surfaces reminder with unread_count=1.
	unsnoozeReq := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/unsnooze", nil)
	unsnoozeReq = withURLParam(unsnoozeReq, "sessionId", sessionID)
	unsnoozeReq = withChatTestWorkspaceCtx(t, unsnoozeReq)
	unsnoozeW := httptest.NewRecorder()
	testHandler.UnsnoozeChatSession(unsnoozeW, unsnoozeReq)
	if unsnoozeW.Code != http.StatusOK {
		t.Fatalf("UnsnoozeChatSession: expected 200, got %d: %s", unsnoozeW.Code, unsnoozeW.Body.String())
	}
	var reminded ChatSessionResponse
	if err := json.Unmarshal(unsnoozeW.Body.Bytes(), &reminded); err != nil {
		t.Fatalf("decode unsnooze response: %v", err)
	}
	if reminded.SnoozedUntil != nil {
		t.Fatalf("expected snoozed_until cleared, got %v", *reminded.SnoozedUntil)
	}
	if reminded.RemindedAt == nil {
		t.Fatalf("expected reminded_at set")
	}
	if !reminded.HasUnread || reminded.UnreadCount != 1 {
		t.Fatalf("expected unread_count=1, got has_unread=%v unread_count=%d", reminded.HasUnread, reminded.UnreadCount)
	}

	// Marking read clears reminded_at and snooze_note.
	readReq := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/read", nil)
	readReq = withURLParam(readReq, "sessionId", sessionID)
	readReq = withChatTestWorkspaceCtx(t, readReq)
	readW := httptest.NewRecorder()
	testHandler.MarkChatSessionRead(readW, readReq)
	if readW.Code != http.StatusNoContent {
		t.Fatalf("MarkChatSessionRead: expected 204, got %d", readW.Code)
	}
	updated, err := testHandler.Queries.GetChatSession(context.Background(), util.MustParseUUID(sessionID))
	if err != nil {
		t.Fatalf("GetChatSession: %v", err)
	}
	if updated.RemindedAt.Valid || updated.SnoozeNote != "" {
		t.Fatalf("expected reminded_at and snooze_note cleared after read, got reminded=%v note=%q", updated.RemindedAt.Valid, updated.SnoozeNote)
	}
}

func TestSnoozeChatSession_ArchivedRejected(t *testing.T) {
	agentID := createHandlerTestAgent(t, "ChatSnoozeArchivedAgent", []byte("[]"))
	sessionID := createHandlerTestChatSession(t, agentID)

	if _, err := testHandler.Queries.SetChatSessionArchived(context.Background(), db.SetChatSessionArchivedParams{
		ID:       util.MustParseUUID(sessionID),
		Archived: true,
	}); err != nil {
		t.Fatalf("SetChatSessionArchived: %v", err)
	}

	req := newRequest(http.MethodPost, "/api/chat/sessions/"+sessionID+"/snooze", map[string]any{
		"snoozed_until": time.Now().UTC().Add(time.Hour).Format(time.RFC3339),
	})
	req = withURLParam(req, "sessionId", sessionID)
	req = withChatTestWorkspaceCtx(t, req)
	w := httptest.NewRecorder()
	testHandler.SnoozeChatSession(w, req)
	if w.Code != http.StatusConflict {
		t.Fatalf("expected 409 for archived session, got %d", w.Code)
	}
}

func TestExpireChatSessionSnoozesOnce_AndSendMessageWakesEarly(t *testing.T) {
	agentID := createHandlerTestAgent(t, "ChatSnoozeExpireAgent", []byte("[]"))
	dueSessionID := createHandlerTestChatSession(t, agentID)
	wakeSessionID := createHandlerTestChatSession(t, agentID)

	if _, err := testHandler.Queries.SetChatSessionSnooze(context.Background(), db.SetChatSessionSnoozeParams{
		ID:           util.MustParseUUID(dueSessionID),
		SnoozedUntil: pgtype.Timestamptz{Time: time.Now().UTC().Add(-time.Minute), Valid: true},
		SnoozeNote:   "Check PR",
	}); err != nil {
		t.Fatalf("SetChatSessionSnooze due: %v", err)
	}
	if _, err := testHandler.Queries.SetChatSessionSnooze(context.Background(), db.SetChatSessionSnoozeParams{
		ID:           util.MustParseUUID(wakeSessionID),
		SnoozedUntil: pgtype.Timestamptz{Time: time.Now().UTC().Add(2 * time.Hour), Valid: true},
		SnoozeNote:   "Later",
	}); err != nil {
		t.Fatalf("SetChatSessionSnooze wake: %v", err)
	}

	if err := testHandler.expireChatSessionSnoozesOnce(context.Background()); err != nil {
		t.Fatalf("expireChatSessionSnoozesOnce: %v", err)
	}

	dueAfter, err := testHandler.Queries.GetChatSession(context.Background(), util.MustParseUUID(dueSessionID))
	if err != nil {
		t.Fatalf("GetChatSession due: %v", err)
	}
	if dueAfter.SnoozedUntil.Valid || !dueAfter.RemindedAt.Valid || dueAfter.SnoozeNote != "Check PR" {
		t.Fatalf("expected due session woken with reminded_at and preserved note, got snoozed=%v reminded=%v note=%q", dueAfter.SnoozedUntil.Valid, dueAfter.RemindedAt.Valid, dueAfter.SnoozeNote)
	}

	// Sending a new user message wakes the snoozed session early and clears snooze state.
	sendReq := newRequest(http.MethodPost, "/api/chat/sessions/"+wakeSessionID+"/messages", map[string]any{
		"content": "Actually let's continue now",
	})
	sendReq = withURLParam(sendReq, "sessionId", wakeSessionID)
	sendReq = withChatTestWorkspaceCtx(t, sendReq)
	sendW := httptest.NewRecorder()
	testHandler.SendChatMessage(sendW, sendReq)
	if sendW.Code != http.StatusCreated {
		t.Fatalf("SendChatMessage: expected 201, got %d: %s", sendW.Code, sendW.Body.String())
	}
	wakeAfter, err := testHandler.Queries.GetChatSession(context.Background(), util.MustParseUUID(wakeSessionID))
	if err != nil {
		t.Fatalf("GetChatSession wake: %v", err)
	}
	if wakeAfter.SnoozedUntil.Valid || wakeAfter.RemindedAt.Valid || wakeAfter.SnoozeNote != "" {
		t.Fatalf("expected send to clear snooze state, got snoozed=%v reminded=%v note=%q", wakeAfter.SnoozedUntil.Valid, wakeAfter.RemindedAt.Valid, wakeAfter.SnoozeNote)
	}
}
