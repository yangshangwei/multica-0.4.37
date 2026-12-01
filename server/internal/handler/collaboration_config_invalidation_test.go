package handler

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type configHTTPFixture struct {
	issue, runtime, agent, session string
	owned                          []string
	svc                            *service.CollaborationService
	ctx                            context.Context
}

func newConfigHTTPFixture(t *testing.T) *configHTTPFixture {
	t.Helper()
	if testHandler == nil || testPool == nil {
		t.Skip("requires task-owned DATABASE_URL")
	}
	t.Setenv("MULTICA_AUTH_MODE", "legacy")
	f := &configHTTPFixture{}
	// Actual fixture cleanup deletes resources and emits tombstones. This
	// final cleanup is scoped to these synthetic resource IDs only.
	t.Cleanup(func() {
		if _, err := testPool.Exec(context.Background(), `DELETE FROM collaboration_config_invalidation WHERE resource_id=ANY($1::uuid[])`, f.owned); err != nil {
			t.Errorf("cleanup HTTP configuration intents: %v", err)
		}
	})
	f.issue = collaborationEditFixture(t)
	f.runtime = dbfx.Runtime(t, "HTTP config runtime "+uuid.NewString())
	f.agent = dbfx.Agent(t, "HTTP config agent "+uuid.NewString(), f.runtime)
	f.owned = []string{f.runtime, f.agent}
	f.svc = service.NewCollaborationService(testHandler.Queries, testHandler.TxStarter, testHandler.IssueService)
	f.ctx = auth.WithAuthenticatedPrincipal(t.Context(), auth.AuthenticatedPrincipal{UserID: testUserID, Kind: auth.CredentialJWT})
	session, err := testHandler.Queries.GetCollaborationSession(f.ctx, parseUUID(f.issue))
	if err != nil {
		t.Fatal(err)
	}
	f.session = uuidToString(session.ID)
	dbfx.Cleanup(t, `DELETE FROM collaboration_channel WHERE session_id=$1`, f.session)
	dbfx.Cleanup(t, `DELETE FROM collaboration_target WHERE session_id=$1`, f.session)
	return f
}

func (f *configHTTPFixture) register(t *testing.T, kind collaboration.TargetKind, resource string) db.CollaborationTarget {
	t.Helper()
	raw, _ := json.Marshal([]collaboration.TargetResource{{Role: "agent", AgentID: f.agent, RuntimeID: f.runtime, OwnerUserID: testUserID, ExecutionWorkspaceID: testWorkspaceID}})
	id := dbfx.Insert(t, "collaboration_target", testutil.Cols{"session_id": f.session, "kind": string(kind), "resource_id": resource, "roster": raw})
	return f.target(t, parseUUID(id))
}

func (f *configHTTPFixture) target(t *testing.T, id pgtype.UUID) db.CollaborationTarget {
	t.Helper()
	targets, err := testHandler.Queries.ListCollaborationTargets(f.ctx, parseUUID(f.session))
	if err != nil {
		t.Fatal(err)
	}
	for _, target := range targets {
		if target.ID == id {
			return target
		}
	}
	t.Fatal("registered HTTP configuration target missing")
	return db.CollaborationTarget{}
}

func (f *configHTTPFixture) drain(t *testing.T) {
	t.Helper()
	worker := service.NewCollaborationConfigReconciler(testHandler.Queries, testHandler.TxStarter)
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	// Other handler tests also emit durable intents. Exercise the real fair
	// consumer, but wait only for these resources instead of global emptiness.
	for {
		var pending int
		err := testPool.QueryRow(ctx, `SELECT count(*) FROM collaboration_config_invalidation
			WHERE resource_id=ANY($1::uuid[]) AND reconciled_at IS NULL`, f.owned).Scan(&pending)
		if err != nil {
			t.Fatal(err)
		}
		if pending == 0 {
			return
		}
		processed, err := worker.Reconcile(ctx, 128)
		if err != nil {
			t.Fatal(err)
		}
		if processed == 0 {
			t.Fatalf("HTTP writer still has %d pending configuration intents without consumer progress", pending)
		}
	}
}
