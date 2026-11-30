package service

import (
	"context"
	"encoding/json"
	"strings"

	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type collaborationWakeCause struct {
	SourceKind  string `json:"source_kind"`
	SourceID    string `json:"source_id"`
	SourceRunID string `json:"source_run_id"`
	PendingID   string `json:"pending_id,omitempty"`
}

func projectHandoffCauses(ctx context.Context, q *db.Queries, a CollaborationIssueAccess, run db.CollaborationRun, c collaborationHandoffCursor, out *protocol.CollaborationHandoffEnvelope) error {
	total, err := q.CountCollaborationHandoffCauses(ctx, db.CountCollaborationHandoffCausesParams{IssueID: a.Issue.ID, RunID: run.ID})
	if err != nil {
		return err
	}
	out.WakeupCauses.Total = int(total)
	after := int64(0)
	if c.Kind == "causes" {
		after = int64(c.Offset)
	}
	rows, err := q.ListCollaborationHandoffCauses(ctx, db.ListCollaborationHandoffCausesParams{IssueID: a.Issue.ID, RunID: run.ID, Seq: after, Limit: 33})
	if err != nil {
		return err
	}
	if len(rows) > 32 {
		rows = rows[:32]
		out.WakeupCauses.Truncated = true
		out.WakeupCauses.NextCursor = handoffCursor(collaborationHandoffCursor{Kind: "causes", RunID: out.RunID, Offset: int(rows[len(rows)-1].Seq)})
	}
	for _, row := range rows {
		var cause collaborationWakeCause
		if json.Unmarshal(row.Payload, &cause) != nil {
			return invalidCollaborationLedger("invalid assigned wakeup source")
		}
		out.WakeupCauses.Items = append(out.WakeupCauses.Items, protocol.CollaborationHandoffCause{ID: handoffID(row.ID), SourceKind: cause.SourceKind, SourceID: cause.SourceID, SourceRunID: cause.SourceRunID, Sequence: handoffDecimal(row.Seq)})
	}
	out.WakeupCauses.Returned = len(rows)
	if collaborationWakeCausesRecorded(run) {
		out.WakeupCauses.Completeness = "recorded"
	}
	return nil
}

// collaborationRecordedContinuationPrefix marks continuations queued after
// every wake cause began to be assigned under the group lock. step_key is
// immutable, so the marker cannot be added to an older continuation.
const collaborationRecordedContinuationPrefix = "continuation:recorded:"

// Only continuations carry causes. One queued before cause recording existed
// may hold just the causes assigned after an upgrade, so its inventory stays
// unknown rather than claiming a history it never captured.
func collaborationWakeCausesRecorded(run db.CollaborationRun) bool {
	return run.StepKind.String != "continuation" || strings.HasPrefix(run.StepKey.String, collaborationRecordedContinuationPrefix)
}
