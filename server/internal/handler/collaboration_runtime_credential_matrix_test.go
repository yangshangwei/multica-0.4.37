package handler

import (
	"encoding/json"
	"strconv"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func runtimeCredentialQueueRequest(f *runtimePreparationHTTPFixture) service.CollaborationQueueRequest {
	return service.CollaborationQueueRequest{IssueID: parseUUID(f.issue), RequestID: uuid.NewString(), ExpectedLifecycleEpoch: 1,
		ExpectedParticipantEpoch: 1, ExpectedAccountEpoch: 1, ExecutionViewVersion: 6}
}

// Reuse the established HTTP managed fixture and perform an actual mode change
// after settling its legacy run. The host run is then newly consented, submitted,
// claimed and permitted; no existing run is relabeled and no process is started.
func runtimeCredentialHostFixture(t *testing.T) *runtimePreparationHTTPFixture {
	t.Helper()
	f := newRuntimePreparationHTTPFixture(t)
	zero := 0
	if _, err := f.svc.AcceptRuntimeProof(t.Context(), parseUUID(f.claim.Identity.RunID), f.claim.TerminationToken, protocol.CollaborationRunProof{
		ReceiptID: uuid.NewString(), Identity: f.claim.Identity, LastAuthorizedAttemptSeq: "1", SealedAttemptSeq: "1",
		AttemptNonce: f.permit.AttemptNonce, State: "exited_proven", Containment: protocol.CollaborationContainmentLinuxPIDNamespace, ExitCode: &zero}); err != nil {
		t.Fatal(err)
	}
	dbfx.Exec(t, `UPDATE agent_runtime SET runtime_mode='local' WHERE id=$1`, f.runtime)
	runtime, err := f.handler.Queries.GetAgentRuntime(f.ctx, parseUUID(f.runtime))
	if err != nil {
		t.Fatal(err)
	}
	source, ok := auth.PasswordSessionFromContext(f.daemonCtx)
	if !ok {
		t.Fatal("managed fixture omitted its actual daemon principal")
	}
	caps := protocol.CollaborationRuntimeCapabilities{Version: 2, PreparationVersion: 2, OS: "linux", Arch: "amd64",
		Containment: protocol.CollaborationContainmentHostProcessSupervision, AttachmentFormat: protocol.CollaborationAttachmentFormat,
		Provider: f.claim.Preparation.Provider, Limits: f.claim.Preparation.Limits,
		Host: &protocol.CollaborationHostCapability{ProviderVersion: "test-cli-1", ProviderMode: "local", ConfigurationDigest: strings.Repeat("d", 64), SupervisionScopes: []string{"direct_process", "process_group"}}}
	caps.Provider.AdapterID, caps.Provider.BundleDigest, caps.Provider.Resume, caps.Provider.Fallback = "ordinary_backend_v1", "", "isolated", true
	registration := protocol.CollaborationRuntimeCapabilitiesRequest{ProtocolVersion: 3, DeploymentID: f.claim.Identity.DeploymentID,
		InstallationID: f.claim.Identity.InstallationID, RuntimeID: f.runtime, BindingID: source.BindingID, BindingEpoch: strconv.FormatInt(source.BindingEpoch, 10),
		ExpectedRuntimeConfigEpoch: strconv.FormatInt(runtime.CollaborationConfigEpoch, 10), Capabilities: caps}
	if _, err := f.svc.RegisterRuntimeCapabilities(f.daemonCtx, registration); err != nil {
		t.Fatal(err)
	}
	target := f.target(t, parseUUID(f.claim.Identity.TargetID))
	var roster []collaboration.TargetResource
	if err := json.Unmarshal(target.Roster, &roster); err != nil {
		t.Fatal(err)
	}
	control := func() service.CollaborationTargetControl {
		return service.CollaborationTargetControl{TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
			ExpectedHoldVersion: target.HoldVersion, ExpectedControlVersion: target.ControlVersion, ObservedGroupID: target.ActiveGroupID, ObservedGroupGeneration: target.GroupGeneration}
	}
	if _, err := f.svc.StopQueue(f.ctx, service.CollaborationStopQueueParams{CollaborationQueueRequest: runtimeCredentialQueueRequest(f),
		Scope: collaboration.ControlTarget, Targets: []service.CollaborationTargetControl{control()}}); err != nil {
		t.Fatalf("pause settled legacy target before host Switch: %v", err)
	}
	target = f.target(t, target.ID)
	dbfx.Cleanup(t, `DELETE FROM collaboration_switch_proposal WHERE issue_id=$1`, f.issue)
	dbfx.Cleanup(t, `DELETE FROM collaboration_switch_consent WHERE proposal_id IN (SELECT id FROM collaboration_switch_proposal WHERE issue_id=$1)`, f.issue)
	proposal, err := f.svc.ProposeTargetSwitch(f.ctx, service.CollaborationProposeSwitchParams{CollaborationQueueRequest: runtimeCredentialQueueRequest(f),
		TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion, Roster: roster})
	if err != nil {
		t.Fatalf("propose host configuration: %v", err)
	}
	_, err = f.svc.ConsentTargetSwitchResource(f.ctx, service.CollaborationSwitchConsentParams{CollaborationQueueRequest: runtimeCredentialQueueRequest(f),
		TargetID: target.ID, ProposalID: proposal.ProposalID, AgentID: parseUUID(f.agent),
		Identity: service.CollaborationResourceIdentity{Kind: "managed", InstallationID: parseUUID(registration.InstallationID), BindingID: parseUUID(source.BindingID), BindingEpoch: source.BindingEpoch}})
	if err != nil {
		t.Fatalf("consent host configuration: %v", err)
	}
	if _, err := f.svc.CommitTargetSwitch(f.ctx, service.CollaborationCommitSwitchParams{CollaborationQueueRequest: runtimeCredentialQueueRequest(f), ProposalID: proposal.ProposalID, Control: control()}); err != nil {
		t.Fatalf("commit host configuration: %v", err)
	}
	target = f.target(t, target.ID)
	grants, err := f.handler.Queries.ListCollaborationTargetGrants(f.ctx, target.ID)
	if err != nil {
		t.Fatal(err)
	}
	f.grant.Valid = false
	for _, grant := range grants {
		if !grant.RevokedAt.Valid {
			f.grant = grant.ID
		}
	}
	if !f.grant.Valid {
		t.Fatal("production Switch did not create current owner consent")
	}
	gate, err := f.handler.Queries.GetCollaborationGate(f.ctx)
	if err != nil {
		t.Fatal(err)
	}
	dbfx.Exec(t, `UPDATE collaboration_execution_gate SET host_execution_enabled=true,epoch=epoch+1 WHERE id=1`)
	dbfx.Cleanup(t, `UPDATE collaboration_execution_gate SET host_execution_enabled=$1,epoch=$2 WHERE id=1`, gate.HostExecutionEnabled, gate.Epoch)
	if _, err := f.svc.SubmitCommand(f.ctx, service.CollaborationSubmitCommandParams{CollaborationQueueRequest: runtimeCredentialQueueRequest(f), TargetID: target.ID,
		InputEventID: parseUUID(uuid.NewString()), ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion, Content: "Host credential acceptance fixture"}); err != nil {
		t.Fatal(err)
	}
	session, err := f.handler.Queries.GetCollaborationSession(f.ctx, parseUUID(f.issue))
	if err != nil {
		t.Fatal(err)
	}
	target = f.target(t, target.ID)
	if _, err := f.svc.ResumeQueue(f.ctx, service.CollaborationResumeQueueParams{CollaborationStopQueueParams: service.CollaborationStopQueueParams{
		CollaborationQueueRequest: runtimeCredentialQueueRequest(f), Scope: collaboration.ControlIssue, ExpectedControlVersion: session.ControlVersion,
		ExpectedTargetSetVersion: session.TargetSetVersion, Targets: []service.CollaborationTargetControl{control()}}, ExpectedExecutionEpoch: gate.Epoch + 1}); err != nil {
		t.Fatal(err)
	}
	listed, err := f.svc.ListRuntimeRuns(f.daemonCtx, parseUUID(f.runtime))
	if err != nil || len(listed.RunIDs) != 1 {
		t.Fatalf("new host admission: candidates=%d err=%v", len(listed.RunIDs), err)
	}
	digest, err := protocol.CollaborationRuntimeCapabilityDigest(caps)
	if err != nil {
		t.Fatal(err)
	}
	claim := protocol.CollaborationRunClaimRequest{ProtocolVersion: 3, DeploymentID: registration.DeploymentID, InstallationID: registration.InstallationID,
		RuntimeID: f.runtime, BindingID: source.BindingID, BindingEpoch: registration.BindingEpoch, Containment: caps.Containment, PreparationVersion: 2, CapabilityDigest: digest}
	f.claim, err = f.svc.ClaimRuntimeRun(f.daemonCtx, parseUUID(listed.RunIDs[0]), claim)
	if err != nil {
		t.Fatal(err)
	}
	f.permit, err = f.svc.PermitRuntimeRun(f.daemonCtx, parseUUID(f.claim.Identity.RunID), protocol.CollaborationRunPermitRequest{ProtocolVersion: 3,
		Identity: f.claim.Identity, Containment: caps.Containment, AttemptSeq: "1", AttemptNonce: uuid.NewString(),
		LaunchDescriptor: &protocol.CollaborationLaunchDescriptor{Kind: "provider", CapabilityDigest: digest, ConfigurationDigest: caps.Host.ConfigurationDigest}})
	if err != nil {
		t.Fatal(err)
	}
	return f
}
