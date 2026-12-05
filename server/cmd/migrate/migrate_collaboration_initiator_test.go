package main

import (
	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/testutil"
	"strings"
	"testing"
)

func TestCollaborationInitiatorMigrationPreservesHistory(t *testing.T) {
	ctx, fx, _, opts := switchMigrationFixture(t)
	fx.Exec(t, `CREATE TABLE "user" (id uuid PRIMARY KEY, disabled_at timestamptz); CREATE TABLE issue (id uuid PRIMARY KEY, creator_type text NOT NULL, creator_id uuid NOT NULL); CREATE TABLE issue_collaboration (issue_id uuid PRIMARY KEY, revision bigint NOT NULL DEFAULT 1); CREATE TABLE retained_receipt (id uuid PRIMARY KEY, body bytea NOT NULL)`)
	user, issue, receipt := uuid.NewString(), uuid.NewString(), uuid.NewString()
	fx.Insert(t, "user", testutil.Cols{"id": user, "disabled_at": "2026-12-01T00:00:00Z"})
	fx.Insert(t, "issue", testutil.Cols{"id": issue, "creator_type": "member", "creator_id": user})
	fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"issue_id": issue, "revision": 7}, "issue_id=$1", issue)
	fx.Insert(t, "retained_receipt", testutil.Cols{"id": receipt, "body": []byte("retained original bytes")})
	opts.Files = realMigrationFiles(t, []string{"896_collaboration_initiator"}, "up")
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatal(err)
	}
	if fx.Count(t, `SELECT count(*) FROM issue_collaboration WHERE issue_id=$1 AND initiator_user_id=$2 AND revision=7`, issue, user) != 1 {
		t.Fatal("disabled original initiator not preserved")
	}
	if fx.Count(t, `SELECT count(*) FROM issue WHERE id=$1 AND creator_type='member' AND creator_id=$2`, issue, user) != 1 {
		t.Fatal("issue attribution changed")
	}
	if fx.Count(t, `SELECT count(*) FROM retained_receipt WHERE id=$1 AND body=$2`, receipt, []byte("retained original bytes")) != 1 {
		t.Fatal("receipt changed")
	}
	if _, err := fx.Pool.Exec(ctx, `INSERT INTO issue_collaboration(issue_id) VALUES($1)`, uuid.NewString()); err == nil {
		t.Fatal("new writes may omit initiator")
	}
	if err := runMigrations(ctx, fx.Pool, opts); err != nil {
		t.Fatal("idempotent runner", err)
	}
	opts.Direction = "down"
	opts.Files = realMigrationFiles(t, []string{"896_collaboration_initiator"}, "down")
	opts.Hooks = hooksForDirection("down")
	if err := runMigrations(ctx, fx.Pool, opts); err == nil || !strings.Contains(err.Error(), "collaboration_initiator_downgrade_unsupported") {
		t.Fatalf("unsafe downgrade: %v", err)
	}
}

func TestCollaborationInitiatorMigrationRejectsInvalidHistoricalAuthor(t *testing.T) {
	for _, kind := range []string{"agent", "missing_account", "missing_issue"} {
		t.Run(kind, func(t *testing.T) {
			ctx, fx, _, opts := switchMigrationFixture(t)
			fx.Exec(t, `CREATE TABLE "user" (id uuid PRIMARY KEY); CREATE TABLE issue (id uuid PRIMARY KEY,creator_type text,creator_id uuid); CREATE TABLE issue_collaboration (issue_id uuid PRIMARY KEY)`)
			user, issue := uuid.NewString(), uuid.NewString()
			if kind != "missing_account" {
				fx.Insert(t, "user", testutil.Cols{"id": user})
			}
			authorType := "member"
			if kind == "agent" {
				authorType = "agent"
			}
			if kind != "missing_issue" {
				fx.Insert(t, "issue", testutil.Cols{"id": issue, "creator_type": authorType, "creator_id": user})
			}
			fx.InsertNoID(t, "issue_collaboration", testutil.Cols{"issue_id": issue}, "issue_id=$1", issue)
			opts.Files = realMigrationFiles(t, []string{"896_collaboration_initiator"}, "up")
			if err := runMigrations(ctx, fx.Pool, opts); err == nil || !strings.Contains(err.Error(), "collaboration_initiator_backfill_invalid") {
				t.Fatalf("invalid attribution accepted: %v", err)
			}
			if fx.Count(t, `SELECT count(*) FROM schema_migrations WHERE version='896_collaboration_initiator'`) != 0 {
				t.Fatal("failed migration recorded as applied")
			}
		})
	}
}
