package service

import (
	"strconv"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func preparationRegistrationRequest(f *managedCollaborationFixture) protocol.CollaborationRuntimeCapabilitiesRequest {
	claim := preparationClaimRequest(f)
	return protocol.CollaborationRuntimeCapabilitiesRequest{ProtocolVersion: claim.ProtocolVersion, DeploymentID: claim.DeploymentID,
		InstallationID: claim.InstallationID, RuntimeID: claim.RuntimeID, BindingID: claim.BindingID, BindingEpoch: claim.BindingEpoch,
		ExpectedRuntimeConfigEpoch: strconv.FormatInt(f.runtime.CollaborationConfigEpoch, 10),
		Capabilities: protocol.CollaborationRuntimeCapabilities{Version: 1, PreparationVersion: 1, OS: "linux", Arch: "amd64",
			Containment: protocol.CollaborationContainmentLinuxPIDNamespace, AttachmentFormat: protocol.CollaborationAttachmentFormat,
			Provider: protocol.CollaborationPreparationProvider{Provider: f.runtime.Provider, ProtocolFamily: f.runtime.Provider,
				AdapterID: "static_json_v1", AdapterVersion: 1, BundleDigest: strings.Repeat("a", 64), AccountSource: "runtime_configuration", Resume: "fresh"},
			Limits: protocol.CollaborationPreparationLimits{FileCount: 32, PerFileBytes: 100 << 20, TotalInputBytes: 256 << 20,
				WorkspaceBytes: 512 << 20, GitExpandedBytes: 256 << 20, EntryCount: 4096, TimeoutSeconds: 60}}}
}

func registerPreparationFixture(t *testing.T, f *managedCollaborationFixture) protocol.CollaborationRuntimeCapabilitiesRequest {
	t.Helper()
	p := preparationRegistrationRequest(f)
	if _, err := f.svc.RegisterRuntimeCapabilities(f.daemonCtx, p); err != nil {
		t.Fatal(err)
	}
	var err error
	f.runtime, err = f.svc.Queries.GetAgentRuntime(f.ctx, f.runtime.ID)
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func refreshPreparationConsent(t *testing.T, f *managedCollaborationFixture) {
	t.Helper()
	target := queueTarget(t, f.collaborationQueueFixture, f.targetID)
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](target.Roster)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.ReconfigureTarget(f.ctx, CollaborationReconfigureTargetParams{CollaborationQueueRequest: f.request(), Control: targetControl(target), Roster: roster}); err != nil {
		t.Fatal(err)
	}
	f.grant = consentManagedControlTarget(t, f, queueTarget(t, f.collaborationQueueFixture, f.targetID), f.grant.AgentID)
}

func preparedRuntimeFixture(t *testing.T) *managedCollaborationFixture {
	t.Helper()
	f := newManagedCollaborationFixture(t)
	registerPreparationFixture(t, f)
	refreshPreparationConsent(t, f)
	return f
}
