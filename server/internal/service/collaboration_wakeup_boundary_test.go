package service

import (
	"fmt"
	"strconv"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func newWakeupBoundarySquad(t *testing.T) (*managedCollaborationFixture, []pgtype.UUID) {
	t.Helper()
	f := newManagedCollaborationFixture(t)
	leader := util.UUIDToString(f.grant.AgentID)
	squad := f.fx.Squad(t, "Wakeup boundary squad", leader)
	roster := []collaboration.TargetResource{{Role: "leader", AgentID: leader, RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}}
	var members []pgtype.UUID
	for i := range 2 {
		member := f.fx.Agent(t, fmt.Sprintf("Wakeup member %d", i+1), util.UUIDToString(f.runtime.ID), testutil.Cols{"owner_id": f.creator, "permission_mode": "private"})
		f.fx.SquadMember(t, squad, "agent", member)
		members = append(members, util.MustParseUUID(member))
		roster = append(roster, collaboration.TargetResource{Role: "member", AgentID: member, RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator})
	}
	target, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: collaboration.TargetSquad,
		ResourceID: util.MustParseUUID(squad), ExpectedTargetSetVersion: 2, Roster: roster})
	if err != nil {
		t.Fatal(err)
	}
	f.targetID = target.TargetID
	for _, resource := range roster {
		consentManagedControlTarget(t, f, queueTarget(t, f.collaborationQueueFixture, f.targetID), util.MustParseUUID(resource.AgentID))
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_delegation WHERE group_id IN (SELECT id FROM collaboration_execution_group WHERE session_id=$1)`, f.issue.SessionID)
	return f, members
}

func assertWakeupBoundaryCauses(t *testing.T, causes protocol.CollaborationHandoffCauses, want map[string]string) {
	t.Helper()
	if causes.Total != len(want) || causes.Returned != len(want) || len(causes.Items) != len(want) || causes.Truncated || causes.NextCursor != "" {
		t.Fatalf("wakeup source inventory is incomplete: %+v; want=%v", causes, want)
	}
	seen := make(map[string]bool, len(want))
	lastSequence := int64(0)
	for _, cause := range causes.Items {
		key := cause.SourceKind + ":" + cause.SourceID
		sequence, err := strconv.ParseInt(cause.Sequence, 10, 64)
		if seen[key] || cause.ID == "" || want[key] == "" || want[key] != cause.SourceRunID || err != nil || sequence <= lastSequence {
			t.Fatalf("wakeup cause lost identity, attribution, uniqueness or source order: %+v; want=%v", cause, want)
		}
		seen[key], lastSequence = true, sequence
	}
}
