package daemon

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/daemon/collaborationrun"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func pollerTestBundle(t *testing.T) *collaborationrun.ProviderBundleConfig {
	t.Helper()
	return &collaborationrun.ProviderBundleConfig{Version: 1, Provider: "claude", ProtocolFamily: "claude", AdapterID: "static_json_v1", Entrypoint: "/agent",
		Files: []collaborationrun.ProviderBundleFile{{Source: filepath.Join(t.TempDir(), "explicit-unused-fixture"), Destination: "/agent", SHA256: strings.Repeat("a", 64), SizeBytes: 1, Mode: "executable"}},
		Limits: protocol.CollaborationPreparationLimits{FileCount: 32, PerFileBytes: 100 << 20, TotalInputBytes: 256 << 20, WorkspaceBytes: 512 << 20,
			GitExpandedBytes: 256 << 20, EntryCount: 65536, TimeoutSeconds: 600}}
}
