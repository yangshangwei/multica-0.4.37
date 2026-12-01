package handler

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationRetiredResourcesKeepIssuePrivacy(t *testing.T) {
	issue := collaborationBoundaryIssue(t, testWorkspaceID)
	stranger := dbfx.User(t, "Unrelated reader", "retirement-"+uuid.NewString()+"@example.invalid")
	for name, endpoint := range map[string]http.HandlerFunc{
		"resources":     testHandler.GetCollaborationResources,
		"options":       testHandler.GetCollaborationResourceOptions,
		"identity":      testHandler.GetCollaborationResourceIdentity,
		"offer-options": testHandler.GetCollaborationResourceOfferOptions,
		"offers":        testHandler.ListCollaborationResourceOffers,
		"offer":         testHandler.GetCollaborationResourceOffer,
	} {
		t.Run(name, func(t *testing.T) {
			result := testutil.Call(t, endpoint, collaborationContentRequest(http.MethodGet, issue, "", testUserID, "", nil)).Want(http.StatusGone).Map()
			if result["code"] != "collaboration_ai_removed" {
				t.Fatalf("retired resource result: %v", result)
			}
			testutil.Call(t, endpoint, collaborationContentRequest(http.MethodGet, issue, "", stranger, "", nil)).Want(http.StatusNotFound)
		})
	}
}

func TestCollaborationLegacyExecutionProjectionIsPermanentlyInactive(t *testing.T) {
	ids := collaborationExecutionReadFixture(t)
	var out CollaborationIssueResponse
	testutil.Call(t, testHandler.GetCollaborationIssue, collaborationFieldsReadRequest(ids.issue, testUserID, "")).Want(http.StatusOK).JSON(&out)
	if out.HumanDeliveryVersion != 1 || out.Capabilities.ControlAI || out.Capabilities.SubmitCommand || !out.Capabilities.Comment || out.Execution.ExecutionGate.Enabled || out.Execution.UnavailableReason != "collaboration_ai_removed" || len(out.Execution.Targets)+len(out.Execution.Commands)+len(out.Execution.Runs) != 0 {
		t.Fatalf("legacy execution became available: %+v", out)
	}
	// The inactive compatibility DTO does not delete retained execution history.
	if dbfx.Count(t, `SELECT count(*) FROM collaboration_run WHERE session_id=$1`, ids.session) != 3 {
		t.Fatal("compatibility read removed history")
	}
}
