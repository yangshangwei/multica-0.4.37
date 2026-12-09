package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/multica-ai/multica/server/internal/realtime"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestUnifiedInboxAccountWorkspaceSubscriptionUsesCurrentMembership(t *testing.T) {
	for _, mode := range []string{"legacy", "password"} {
		t.Run(mode, func(t *testing.T) {
			t.Setenv("MULTICA_AUTH_MODE", mode)
			fx := testutil.New(testPool, testWorkspaceID, testUserID)
			viewer := fx.User(t, "Inbox realtime viewer", "inbox-realtime-"+uuid.NewString()+"@example.test")
			if mode == "password" {
				fx.InsertNoID(t, "user_password_credential", testutil.Cols{"user_id": viewer, "username": "inbox_" + uuid.NewString(), "password_hash": "test-not-used-for-login"}, "user_id=$1", viewer)
			}
			fx.Member(t, testWorkspaceID, viewer, "member")
			q := db.New(testPool)
			hub := realtime.NewHub()
			hub.SetPasswordQueries(q)
			hub.SetAuthorizer(&collaborationScopeAuthorizer{workspace: newScopeAuthorizer(q), service: service.NewCollaborationService(q, testPool, nil)})
			go hub.Run()
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { realtime.HandleWebSocket(hub, nil, nil, nil, w, r) }))
			defer server.Close()
			conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http")+"?scope=account", nil)
			if err != nil {
				t.Fatal(err)
			}
			defer conn.Close()
			read := func() map[string]json.RawMessage {
				t.Helper()
				_ = conn.SetReadDeadline(time.Now().Add(4 * time.Second))
				var frame map[string]json.RawMessage
				if err := conn.ReadJSON(&frame); err != nil {
					t.Fatal(err)
				}
				return frame
			}
			if err := conn.WriteJSON(map[string]any{"type": "auth", "payload": map[string]string{"token": platformRouterJWT(t, viewer, nil)}}); err != nil {
				t.Fatal(err)
			}
			if frame := read(); string(frame["type"]) != `"auth_ack"` {
				t.Fatalf("account authentication failed: %s", frame)
			}
			subscribe := func(id, expected string) {
				t.Helper()
				if err := conn.WriteJSON(map[string]any{"type": "subscribe", "payload": map[string]string{"scope": "workspace", "id": id}}); err != nil {
					t.Fatal(err)
				}
				if frame := read(); string(frame["type"]) != `"`+expected+`"` {
					t.Fatalf("workspace subscription: %s", frame)
				}
			}
			subscribe(uuid.NewString(), "subscribe_error")
			subscribe(testWorkspaceID, "subscribe_ack")
			hub.BroadcastToWorkspace(testWorkspaceID, []byte(`{"type":"issue:updated","payload":{"title":"authorized"}}`))
			if frame := read(); string(frame["type"]) != `"issue:updated"` {
				t.Fatalf("current member lost ordinary realtime: %s", frame)
			}
			fx.Exec(t, `DELETE FROM member WHERE workspace_id=$1 AND user_id=$2`, testWorkspaceID, viewer)
			hub.BroadcastToWorkspace(testWorkspaceID, []byte(`{"type":"issue:updated","payload":{"private":"MUST_NOT_SEND"}}`))
			frame := read()
			if string(frame["type"]) != `"subscribe_error"` || strings.Contains(string(frame["payload"]), "MUST_NOT_SEND") || !strings.Contains(string(frame["payload"]), "forbidden") {
				t.Fatalf("former member received private workspace content: %s", frame)
			}
			subscribe(testWorkspaceID, "subscribe_error")
			hub.BroadcastToScope(realtime.ScopeAccount, viewer, []byte(`{"type":"collaboration:workbench_changed","payload":{}}`))
			if frame := read(); string(frame["type"]) != `"collaboration:workbench_changed"` {
				t.Fatalf("membership loss closed the account connection: %s", frame)
			}
		})
	}
}
