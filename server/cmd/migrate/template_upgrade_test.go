package main

import (
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestTemplateUpgradeRollbackPreservesHistory(t *testing.T) {
	hook := preRollbackHooks["917_template_upgrade_identity"]
	if hook == nil {
		t.Fatal("rollback could drop the index before checking retained snapshots")
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		t.Skip("requires an explicitly allocated migrated database")
	}
	pool, err := pgxpool.New(t.Context(), url)
	if err != nil {
		t.Fatal("isolated rollback database unavailable")
	}
	t.Cleanup(pool.Close)
	fx := testutil.New(pool, "", "")
	fx.Insert(t, "template_upgrade", testutil.Cols{"workspace_id": uuid.NewString(), "actor_id": uuid.NewString(), "target_id": uuid.NewString(), "kind": "agent", "template_key": "qa-engineer", "action": "upgrade", "before_content": `{"content":"prior version"}`, "after_digest": "digest", "revision": "receipt"})
	if err := hook(t.Context(), pool); err == nil || err.Error() != "preserve template upgrade history before rollback" {
		t.Fatalf("retention guard returned %v", err)
	}
}
