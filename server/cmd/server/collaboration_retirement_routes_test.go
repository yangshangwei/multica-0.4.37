package main

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestCollaborationRetirementProductionRoutesCannotRegisterOrDispatch(t *testing.T) {
	f := newCollaborationRouteFixture(t)
	base := "/api/collaboration/issues/" + f.issue
	body := map[string]any{"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1", "expected_target_set_version": "1", "kind": "agent", "resource_id": f.agent, "roster": []collaboration.TargetResource{{Role: "agent", AgentID: f.agent, RuntimeID: f.runtime, OwnerUserID: f.owner, ExecutionWorkspaceID: f.managed.fx.WorkspaceID}}}
	response := f.managed.request(t, f.ownerToken, false, http.MethodPost, base+"/targets", body, nil).Want(http.StatusGone)
	if response.Map()["code"] != "collaboration_ai_removed" {
		t.Fatal("registered shared resource")
	}
	var listed protocol.CollaborationRunListResponse
	f.managed.request(t, f.binding.DaemonToken, false, http.MethodGet, "/api/collaboration/runtime/runs?runtime_id="+f.runtime, nil, nil).Want(http.StatusOK).JSON(&listed)
	if len(listed.RunIDs) != 0 {
		t.Fatal("retired runtime discovered work")
	}
	if f.managed.fx.Count(t, `SELECT count(*) FROM collaboration_run WHERE session_id=$1`, f.session) != 0 || f.managed.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1`, f.session) != 0 {
		t.Fatal("refusal generated execution")
	}
	key := uuid.NewString()
	comment := map[string]any{"content": "Human discussion survives old empty AI metadata", "expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1", "target_versions": []any{}, "suppressed_target_ids": []any{}}
	f.managed.request(t, f.contributorToken, false, http.MethodPost, base+"/comments", comment, map[string]string{"Idempotency-Key": key}).Want(http.StatusCreated)
}
