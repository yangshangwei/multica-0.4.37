package service

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

func grantTaskIsolationIssue(t *testing.T, peer *managedCollaborationFixture) *managedCollaborationFixture {
	t.Helper()
	organizer := peer.outsider
	source := peer.fx.Workspace(t, "Other organizer source", "grant-isolation-"+uuid.NewString())
	peer.fx.Member(t, source, organizer, "owner")
	peer.fx.InsertNoID(t, "user_password_credential", testutil.Cols{"user_id": organizer, "username": "isolation" + uuid.NewString()[:8],
		"password_hash": "fixture-not-used-for-login", "must_change_password": false}, "user_id=$1", organizer)
	base := *peer.collaborationFixture
	base.ctx = collaborationPasswordContext(util.MustParseUUID(organizer), 1)
	base.creator = organizer
	base.workspace = source
	created, err := base.svc.Create(base.ctx, base.params(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, table := range []string{"issue", "issue_collaboration", "issue_participant", "collaboration_session", "collaboration_event", "collaboration_notification"} {
		if table == "issue" {
			peer.fx.Cleanup(t, `DELETE FROM issue WHERE workspace_id=$1`, source)
			continue
		}
		peer.fx.Cleanup(t, `DELETE FROM `+table+` WHERE issue_id=$1`, created.Issue.ID)
	}
	peer.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='create' AND scope_id=$1`, source)
	if _, err = base.svc.InviteParticipant(base.ctx, CollaborationParticipantParams{
		CollaborationWorkflowRequest: CollaborationWorkflowRequest{CollaborationQueueRequest: CollaborationQueueRequest{IssueID: created.Issue.ID, RequestID: uuid.NewString(),
			ExpectedLifecycleEpoch: 1, ExpectedParticipantEpoch: 1, ExpectedAccountEpoch: 1}, ExpectedCollaborationRevision: 1},
		TargetUserID: util.MustParseUUID(peer.creator),
	}); err != nil {
		t.Fatal(err)
	}
	affected := *peer
	affected.collaborationQueueFixture = &collaborationQueueFixture{collaborationFixture: &base, issue: created}
	registered, err := affected.svc.RegisterTarget(affected.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: affected.request(),
		Kind: collaboration.TargetAgent, ResourceID: peer.grant.AgentID, ExpectedTargetSetVersion: 1,
		Roster: []collaboration.TargetResource{{Role: "agent", AgentID: util.UUIDToString(peer.grant.AgentID), RuntimeID: util.UUIDToString(peer.runtime.ID),
			OwnerUserID: peer.creator, ExecutionWorkspaceID: peer.workspace}}})
	if err != nil {
		t.Fatal(err)
	}
	affected.targetID = registered.TargetID
	target := queueTarget(t, affected.collaborationQueueFixture, affected.targetID)
	consented, err := affected.svc.ConsentTargetResource(peer.ctx, CollaborationConsentParams{CollaborationQueueRequest: affected.request(),
		TargetID: target.ID, AgentID: peer.grant.AgentID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		Identity: collaborationGrantIdentity(peer.grant)})
	if err != nil {
		t.Fatal(err)
	}
	affected.grant, err = affected.svc.Queries.GetCollaborationGrant(affected.ctx, consented.GrantID)
	if err != nil {
		t.Fatal(err)
	}
	if affected.grant.OwnerUserID != peer.grant.OwnerUserID || affected.grant.AgentID != peer.grant.AgentID || affected.grant.RuntimeID != peer.grant.RuntimeID ||
		affected.grant.BindingID != peer.grant.BindingID || affected.grant.ID == peer.grant.ID || affected.targetID == peer.targetID || created.Issue.ID == peer.issue.Issue.ID {
		t.Fatal("isolation fixture must share one real owner/resource/binding across distinct task grants and targets")
	}
	for _, table := range []string{"collaboration_channel", "collaboration_target", "collaboration_batch", "collaboration_command", "collaboration_execution_group", "collaboration_run"} {
		peer.fx.Cleanup(t, `DELETE FROM `+table+` WHERE session_id=$1`, created.SessionID)
	}
	peer.fx.Cleanup(t, `DELETE FROM collaboration_grant WHERE issue_id=$1`, created.Issue.ID)
	peer.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, created.Issue.ID)
	for _, table := range []string{"collaboration_termination", "collaboration_attempt", "collaboration_business_capability", "collaboration_runtime_reservation", "collaboration_run_event"} {
		peer.fx.Cleanup(t, `DELETE FROM `+table+` WHERE run_id IN (SELECT id FROM collaboration_run WHERE session_id=$1)`, created.SessionID)
	}
	peer.fx.Cleanup(t, `DELETE FROM collaboration_group_input WHERE channel_id IN (SELECT id FROM collaboration_channel WHERE session_id=$1)`, created.SessionID)
	peer.fx.Cleanup(t, `DELETE FROM collaboration_group_dependency WHERE target_id=$1`, target.ID)
	return &affected
}

func grantTaskIsolationSnapshot(t *testing.T, f *managedCollaborationFixture) string {
	t.Helper()
	var state json.RawMessage
	var relations string
	state = json.RawMessage(controlStateSnapshot(t, f.collaborationQueueFixture))
	f.fx.QueryRow(t, `SELECT jsonb_build_object(
		'issue',(SELECT to_jsonb(i) FROM issue i WHERE i.id=$1),
		'collaboration',(SELECT to_jsonb(c) FROM issue_collaboration c WHERE c.issue_id=$1),
		'participants',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.user_id) FROM issue_participant p WHERE p.issue_id=$1),
		'operations',(SELECT jsonb_agg(to_jsonb(o) ORDER BY o.id) FROM collaboration_operation o WHERE o.scope_kind='issue' AND o.scope_id=$1),
		'notifications',(SELECT jsonb_agg(to_jsonb(n) ORDER BY n.id) FROM collaboration_notification n WHERE n.issue_id=$1)
	)::text`, f.issue.Issue.ID).Scan(&relations)
	encoded, err := json.Marshal(struct {
		Control   json.RawMessage `json:"control"`
		Relations json.RawMessage `json:"relations"`
	}{state, json.RawMessage(relations)})
	if err != nil {
		t.Fatal(err)
	}
	return string(encoded)
}
