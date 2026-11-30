package service

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type CollaborationProposeSwitchParams struct {
	CollaborationQueueRequest
	TargetID              pgtype.UUID
	ExpectedTargetEpoch   int64
	ExpectedConfigVersion int64
	Roster                []collaboration.TargetResource
}

type CollaborationSwitchConsentParams struct {
	CollaborationQueueRequest
	TargetID   pgtype.UUID
	ProposalID pgtype.UUID
	AgentID    pgtype.UUID
	Identity   CollaborationResourceIdentity
}

type CollaborationRevokeSwitchConsentParams struct {
	CollaborationQueueRequest
	TargetID   pgtype.UUID
	ProposalID pgtype.UUID
	AgentID    pgtype.UUID
}

type CollaborationCommitSwitchParams struct {
	CollaborationQueueRequest
	ProposalID pgtype.UUID
	Control    CollaborationTargetControl
}

// ProposeTargetSwitch freezes an independently consentable configuration. It
// deliberately does not change live grants, target hold or either channel.
func (s *CollaborationService) ProposeTargetSwitch(ctx context.Context, p CollaborationProposeSwitchParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func switchProposalCurrent(proposal db.CollaborationSwitchProposal, target db.CollaborationTarget, lifecycle int64) string {
	if proposal.CommittedAt.Valid {
		return "switch_already_committed"
	}
	if proposal.TargetID != target.ID || proposal.SessionID != target.SessionID || proposal.LifecycleEpoch != lifecycle ||
		proposal.BaseTargetEpoch != target.TargetEpoch || proposal.BaseConfigVersion != target.ConfigVersion {
		return "stale_switch_proposal"
	}
	return ""
}

func switchConsentIdentity(consent db.CollaborationSwitchConsent) CollaborationResourceIdentity {
	return CollaborationResourceIdentity{Kind: consent.IdentityKind, InstallationID: consent.InstallationID, BindingID: consent.BindingID, BindingEpoch: consent.BindingEpoch}
}

// ConsentTargetSwitchResource is performed by the actual owner. No grant for
// the current live configuration can satisfy an immutable proposal's consent.
func (s *CollaborationService) ConsentTargetSwitchResource(ctx context.Context, p CollaborationSwitchConsentParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func (s *CollaborationService) RevokeTargetSwitchConsent(ctx context.Context, p CollaborationRevokeSwitchConsentParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

// authorizeSwitchConsents borrows already-held source/user/resource/identity
// fences on writes, or the caller's repeatable-read snapshot on reads.
func authorizeSwitchConsents(ctx context.Context, q *db.Queries, proposal db.CollaborationSwitchProposal, roster []collaboration.TargetResource, consents []db.CollaborationSwitchConsent) (string, error) {
	for _, resource := range roster {
		agent, _, owner, workspace, err := collaborationResourceUUIDs(resource)
		if err != nil {
			return "", err
		}
		var selected *db.CollaborationSwitchConsent
		for i := range consents {
			if consents[i].AgentID == agent {
				selected = &consents[i]
				break
			}
		}
		if selected == nil {
			return "switch_consent_required", nil
		}
		if selected.RevokedAt.Valid || selected.ProposalID != proposal.ID || selected.OwnerUserID != owner {
			return "stale_switch_consent", nil
		}
		participant, err := q.GetCollaborationParticipant(ctx, db.GetCollaborationParticipantParams{IssueID: proposal.IssueID, UserID: owner})
		if errors.Is(err, pgx.ErrNoRows) || err == nil && (participant.RevokedAt.Valid || participant.Epoch != selected.OwnerParticipantEpoch) {
			return "stale_switch_consent", nil
		}
		if err != nil {
			return "", err
		}
		account, err := q.GetCollaborationAccountFence(ctx, owner)
		if errors.Is(err, pgx.ErrNoRows) || err == nil && account.Epoch != selected.OwnerAuthEpoch {
			return "stale_switch_consent", nil
		}
		if err != nil {
			return "", err
		}
		eligible, err := collaborationRecipientEligible(ctx, q, owner, workspace)
		if err != nil {
			return "", err
		}
		if !eligible {
			return "stale_switch_consent", nil
		}
		current, err := collaborationIdentityCurrent(ctx, q, resource, switchConsentIdentity(*selected))
		if err != nil {
			return "", err
		}
		if !current {
			return "stale_switch_consent", nil
		}
	}
	return "", nil
}

func (s *CollaborationService) CommitTargetSwitch(ctx context.Context, p CollaborationCommitSwitchParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}
