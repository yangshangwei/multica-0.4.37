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

func queueTarget(t *testing.T, f *collaborationQueueFixture, id pgtype.UUID) db.CollaborationTarget {
	t.Helper()
	targets, err := f.svc.Queries.ListCollaborationTargets(f.ctx, f.issue.SessionID)
	if err != nil {
		t.Fatal(err)
	}
	for _, target := range targets {
		if target.ID == id {
			return target
		}
	}
	t.Fatal("test target missing")
	return db.CollaborationTarget{}
}

func submitTarget(t *testing.T, f *collaborationQueueFixture, target pgtype.UUID, author, content string, input pgtype.UUID) CollaborationQueueReceipt {
	t.Helper()
	current := queueTarget(t, f, target)
	if !input.Valid {
		input = util.MustParseUUID(uuid.NewString())
	}
	r, err := f.svc.SubmitCommand(collaborationContext(author), CollaborationSubmitCommandParams{
		CollaborationQueueRequest: f.request(), TargetID: target, InputEventID: input,
		ExpectedTargetEpoch: current.TargetEpoch, ExpectedConfigVersion: current.ConfigVersion, Content: content,
	})
	if err != nil {
		t.Fatal(err)
	}
	return r
}

// A squad may share its leader with a direct-agent target. Its resource grants
// do not materialize a separate direct-agent target for the member.
func seedQueueSquad(t *testing.T, f *collaborationQueueFixture, withMember bool) (db.CollaborationTarget, db.CollaborationGrant) {
	t.Helper()
	direct := queueTarget(t, f, f.targetID)
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](direct.Roster)
	if err != nil {
		t.Fatal(err)
	}
	roster[0].Role = "leader"
	squad := f.fx.Squad(t, "Synthetic squad "+uuid.NewString(), roster[0].AgentID)
	if withMember {
		if f.fx.Count(t, `SELECT count(*) FROM member WHERE workspace_id=$1 AND user_id=$2`, f.workspace, f.handler) == 0 {
			f.fx.Member(t, f.workspace, f.handler, "member")
		}
		runtime := f.fx.Runtime(t, "Synthetic member runtime", testutil.Cols{"owner_id": f.handler, "status": "offline"})
		agent := f.fx.Agent(t, "Synthetic member "+uuid.NewString(), runtime, testutil.Cols{"owner_id": f.handler})
		f.fx.SquadMember(t, squad, "agent", agent)
		roster = append(roster, collaboration.TargetResource{Role: "member", AgentID: agent, RuntimeID: runtime, ExecutionWorkspaceID: f.workspace, OwnerUserID: f.handler})
	}
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	r, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: collaboration.TargetSquad,
		ResourceID: util.MustParseUUID(squad), ExpectedTargetSetVersion: session.TargetSetVersion, Roster: roster})
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_target WHERE id=$1`, r.TargetID)
	var member db.CollaborationGrant
	for _, resource := range roster {
		grant := seedCollaborationGrant(t, f.fx, f.issue.Issue.ID, r.TargetID, 1, resource, 1)
		if resource.Role == "member" {
			member = grant
		}
	}
	return queueTarget(t, f, r.TargetID), member
}

func seedQueueMember(t *testing.T, f *collaborationQueueFixture, root db.CollaborationRun, grant db.CollaborationGrant, attempts int64) db.CollaborationRun {
	t.Helper()
	id := util.MustParseUUID(f.fx.Insert(t, "collaboration_run", testutil.Cols{
		"session_id": root.SessionID, "target_id": root.TargetID, "group_id": root.GroupID, "command_id": root.CommandID, "parent_run_id": root.ID,
		"step_key": "member:" + util.UUIDToString(grant.AgentID), "step_kind": "member", "agent_id": grant.AgentID,
		"target_epoch": root.TargetEpoch.Int64, "config_version": root.ConfigVersion.Int64, "grant_id": grant.ID, "grant_epoch": grant.Epoch,
		"resource_epoch": root.ResourceEpoch, "execution_workspace_id": grant.ExecutionWorkspaceID, "runtime_id": grant.RuntimeID,
		"installation_id": grant.InstallationID, "binding_id": grant.BindingID, "binding_epoch": grant.BindingEpoch, "authorized_attempt_seq": attempts,
		"channel_id": root.ChannelID, "batch_id": root.BatchID,
	}))
	run, err := f.svc.Queries.GetCollaborationRun(f.ctx, db.GetCollaborationRunParams{SessionID: f.issue.SessionID, RunID: id})
	if err != nil {
		t.Fatal(err)
	}
	return run
}
