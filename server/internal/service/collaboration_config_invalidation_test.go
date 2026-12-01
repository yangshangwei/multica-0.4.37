package service

import (
	"context"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type configInvalidationFixture struct {
	*managedCollaborationFixture
	worker      *CollaborationConfigReconciler
	owned       []pgtype.UUID
	databaseURL string
}

func newConfigInvalidationFixture(t *testing.T, shared ...*configInvalidationFixture) *configInvalidationFixture {
	t.Helper()
	f := &configInvalidationFixture{}
	if len(shared) > 0 {
		f.databaseURL = shared[0].databaseURL
	} else {
		f.databaseURL = configInvalidationFixtureURL(t)
	}
	t.Setenv("DATABASE_URL", f.databaseURL)
	f.managedCollaborationFixture = newManagedCollaborationFixture(t)
	f.owned = []pgtype.UUID{f.grant.AgentID, f.runtime.ID}
	f.worker = NewCollaborationConfigReconciler(f.svc.Queries, f.pool)
	return f
}

func configInvalidationFixtureURL(t *testing.T) string {
	t.Helper()
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		t.Skip("requires task-owned DATABASE_URL")
	}
	pool, err := pgxpool.New(t.Context(), databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	schema := "collaboration_config_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	quoted := pgx.Identifier{schema}.Sanitize()
	if _, err = pool.Exec(t.Context(), "CREATE SCHEMA "+quoted); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := pool.Exec(ctx, "DROP SCHEMA "+quoted+" CASCADE"); err != nil {
			t.Errorf("cleanup configuration fixture schema: %v", err)
		}
	})
	// Keep real public resource/source tables and their writer triggers. Only
	// deployment-global scheduling and gate state belong to this test, so
	// another package cannot satisfy a limit-one assertion with its own intent.
	for _, table := range []string{"collaboration_config_invalidation", "collaboration_execution_gate"} {
		if _, err = pool.Exec(t.Context(), "CREATE TABLE "+pgx.Identifier{schema, table}.Sanitize()+
			" (LIKE "+pgx.Identifier{"public", table}.Sanitize()+" INCLUDING ALL)"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err = pool.Exec(t.Context(), "INSERT INTO "+pgx.Identifier{schema, "collaboration_execution_gate"}.Sanitize()+
		" SELECT * FROM public.collaboration_execution_gate"); err != nil {
		t.Fatal(err)
	}
	if strings.HasPrefix(databaseURL, "postgres://") || strings.HasPrefix(databaseURL, "postgresql://") {
		parsed, err := url.Parse(databaseURL)
		if err != nil {
			t.Fatal(err)
		}
		query := parsed.Query()
		query.Set("search_path", schema+",public")
		parsed.RawQuery = query.Encode()
		return parsed.String()
	}
	return databaseURL + " search_path=" + schema + ",public"
}

func (f *configInvalidationFixture) updateAgent(t *testing.T) {
	t.Helper()
	if _, err := f.svc.Queries.UpdateAgent(f.ctx, db.UpdateAgentParams{ID: f.grant.AgentID, ExpectedWorkspaceID: util.MustParseUUID(f.workspace), Instructions: pgtype.Text{String: "changed execution instructions", Valid: true}}); err != nil {
		t.Fatal(err)
	}
}

func (f *configInvalidationFixture) drain(t *testing.T) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	// Keep the real scheduling order, including other resources deliberately
	// sharing this fixture's private deployment outbox.
	for {
		var pending int
		err := f.pool.QueryRow(ctx, `SELECT count(*) FROM collaboration_config_invalidation
			WHERE resource_id=ANY($1::uuid[]) AND reconciled_at IS NULL`, f.owned).Scan(&pending)
		if err != nil {
			t.Fatal(err)
		}
		if pending == 0 {
			return
		}
		processed, err := f.worker.Reconcile(ctx, 128)
		if err != nil {
			t.Fatal(err)
		}
		if processed == 0 {
			t.Fatalf("fixture still has %d pending configuration intents without consumer progress", pending)
		}
	}
}
