package service

import (
	"context"
	"errors"
	"net/http"
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type CollaborationOfferResourceParams struct {
	CollaborationQueueRequest
	ExecutionWorkspaceID pgtype.UUID
	Kind                 collaboration.TargetKind
	ResourceID           pgtype.UUID
	Roster               []collaboration.TargetResource
}

type CollaborationWithdrawResourceOfferParams struct {
	CollaborationQueueRequest
	OfferID              pgtype.UUID
	ExpectedOfferVersion int64
}

type CollaborationAdoptResourceOfferParams struct {
	CollaborationQueueRequest
	OfferID                  pgtype.UUID
	ExpectedOfferVersion     int64
	ExpectedTargetSetVersion int64
}

// Internal authority is retained with the explicit disclosure, never sent in
// an offer DTO. Restoring a participant, account or binding does not revive it.
type collaborationOfferedAuthority struct {
	AgentID               string                        `json:"agent_id"`
	OwnerUserID           string                        `json:"owner_user_id"`
	OwnerAuthEpoch        int64                         `json:"owner_auth_epoch,string"`
	OwnerParticipantEpoch int64                         `json:"owner_participant_epoch,string"`
	Identity              CollaborationResourceIdentity `json:"identity"`
}

func normalizeCollaborationOfferRoster(p CollaborationOfferResourceParams) ([]collaboration.TargetResource, bool) {
	if !p.ExecutionWorkspaceID.Valid || !p.ResourceID.Valid || !validCollaborationRoster(p.Kind, p.ResourceID, p.Roster) {
		return nil, false
	}
	roster := append([]collaboration.TargetResource(nil), p.Roster...)
	for i, resource := range roster {
		agent, runtime, owner, workspace, err := collaborationResourceUUIDs(resource)
		if err != nil || workspace != p.ExecutionWorkspaceID {
			return nil, false
		}
		roster[i] = collaboration.TargetResource{Role: resource.Role, AgentID: util.UUIDToString(agent), RuntimeID: util.UUIDToString(runtime),
			OwnerUserID: util.UUIDToString(owner), ExecutionWorkspaceID: util.UUIDToString(workspace)}
	}
	sort.Slice(roster, func(i, j int) bool { return roster[i].AgentID < roster[j].AgentID })
	return roster, true
}

// OfferResource accepts only the caller's explicitly visible, complete roster.
// The adapter predicate is trusted server code and is not part of the payload.
func (s *CollaborationService) OfferResource(ctx context.Context, p CollaborationOfferResourceParams,
	visible func(db.Member, db.Agent, db.AgentRuntime, []db.AgentInvocationTarget) bool) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func (s *CollaborationService) WithdrawResourceOffer(ctx context.Context, p CollaborationWithdrawResourceOfferParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func (s *CollaborationService) AdoptResourceOffer(ctx context.Context, p CollaborationAdoptResourceOfferParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func collaborationResourceOfferTransition(offer db.CollaborationResourceOffer, expected int64) string {
	if offer.Version != expected {
		return "stale_offer"
	}
	switch offer.State {
	case "offered":
		return ""
	case "withdrawn":
		return "offer_withdrawn"
	case "adopted":
		return "offer_adopted"
	default:
		return "stale_offer"
	}
}

func (s *CollaborationService) collaborationOfferAuthorities(ctx context.Context, q *db.Queries, issueID pgtype.UUID, roster []collaboration.TargetResource) ([]collaborationOfferedAuthority, string, error) {
	result := make([]collaborationOfferedAuthority, 0, len(roster))
	for _, resource := range roster {
		owner, err := util.ParseUUID(resource.OwnerUserID)
		if err != nil {
			return nil, "", err
		}
		participant, err := q.GetCollaborationParticipant(ctx, db.GetCollaborationParticipantParams{IssueID: issueID, UserID: owner})
		if errors.Is(err, pgx.ErrNoRows) || err == nil && participant.RevokedAt.Valid {
			return nil, "resource_owner_not_participant", nil
		}
		if err != nil {
			return nil, "", err
		}
		account, err := q.GetCollaborationAccountFence(ctx, owner)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, "resource_owner_unavailable", nil
		}
		if err != nil {
			return nil, "", err
		}
		identity, err := s.currentCollaborationResourceIdentity(ctx, q, resource)
		if err != nil {
			return nil, "", err
		}
		if identity == nil {
			return nil, "runtime_registration_required", nil
		}
		result = append(result, collaborationOfferedAuthority{AgentID: resource.AgentID, OwnerUserID: resource.OwnerUserID,
			OwnerAuthEpoch: account.Epoch, OwnerParticipantEpoch: participant.Epoch, Identity: *identity})
	}
	return result, "", nil
}

func decodeCollaborationResourceOffer(offer db.CollaborationResourceOffer) ([]collaboration.TargetResource, []collaborationOfferedAuthority, error) {
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](offer.Roster)
	if err != nil {
		return nil, nil, err
	}
	authority, err := decodeCollaborationRoster[collaborationOfferedAuthority](offer.ResourceAuthority)
	if err != nil {
		return nil, nil, err
	}
	if !validCollaborationRoster(collaboration.TargetKind(offer.Kind), offer.ResourceID, roster) || len(authority) != len(roster) {
		return nil, nil, invalidCollaborationLedger("invalid offered resource configuration")
	}
	owned := false
	owners := make(map[string]collaborationOfferedAuthority)
	for i, resource := range roster {
		a := authority[i]
		if a.AgentID != resource.AgentID || a.OwnerUserID != resource.OwnerUserID || a.OwnerAuthEpoch < 1 || a.OwnerParticipantEpoch < 1 ||
			!validCollaborationResourceIdentity(a.Identity) || resource.ExecutionWorkspaceID != util.UUIDToString(offer.ExecutionWorkspaceID) ||
			i > 0 && roster[i-1].AgentID >= resource.AgentID {
			return nil, nil, invalidCollaborationLedger("invalid offered resource authority")
		}
		if previous, exists := owners[a.OwnerUserID]; exists && (previous.OwnerAuthEpoch != a.OwnerAuthEpoch || previous.OwnerParticipantEpoch != a.OwnerParticipantEpoch) {
			return nil, nil, invalidCollaborationLedger("inconsistent offered owner authority")
		}
		owners[a.OwnerUserID] = a
		owned = owned || resource.OwnerUserID == util.UUIDToString(offer.OfferedBy)
	}
	if !owned {
		return nil, nil, invalidCollaborationLedger("resource offer was not supplied by an owner")
	}
	return roster, authority, nil
}

// This helper reads current facts only. Writes hold all resource and identity
// fences first; reads borrow the authorized repeatable-read content snapshot.
func (s *CollaborationService) collaborationResourceOfferCurrent(ctx context.Context, q *db.Queries, access CollaborationIssueAccess,
	offer db.CollaborationResourceOffer, roster []collaboration.TargetResource, authority []collaborationOfferedAuthority) (collaborationConfiguration, string, error) {
	var configuration collaborationConfiguration
	if offer.LifecycleEpoch != access.LifecycleEpoch {
		return configuration, "stale_offer", nil
	}
	t := &collaborationQueueTx{q: q, access: access}
	if code, err := t.validateResourceOwners(ctx, roster); code != "" || err != nil {
		return configuration, code, err
	}
	configuration, code, err := collaborationConfigurationSnapshot(ctx, q, collaboration.TargetKind(offer.Kind), offer.ResourceID, roster)
	if code != "" || err != nil {
		return configuration, code, err
	}
	if configuration.Fingerprint != offer.ConfigurationFingerprint {
		return configuration, "stale_offer", nil
	}
	current, code, err := s.collaborationOfferAuthorities(ctx, q, offer.IssueID, roster)
	if code != "" || err != nil {
		return configuration, code, err
	}
	for i := range authority {
		if current[i] != authority[i] {
			return configuration, "stale_offer", nil
		}
	}
	return configuration, "", nil
}

func validCollaborationOfferReceipt(action string, issueID pgtype.UUID, requestID string, r CollaborationQueueReceipt) bool {
	switch action {
	case "offer_resource", "withdraw_resource_offer", "adopt_resource_offer":
	default:
		return true
	}
	if r.Action != action || r.Redacted || r.IssueID != issueID || r.RequestID != requestID || r.ProtocolVersion != collaboration.ExecutionProtocolVersion ||
		r.Channels == nil || r.TargetHolds == nil || r.Scope != collaboration.ControlIssue && r.Scope != collaboration.ControlTarget ||
		r.OfferVersion < 0 || r.OfferVersion > 2 || r.OfferVersion > 0 && r.OfferID == nil {
		return false
	}
	if r.OfferID != nil {
		if _, err := util.ParseUUID(*r.OfferID); err != nil {
			return false
		}
	}
	if r.Status >= http.StatusBadRequest {
		return r.Status <= 599 && r.Code != "resource_offered" && r.Code != "resource_offer_adopted" && r.Code != "resource_offer_withdrawn"
	}
	if r.OfferID == nil {
		return false
	}
	switch action {
	case "offer_resource":
		return r.Status == http.StatusCreated && r.Code == "resource_offered" && r.OfferVersion == 1 && r.Scope == collaboration.ControlIssue && !r.TargetID.Valid
	case "withdraw_resource_offer":
		return r.Status == http.StatusOK && r.Code == "resource_offer_withdrawn" && r.OfferVersion == 2 && r.Scope == collaboration.ControlIssue && !r.TargetID.Valid
	default:
		return r.Status == http.StatusCreated && r.Code == "resource_offer_adopted" && r.OfferVersion == 2 && r.Scope == collaboration.ControlTarget && r.TargetID.Valid
	}
}
