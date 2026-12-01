package service

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Owner re-consent recovers only configuration edits that keep the execution
// boundary: instructions, model and thinking level. Everything else that the
// configuration epoch fences still needs a staged Switch.
func preparedReconsentFixture(t *testing.T) *configInvalidationFixture {
	t.Helper()
	f := newConfigInvalidationFixture(t)
	switchCleanup(t, f.collaborationQueueFixture)
	registerPreparationFixture(t, f.managedCollaborationFixture)
	refreshPreparationConsent(t, f.managedCollaborationFixture)
	f.drain(t)
	return f
}

func reconsentParams(f *configInvalidationFixture, target db.CollaborationTarget, agent pgtype.UUID) CollaborationConsentParams {
	return CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: target.ID, AgentID: agent,
		ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: f.binding.BindingEpoch}}
}

func reconsentResource(t *testing.T, f *configInvalidationFixture, target pgtype.UUID, agent pgtype.UUID) CollaborationTargetResources {
	t.Helper()
	view, err := f.svc.Resources(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range view.Targets {
		if item.TargetID != target {
			continue
		}
		for _, resource := range item.Resources {
			if resource.AgentID == util.UUIDToString(agent) {
				item.Resources = []CollaborationResourceView{resource}
				return item
			}
		}
	}
	t.Fatal("resources view omitted the retained target resource")
	return CollaborationTargetResources{}
}

func activeTargetGrants(t *testing.T, f *configInvalidationFixture, target pgtype.UUID, configVersion int64) int {
	t.Helper()
	return f.fx.Count(t, `SELECT count(*) FROM collaboration_grant WHERE target_id=$1 AND revoked_at IS NULL AND config_version=$2`, target, configVersion)
}
