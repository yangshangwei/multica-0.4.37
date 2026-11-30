package collaborationrun

import (
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

func preparationTestCapabilities() protocol.CollaborationRuntimeCapabilities {
	return protocol.CollaborationRuntimeCapabilities{
		Version: 1, PreparationVersion: 1, OS: "linux", Arch: "arm64",
		Containment: protocol.CollaborationContainmentLinuxPIDNamespace, AttachmentFormat: protocol.CollaborationAttachmentFormat,
		Provider: protocol.CollaborationPreparationProvider{Provider: "claude", ProtocolFamily: "claude", AdapterID: "static_json_v1", AdapterVersion: 1,
			BundleDigest: strings.Repeat("a", 64), AccountSource: "runtime_configuration", Resume: "fresh"},
		Limits: protocol.CollaborationPreparationLimits{FileCount: 32, PerFileBytes: 100 << 20, TotalInputBytes: 256 << 20,
			WorkspaceBytes: 512 << 20, GitExpandedBytes: 256 << 20, EntryCount: 65536, TimeoutSeconds: 600},
	}
}

func preparationTestClaim(t *testing.T) (protocol.CollaborationRunClaimRequest, protocol.CollaborationRunClaimResponse) {
	t.Helper()
	request, claim := testClaimRequest(), testClaim()
	caps := preparationTestCapabilities()
	request.PreparationVersion, request.BundleDigest = 1, caps.Provider.BundleDigest
	file := protocol.CollaborationPreparationAttachment{ID: claim.Identity.IssueID, Version: "9007199254740993", Name: "../../display only",
		ContentType: "text/plain", SizeBytes: 4, Destination: protocol.CollaborationPreparationAttachmentDestination(claim.Identity.IssueID, "9007199254740993")}
	claim.Inputs[0].AttachmentIDs = []string{file.ID}
	claim.Preparation = &protocol.CollaborationPreparation{Version: 1, Identity: claim.Identity,
		CommandIDs: []string{claim.Inputs[0].CommandID, claim.Inputs[1].CommandID},
		Resource: protocol.CollaborationPreparationResource{AgentID: claim.AgentID, RuntimeID: request.RuntimeID, OwnerUserID: claim.ResourceOwnerID,
			ExecutionWorkspaceID: claim.ExecutionWorkspaceID, TargetEpoch: "1", ConfigVersion: "2", RuntimeConfigEpoch: "5"},
		Provider: caps.Provider, Limits: caps.Limits, Attachments: []protocol.CollaborationPreparationAttachment{file},
	}
	if err := protocol.SealCollaborationPreparation(claim.Preparation); err != nil {
		t.Fatal(err)
	}
	return request, claim
}
