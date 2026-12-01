package service

import (
	"encoding/json"
	"testing"

	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// A policy event may advance event order; assisted must preserve every other
// execution fact rather than silently applying an old Resume observation.
func manualPolicyExecutionSnapshot(t *testing.T, f *collaborationQueueFixture) string {
	t.Helper()
	var snapshot map[string]json.RawMessage
	if err := json.Unmarshal([]byte(controlStateSnapshot(t, f)), &snapshot); err != nil {
		t.Fatal(err)
	}
	delete(snapshot, "events")
	var session map[string]json.RawMessage
	if err := json.Unmarshal(snapshot["session"], &session); err != nil {
		t.Fatal(err)
	}
	delete(session, "event_seq")
	encoded, err := json.Marshal(session)
	if err != nil {
		t.Fatal(err)
	}
	snapshot["session"] = encoded
	encoded, err = json.Marshal(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	return string(encoded)
}

// Persisting the policy with otherwise-active execution deliberately represents
// an old queue observation. Admission must read the locked task policy itself.
func seedManualCollaborationPolicy(t *testing.T, f *collaborationQueueFixture) {
	t.Helper()
	if err := f.svc.Queries.UpdateCollaborationAIPolicy(f.ctx, db.UpdateCollaborationAIPolicyParams{IssueID: f.issue.Issue.ID, AiPolicy: "manual"}); err != nil {
		t.Fatal(err)
	}
}
