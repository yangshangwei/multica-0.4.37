package service

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
)

func holdChannelSnapshot(t *testing.T, f *managedCollaborationFixture, channel pgtype.UUID) string {
	t.Helper()
	var snapshot string
	f.fx.QueryRow(t, `SELECT to_jsonb(c)::text FROM collaboration_channel c WHERE id=$1`, channel).Scan(&snapshot)
	return snapshot
}
