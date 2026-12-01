package service

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"
)

func authorityCatalogue(t *testing.T, f *collaborationQueueFixture, ctx context.Context) []CollaborationMentionTarget {
	t.Helper()
	tx, err := f.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	q := f.svc.Queries.WithTx(tx)
	access, err := f.svc.ResolveIssueAccess(ctx, q, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	targets, err := f.svc.AuthorizedMentionTargets(ctx, q, access)
	if err != nil {
		t.Fatal(err)
	}
	return targets
}

func pendingAuthorityConsent(t *testing.T, f *collaborationQueueFixture) CollaborationConsentParams {
	t.Helper()
	grants, err := f.svc.Queries.ListCollaborationTargetGrants(f.ctx, f.targetID)
	if err != nil || len(grants) != 1 {
		t.Fatalf("synthetic grant setup: %v", err)
	}
	grant := grants[0]
	f.fx.Exec(t, `DELETE FROM collaboration_grant WHERE id=$1`, grant.ID)
	return CollaborationConsentParams{CollaborationQueueRequest: f.request(), TargetID: f.targetID, AgentID: grant.AgentID,
		ExpectedTargetEpoch: 1, ExpectedConfigVersion: 1, Identity: collaborationGrantIdentity(grant)}
}
