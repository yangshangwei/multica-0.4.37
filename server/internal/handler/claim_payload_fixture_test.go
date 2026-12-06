package handler

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/service"
)

// These payload tests share the runtime created by TestMain. Reuse their
// assertions after expiring that heartbeat to exercise a long package run
// without depending on the wall-clock duration of preceding tests.
func TestClaimPayloadFixturesRenewExpiredHeartbeat(t *testing.T) {
	var previous pgtype.Timestamptz
	dbfx.QueryRow(t, `SELECT last_seen_at FROM agent_runtime WHERE id = $1`, testRuntimeID).Scan(&previous)
	t.Cleanup(func() {
		dbfx.Exec(t, `UPDATE agent_runtime SET last_seen_at = $2 WHERE id = $1`, testRuntimeID, previous)
	})

	for _, tc := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"pending queue head", TestPendingQueueHeadMatchesClaimForEqualCreatedAt},
		{"chat project context", TestClaimTaskByRuntime_ChatProjectContext},
		{"foreign issue project", TestClaimTask_IssueProjectInForeignWorkspace_DegradesToWorkspaceRepos},
		{"foreign project resource", TestClaimTask_ProjectResourceFromForeignWorkspace_IsFilteredOut},
		{"foreign autopilot", TestClaimTask_AutopilotRunOnlyForeignWorkspace_CancelsTask},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dbfx.Exec(t, `UPDATE agent_runtime SET last_seen_at = now() - interval '10 minutes' WHERE id = $1`, testRuntimeID)
			var age float64
			dbfx.QueryRow(t, `SELECT extract(epoch FROM now() - last_seen_at)::float8 FROM agent_runtime WHERE id = $1`, testRuntimeID).Scan(&age)
			if age <= service.RuntimeClaimFreshnessSeconds {
				t.Fatalf("shared runtime age = %.3fs, want an expired heartbeat", age)
			}
			tc.run(t)
		})
	}
}
