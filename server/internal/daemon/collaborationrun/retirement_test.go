package collaborationrun

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

func TestRetiredRunnerNeverClaimsOrLaunchesWithoutRetainedIdentity(t *testing.T) {
	for _, version := range []int{protocol.CollaborationRuntimeProtocolVersion, protocol.CollaborationHostRuntimeProtocolVersion} {
		t.Run(string(rune('0'+version)), func(t *testing.T) {
			requests := 0
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				requests++
				t.Errorf("retired runner requested %s", r.URL.Path)
				w.WriteHeader(500)
			}))
			defer server.Close()
			client, err := NewClient(server.URL, "", nil)
			if err != nil {
				t.Fatal(err)
			}
			runner := Runner{Ledger: newTestLedger(t), Client: client}
			req := testClaimRequest()
			req.ProtocolVersion = version
			err = runner.Run(context.Background(), testIdentity().RunID, req)
			if !errors.Is(err, ErrUnsupported) || requests != 0 {
				t.Fatalf("retired new execution: %v (%d requests)", err, requests)
			}
		})
	}
}
