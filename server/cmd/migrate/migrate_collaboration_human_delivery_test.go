package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationHumanDeliveryMigrationPreservesHistoryAndUnknownRuns(t *testing.T) {
	ctx, fx, _, opts := switchMigrationFixture(t)
	historyTables := []string{"issue", "issue_participant", "comment", "comment_reaction", "issue_handoff", "collaboration_event", "collaboration_attachment", "collaboration_attachment_reference", "collaboration_run_event", "collaboration_stage_submission"}
	for _, table := range append([]string{"issue_collaboration", "collaboration_execution_gate", "collaboration_grant", "collaboration_business_capability", "collaboration_termination", "collaboration_command", "collaboration_batch", "collaboration_delegation", "collaboration_execution_group", "collaboration_run", "collaboration_runtime_reservation", "collaboration_session", "collaboration_channel"}, historyTables...) {
		fx.Exec(t, `CREATE TABLE `+table+` (LIKE public.`+table+` INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`)
	}
	var terminalFunction string
	if err := fx.Pool.QueryRow(ctx, `SELECT pg_get_functiondef(oid) FROM pg_proc WHERE proname='collaboration_managed_execution_ended' AND pronamespace='public'::regnamespace`).Scan(&terminalFunction); err != nil {
		t.Fatal(err)
	}
	fx.Exec(t, strings.Replace(terminalFunction, "public.collaboration_managed_execution_ended", "collaboration_managed_execution_ended", 1))
	// Reconstruct only the two pre-upgrade contracts changed by this migration.
	fx.Exec(t, `ALTER TABLE issue_collaboration DROP COLUMN initiator_user_id; ALTER TABLE issue_collaboration ALTER COLUMN ai_policy SET NOT NULL; ALTER TABLE issue_collaboration ALTER COLUMN ai_policy SET DEFAULT 'assisted'; ALTER TABLE collaboration_execution_gate DROP CONSTRAINT collaboration_execution_retired`)
	fx.InsertNoID(t, "collaboration_execution_gate", testutil.Cols{"id": 1, "enabled": true, "host_execution_enabled": true, "creation_enabled": false}, "id=1")
	manual, assisted := uuid.NewString(), uuid.NewString()
	for id, policy := range map[string]string{manual: "manual", assisted: "assisted"} {
		fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"issue_id": id, "ai_policy": policy}, "issue_id=$1", id)
	}
	session := fx.Insert(t, "collaboration_session", testutil.Cols{"issue_id": manual, "event_seq": 42, "queue_state": "active"})
	target, runtime, workspace, agent, installation, binding := uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString(), uuid.NewString()
	grant := fx.Insert(t, "collaboration_grant", testutil.Cols{"target_id": target, "config_version": 1, "role": "agent", "issue_id": manual, "owner_user_id": uuid.NewString(), "owner_auth_epoch": 1, "execution_workspace_id": workspace, "agent_id": agent, "runtime_id": runtime, "identity_kind": "enrolled", "installation_id": installation, "binding_id": binding, "binding_epoch": 1})
	command := fx.Insert(t, "collaboration_command", testutil.Cols{"target_id": target, "input_event_id": uuid.NewString(), "session_id": session, "seq": 1, "author_user_id": uuid.NewString(), "participant_epoch": 1, "author_auth_epoch": 1, "lifecycle_epoch": 1, "content": "Retained historical request", "state": "waiting"})
	channel := fx.Insert(t, "collaboration_channel", testutil.Cols{"session_id": session, "root_agent_id": agent})
	batch := fx.Insert(t, "collaboration_batch", testutil.Cols{"session_id": session, "channel_id": channel, "effective_target_id": target, "seq": 1})
	group := fx.Insert(t, "collaboration_execution_group", testutil.Cols{"session_id": session, "target_id": target, "command_id": command, "generation": 1, "target_epoch": 1, "config_version": 1, "roster": "[]"})
	task := uuid.NewString()
	var outputRun string
	var never, uncertain []string
	for _, scenario := range []struct {
		name, state   string
		authorized    int
		started, host bool
	}{
		{"prepared", "prepared", 0, false, false}, {"dispatched", "dispatched", 0, false, false}, {"preparing", "preparing", 0, false, false},
		{"lost_permit", "dispatched", 1, false, false}, {"running", "running", 1, true, false}, {"host_running", "running", 1, true, true},
	} {
		fields := testutil.Cols{"grant_id": grant, "grant_epoch": 1, "resource_epoch": 1, "execution_workspace_id": workspace, "runtime_id": runtime, "installation_id": installation, "binding_id": binding, "binding_epoch": 1,
			"session_id": session, "command_id": command, "target_id": target, "group_id": group, "step_key": scenario.name, "step_kind": "agent", "agent_id": agent, "target_epoch": 1, "config_version": 1,
			"progress_state": scenario.state, "authorized_attempt_seq": scenario.authorized}
		if scenario.started {
			fields["started_at"] = "2026-11-29T01:02:03Z"
		}
		if scenario.host {
			fields["containment"] = "host_process_supervision_v1"
		}
		if scenario.name == "running" {
			fields["task_id"] = task
		}
		run := fx.Insert(t, "collaboration_run", fields)
		if scenario.name == "running" {
			outputRun = run
		}
		fx.InsertNoID(t, "collaboration_runtime_reservation", testutil.Cols{"run_id": run, "execution_workspace_id": workspace, "agent_id": agent, "runtime_id": runtime, "daemon_id": "retirement-fixture", "installation_id": installation, "binding_id": binding}, "run_id=$1", run)
		fx.Insert(t, "collaboration_termination", testutil.Cols{"issue_id": manual, "run_id": run, "fence": 1, "launch_nonce": uuid.NewString(), "deployment_id": uuid.NewString(), "installation_id": installation, "identity_kind": "enrolled", "public_key": make([]byte, 32), "token_hash": strings.Repeat("a", 64)})
		if scenario.authorized == 0 {
			never = append(never, run)
		} else {
			uncertain = append(uncertain, run)
		}
	}
	// A separate group with only a never-authorized descendant may settle its
	// in-flight batch; the mixed group above must remain uncertain.
	provenCommand := fx.Insert(t, "collaboration_command", testutil.Cols{"target_id": target, "input_event_id": uuid.NewString(), "session_id": session, "seq": 2, "author_user_id": uuid.NewString(), "participant_epoch": 1, "author_auth_epoch": 1, "lifecycle_epoch": 1, "content": "Never authorized retained input", "state": "in_flight"})
	provenGroup := fx.Insert(t, "collaboration_execution_group", testutil.Cols{"session_id": session, "target_id": target, "command_id": provenCommand, "generation": 2, "target_epoch": 1, "config_version": 1, "roster": "[]"})
	provenBatch := fx.Insert(t, "collaboration_batch", testutil.Cols{"session_id": session, "channel_id": channel, "effective_target_id": target, "seq": 2, "state": "in_flight", "group_id": provenGroup, "started_at": "2026-11-29T01:02:03Z"})
	fx.Exec(t, `UPDATE collaboration_command SET batch_id=$1,group_id=$2 WHERE id=$3`, provenBatch, provenGroup, provenCommand)
	fx.Insert(t, "collaboration_run", testutil.Cols{"grant_id": grant, "grant_epoch": 1, "resource_epoch": 1, "execution_workspace_id": workspace, "runtime_id": runtime, "installation_id": installation, "binding_id": binding, "binding_epoch": 1,
		"session_id": session, "command_id": provenCommand, "target_id": target, "group_id": provenGroup, "step_key": "never-authorized", "step_kind": "agent", "agent_id": agent, "target_epoch": 1, "config_version": 1, "progress_state": "prepared", "authorized_attempt_seq": 0})
	// Use the current public table definitions and their CHECK constraints for
	// retained business data, including nullable human/Agent file provenance.
	creator, handler := uuid.NewString(), uuid.NewString()
	for _, issue := range []string{manual, assisted} {
		fx.Insert(t, "issue", testutil.Cols{"id": issue, "workspace_id": workspace, "title": "Historical human delivery", "description": "Retain source and original responsibility", "status": "done",
			"creator_type": "member", "creator_id": creator, "assignee_type": "member", "assignee_id": creator, "project_id": uuid.NewString(), "revision": 8})
		for _, user := range []string{creator, handler} {
			fx.InsertNoID(t, "issue_participant", testutil.Cols{"issue_id": issue, "user_id": user, "epoch": 3}, "issue_id=$1 AND user_id=$2", issue, user)
		}
	}
	humanComment := fx.Insert(t, "comment", testutil.Cols{"issue_id": manual, "workspace_id": workspace, "author_type": "member", "author_id": handler,
		"content": "Original human discussion and result", "revision": 3, "dispatch_eligible": false})
	agentComment := fx.Insert(t, "comment", testutil.Cols{"issue_id": manual, "workspace_id": workspace, "author_type": "agent", "author_id": agent, "parent_id": humanComment,
		"source_task_id": task, "content": "Historical Agent output with original task attribution", "revision": 2, "dispatch_eligible": false})
	fx.Insert(t, "comment_reaction", testutil.Cols{"comment_id": agentComment, "workspace_id": workspace, "actor_type": "member", "actor_id": creator, "emoji": "👍"})
	fileFields := func(name string) testutil.Cols {
		return testutil.Cols{"issue_id": manual, "source_workspace_id": workspace, "storage_key": "private/collaboration/" + uuid.NewString(), "version": 2,
			"name": name, "content_type": "text/plain", "size_bytes": 47, "content_sha256": strings.Repeat("c", 64), "encryption_key": []byte(strings.Repeat("k", 32)),
			"created_at": "2026-11-28T01:02:03Z", "delivered_at": "2026-11-28T02:03:04Z"}
	}
	humanFile := fileFields("human-result.txt")
	humanFile["uploader_user_id"], humanFile["draft_id"], humanFile["upload_request_id"], humanFile["intended_issue_id"] = handler, uuid.NewString(), uuid.NewString(), manual
	humanAttachment := fx.Insert(t, "collaboration_attachment", humanFile)
	agentFile := fileFields("agent-evidence.txt")
	agentFile["uploader_agent_id"], agentFile["run_id"], agentFile["attempt_seq"] = agent, outputRun, 1
	agentAttachment := fx.Insert(t, "collaboration_attachment", agentFile)
	for _, reference := range []struct{ attachment, kind, id string }{
		{humanAttachment, "comment", humanComment}, {agentAttachment, "comment", agentComment}, {agentAttachment, "run", outputRun},
	} {
		fx.InsertNoID(t, "collaboration_attachment_reference", testutil.Cols{"attachment_id": reference.attachment, "reference_kind": reference.kind, "reference_id": reference.id, "reference_revision": 2},
			"attachment_id=$1 AND reference_kind=$2 AND reference_id=$3", reference.attachment, reference.kind, reference.id)
	}
	jsonPayload := func(value any) string {
		encoded, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		return string(encoded)
	}
	fx.Insert(t, "collaboration_run_event", testutil.Cols{"issue_id": manual, "run_id": outputRun, "producer_event_id": "retained-output", "seq": 1, "kind": "comment",
		"payload": jsonPayload(map[string]any{"comment_id": agentComment, "attachment_ids": []string{agentAttachment}})})
	submission := fx.Insert(t, "issue_handoff", testutil.Cols{"issue_id": manual, "actor_user_id": handler, "from_user_id": handler, "to_user_id": creator,
		"purpose": "acceptance", "note": "Original immutable delivery result", "previous_status": "in_progress"})
	fx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": manual, "event_seq": 41, "actor_user_id": handler, "kind": "acceptance_submitted", "outbox_state": "delivered",
		"payload": jsonPayload(map[string]any{"handoff_id": submission, "target_user_id": creator, "request_id": uuid.NewString(), "delivery": map[string]any{
			"version": 1, "issue_id": manual, "submission_id": submission, "author_user_id": handler, "lifecycle_epoch": "1", "basis": "Original human verification basis",
			"attachment_ids": []string{humanAttachment, agentAttachment}, "source_comment_id": agentComment}})})
	fx.Insert(t, "collaboration_event", testutil.Cols{"issue_id": manual, "event_seq": 42, "actor_user_id": creator, "kind": "completed", "outbox_state": "delivered",
		"payload": jsonPayload(map[string]any{"previous_status": "in_review", "status": "done", "delivery_decision": map[string]any{
			"version": 1, "submission_id": submission, "lifecycle_epoch": "1", "kind": "accepted", "reason": nil, "target_user_id": nil}})})
	fx.InsertNoID(t, "collaboration_stage_submission", testutil.Cols{"submission_id": submission, "issue_id": manual, "workspace_id": workspace, "lifecycle_epoch": 1, "policy_revision": 2, "role_revision": 3, "stage_revision": 4,
		"scope_decision_id": uuid.NewString(), "candidate_id": uuid.NewString(), "candidate_version": 5, "content_digest": strings.Repeat("d", 64), "release_decision_id": uuid.NewString(),
		"execution_observation_id": uuid.NewString(), "operation_id": uuid.NewString(), "actor_user_id": creator}, "submission_id=$1", submission)
	historySnapshot := func() map[string]string {
		state := make(map[string]string, len(historyTables))
		for _, table := range historyTables {
			var rows string
			fx.QueryRow(t, `SELECT COALESCE(jsonb_agg(to_jsonb(retained) ORDER BY to_jsonb(retained)::text),'[]'::jsonb)::text FROM `+table+` retained`).Scan(&rows)
			if rows == "[]" {
				t.Fatalf("history fixture did not populate %s", table)
			}
			state[table] = rows
		}
		return state
	}
	beforeHistory := historySnapshot()
	assertHistory := func(phase string) {
		for table, rows := range historySnapshot() {
			if rows != beforeHistory[table] {
				t.Fatalf("%s changed retained %s rows, including identity, content, source or storage metadata", phase, table)
			}
		}
		t.Logf("%s preserved complete rows across %d populated human/output/history tables", phase, len(historyTables))
	}
	opts.Files = realMigrationFiles(t, []string{"890_collaboration_human_delivery"}, "up")
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatal(err)
	}
	assertHistory("upgrade")
	if fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE (issue_id=$1 AND ai_policy='manual') OR (issue_id=$2 AND ai_policy='assisted')`, manual, assisted) != 2 {
		t.Fatal("upgrade rewrote historical knowledge intent")
	}
	fresh := uuid.NewString()
	fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"issue_id": fresh}, "issue_id=$1", fresh)
	if fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1 AND ai_policy IS NULL`, fresh) != 1 {
		t.Fatal("new task still defaults to an AI policy")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_session WHERE id=$1 AND event_seq=42`, session) != 1 {
		t.Fatal("human event sequence was lost")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE id=$1 AND content='Retained historical request' AND state='cancelled'`, command) != 1 {
		t.Fatal("waiting input was dispatched or its history lost")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_batch WHERE id=$1 AND state='cancelled' AND settled_at IS NOT NULL`, batch) != 1 {
		t.Fatal("waiting batch was not terminally retired")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_grant WHERE id=$1 AND revoked_at IS NOT NULL`, grant) != 1 {
		t.Fatal("legacy grant remains effective")
	}
	for _, run := range never {
		if fx.Count(t, `SELECT count(*) FROM collaboration_run r JOIN collaboration_runtime_reservation v ON v.run_id=r.id WHERE r.id=$1 AND r.proof_state='never_launched_proven' AND r.settled_at IS NOT NULL AND v.released_at IS NOT NULL`, run) != 1 {
			t.Fatal("affirmatively never-launched run retained a false active reservation")
		}
	}
	for _, run := range uncertain {
		if fx.Count(t, `SELECT count(*) FROM collaboration_run r JOIN collaboration_runtime_reservation v ON v.run_id=r.id JOIN collaboration_termination x ON x.run_id=r.id WHERE r.id=$1 AND r.proof_state='unknown' AND r.settled_at IS NULL AND v.released_at IS NULL AND x.stop_requested_at IS NOT NULL AND x.confirmed_at IS NULL`, run) != 1 {
			t.Fatal("permitted or running execution was falsely reported terminated")
		}
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_execution_group WHERE id=$1 AND expansion_sealed_at IS NOT NULL AND NOT wake_pending`, group) != 1 {
		t.Fatal("group remains expandable")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_execution_group WHERE id=$1 AND state='ending' AND settled_at IS NULL`, group) != 1 {
		t.Fatal("mixed group settled without every descendant's terminal proof")
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_execution_group g JOIN collaboration_batch b ON b.group_id=g.id JOIN collaboration_command c ON c.batch_id=b.id WHERE g.id=$1 AND g.state='cancelled' AND g.settled_at IS NOT NULL AND b.state='cancelled' AND b.settled_at IS NOT NULL AND c.state='cancelled' AND c.content='Never authorized retained input'`, provenGroup) != 1 {
		t.Fatal("proven never-authorized group did not settle its retained batch and input")
	}
	for _, field := range []string{"enabled", "host_execution_enabled"} {
		if _, err := fx.Pool.Exec(ctx, `UPDATE collaboration_execution_gate SET `+field+`=true WHERE id=1`); err == nil {
			t.Fatal("old writer reopened shared execution")
		}
	}
	if fx.Count(t, `SELECT count(*) FROM collaboration_execution_gate WHERE id=1 AND NOT creation_enabled`) != 1 {
		t.Fatal("retirement changed independent creation policy")
	}
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatal("migration ledger replay failed", err)
	}
	assertHistory("upgrade replay")
	down := opts
	down.Direction = "down"
	down.Hooks = hooksForDirection("down")
	down.Files = realMigrationFiles(t, []string{"890_collaboration_human_delivery"}, "down")
	if err := runMigrations(ctx, fx.Pool, down); err == nil {
		t.Fatal("downgrade revived execution authority")
	}
	assertHistory("refused downgrade")
	if fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE id=ANY($1::uuid[]) AND settled_at IS NULL`, uncertain) != len(uncertain) {
		t.Fatal("refused downgrade changed unknown execution facts")
	}
}
