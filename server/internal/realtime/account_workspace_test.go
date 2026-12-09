package realtime

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/internal/auth"
)

type accountWorkspaceAccess struct {
	mu               sync.Mutex
	member           bool
	failed           error
	entered, release chan struct{}
}

func (a *accountWorkspaceAccess) AuthorizeScope(ctx context.Context, user, workspace, scope, id string) (bool, error) {
	p, ok := auth.AuthenticatedPrincipalFromContext(ctx)
	if !ok || p.UserID != user || p.AgentActor || p.Kind != auth.CredentialJWT {
		return false, nil
	}
	if scope == ScopeAccount {
		return user == id, nil
	}
	if scope != ScopeWorkspace || workspace != "" || id != testWorkspaceID {
		return false, nil
	}
	a.mu.Lock()
	entered, release := a.entered, a.release
	a.entered, a.release = nil, nil
	a.mu.Unlock()
	if entered != nil {
		close(entered)
		select {
		case <-release:
		case <-ctx.Done():
			return false, ctx.Err()
		}
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.member, a.failed
}

func TestAccountWorkspaceExplicitSubscriptionAndQueuedRevocation(t *testing.T) {
	access := &accountWorkspaceAccess{member: true}
	hub, conn := accountTestSocket(t, access)
	if hub.HasLocalSubscribers(ScopeWorkspace, testWorkspaceID) {
		t.Fatal("account connection implicitly joined a workspace")
	}
	if f := subscribeAccountScope(t, conn, ScopeWorkspace, "another-workspace"); f.Type != "subscribe_error" || f.Payload["error"] != "forbidden" {
		t.Fatalf("nonmember workspace was admitted: %+v", f)
	}
	if f := subscribeAccountScope(t, conn, ScopeWorkspace, testWorkspaceID); f.Type != "subscribe_ack" {
		t.Fatalf("explicit current membership failed: %+v", f)
	}
	hub.BroadcastToWorkspace(testWorkspaceID, []byte(`{"type":"issue:updated","payload":{"workspace_id":"test-workspace","title":"authorized"}}`))
	if f := readAccountFrame(t, conn); f.Type != "issue:updated" || f.Payload["title"] != "authorized" {
		t.Fatalf("ordinary workspace delivery was lost: %+v", f)
	}
	entered, release := make(chan struct{}), make(chan struct{})
	access.mu.Lock()
	access.entered, access.release = entered, release
	access.mu.Unlock()
	if err := hub.PublishWithID(ScopeWorkspace, testWorkspaceID, "", []byte(`{"type":"issue:updated","payload":{"private":"MUST_NOT_SEND"}}`), "account-workspace-relay"); err != nil {
		t.Fatal(err)
	}
	select {
	case <-entered:
	case <-time.After(3 * time.Second):
		t.Fatal("queued relay frame bypassed its current membership check")
	}
	access.mu.Lock()
	access.member = false
	access.mu.Unlock()
	close(release)
	f := readAccountFrame(t, conn)
	if f.Type != "subscribe_error" || len(f.Payload) != 3 || f.Payload["scope"] != ScopeWorkspace || f.Payload["id"] != testWorkspaceID || f.Payload["error"] != "forbidden" {
		t.Fatalf("revocation disclosed queued content: %+v", f)
	}
	if hub.HasLocalSubscribers(ScopeWorkspace, testWorkspaceID) {
		t.Fatal("revoked workspace room was retained")
	}
	expectLiveSocket(t, conn)
	if f = subscribeAccountScope(t, conn, ScopeWorkspace, testWorkspaceID); f.Type != "subscribe_error" {
		t.Fatalf("revoked membership was resubscribed: %+v", f)
	}
	if f = subscribeAccountScope(t, conn, ScopeAccount, testUserID); f.Type != "subscribe_ack" {
		t.Fatal("workspace loss removed independent account authority")
	}
}

func TestAccountWorkspaceTransientFailureAndManualUnsubscribe(t *testing.T) {
	access := &accountWorkspaceAccess{member: true, failed: errors.New("database unavailable")}
	hub, conn := accountTestSocket(t, access)
	if f := subscribeAccountScope(t, conn, ScopeWorkspace, testWorkspaceID); f.Type != "subscribe_error" || f.Payload["error"] != "lookup_failed" {
		t.Fatalf("lookup failure was treated as permission denial: %+v", f)
	}
	access.mu.Lock()
	access.failed = nil
	access.mu.Unlock()
	if f := subscribeAccountScope(t, conn, ScopeWorkspace, testWorkspaceID); f.Type != "subscribe_ack" {
		t.Fatal("lookup recovery failed")
	}
	access.mu.Lock()
	access.failed = errors.New("database unavailable")
	access.mu.Unlock()
	hub.BroadcastToWorkspace(testWorkspaceID, []byte(`{"type":"issue:updated","payload":{"private":"MUST_NOT_SEND"}}`))
	// A following account marker orders the failed check without read timeouts.
	hub.BroadcastToScope(ScopeAccount, testUserID, []byte(`{"type":"marker","payload":{}}`))
	if f := readAccountFrame(t, conn); f.Type != "marker" {
		t.Fatalf("transient failure disclosed content or forged revocation: %+v", f)
	}
	if !hub.HasLocalSubscribers(ScopeWorkspace, testWorkspaceID) {
		t.Fatal("transient failure removed desired workspace subscription")
	}
	access.mu.Lock()
	access.failed = nil
	access.mu.Unlock()
	if err := conn.WriteJSON(map[string]any{"type": "unsubscribe", "payload": map[string]string{"scope": ScopeWorkspace, "id": testWorkspaceID}}); err != nil {
		t.Fatal(err)
	}
	if f := readAccountFrame(t, conn); f.Type != "unsubscribe_ack" {
		t.Fatal("workspace did not unsubscribe")
	}
	hub.BroadcastToWorkspace(testWorkspaceID, []byte(`{"type":"issue:updated","payload":{"private":"MUST_NOT_SEND"}}`))
	hub.BroadcastToScope(ScopeAccount, testUserID, []byte(`{"type":"marker","payload":{}}`))
	if f := readAccountFrame(t, conn); f.Type != "marker" {
		t.Fatalf("former workspace continued to send: %+v", f)
	}
}
