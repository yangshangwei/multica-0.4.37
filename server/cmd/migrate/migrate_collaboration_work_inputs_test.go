package main

import (
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestPersonalWorkInputsMigration(t *testing.T) {
	for _, retained := range []string{"empty", "snapshot", "sealed_refusal"} {
		t.Run(retained, func(t *testing.T) {
			ctx, fx, schema, opts := switchMigrationFixture(t)
			opts.Files = realMigrationFiles(t, []string{"892_collaboration_work_issue"}, "up")
			if err := runMigrations(ctx, fx.Pool, opts); err != nil {
				t.Fatal(err)
			}
			// The task-owned search path keeps all writes in this fixture schema.
			fx.Exec(t, `CREATE TABLE collaboration_operation (LIKE public.collaboration_operation INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`)
			opts.Files = realMigrationFiles(t, []string{"907_collaboration_work_inputs"}, "up")
			if err := runMigrations(ctx, fx.Pool, opts); err != nil {
				t.Fatal(err)
			}
			issue, actor, key := uuid.NewString(), uuid.NewString(), uuid.NewString()
			if retained == "snapshot" {
				fx.InsertNoID(t, "collaboration_work_issue", testutil.Cols{"collaboration_issue_id": issue, "source_workspace_id": uuid.NewString(), "actor_user_id": actor, "target_workspace_id": uuid.NewString(), "work_issue_id": uuid.NewString(), "request_id": key, "payload_hash": "original", "input_snapshot": `{"version":1,"project_id":null,"source_refs":[],"description_sha256":"original"}`}, "collaboration_issue_id=$1", issue)
			}
			if retained == "sealed_refusal" {
				fx.Insert(t, "collaboration_operation", testutil.Cols{"scope_kind": "issue", "scope_id": issue, "actor_user_id": actor, "request_id": key, "kind": "personal_work_inputs_create", "payload_hash": "original", "result_code": "source_unavailable", "completed_at": testutil.Raw("now()"), "result": `{"version":1,"outcome":"refused"}`})
			}
			state := func() string {
				var value string
				fx.QueryRow(t, `SELECT jsonb_build_object('mapping',(SELECT jsonb_agg(to_jsonb(w)) FROM collaboration_work_issue w),'fences',(SELECT jsonb_agg(to_jsonb(o)) FROM collaboration_operation o),'ledger',(SELECT jsonb_agg(to_jsonb(m) ORDER BY version) FROM schema_migrations m))::text`).Scan(&value)
				return value
			}
			before := state()
			down := opts
			down.Direction = "down"
			down.Hooks = hooksForDirection("down")
			down.Files = realMigrationFiles(t, []string{"907_collaboration_work_inputs"}, "down")
			err := runMigrations(ctx, fx.Pool, down)
			columns := fx.Count(t, `SELECT count(*) FROM information_schema.columns WHERE table_schema=$1 AND table_name='collaboration_work_issue' AND column_name='input_snapshot'`, schema)
			if retained == "empty" {
				if err != nil || columns != 0 {
					t.Fatalf("empty rollback: column=%d err=%v", columns, err)
				}
				if err = runMigrations(ctx, fx.Pool, opts); err != nil {
					t.Fatalf("empty re-upgrade: %v", err)
				}
			} else {
				var refusal *pgconn.PgError
				if !errors.As(err, &refusal) || refusal.Code != "P0001" || columns != 1 || state() != before {
					t.Fatalf("retained %s was not preserved: column=%d err=%v", retained, columns, err)
				}
			}
		})
	}
}
