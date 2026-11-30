package service

import (
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func managedQueueSquad(t *testing.T, f *managedCollaborationFixture) db.CollaborationTarget {
	t.Helper()
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	squad := f.fx.Squad(t, "Managed FIFO squad "+uuid.NewString(), util.UUIDToString(f.grant.AgentID))
	registered, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{
		CollaborationQueueRequest: f.request(), Kind: collaboration.TargetSquad, ResourceID: util.MustParseUUID(squad), ExpectedTargetSetVersion: session.TargetSetVersion,
		Roster: []collaboration.TargetResource{{Role: "leader", AgentID: util.UUIDToString(f.grant.AgentID), RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}},
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: registered.TargetID, AgentID: f.grant.AgentID,
		ExpectedTargetEpoch: 1, ExpectedConfigVersion: 1, Identity: collaborationGrantIdentity(f.grant)})
	if err != nil {
		t.Fatal(err)
	}
	return queueTarget(t, f.collaborationQueueFixture, registered.TargetID)
}

// This uses real source/target/author/grant transactions to exercise the FIFO
// selection independently of the deliberately unavailable squad runtime.
func selectFixtureFIFO(t *testing.T, f *collaborationQueueFixture, channelID pgtype.UUID) collaborationInputSelection {
	t.Helper()
	var selected collaborationInputSelection
	request := f.request()
	_, err := f.svc.mutateCollaborationQueue(f.ctx, request, "test_fifo_selection", request, func(queue *collaborationQueueTx) (CollaborationQueueReceipt, error) {
		for _, target := range queue.targets {
			if _, err := queue.q.LockCollaborationTargetGrants(f.ctx, target.ID); err != nil {
				return CollaborationQueueReceipt{}, err
			}
		}
		if _, err := queue.q.LockCollaborationSessionCommands(f.ctx, queue.session.ID); err != nil {
			return CollaborationQueueReceipt{}, err
		}
		if _, err := queue.q.LockCollaborationBatches(f.ctx, queue.session.ID); err != nil {
			return CollaborationQueueReceipt{}, err
		}
		channel, exists := queue.channel(channelID)
		if !exists {
			t.Fatal("fixture channel missing")
		}
		var err error
		selected, err = queue.selectWaitingInputs(f.ctx, channel)
		return queue.receipt("fifo_selected", http.StatusOK), err
	})
	if err != nil {
		t.Fatal(err)
	}
	return selected
}

func waitFIFOBlocked(t *testing.T, f *collaborationQueueFixture, blocker int, done <-chan error) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		var blocked bool
		f.fx.QueryRow(t, `SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE $1::int=ANY(pg_blocking_pids(pid)))`, blocker).Scan(&blocked)
		if blocked {
			return
		}
		select {
		case err := <-done:
			t.Fatalf("competing writer bypassed the source lock: %v", err)
		default:
		}
	}
	t.Fatal("competing writer did not reach the source lock")
}
