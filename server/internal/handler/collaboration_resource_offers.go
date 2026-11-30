package handler

import (
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/service"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func collaborationOfferInventoryVisible(member db.Member, agent db.Agent, runtime db.AgentRuntime, targets []db.AgentInvocationTarget) bool {
	return memberAllowedToViewAgent(agent, targets, uuidToString(member.UserID), member.Role) &&
		(canUseRuntimeForAgent(member, runtime) || roleAllowed(member.Role, "owner", "admin"))
}

func (h *Handler) GetCollaborationResourceOfferOptions(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

type collaborationResourceOfferCursor struct {
	IssueID         pgtype.UUID `json:"issue_id"`
	ViewerID        pgtype.UUID `json:"viewer_id"`
	BeforeCreatedAt time.Time   `json:"before_created_at"`
	BeforeID        pgtype.UUID `json:"before_id"`
}

func (h *Handler) ListCollaborationResourceOffers(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func (h *Handler) GetCollaborationResourceOffer(w http.ResponseWriter, r *http.Request) {
	h.retiredCollaborationAI(w, r)
}

func prepareCollaborationResourceOfferWrite(w http.ResponseWriter, r *http.Request) bool {
	prepareCollaborationContentRequest(w, r)
	principal, ok := collaboration.PrincipalFromContext(r.Context())
	if !ok || !principal.Human() {
		writeJSON(w, http.StatusForbidden, map[string]string{"code": "forbidden"})
		return false
	}
	if r.URL.RawQuery != "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_resource_scope"})
		return false
	}
	if len(r.Header.Values("Idempotency-Key")) != 1 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_request_id"})
		return false
	}
	return true
}

func (h *Handler) OfferCollaborationResource(w http.ResponseWriter, r *http.Request) {
	if !prepareCollaborationResourceOfferWrite(w, r) {
		return
	}
	var body struct {
		collaborationResourceRequestBody
		ExecutionWorkspaceID string                         `json:"execution_workspace_id"`
		Kind                 collaboration.TargetKind       `json:"kind"`
		ResourceID           string                         `json:"resource_id"`
		Roster               []collaboration.TargetResource `json:"roster"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	request, ok := collaborationResourceRequest(w, r, body.collaborationResourceRequestBody)
	if !ok {
		return
	}
	workspace, ok := parseUUIDOrBadRequest(w, body.ExecutionWorkspaceID, "execution_workspace_id")
	if !ok {
		return
	}
	resource, ok := parseUUIDOrBadRequest(w, body.ResourceID, "resource_id")
	if !ok {
		return
	}
	for i := range body.Roster {
		for _, value := range []struct {
			name   string
			target *string
		}{
			{"agent_id", &body.Roster[i].AgentID}, {"runtime_id", &body.Roster[i].RuntimeID},
			{"execution_workspace_id", &body.Roster[i].ExecutionWorkspaceID}, {"owner_user_id", &body.Roster[i].OwnerUserID},
		} {
			id, ok := parseUUIDOrBadRequest(w, *value.target, value.name)
			if !ok {
				return
			}
			*value.target = uuidToString(id)
		}
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	result, err := svc.OfferResource(r.Context(), service.CollaborationOfferResourceParams{CollaborationQueueRequest: request,
		ExecutionWorkspaceID: workspace, Kind: body.Kind, ResourceID: resource, Roster: body.Roster}, collaborationOfferInventoryVisible)
	writeCollaborationResourceResponse(w, result, err)
}

func (h *Handler) WithdrawCollaborationResourceOffer(w http.ResponseWriter, r *http.Request) {
	if !prepareCollaborationResourceOfferWrite(w, r) {
		return
	}
	var body struct {
		collaborationResourceRequestBody
		ExpectedOfferVersion string `json:"expected_offer_version"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	request, ok := collaborationResourceRequest(w, r, body.collaborationResourceRequestBody)
	if !ok {
		return
	}
	offer, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "offerId"), "offer_id")
	if !ok {
		return
	}
	version, ok := collaborationPositiveVersion(body.ExpectedOfferVersion)
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_version"})
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	result, err := svc.WithdrawResourceOffer(r.Context(), service.CollaborationWithdrawResourceOfferParams{CollaborationQueueRequest: request,
		OfferID: offer, ExpectedOfferVersion: version})
	writeCollaborationResourceResponse(w, result, err)
}

func (h *Handler) AdoptCollaborationResourceOffer(w http.ResponseWriter, r *http.Request) {
	if !prepareCollaborationResourceOfferWrite(w, r) {
		return
	}
	var body struct {
		collaborationResourceRequestBody
		ExpectedOfferVersion     string `json:"expected_offer_version"`
		ExpectedTargetSetVersion string `json:"expected_target_set_version"`
	}
	if !decodeCollaborationWorkflowBody(w, r, &body) {
		return
	}
	request, ok := collaborationResourceRequest(w, r, body.collaborationResourceRequestBody)
	if !ok {
		return
	}
	offer, ok := parseUUIDOrBadRequest(w, chi.URLParam(r, "offerId"), "offer_id")
	if !ok {
		return
	}
	version, ok := collaborationPositiveVersion(body.ExpectedOfferVersion)
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_version"})
		return
	}
	targetSet, ok := collaborationPositiveVersion(body.ExpectedTargetSetVersion)
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_version"})
		return
	}
	svc := service.NewCollaborationService(h.Queries, h.TxStarter, h.IssueService)
	result, err := svc.AdoptResourceOffer(r.Context(), service.CollaborationAdoptResourceOfferParams{CollaborationQueueRequest: request,
		OfferID: offer, ExpectedOfferVersion: version, ExpectedTargetSetVersion: targetSet})
	writeCollaborationResourceResponse(w, result, err)
}
