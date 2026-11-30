package handler

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationControlHTTPRequiresExplicitScopeAndExactVersions(t *testing.T) {
	bare := &Handler{}
	for _, body := range []string{
		`{"action":"resume","scope":"unknown"}`,
		`{"action":"stop","scope":"issue","expected_execution_epoch":"1"}`,
		`{"action":"stop","scope":"issue","expected_lifecycle_epoch":"1","expected_participant_epoch":"1","expected_account_epoch":"1","expected_control_version":"01","expected_target_set_version":"1","targets":[]}`,
		`{"action":"stop","scope":"target","expected_lifecycle_epoch":"1","expected_participant_epoch":"1","expected_account_epoch":"1","expected_control_version":"1","targets":[]}`,
		`{"action":"stop","action":"resume","scope":"issue"}`,
	} {
		r := collaborationContentRequest(http.MethodPost, uuid.NewString(), "", testUserID, uuid.NewString(), json.RawMessage(body))
		response := testutil.Call(t, bare.ControlCollaborationIssue, r).Want(http.StatusBadRequest)
		if response.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("control validation failure can be cached")
		}
	}
}

func TestCollaborationControlHTTPRejectsHoldAndScopeAmbiguity(t *testing.T) {
	bare := &Handler{}
	for _, scenario := range []struct {
		name  string
		patch func(map[string]any, map[string]any)
	}{
		{"missing_hold", func(_ map[string]any, target map[string]any) { delete(target, "expected_hold_version") }},
		{"null_hold", func(_ map[string]any, target map[string]any) { target["expected_hold_version"] = nil }},
		{"numeric_hold", func(_ map[string]any, target map[string]any) { target["expected_hold_version"] = 1 }},
		{"zero_hold", func(_ map[string]any, target map[string]any) { target["expected_hold_version"] = "0" }},
		{"overflow_hold", func(_ map[string]any, target map[string]any) { target["expected_hold_version"] = "9223372036854775808" }},
		{"stop_hold", func(body map[string]any, _ map[string]any) {
			body["action"] = "stop"
			delete(body, "expected_execution_epoch")
		}},
		{"stop_null_hold", func(body map[string]any, target map[string]any) {
			body["action"] = "stop"
			delete(body, "expected_execution_epoch")
			target["expected_hold_version"] = nil
		}},
		{"stop_null_gate", func(body map[string]any, target map[string]any) {
			body["action"] = "stop"
			body["expected_execution_epoch"] = nil
			delete(target, "expected_hold_version")
		}},
		{"target_issue_version", func(body map[string]any, _ map[string]any) { body["expected_control_version"] = nil }},
		{"missing_group_observation", func(_ map[string]any, target map[string]any) { delete(target, "observed_group_id") }},
		{"missing_targets", func(body map[string]any, _ map[string]any) { delete(body, "targets") }},
		{"unknown_target_field", func(_ map[string]any, target map[string]any) { target["hold_reason"] = "initial" }},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			target := map[string]any{"target_id": uuid.NewString(), "expected_target_epoch": "1", "expected_config_version": "1", "expected_control_version": "1",
				"expected_hold_version": "9007199254740993", "observed_group_id": nil, "observed_group_generation": "0"}
			body := map[string]any{"action": "resume", "scope": "target", "expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1",
				"expected_execution_epoch": "1", "targets": []any{target}}
			scenario.patch(body, target)
			request := collaborationContentRequest(http.MethodPost, uuid.NewString(), "", testUserID, uuid.NewString(), body)
			testutil.Call(t, bare.ControlCollaborationIssue, request).Want(http.StatusBadRequest)
		})
	}
}
