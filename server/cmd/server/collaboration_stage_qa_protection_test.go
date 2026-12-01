package main

import (
	"encoding/json"
	"testing"

	"github.com/multica-ai/multica/server/internal/testutil"
)

// The actual router protects a valid reason-only QA return. The service suite
// separately supplies the settled report for a fully signable opposite approval.

func tc13RouterQAFacts(t *testing.T, fx *testutil.Fixture, workspace string) map[string]json.RawMessage {
	t.Helper()
	result := map[string]json.RawMessage{}
	for table, predicate := range map[string]string{
		"issue": "workspace_id=$1", "issue_collaboration": "issue_id IN (SELECT id FROM issue WHERE workspace_id=$1)",
		"collaboration_stage_task": "workspace_id=$1", "collaboration_stage_role": "workspace_id=$1", "collaboration_stage_child": "workspace_id=$1",
		"collaboration_stage_candidate": "workspace_id=$1", "collaboration_stage_decision": "workspace_id=$1", "collaboration_stage_revocation": "workspace_id=$1",
		"collaboration_operation": "scope_kind='issue' AND scope_id IN (SELECT id FROM issue WHERE workspace_id=$1)",
		"collaboration_event":     "issue_id IN (SELECT id FROM issue WHERE workspace_id=$1)", "collaboration_notification": "issue_id IN (SELECT id FROM issue WHERE workspace_id=$1)",
		"collaboration_session": "issue_id IN (SELECT id FROM issue WHERE workspace_id=$1)", "comment": "workspace_id=$1",
		"collaboration_command":   "session_id IN (SELECT s.id FROM collaboration_session s JOIN issue i ON i.id=s.issue_id WHERE i.workspace_id=$1)",
		"collaboration_run":       "session_id IN (SELECT s.id FROM collaboration_session s JOIN issue i ON i.id=s.issue_id WHERE i.workspace_id=$1)",
		"collaboration_run_event": "run_id IN (SELECT r.id FROM collaboration_run r JOIN collaboration_session s ON s.id=r.session_id JOIN issue i ON i.id=s.issue_id WHERE i.workspace_id=$1)",
		"agent_task_queue":        "agent_id IN (SELECT id FROM agent WHERE workspace_id=$1)",
	} {
		var raw string
		fx.QueryRow(t, `SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM `+table+` x WHERE `+predicate, workspace).Scan(&raw)
		result[table] = json.RawMessage(raw)
	}
	return result
}
