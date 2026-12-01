package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/multica-ai/multica/server/internal/service"
)

type stageReviewObservations struct {
	collaborationWorkflowBody
	ExpectedPolicyRevision string `json:"expected_policy_revision"`
	ExpectedRoleRevision   string `json:"expected_role_revision"`
}

// Stage action bodies have no arbitrary object-key namespaces. Require exact
// lowercase wire names before encoding/json's case-folded struct matching.
func stageActionKeys(value any) bool {
	switch v := value.(type) {
	case map[string]any:
		for key, child := range v {
			for _, c := range key {
				if (c < 'a' || c > 'z') && (c < '0' || c > '9') && c != '_' {
					return false
				}
			}
			if !stageActionKeys(child) {
				return false
			}
		}
	case []any:
		for _, child := range v {
			if !stageActionKeys(child) {
				return false
			}
		}
	}
	return true
}

func decodeStageAction(w http.ResponseWriter, r *http.Request, target any, limit int64) bool {
	var object map[string]any
	if !decodeCollaborationWorkflowBodyLimit(w, r, &object, limit) {
		return false
	}
	if !stageActionKeys(object) {
		writeStageInvalid(w)
		return false
	}
	raw, err := json.Marshal(object)
	if err != nil {
		writeStageInvalid(w)
		return false
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(target) != nil {
		writeStageInvalid(w)
		return false
	}
	return true
}

func stageNullableObject(raw json.RawMessage, target any) (present, valid bool) {
	if len(raw) == 0 {
		return false, false
	}
	if bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return false, true
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(target) != nil {
		return false, false
	}
	return true, true
}

func stageReviewRequest(w http.ResponseWriter, r *http.Request, body stageReviewObservations) (service.CollaborationWorkflowRequest, int64, int64, bool) {
	request, ok := collaborationWorkflowRequest(w, r, body.collaborationWorkflowBody)
	if !ok {
		return request, 0, 0, false
	}
	policy, pok := stageVersionField(body.ExpectedPolicyRevision, false)
	role, rok := stageVersionField(body.ExpectedRoleRevision, false)
	if !pok || !rok {
		writeStageInvalid(w)
		return request, 0, 0, false
	}
	return request, policy, role, true
}

func (h *Handler) CreateCollaborationStageCodeCandidate(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func stageDecisionExpiry(raw json.RawMessage) (*time.Time, bool) {
	if len(raw) == 0 {
		return nil, false
	}
	if bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
		return nil, true
	}
	var value string
	if json.Unmarshal(raw, &value) != nil || !strings.HasSuffix(value, "Z") {
		return nil, false
	}
	if dot := strings.IndexByte(value, '.'); dot >= 0 && len(value)-dot-2 > 6 {
		return nil, false
	}
	parsed, err := time.Parse(time.RFC3339Nano, value)
	if err != nil {
		return nil, false
	}
	return &parsed, true
}

func (h *Handler) DecideCollaborationStage(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) RevokeCollaborationStageDecision(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) AdvanceCollaborationStage(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) GetCollaborationStageCodeEvidence(w http.ResponseWriter, r *http.Request) {
	prepareCollaborationContentRequest(w, r)
	issue, iok := stageUUIDField(chi.URLParam(r, "id"))
	candidate, cok := stageUUIDField(chi.URLParam(r, "candidateId"))
	if !iok || !cok {
		writeStageInvalid(w)
		return
	}
	view, err := h.stageService().StageCodeEvidence(r.Context(), issue, candidate)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, view)
}
