package service

import (
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func sharedConfigurationSkill(t *testing.T, f *configInvalidationFixture) pgtype.UUID {
	t.Helper()
	skill := util.MustParseUUID(f.fx.Insert(t, "skill", testutil.Cols{"workspace_id": f.workspace, "name": "Shared configuration " + uuid.NewString(), "content": "original instructions", "created_by": f.creator}))
	if err := f.svc.Queries.AddAgentSkill(f.ctx, db.AddAgentSkillParams{AgentID: f.grant.AgentID, SkillID: skill}); err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM agent_skill WHERE skill_id=$1`, skill)
	refreshSkillConsent(t, f, f.targetID, f.grant.AgentID)
	f.drain(t)
	return skill
}

func refreshSkillConsent(t *testing.T, f *configInvalidationFixture, targetID, agent pgtype.UUID) db.CollaborationGrant {
	t.Helper()
	target := queueTarget(t, f.collaborationQueueFixture, targetID)
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](target.Roster)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.ReconfigureTarget(f.ctx, CollaborationReconfigureTargetParams{CollaborationQueueRequest: f.request(), Control: targetControl(target), Roster: roster}); err != nil {
		t.Fatal(err)
	}
	grant := consentManagedControlTarget(t, f.managedCollaborationFixture, queueTarget(t, f.collaborationQueueFixture, targetID), agent)
	if targetID == f.targetID {
		f.grant = grant
	}
	return grant
}
