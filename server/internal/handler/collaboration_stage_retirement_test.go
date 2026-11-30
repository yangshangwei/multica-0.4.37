package handler

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationStageWritesRetiredWithinOriginalAccessBoundary(t *testing.T) {
	fixture := stageHTTPFixture(t)
	for name, endpoint := range map[string]http.HandlerFunc{
		"roles":             fixture.h.ConfigureCollaborationStageRoles,
		"proposal":          fixture.h.CreateCollaborationStageProposal,
		"proposal_revision": fixture.h.ReviseCollaborationStageProposal,
		"proposal_decision": fixture.h.DecideCollaborationStageProposal,
		"scope":             fixture.h.ConfirmCollaborationStageScope,
		"code":              fixture.h.CreateCollaborationStageCodeCandidate,
		"decision":          fixture.h.DecideCollaborationStage,
		"revoke":            fixture.h.RevokeCollaborationStageDecision,
		"advance":           fixture.h.AdvanceCollaborationStage,
	} {
		t.Run(name, func(t *testing.T) {
			request := fixture.request(http.MethodPost, "/stage/"+name, fixture.actor, uuid.NewString(), map[string]any{})
			response := testutil.Call(t, endpoint, request).Want(http.StatusGone).Map()
			if response["code"] != "collaboration_ai_removed" {
				t.Fatalf("unexpected refusal: %v", response)
			}
			stranger := fixture.fx.User(t, "Unrelated stage reader", "unrelated-"+uuid.NewString()+"@example.invalid")
			testutil.Call(t, endpoint, fixture.request(http.MethodPost, "/stage/"+name, stranger, uuid.NewString(), map[string]any{})).Want(http.StatusNotFound)
		})
	}
	if fixture.fx.Count(t, `SELECT count(*) FROM collaboration_stage_candidate WHERE issue_id=$1`, fixture.issue) != 0 {
		t.Fatal("retired route created stage work")
	}
}
