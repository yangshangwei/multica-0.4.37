package handler

import (
	"testing"

	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func bindHTTPConfigurationSkill(t *testing.T, f *configHTTPFixture, skill string) {
	t.Helper()
	if err := testHandler.Queries.AddAgentSkill(f.ctx, db.AddAgentSkillParams{AgentID: parseUUID(f.agent), SkillID: parseUUID(skill)}); err != nil {
		t.Fatal(err)
	}
	dbfx.Cleanup(t, `DELETE FROM agent_skill WHERE skill_id=$1`, skill)
}
