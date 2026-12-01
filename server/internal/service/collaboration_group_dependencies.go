package service

import (
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Each input owns its dependencies. A later unread input must never replace the
// original batch's consent, or make removing one author revoke another's work.
type collaborationFrozenGrant struct {
	collaboration.GroupResource
	OwnerAuthEpoch        int64  `json:"owner_auth_epoch,string"`
	OwnerParticipantEpoch int64  `json:"owner_participant_epoch,string"`
	IdentityKind          string `json:"identity_kind"`
	InstallationID        string `json:"installation_id"`
	BindingID             string `json:"binding_id"`
	BindingEpoch          int64  `json:"binding_epoch,string"`
}

func freezeCollaborationGrant(grant db.CollaborationGrant) collaborationFrozenGrant {
	return collaborationFrozenGrant{
		GroupResource: collaboration.GroupResource{TargetResource: collaboration.TargetResource{
			Role: grant.Role.String, AgentID: util.UUIDToString(grant.AgentID), RuntimeID: util.UUIDToString(grant.RuntimeID),
			ExecutionWorkspaceID: util.UUIDToString(grant.ExecutionWorkspaceID), OwnerUserID: util.UUIDToString(grant.OwnerUserID)},
			GrantID: util.UUIDToString(grant.ID), GrantEpoch: grant.Epoch},
		OwnerAuthEpoch: grant.OwnerAuthEpoch, OwnerParticipantEpoch: grant.OwnerParticipantEpoch.Int64,
		IdentityKind: grant.IdentityKind, InstallationID: util.UUIDToString(grant.InstallationID),
		BindingID: util.UUIDToString(grant.BindingID), BindingEpoch: grant.BindingEpoch,
	}
}
