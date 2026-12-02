package main

import (
	"errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/multica-ai/multica/server/internal/testutil"
	"testing"
)

func TestPersonalWorkMigrationsRetainPopulatedAssociations(t *testing.T) {
	ctx, fx, schema, opts := switchMigrationFixture(t)
	versions := []string{"892_collaboration_work_issue", "893_collaboration_work_issue_owner", "894_collaboration_work_issue_reverse"}
	opts.Files = realMigrationFiles(t, versions, "up")
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatal(err)
	}
	issue, actor := uuid.NewString(), uuid.NewString()
	fx.InsertNoID(t, "collaboration_work_issue", testutil.Cols{"collaboration_issue_id": issue, "source_workspace_id": uuid.NewString(), "actor_user_id": actor, "target_workspace_id": uuid.NewString(), "work_issue_id": uuid.NewString(), "request_id": uuid.NewString(), "payload_hash": "retained-hash"}, "collaboration_issue_id=$1 AND actor_user_id=$2", issue, actor)
	var before string
	fx.QueryRow(t, `SELECT row_to_json(w)::text FROM collaboration_work_issue w WHERE collaboration_issue_id=$1`, issue).Scan(&before)
	for _, version := range versions {
		down := opts
		down.Direction = "down"
		down.Hooks = hooksForDirection("down")
		down.Files = realMigrationFiles(t, []string{version}, "down")
		var refusal *pgconn.PgError
		if err := runMigrations(ctx, fx.Pool, down); !errors.As(err, &refusal) || refusal.Code != "P0001" {
			t.Fatalf("%s destroyed retained history: %v", version, err)
		}
		var after string
		fx.QueryRow(t, `SELECT row_to_json(w)::text FROM collaboration_work_issue w WHERE collaboration_issue_id=$1`, issue).Scan(&after)
		if before != after {
			t.Fatal("refused rollback changed mapping")
		}
		if fx.Count(t, `SELECT count(*) FROM pg_index WHERE indrelid='collaboration_work_issue'::regclass AND indisunique AND indisvalid`) != 2 {
			t.Fatal("refused rollback removed uniqueness")
		}
	}
	fx.Exec(t, `DELETE FROM collaboration_work_issue WHERE collaboration_issue_id=$1`, issue)
	down := opts
	down.Direction = "down"
	down.Hooks = hooksForDirection("down")
	down.Files = realMigrationFiles(t, versions, "down")
	if err := runMigrations(ctx, fx.Pool, down); err != nil {
		t.Fatalf("empty rollback: %v", err)
	}
	if fx.Count(t, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname='collaboration_work_issue'`, schema) != 0 {
		t.Fatal("empty rollback retained table")
	}
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatalf("empty re-upgrade: %v", err)
	}
}
