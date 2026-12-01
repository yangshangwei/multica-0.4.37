package service

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

// A human delivery fixture with an ordinary child artifact and retained stage
// history. Shared runs, deployment, QA and stage transitions are not created.
func newStageCompletionFixture(t *testing.T, setup ...func(*testing.T, *stageReviewFixture)) *stageExecutionFixture {
	t.Helper()
	stage := newStageReviewFixture(t)
	principal := func(user string) context.Context {
		stage.fx.InsertNoID(t, "user_password_credential", testutil.Cols{"user_id": user, "username": "human" + uuid.NewString()[:8], "password_hash": "fixture-not-used-for-login", "must_change_password": false}, "user_id=$1", user)
		return auth.WithAuthenticatedPrincipal(collaborationPasswordContext(util.MustParseUUID(user), 1), stageCredential(user).Principal)
	}
	stage.ctx = principal(stage.creator)
	stage.handlerCtx = principal(stage.handler)
	stage.reviewerCtx = principal(stage.reviewer)
	stage.qaCtx = principal(stage.qa)
	stage.releaseCtx = principal(stage.release)
	org, err := stage.svc.Queries.EnsureInternalOrganization(stage.ctx)
	if err != nil {
		t.Fatal(err)
	}
	stage.fx.InsertNoID(t, "organization_workspace", testutil.Cols{"workspace_id": stage.workspace, "organization_id": org.ID}, "workspace_id=$1", stage.workspace)
	if len(setup) == 0 {
		setup = []func(*testing.T, *stageReviewFixture){stageArtifactReadFixture}
	}
	for _, prepare := range setup {
		prepare(t, stage)
	}
	c := stage.code(t, nil)
	return &stageExecutionFixture{stageRuntimeFixture: &stageRuntimeFixture{managedCollaborationFixture: &managedCollaborationFixture{collaborationQueueFixture: stage.collaborationQueueFixture}, stage: stage, candidate: c}}
}
