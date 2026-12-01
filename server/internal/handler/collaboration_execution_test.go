package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
)

type collaborationExecutionFixtureIDs struct {
	issue, session, target, squad, member string
	squadChannel, squadGroup              string
}

func collaborationExecutionReadFixture(t *testing.T) collaborationExecutionFixtureIDs {
	t.Helper()
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	session, err := testHandler.Queries.GetCollaborationSession(context.Background(), parseUUID(issue))
	if err != nil {
		t.Fatal(err)
	}
	sessionID := uuidToString(session.ID)
	dbfx.Exec(t, `UPDATE collaboration_session SET target_set_version=9007199254740999,control_version=9007199254740995 WHERE id=$1`, sessionID)
	inputEvent := uuid.NewString()
	roster := json.RawMessage(`[{"private_directory":"PRIVATE_DIRECTORY","credential":"PRIVATE_CREDENTIAL"}]`)
	ids := collaborationExecutionFixtureIDs{issue: issue, session: sessionID}
	for _, kind := range []string{"agent", "squad"} {
		agent := uuid.NewString()
		resourceID := agent
		if kind == "squad" {
			resourceID = uuid.NewString()
		}
		channel := dbfx.Insert(t, "collaboration_channel", testutil.Cols{
			"session_id": sessionID, "root_agent_id": agent, "group_generation": 1,
			"control_version": int64(9007199254740995), "next_batch_seq": 2, "next_command_seq": int64(9007199254740994), "pause_reason": "participant_stop",
		})
		var holdReason any
		if kind == "squad" {
			holdReason = "grant_required"
		}
		target := dbfx.Insert(t, "collaboration_target", testutil.Cols{
			"session_id": sessionID, "channel_id": channel, "kind": kind, "resource_id": resourceID, "roster": roster,
			"target_epoch": int64(9007199254740993), "config_version": int64(9007199254740993),
			"control_version": int64(9007199254740995), "pause_reason": "participant_stop",
			"hold_reason": holdReason, "hold_version": int64(9007199254740993),
		})
		batch := dbfx.Insert(t, "collaboration_batch", testutil.Cols{
			"session_id": sessionID, "channel_id": channel, "effective_target_id": target,
			"seq": 1, "state": "in_flight", "started_at": time.Now(),
		})
		command := dbfx.Insert(t, "collaboration_command", testutil.Cols{
			"session_id": sessionID, "target_id": target, "input_event_id": inputEvent, "seq": int64(9007199254740993),
			"channel_id": channel, "batch_id": batch,
			"author_user_id": testUserID, "participant_epoch": 1, "author_auth_epoch": 1, "lifecycle_epoch": 1,
			"content": "PRIVATE_COMMAND_INPUT", "state": "waiting",
		})
		group := dbfx.Insert(t, "collaboration_execution_group", testutil.Cols{
			"session_id": sessionID, "target_id": target, "command_id": command, "generation": 1,
			"channel_id": channel, "batch_id": batch,
			"target_epoch": int64(9007199254740993), "config_version": int64(9007199254740993), "roster": roster,
		})
		dbfx.Exec(t, `UPDATE collaboration_target SET group_generation=1,active_group_id=$2 WHERE id=$1`, target, group)
		dbfx.Exec(t, `UPDATE collaboration_channel SET active_group_id=$2 WHERE id=$1`, channel, group)
		dbfx.Exec(t, `UPDATE collaboration_batch SET root_command_id=$2,group_id=$3 WHERE id=$1`, batch, command, group)
		dbfx.Exec(t, `UPDATE collaboration_command SET group_id=$2,state='in_flight' WHERE id=$1`, command, group)
		rootKind := "agent"
		if kind == "squad" {
			rootKind = "leader"
		}
		run := testutil.Cols{
			"session_id": sessionID, "target_id": target, "group_id": group, "command_id": command, "agent_id": agent,
			"channel_id": channel, "batch_id": batch,
			"step_key": "root", "step_kind": rootKind, "grant_id": uuid.NewString(), "grant_epoch": 1, "resource_epoch": 1,
			"execution_workspace_id": uuid.NewString(), "runtime_id": uuid.NewString(), "installation_id": uuid.NewString(),
			"binding_id": uuid.NewString(), "binding_epoch": 1, "target_epoch": int64(9007199254740993), "config_version": int64(9007199254740993),
			"progress_state": "ending", "forced_disposition": "stopped", "authorized_attempt_seq": 1,
		}
		if kind == "squad" {
			run["progress_state"], run["proof_state"], run["business_outcome"] = "settled", "exited_proven", "success"
			run["settled_at"], run["sealed_attempt_seq"], run["forced_disposition"] = time.Now(), 1, nil
		}
		root := dbfx.Insert(t, "collaboration_run", run)
		dbfx.InsertNoID(t, "collaboration_group_input", testutil.Cols{
			"group_id": group, "command_id": command, "channel_id": channel, "batch_id": batch,
			"seq": int64(9007199254740993), "consuming_run_id": root,
		}, "group_id=$1 AND command_id=$2", group, command)
		// Retained membership may be removed only after its synthetic group.
		dbfx.Cleanup(t, `DELETE FROM collaboration_execution_group WHERE id=$1`, group)
		if kind == "squad" {
			run["step_key"], run["step_kind"], run["parent_run_id"], run["agent_id"] = "member-1", "member", root, uuid.NewString()
			run["progress_state"], run["proof_state"], run["business_outcome"] = "ending", "unknown", nil
			run["settled_at"], run["sealed_attempt_seq"], run["forced_disposition"], run["recording_incomplete"] = nil, nil, "stopped", true
			ids.member = dbfx.Insert(t, "collaboration_run", run)
			ids.squad = target
			ids.squadChannel, ids.squadGroup = channel, group
		} else {
			ids.target = target
		}
		dbfx.Exec(t, `UPDATE collaboration_execution_group SET state='ending',expansion_sealed_at=now(),forced_disposition='stopped' WHERE id=$1`, group)
	}
	return ids
}

func TestCollaborationExecutionHTTPEmptyCollections(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	var out CollaborationIssueResponse
	testutil.Call(t, testHandler.GetCollaborationIssue, collaborationFieldsReadRequest(issue, testUserID, "")).Want(http.StatusOK).JSON(&out)
	if out.Execution.Targets == nil || out.Execution.Commands == nil || out.Execution.Groups == nil || out.Execution.Runs == nil {
		t.Fatalf("empty execution collections must be explicit: %+v", out.Execution)
	}
}

type collaborationExecutionReadStarter struct {
	service.TxStarter
	beforeQuery  func(context.Context, string) error
	rewriteQuery func(string) string
}

type collaborationExecutionReadTx struct {
	pgx.Tx
	beforeQuery  func(context.Context, string) error
	rewriteQuery func(string) string
}

func (s *collaborationExecutionReadStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &collaborationExecutionReadTx{Tx: tx, beforeQuery: s.beforeQuery, rewriteQuery: s.rewriteQuery}, nil
}

func (tx *collaborationExecutionReadTx) Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	if tx.beforeQuery != nil {
		if err := tx.beforeQuery(ctx, sql); err != nil {
			return nil, err
		}
	}
	if tx.rewriteQuery != nil {
		sql = tx.rewriteQuery(sql)
	}
	return tx.Tx.Query(ctx, sql, args...)
}
