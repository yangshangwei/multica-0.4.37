package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/events"
	"github.com/multica-ai/multica/server/internal/realtime"
	"github.com/multica-ai/multica/server/internal/service"
)

func TestCollaborationChildrenHintsUseOnlyAuthorizedIssueScope(t *testing.T) {
	bus := events.New()
	b := &fakeBroadcaster{}
	registerListeners(bus, b)
	id := uuid.NewString()
	bus.Publish(events.Event{Type: service.CollaborationChildrenChanged, WorkspaceID: "must-not-broadcast", ActorID: "must-not-copy", Payload: map[string]any{"issue_id": id}})
	if len(b.scopeCalls) != 1 || b.scopeCalls[0].scopeType != realtime.ScopeIssue || b.scopeCalls[0].scopeID != id || len(b.workspaceCalls) != 0 || len(b.userCalls) != 0 || b.broadcastCalled != 0 {
		t.Fatalf("child hint used a broader audience: %+v", b)
	}
	var frame map[string]json.RawMessage
	if err := json.Unmarshal(b.scopeCalls[0].msg, &frame); err != nil || len(frame) != 2 || strings.Contains(string(b.scopeCalls[0].msg), "must-not") {
		t.Fatal("child hint leaked actor/workspace payload")
	}
	bus.Publish(events.Event{Type: service.CollaborationChildrenChanged, Payload: map[string]any{"issue_id": id, "body": "PRIVATE"}})
	if len(b.scopeCalls) != 1 {
		t.Fatal("malformed child hint was forwarded")
	}
}
