package handler

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

const featureDeliveryGateEnv = "MULTICA_FEATURE_DELIVERY_GATE_PROJECT"

func TestFeatureDeliveryAdmissionStatus(t *testing.T) {
	project := dbfx.Project(t, "Feature admission")
	t.Setenv(featureDeliveryGateEnv, project)
	review := createTestCustomStatus(t, "pilot_review", "in_review")
	done := createTestCustomStatus(t, "pilot_completed", "done")
	for _, tc := range []struct{ name, from, to, reason string }{
		{"missing candidate", "in_progress", "in_review", "feature_delivery_candidate_missing"},
		{"custom review", "in_progress", review.Key, "feature_delivery_candidate_missing"},
		{"human cannot skip review", "todo", "done", "feature_delivery_review_required"},
		{"custom completion", "todo", done.Key, "feature_delivery_review_required"},
		{"already awaiting acceptance", "in_review", "done", "feature_delivery_candidate_missing"},
		{"reopened from done", "done", "in_review", "feature_delivery_candidate_missing"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			id := dbfx.Issue(t, tc.name, testutil.Cols{"project_id": project, "status": tc.from})
			var out struct {
				Code string `json:"code"`
			}
			testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"status": tc.to})).Want(http.StatusConflict).JSON(&out)
			if out.Code != tc.reason || ordinaryDeliveryIssue(t, id).Status != tc.from {
				t.Fatalf("wrong refusal or status changed: %+v", out)
			}
		})
	}
	id := dbfx.Issue(t, "Reopen for rework", testutil.Cols{"project_id": project, "status": "done"})
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"status": "in_progress"})).Want(200)
	if ordinaryDeliveryIssue(t, id).Status != "in_progress" {
		t.Fatal("reopening stopped working")
	}
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"status": "in_review", "description": "changed while submitting"})).Want(409)
	if ordinaryDeliveryIssue(t, id).Description.Valid {
		t.Fatal("mixed content change escaped rejection")
	}
}

func TestFeatureDeliveryAdmissionMachine(t *testing.T) {
	for _, role := range []string{"feature-delivery-lead", "implementer", "qa-engineer"} {
		t.Run(role, func(t *testing.T) {
			f := newTaskCapabilityFixture(t, role, 1, false)
			level := "contributor"
			if role == "feature-delivery-lead" {
				level = "coordinator"
			}
			dbfx.Exec(t, "UPDATE agent SET autonomy_level=$1 WHERE id=$2", level, f.agent)
			dbfx.Exec(t, "UPDATE issue SET status='in_review' WHERE id=$1", f.issue)
			t.Setenv(featureDeliveryGateEnv, f.project)
			var out struct {
				Code string `json:"code"`
			}
			capabilityCall(t, f.token, "PUT", "/api/issues/"+f.issue, map[string]any{"status": "done"}).Want(403).JSON(&out)
			if out.Code != "feature_delivery_human_acceptance_required" || ordinaryDeliveryIssue(t, f.issue).Status != "in_review" {
				t.Fatalf("unexpected decision %+v", out)
			}
			t.Setenv(featureDeliveryGateEnv, "")
			capabilityCall(t, f.token, "PUT", "/api/issues/"+f.issue, map[string]any{"status": "done"}).Want(200)
		})
	}
}

func TestFeatureDeliveryAdmissionProjectBoundaries(t *testing.T) {
	project := dbfx.Project(t, "Controlled feature project")
	t.Setenv(featureDeliveryGateEnv, project)
	for _, status := range []string{"in_review", "done"} {
		title := "deny creation " + uuid.NewString()
		dbfx.Cleanup(t, "DELETE FROM issue WHERE title=$1", title)
		testutil.Call(t, testHandler.CreateIssue, ordinaryDeliveryRequest("POST", "", map[string]any{"project_id": project, "title": title, "status": status})).Want(409)
		if dbfx.Count(t, "SELECT count(*) FROM issue WHERE title=$1", title) != 0 {
			t.Fatal("created directly into a protected status")
		}
		from := dbfx.Issue(t, "enter "+status, testutil.Cols{"status": status})
		testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", from, map[string]any{"project_id": project})).Want(409)
		if ordinaryDeliveryIssue(t, from).ProjectID.Valid {
			t.Fatal("completed or awaiting-review issue moved into pilot")
		}
	}
	id := dbfx.Issue(t, "controlled move", testutil.Cols{"project_id": project, "status": "in_progress"})
	dbfx.Cleanup(t, "DELETE FROM delivery_project_change WHERE issue_id=$1", id)
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"project_id": nil, "status": "done", "project_change_reason": "move and complete"})).Want(409)
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"project_id": nil})).Want(428)
	if !ordinaryDeliveryIssue(t, id).ProjectID.Valid {
		t.Fatal("unrecorded project exit")
	}
	testutil.Call(t, testHandler.UpdateIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"project_id": nil, "project_change_reason": "Approved by owner"})).Want(200)
	if ordinaryDeliveryIssue(t, id).ProjectID.Valid || dbfx.Count(t, "SELECT count(*) FROM delivery_project_change WHERE issue_id=$1 AND reason='Approved by owner'", id) != 1 {
		t.Fatal("owner exit missing its record")
	}
	testutil.Call(t, testHandler.DeleteProject, ordinaryDeliveryRequest("DELETE", project, nil)).Want(409)
}

func TestFeatureDeliveryAdmissionMoveBatchAndClose(t *testing.T) {
	project := dbfx.Project(t, "Move and batch")
	t.Setenv(featureDeliveryGateEnv, project)
	id := dbfx.Issue(t, "blocked software delivery", testutil.Cols{"project_id": project, "status": "in_progress"})
	testutil.Call(t, testHandler.MoveIssue, ordinaryDeliveryRequest("PUT", id, map[string]any{"status": "in_review", "before_id": nil, "after_id": nil})).Want(409)
	other := dbfx.Issue(t, "regular unprotected issue")
	var result struct {
		Updated int `json:"updated"`
	}
	testutil.Call(t, testHandler.BatchUpdateIssues, ordinaryDeliveryRequest("POST", "batch-update", map[string]any{"issue_ids": []string{other, id}, "updates": map[string]any{"status": "in_review"}})).Want(409).JSON(&result)
	if result.Updated != 1 || ordinaryDeliveryIssue(t, other).Status != "in_review" || ordinaryDeliveryIssue(t, id).Status != "in_progress" {
		t.Fatal("batch did not preserve exactly its committed prefix")
	}
	dbfx.Exec(t, "UPDATE issue SET status='in_review' WHERE id=$1", id)
	_, _, changed, err := service.WriteIssueStatus(t.Context(), testPool, testHandler.Queries, ordinaryDeliveryIssue(t, id), "done", "pull_request_close_aggregate", func(context.Context, *db.Queries, db.Issue) (bool, error) { return true, nil }, nil)
	var refusal service.DeliveryCompletionError
	if changed || !errors.As(err, &refusal) || refusal.Status != 403 || ordinaryDeliveryIssue(t, id).Status != "in_review" {
		t.Fatalf("unsigned integration changed=%v err=%v", changed, err)
	}
}

// Existing explicit approval cannot stand in for delivery evidence. A receipt
// that was already consumed before activation must still replay without a write.
func TestFeatureDeliveryAdmissionExistingAuthorization(t *testing.T) {
	f, binding := ordinaryAuthorizedCompletion(t)
	body := map[string]any{"status": "done", "expected_revision": binding.ExpectedIssueRevision, "completion": binding}
	t.Setenv(featureDeliveryGateEnv, f.project)
	testutil.Call(t, f.h.UpdateIssue, ordinaryAuthorizedRequest(f, body)).Want(409)
	if n := dbfx.Count(t, "SELECT count(*) FROM delivery_completion_terminal WHERE authorization_id=$1", binding.AuthorizationID); n != 0 {
		t.Fatal("rejected authorization was consumed")
	}
	t.Setenv(featureDeliveryGateEnv, "")
	testutil.Call(t, f.h.UpdateIssue, ordinaryAuthorizedRequest(f, body)).Want(200)
	t.Setenv(featureDeliveryGateEnv, f.project)
	var reopened, replay IssueResponse
	testutil.Call(t, f.h.UpdateIssue, ordinaryAuthorizedRequest(f, map[string]any{"status": "todo"})).Want(200).JSON(&reopened)
	testutil.Call(t, f.h.UpdateIssue, ordinaryAuthorizedRequest(f, body)).Want(200).JSON(&replay)
	if replay.Status != "todo" || replay.Revision != reopened.Revision || replay.CompletionReceipt == nil || !replay.CompletionReceipt.Replayed {
		t.Fatal("historical acceptance was lost or reapplied")
	}
}

func TestFeatureDeliveryAdmissionNonLeaderCannotSubmit(t *testing.T) {
	f := newTaskCapabilityFixture(t, "implementer", 1, false)
	dbfx.Exec(t, "UPDATE agent SET autonomy_level='contributor' WHERE id=$1", f.agent)
	dbfx.Exec(t, "UPDATE issue SET status='in_progress' WHERE id=$1", f.issue)
	t.Setenv(featureDeliveryGateEnv, f.project)
	var out struct {
		Code string `json:"code"`
	}
	capabilityCall(t, f.token, "PUT", "/api/issues/"+f.issue, map[string]any{"status": "in_review"}).Want(403).JSON(&out)
	if out.Code != "feature_delivery_leader_required" || ordinaryDeliveryIssue(t, f.issue).Status != "in_progress" {
		t.Fatalf("unexpected non-leader decision: %+v", out)
	}
}
