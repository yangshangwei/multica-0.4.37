package service

import (
	"context"
)

const (
	CollaborationAIPolicyAssisted = "assisted"
	CollaborationAIPolicyManual   = "manual"
)

type CollaborationAIPolicyParams struct {
	CollaborationWorkflowRequest
	AIPolicy string `json:"ai_policy"`
}

// collaborationAIPolicyRefusal is shared by human input and runtime admission.
// The persisted policy is independent of grants, queue intent and launch proof.
func collaborationAIPolicyRefusal(policy string) string {
	if policy == CollaborationAIPolicyManual {
		return "task_manual"
	}
	return ""
}

func collaborationMutationRequiresAssistedPolicy(kind string) bool {
	switch kind {
	case "submit_command", "resume_queue", "register_target", "offer_resource", "adopt_resource_offer", "consent_resource",
		"propose_target_switch", "consent_target_switch", "commit_target_switch":
		return true
	default:
		return false
	}
}

// ChangeAIPolicy borrows the ordinary workflow owner, including its current
// initiator/account/version checks and exact original-key receipt. Only the
// transition to manual requests Stop; assisted never changes execution intent.
func (s *CollaborationService) ChangeAIPolicy(ctx context.Context, p CollaborationAIPolicyParams) (CollaborationWorkflowReceipt, error) {
	return CollaborationWorkflowReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
