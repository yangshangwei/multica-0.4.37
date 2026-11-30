package service

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func switchCleanup(t *testing.T, f *collaborationQueueFixture) {
	t.Helper()
	f.fx.Cleanup(t, `DELETE FROM collaboration_switch_proposal WHERE issue_id=$1`, f.issue.Issue.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_switch_consent WHERE proposal_id IN (SELECT id FROM collaboration_switch_proposal WHERE issue_id=$1)`, f.issue.Issue.ID)
}

func proposeSwitch(t *testing.T, f *collaborationQueueFixture, target db.CollaborationTarget, roster []collaboration.TargetResource) (CollaborationQueueReceipt, CollaborationProposeSwitchParams) {
	t.Helper()
	p := CollaborationProposeSwitchParams{CollaborationQueueRequest: f.request(), TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch,
		ExpectedConfigVersion: target.ConfigVersion, Roster: roster}
	r, err := f.svc.ProposeTargetSwitch(f.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	return r, p
}

func switchRoster(t *testing.T, target db.CollaborationTarget) []collaboration.TargetResource {
	t.Helper()
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](target.Roster)
	if err != nil {
		t.Fatal(err)
	}
	return roster
}

func switchGrants(t *testing.T, f *collaborationQueueFixture, target pgtype.UUID) []db.CollaborationGrant {
	t.Helper()
	grants, err := f.svc.Queries.ListCollaborationTargetGrants(f.ctx, target)
	if err != nil {
		t.Fatal(err)
	}
	return grants
}

func switchConsent(f *collaborationQueueFixture, target, proposal pgtype.UUID, grant db.CollaborationGrant) CollaborationSwitchConsentParams {
	return CollaborationSwitchConsentParams{CollaborationQueueRequest: f.request(), TargetID: target, ProposalID: proposal, AgentID: grant.AgentID, Identity: collaborationGrantIdentity(grant)}
}

func consentSwitch(t *testing.T, f *collaborationQueueFixture, target, proposal pgtype.UUID, grants []db.CollaborationGrant) {
	t.Helper()
	for _, grant := range grants {
		if _, err := f.svc.ConsentTargetSwitchResource(collaborationContext(util.UUIDToString(grant.OwnerUserID)), switchConsent(f, target, proposal, grant)); err != nil {
			t.Fatal(err)
		}
	}
}
