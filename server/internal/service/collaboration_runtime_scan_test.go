package service

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

// List commits scheduling metadata before it locks an issue. FIFO races must
// pause the actual source transaction, not that earlier cursor transaction.
type runtimeSourceCommitStarter struct{ recipientCommitStarter }

type runtimeSourceCommitTx struct {
	recipientCommitTx
	sourceLocked bool
}

func (s runtimeSourceCommitStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &runtimeSourceCommitTx{recipientCommitTx: recipientCommitTx{Tx: tx, reached: s.reached, release: s.release}}, nil
}

func (tx *runtimeSourceCommitTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if strings.Contains(sql, "-- name: LockCollaborationIssue ") {
		tx.sourceLocked = true
	}
	return tx.Tx.QueryRow(ctx, sql, args...)
}

func (tx *runtimeSourceCommitTx) Commit(ctx context.Context) error {
	if tx.sourceLocked {
		return tx.recipientCommitTx.Commit(ctx)
	}
	return tx.Tx.Commit(ctx)
}

func newRuntimeScanLanes(t *testing.T, count int) (*managedCollaborationFixture, []pgtype.UUID) {
	t.Helper()
	f := newManagedCollaborationFixture(t)
	targets := []pgtype.UUID{f.targetID}
	for range count - 1 {
		session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
		if err != nil {
			t.Fatal(err)
		}
		agent := f.fx.Agent(t, "Scan lane "+uuid.NewString(), util.UUIDToString(f.runtime.ID), testutil.Cols{"owner_id": f.creator, "permission_mode": "private"})
		registered, err := f.svc.RegisterTarget(f.ctx, CollaborationRegisterTargetParams{CollaborationQueueRequest: f.request(), Kind: collaboration.TargetAgent,
			ResourceID: util.MustParseUUID(agent), ExpectedTargetSetVersion: session.TargetSetVersion,
			Roster: []collaboration.TargetResource{{Role: "agent", AgentID: agent, RuntimeID: util.UUIDToString(f.runtime.ID), ExecutionWorkspaceID: f.workspace, OwnerUserID: f.creator}}})
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: registered.TargetID,
			AgentID: util.MustParseUUID(agent), ExpectedTargetEpoch: 1, ExpectedConfigVersion: 1,
			Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: 1}}); err != nil {
			t.Fatal(err)
		}
		targets = append(targets, registered.TargetID)
	}
	sort.Slice(targets, func(i, j int) bool { return util.UUIDToString(targets[i]) < util.UUIDToString(targets[j]) })
	for i, target := range targets {
		f.submitManagedTo(t, target, fmt.Sprintf("lane %d first input", i))
	}
	f.resumeManaged(t)
	return f, targets
}

// Distinct comments produce independent member runs with their own immutable
// identities. Ending the leader releases the actual namespace before the scan.
func newRuntimeScanMembers(t *testing.T, count int) (*managedCollaborationFixture, []pgtype.UUID, pgtype.UUID) {
	t.Helper()
	f, member := newManagedSquadFixture(t)
	f.submitManaged(t, f.creator, "scan member inputs")
	f.resumeManaged(t)
	root, _, claim := f.claimManaged(t)
	token, nonce := permitSquadRun(t, f, root, claim)
	for i := range count {
		receipt, err := f.svc.CreateRuntimeComment(context.Background(), root, token, CollaborationRuntimeCommentParams{
			CommentID: util.MustParseUUID(uuid.NewString()), Content: fmt.Sprintf("[@member](mention://agent/%s) item %d", util.UUIDToString(member), i),
		})
		if err != nil || len(receipt.RunIDs) != 1 {
			t.Fatalf("member %d: %+v %v", i, receipt, err)
		}
	}
	finishSquadRun(t, f, root, claim, token, nonce, "success")
	rows, err := f.pool.Query(f.ctx, `SELECT id FROM collaboration_run WHERE parent_run_id=$1 AND step_kind='member' ORDER BY created_at,id`, root)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	runs, err := pgx.CollectRows(rows, pgx.RowTo[pgtype.UUID])
	if err != nil || len(runs) != count {
		t.Fatalf("member inventory: %v %v", runs, err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_runtime_reservation WHERE runtime_id=$1 AND released_at IS NULL`, f.runtime.ID) != 0 {
		t.Fatal("the fixture must not claim progress past a live namespace")
	}
	return f, runs, root
}
