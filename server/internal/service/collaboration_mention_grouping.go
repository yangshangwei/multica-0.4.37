package service

import (
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// Grouping describes eligible inputs in this snapshot. It is neither a staging
// batch identity nor an admission receipt; submission rechecks every decision.
type CollaborationCommentGrouping struct {
	Kind                string        `json:"kind"`
	TargetIDs           []pgtype.UUID `json:"target_ids"`
	HasExistingInputs   bool          `json:"has_existing_inputs"`
	FollowsPendingBatch bool          `json:"follows_pending_batch"`
}

type CollaborationCommentTargetPreview struct {
	CollaborationCommentTargetResult
	Grouping *CollaborationCommentGrouping `json:"grouping,omitempty"`
}

type collaborationPreviewBatch struct {
	grouping CollaborationCommentGrouping
	squad    pgtype.UUID
	count    int
	bytes    int
}

func (b *collaborationPreviewBatch) fits(target db.CollaborationTarget, size int) bool {
	nextBytes := size + 2
	if b.count > 0 {
		nextBytes = b.bytes + size + 1
	}
	return collaborationBatchTargetCompatible(b.squad, target) && b.count < maxCollaborationBatchInputs && nextBytes <= maxCollaborationBatchBytes
}

func (b *collaborationPreviewBatch) append(target db.CollaborationTarget, size int, existing bool) {
	if b.count == 0 {
		b.bytes = 2
	} else {
		b.bytes++
	}
	b.count++
	b.bytes += size
	if target.Kind == "squad" {
		b.squad = target.ID
	}
	if existing {
		b.grouping.HasExistingInputs = true
	} else {
		b.grouping.TargetIDs = append(b.grouping.TargetIDs, target.ID)
	}
}

type collaborationPreviewChannel struct {
	channel      db.CollaborationChannel
	pending      *collaborationPreviewBatch
	continuation *collaborationPreviewBatch
	groupTarget  pgtype.UUID
}
