package service

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/iteration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func decodeCollaborationPreparationJSON(raw []byte, target any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if iteration.ValidateObjectJSON(raw) != nil || decoder.Decode(target) != nil || decoder.Decode(new(any)) != io.EOF {
		return collaborationError(http.StatusServiceUnavailable, "runtime_preparation_unavailable")
	}
	return nil
}

func collaborationRegisteredCapabilities(runtime db.AgentRuntime) (*protocol.CollaborationRuntimeCapabilityRegistration, error) {
	if runtime.CollaborationCapabilities == nil {
		return nil, nil
	}
	var saved protocol.CollaborationRuntimeCapabilityRegistration
	if err := decodeCollaborationPreparationJSON(runtime.CollaborationCapabilities, &saved); err != nil {
		return nil, err
	}
	if protocol.ValidateCollaborationRuntimeCapabilities(saved.Capabilities) != nil {
		return nil, collaborationError(http.StatusServiceUnavailable, "runtime_preparation_unavailable")
	}
	return &saved, nil
}

func (s *CollaborationService) lockPreparationRuntimeAccount(ctx context.Context, q *db.Queries, runtimeID pgtype.UUID, readAccount bool) (db.AgentRuntime, db.InstallationDaemonBinding, error) {
	runtime, binding, err := s.authorizeCollaborationDaemon(ctx, q, runtimeID)
	if err != nil {
		return runtime, binding, err
	}
	if _, err = lockManagedRuntime(ctx, s.collaborationRuntimeLookup(q), runtime, readAccount); err != nil {
		return runtime, binding, err
	}
	locked, err := q.LockAgentRuntime(ctx, runtimeID)
	if err != nil {
		return runtime, binding, err
	}
	if locked.OwnerID != runtime.OwnerID || locked.WorkspaceID != runtime.WorkspaceID || locked.DaemonID != runtime.DaemonID {
		return runtime, binding, collaborationError(http.StatusConflict, "stale_runtime_binding")
	}
	return locked, binding, nil
}

func preparationCapabilityResponse(runtime db.AgentRuntime) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
	registration, err := collaborationRegisteredCapabilities(runtime)
	return protocol.CollaborationRuntimeCapabilitiesResponse{RuntimeID: util.UUIDToString(runtime.ID),
		RuntimeConfigEpoch: strconv.FormatInt(runtime.CollaborationConfigEpoch, 10), Registration: registration}, err
}

// Full-summary replacement is conditional on the caller's observed epoch.
// Current identical summaries are declarative no-ops, including lost responses;
// no read or repeated report may renew stale capabilities behind new consent.
func (s *CollaborationService) RegisterRuntimeCapabilities(ctx context.Context, p protocol.CollaborationRuntimeCapabilitiesRequest) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
	runtimeID, err := util.ParseUUID(p.RuntimeID)
	if err != nil {
		return protocol.CollaborationRuntimeCapabilitiesResponse{}, collaborationError(http.StatusForbidden, "managed_runtime_required")
	}
	if _, _, err = s.authorizeCollaborationDaemon(ctx, s.Queries, runtimeID); err != nil {
		return protocol.CollaborationRuntimeCapabilitiesResponse{}, err
	}
	return protocol.CollaborationRuntimeCapabilitiesResponse{}, collaborationError(http.StatusGone, collaborationAIRemoved)
}

func (s *CollaborationService) RuntimeCapabilities(ctx context.Context, runtimeID pgtype.UUID) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
		runtime, _, err := s.lockPreparationRuntimeAccount(ctx, s.Queries.WithTx(tx), runtimeID, true)
		if err != nil {
			return protocol.CollaborationRuntimeCapabilitiesResponse{}, err
		}
		return preparationCapabilityResponse(runtime)
	})
}

func currentCollaborationPreparationCapabilities(runtime db.AgentRuntime, installationID, bindingID pgtype.UUID, bindingEpoch int64) (*protocol.CollaborationRuntimeCapabilityRegistration, error) {
	saved, err := collaborationRegisteredCapabilities(runtime)
	if err != nil {
		return nil, err
	}
	if saved == nil {
		return nil, collaborationError(http.StatusConflict, "runtime_preparation_unsupported")
	}
	if saved.RuntimeConfigEpoch != strconv.FormatInt(runtime.CollaborationConfigEpoch, 10) || saved.DeploymentID != auth.ManagedDeploymentID() ||
		saved.InstallationID != util.UUIDToString(installationID) || saved.BindingID != util.UUIDToString(bindingID) ||
		saved.BindingEpoch != strconv.FormatInt(bindingEpoch, 10) || saved.Capabilities.Provider.Provider != runtime.Provider {
		return nil, collaborationError(http.StatusConflict, "runtime_capability_changed")
	}
	return saved, nil
}
