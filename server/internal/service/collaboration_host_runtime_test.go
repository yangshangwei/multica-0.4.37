package service

import (
	"encoding/json"
	"strconv"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func hostQueueRequest(f *managedCollaborationFixture) CollaborationQueueRequest {
	p := f.request()
	p.ExecutionViewVersion = 6
	return p
}

func newHostCollaborationFixture(t *testing.T) (*managedCollaborationFixture, protocol.CollaborationRuntimeCapabilities) {
	t.Helper()
	f := newManagedCollaborationFixture(t, "local")
	f.containment = protocol.CollaborationContainmentHostProcessSupervision
	return f, hostCapabilityRegistration(f).Capabilities
}

func hostCapabilityRegistration(f *managedCollaborationFixture) protocol.CollaborationRuntimeCapabilitiesRequest {
	p := preparationRegistrationRequest(f)
	p.ProtocolVersion = protocol.CollaborationHostRuntimeProtocolVersion
	p.Capabilities.Version, p.Capabilities.PreparationVersion = 2, 2
	p.Capabilities.Containment = protocol.CollaborationContainmentHostProcessSupervision
	p.Capabilities.Provider.AdapterID, p.Capabilities.Provider.BundleDigest = "ordinary_backend_v1", ""
	p.Capabilities.Provider.Resume, p.Capabilities.Provider.Fallback = "isolated", true
	p.Capabilities.Host = &protocol.CollaborationHostCapability{ProviderVersion: "test-cli-1", ProviderMode: "local",
		ConfigurationDigest: strings.Repeat("d", 64), SupervisionScopes: []string{"direct_process", "process_group"}}
	return p
}

func renewHostConsent(t *testing.T, f *managedCollaborationFixture) {
	t.Helper()
	old := queueTarget(t, f.collaborationQueueFixture, f.targetID)
	roster, err := decodeCollaborationRoster[collaboration.TargetResource](old.Roster)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.ReconfigureTarget(f.ctx, CollaborationReconfigureTargetParams{CollaborationQueueRequest: hostQueueRequest(f), Control: targetControl(old), Roster: roster}); err != nil {
		t.Fatal(err)
	}
	target := queueTarget(t, f.collaborationQueueFixture, f.targetID)
	consented, err := f.svc.ConsentTargetResource(f.ctx, CollaborationConsentParams{CollaborationQueueRequest: hostQueueRequest(f),
		TargetID: f.targetID, AgentID: f.grant.AgentID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		Identity: CollaborationResourceIdentity{Kind: "managed", InstallationID: f.installation.ID, BindingID: f.binding.ID, BindingEpoch: f.binding.BindingEpoch}})
	if err != nil {
		t.Fatal(err)
	}
	f.grant, err = f.svc.Queries.GetCollaborationGrant(f.ctx, consented.GrantID)
	if err != nil {
		t.Fatal(err)
	}
}

func submitHostCommand(t *testing.T, f *managedCollaborationFixture, author, content string) CollaborationQueueReceipt {
	t.Helper()
	return f.submitManaged(t, author, content)
}

func claimHostRun(t *testing.T, f *managedCollaborationFixture, caps protocol.CollaborationRuntimeCapabilities) (pgtype.UUID, protocol.CollaborationRunClaimResponse) {
	t.Helper()
	runID, _, claim := f.claimManaged(t)
	manifest := protocol.CollaborationPreparation{Version: 2, Identity: claim.Identity, CapabilityDigest: strings.Repeat("a", 64), Resource: protocol.CollaborationPreparationResource{AgentID: claim.AgentID, RuntimeID: util.UUIDToString(f.runtime.ID), OwnerUserID: f.creator, AgentOwnerUserID: f.creator, ExecutionWorkspaceID: f.workspace, TargetEpoch: "1", ConfigVersion: "1", RuntimeConfigEpoch: "1"}, Provider: caps.Provider, Host: caps.Host, Limits: caps.Limits, Attachments: []protocol.CollaborationPreparationAttachment{}}
	for _, input := range claim.Inputs {
		manifest.CommandIDs = append(manifest.CommandIDs, input.CommandID)
	}
	if err := protocol.SealCollaborationPreparation(&manifest); err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(manifest)
	prompt, _ := json.Marshal(f.historicalInputs)
	f.fx.Exec(t, `UPDATE collaboration_run SET containment='host_process_supervision_v1',preparation_snapshot=$2,prompt_snapshot=$3 WHERE id=$1`, runID, raw, prompt)
	claim.ProtocolVersion = 3
	claim.Containment = protocol.CollaborationContainmentHostProcessSupervision
	claim.Preparation = &manifest
	claim.HostContext = &protocol.CollaborationHostContext{AgentOwnerUserID: f.creator, RuntimeID: util.UUIDToString(f.runtime.ID), Role: "agent", StepKey: "root"}
	return runID, claim
}

func hostClaimRequest(t *testing.T, f *managedCollaborationFixture, caps protocol.CollaborationRuntimeCapabilities) protocol.CollaborationRunClaimRequest {
	t.Helper()
	digest, err := protocol.CollaborationRuntimeCapabilityDigest(caps)
	if err != nil {
		t.Fatal(err)
	}
	request := preparationClaimRequest(f)
	request.ProtocolVersion, request.Containment = protocol.CollaborationHostRuntimeProtocolVersion, protocol.CollaborationContainmentHostProcessSupervision
	request.PreparationVersion, request.BundleDigest, request.CapabilityDigest = 2, "", digest
	return request
}

func hostPermitRequest(claim protocol.CollaborationRunClaimResponse, seq int, kind string) protocol.CollaborationRunPermitRequest {
	return protocol.CollaborationRunPermitRequest{ProtocolVersion: 3, Identity: claim.Identity, Containment: protocol.CollaborationContainmentHostProcessSupervision,
		AttemptSeq: strconv.Itoa(seq), AttemptNonce: uuid.NewString(), LaunchDescriptor: &protocol.CollaborationLaunchDescriptor{Kind: kind,
			CapabilityDigest: claim.Preparation.CapabilityDigest, ConfigurationDigest: claim.Preparation.Host.ConfigurationDigest}}
}

func hostLaunchEnded(p protocol.CollaborationRunPermitRequest, started bool) protocol.CollaborationLaunchTermination {
	observation := protocol.CollaborationLaunchTermination{ProtocolVersion: 3, Identity: p.Identity, Containment: p.Containment, AttemptSeq: p.AttemptSeq,
		AttemptNonce: p.AttemptNonce, LaunchID: p.AttemptNonce, EventID: uuid.NewString(), Kind: "not_started",
		Cleanup: protocol.CollaborationCleanupObservation{State: "unverified", Scope: "direct_process"}}
	if started {
		exit := 0
		observation.Kind, observation.ExitCode = "managed_launch_ended", &exit
	}
	return observation
}

func hostFinalProof(t *testing.T, claim protocol.CollaborationRunClaimResponse, launches ...protocol.CollaborationLaunchTermination) protocol.CollaborationRunProof {
	t.Helper()
	proof := protocol.CollaborationRunProof{ProtocolVersion: 3, Identity: claim.Identity, ReceiptID: uuid.NewString(),
		Containment: protocol.CollaborationContainmentHostProcessSupervision, LastAuthorizedAttemptSeq: strconv.Itoa(len(launches)),
		SealedAttemptSeq: strconv.Itoa(len(launches)), State: "host_exit_observed", Launches: launches}
	if len(launches) == 0 {
		proof.State = "never_launched_proven"
	} else {
		proof.AttemptNonce = launches[len(launches)-1].AttemptNonce
	}
	var err error
	proof.Cleanup, err = protocol.SummarizeCollaborationCleanup(launches)
	if err != nil {
		t.Fatal(err)
	}
	return proof
}
