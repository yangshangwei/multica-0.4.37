package service

import (
	"testing"
)

// Both cases stay in QA so the opposite human decision is otherwise available.
// Actual report, claim, permit and settled outcome owners create the evidence.

func tc13QAFacts(t *testing.T, f *stageRuntimeFixture) map[string]string {
	t.Helper()
	out := map[string]string{}
	for table, predicate := range map[string]string{
		"issue": "id=$1", "issue_collaboration": "issue_id=$1", "collaboration_session": "issue_id=$1",
		"collaboration_stage_task": "issue_id=$1", "collaboration_stage_decision": "issue_id=$1", "collaboration_stage_revocation": "issue_id=$1",
		"collaboration_stage_candidate": "issue_id=$1", "collaboration_operation": "scope_kind='issue' AND scope_id=$1",
		"collaboration_event": "issue_id=$1", "collaboration_notification": "issue_id=$1", "comment": "issue_id=$1",
		"collaboration_command":         "session_id IN (SELECT id FROM collaboration_session WHERE issue_id=$1)",
		"collaboration_execution_group": "session_id IN (SELECT id FROM collaboration_session WHERE issue_id=$1)",
		"collaboration_run":             "session_id IN (SELECT id FROM collaboration_session WHERE issue_id=$1)",
		"collaboration_run_event":       "run_id IN (SELECT id FROM collaboration_run WHERE session_id IN (SELECT id FROM collaboration_session WHERE issue_id=$1))",
		"collaboration_test_subject":    "command_id IN (SELECT id FROM collaboration_command WHERE session_id IN (SELECT id FROM collaboration_session WHERE issue_id=$1))",
		"agent_task_queue":              "issue_id=$1 OR issue_id IN (SELECT id FROM issue WHERE parent_issue_id=$1)",
	} {
		var rows string
		f.fx.QueryRow(t, `SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb)::text FROM `+table+` x WHERE `+predicate, f.issue.Issue.ID).Scan(&rows)
		out[table] = rows
	}
	return out
}
