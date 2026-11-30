package collaborationrun

import (
	"encoding/json"
	"net/http"
	"reflect"
	"strings"
	"sync"
	"testing"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

// recordingServer keeps the server rules that decide whether recorded content
// survives: exact original keys are idempotent, new content needs the current
// attempt's capability and the next contiguous offset, nothing new follows an
// outcome or seal, and an outcome's tail is deduplicated by offset.
type recordingServer struct {
	t            *testing.T
	mu           sync.Mutex
	run          string
	tokens       map[string]string
	authorized   string
	keys         map[int]protocol.CollaborationRecordingCheckpoint
	messages     []protocol.CollaborationRecordedMessage
	outcome      *protocol.CollaborationRunOutcome
	seals        []protocol.CollaborationRecordingSeal
	checkpoints  []protocol.CollaborationRecordingCheckpoint
	down         bool
	refuseStatus int
	refuseCode   string
}

// issue mirrors a server permit: the newest authorized attempt and its token
// become current, and older attempts' tokens stay valid only for replay.
func (s *recordingServer) issue(local *RunLedger) {
	s.mu.Lock()
	defer s.mu.Unlock()
	launch, found := lastAuthorizedRecordingLaunch(local.record.Host)
	if !found {
		s.t.Fatal("fixture has no authorized launch")
	}
	s.authorized = launch.AttemptSeq
	s.tokens[launch.AttemptSeq] = local.record.Host.BusinessToken
}

func (s *recordingServer) set(apply func(*recordingServer)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	apply(s)
}

func (s *recordingServer) snapshot() (committed int, checkpoints []protocol.CollaborationRecordingCheckpoint, seals []protocol.CollaborationRecordingSeal, outcome *protocol.CollaborationRunOutcome) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.messages), append([]protocol.CollaborationRecordingCheckpoint(nil), s.checkpoints...), append([]protocol.CollaborationRecordingSeal(nil), s.seals...), s.outcome
}

func refuse(w http.ResponseWriter, status int, code string) {
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code})
}

func (s *recordingServer) serve(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	switch {
	case r.URL.Path == runPath(s.run, "checkpoints"):
		s.checkpoint(w, r, token)
	case r.URL.Path == runPath(s.run, "outcome"):
		s.recordOutcome(w, r, token)
	case r.URL.Path == runPath(s.run, "recording/seal"):
		var p protocol.CollaborationRecordingSeal
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil || protocol.ValidateCollaborationRecordingSeal(p) != nil {
			s.t.Errorf("invalid seal: %v", err)
			refuse(w, http.StatusBadRequest, "invalid_recording_seal")
			return
		}
		s.seals = append(s.seals, p)
		observed := p.ObservedThrough
		if observed != nil && *observed < len(s.messages) {
			n := len(s.messages)
			observed = &n
		}
		_ = json.NewEncoder(w).Encode(protocol.CollaborationRecordingRetention{Version: 1, StreamID: p.StreamID, RetainedThrough: len(s.messages), ObservedThrough: observed, Sealed: true, Reason: p.Reason})
	case strings.HasSuffix(r.URL.Path, "/termination"):
		var p protocol.CollaborationLaunchTermination
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			s.t.Error(err)
			return
		}
		_ = json.NewEncoder(w).Encode(protocol.CollaborationLaunchTerminationReceipt{ProtocolVersion: 3, Identity: p.Identity, LaunchID: p.LaunchID, EventID: p.EventID, Accepted: true, Authorized: true})
	case r.URL.Path == runPath(s.run, "proof"):
		var p protocol.CollaborationRunProof
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			s.t.Error(err)
			return
		}
		_ = json.NewEncoder(w).Encode(protocol.CollaborationRunProofReceipt{ProtocolVersion: 3, Identity: p.Identity, ReceiptID: p.ReceiptID, Accepted: true})
	default:
		s.t.Errorf("unexpected request: %s", r.URL.Path)
		w.WriteHeader(http.StatusNotFound)
	}
}

func (s *recordingServer) checkpoint(w http.ResponseWriter, r *http.Request, token string) {
	var p protocol.CollaborationRecordingCheckpoint
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil || protocol.ValidateCollaborationRecordingCheckpoint(p) != nil {
		s.t.Errorf("invalid checkpoint: %v", err)
		refuse(w, http.StatusBadRequest, "invalid_recording_checkpoint")
		return
	}
	s.checkpoints = append(s.checkpoints, p)
	if s.down {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	if s.tokens[p.AttemptSeq] != token {
		refuse(w, http.StatusForbidden, "business_capability_required")
		return
	}
	accept := func() {
		_ = json.NewEncoder(w).Encode(protocol.CollaborationCheckpointReceipt{Version: 1, Identity: p.Identity, StreamID: p.StreamID, Sequence: p.Sequence, RetainedThrough: p.MessageOffset + len(p.Messages), Accepted: true})
	}
	if saved, ok := s.keys[p.Sequence]; ok {
		if !reflect.DeepEqual(saved, p) {
			refuse(w, http.StatusConflict, "checkpoint_conflict")
			return
		}
		accept()
		return
	}
	if s.refuseStatus != 0 {
		refuse(w, s.refuseStatus, s.refuseCode)
		return
	}
	if p.AttemptSeq != s.authorized {
		refuse(w, http.StatusForbidden, "business_capability_required")
		return
	}
	if len(s.seals) != 0 || s.outcome != nil || p.Sequence != len(s.keys)+1 || p.MessageOffset != len(s.messages) {
		refuse(w, http.StatusConflict, "checkpoint_out_of_order")
		return
	}
	s.keys[p.Sequence] = p
	s.messages = append(s.messages, p.Messages...)
	accept()
}

func (s *recordingServer) recordOutcome(w http.ResponseWriter, r *http.Request, token string) {
	var p protocol.CollaborationRunOutcome
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		s.t.Error(err)
		return
	}
	if s.outcome != nil {
		if !reflect.DeepEqual(*s.outcome, p) {
			refuse(w, http.StatusConflict, "outcome_conflict")
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if s.down {
		w.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	if p.AttemptSeq != s.authorized || s.tokens[p.AttemptSeq] != token {
		refuse(w, http.StatusConflict, "stale_execution")
		return
	}
	if p.Record == nil || p.Record.Version != 2 || p.Record.MessageOffset > len(s.messages) {
		refuse(w, http.StatusConflict, "recording_stream_conflict")
		return
	}
	for i, m := range p.Record.Messages {
		if n := p.Record.MessageOffset + i; n < len(s.messages) && !reflect.DeepEqual(s.messages[n], m) {
			refuse(w, http.StatusConflict, "recording_stream_conflict")
			return
		}
	}
	for i, m := range p.Record.Messages {
		if p.Record.MessageOffset+i >= len(s.messages) {
			s.messages = append(s.messages, m)
		}
	}
	s.outcome = &p
	w.WriteHeader(http.StatusNoContent)
}
