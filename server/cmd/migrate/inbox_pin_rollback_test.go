package main

import (
	"context"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestInboxPinRollbackGuardRegistered(t *testing.T) {
	if preRollbackHooks["909_inbox_pinning"] == nil {
		t.Fatal("pin migration can roll back without checking retained personal pins")
	}
}

func TestInboxPinRollbackRefusesRetainedPins(t *testing.T) {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		t.Skip("requires an explicitly allocated migrated rollback test database")
	}
	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal("rollback test database unavailable")
	}
	t.Cleanup(pool.Close)
	fx := testutil.New(pool, "", "")
	user := fx.User(t, "Pin rollback", "pin-rollback-"+uuid.NewString()+"@example.test")
	ws := fx.Workspace(t, "Pin rollback", "pin-rollback-"+uuid.NewString())
	fx.UserID, fx.WorkspaceID = user, ws
	fx.Member(t, ws, user, "owner")
	issue := fx.Issue(t, "Retained pin")
	id := fx.Insert(t, "inbox_snooze", testutil.Cols{
		"workspace_id": ws, "recipient_type": "member", "recipient_id": user,
		"group_kind": "issue", "group_id": issue, "pinned_at": testutil.Raw("now()"),
	})
	hook := preRollbackHooks["909_inbox_pinning"]
	if hook == nil {
		t.Fatal("pin rollback guard is missing")
	}
	if err := hook(context.Background(), pool); err == nil || err.Error() != "unpin retained inbox groups before rollback" {
		t.Fatalf("retained pin rollback refusal: %v", err)
	}
	fx.Exec(t, "UPDATE inbox_snooze SET pinned_at=NULL WHERE id=$1", id)
	if err := hook(context.Background(), pool); err != nil {
		t.Fatalf("rollback after removing pin: %v", err)
	}
}
