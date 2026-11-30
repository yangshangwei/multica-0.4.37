package collaborationrun

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

// refusingLauncher stands in for containment. These tests never reach a fork,
// so no agent CLI is resolved or executed.
type refusingLauncher struct{ starts int }

func (l *refusingLauncher) Probe(context.Context) error { return nil }
func (l *refusingLauncher) Start(context.Context, ProviderInput) (*Process, error) {
	l.starts++
	return nil, errors.New("test launcher must not start a provider")
}

type permitServer struct {
	t       *testing.T
	mu      sync.Mutex
	permit  func(call int, w http.ResponseWriter, in protocol.CollaborationRunPermitRequest)
	permits []protocol.CollaborationRunPermitRequest
	proofs  []protocol.CollaborationRunProof
	stops   int
}

func (p *permitServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	p.mu.Lock()
	defer p.mu.Unlock()
	switch {
	case strings.HasSuffix(r.URL.Path, "/claim"):
		_ = json.NewEncoder(w).Encode(testClaim())
	case strings.HasSuffix(r.URL.Path, "/permit"):
		var in protocol.CollaborationRunPermitRequest
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			p.t.Error(err)
		}
		p.permits = append(p.permits, in)
		p.permit(len(p.permits), w, in)
	case strings.HasSuffix(r.URL.Path, "/stop-intent"):
		p.stops++
		_ = json.NewEncoder(w).Encode(map[string]any{"identity": testIdentity(), "stop_requested": true})
	case strings.HasSuffix(r.URL.Path, "/proof"):
		if r.Header.Get("Authorization") != "Bearer termination-only" {
			p.t.Error("proof did not use the termination capability")
		}
		var proof protocol.CollaborationRunProof
		if err := json.NewDecoder(r.Body).Decode(&proof); err != nil {
			p.t.Error(err)
		}
		p.proofs = append(p.proofs, proof)
		_ = json.NewEncoder(w).Encode(protocol.CollaborationRunProofReceipt{ReceiptID: proof.ReceiptID, Identity: proof.Identity, Accepted: true})
	default:
		p.t.Errorf("unexpected collaboration request %s", r.URL.Path)
		w.WriteHeader(http.StatusTeapot)
	}
}
