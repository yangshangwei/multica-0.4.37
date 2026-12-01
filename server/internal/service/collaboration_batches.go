package service

import (
	"context"
	"encoding/json"
	"strconv"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const maxCollaborationBatchInputs = 1024
const maxCollaborationBatchBytes = (2 << 20) - (32 << 10)

// One projection owns both the admission byte budget and the eventual claim.
func collaborationRunInputs(commands []db.CollaborationCommand) ([]protocol.CollaborationRunInput, error) {
	inputs := make([]protocol.CollaborationRunInput, 0, len(commands))
	for _, command := range commands {
		if command.State != "waiting" && command.State != "in_flight" {
			continue
		}
		attachments := []string{}
		if len(command.Attachments) > 0 {
			if err := json.Unmarshal(command.Attachments, &attachments); err != nil {
				return nil, invalidCollaborationLedger("invalid immutable attachments")
			}
		}
		inputs = append(inputs, protocol.CollaborationRunInput{CommandID: util.UUIDToString(command.ID), AuthorUserID: util.UUIDToString(command.AuthorUserID),
			ParticipantEpoch: strconv.FormatInt(command.ParticipantEpoch, 10), AccountEpoch: strconv.FormatInt(command.AuthorAuthEpoch, 10), LifecycleEpoch: strconv.FormatInt(command.LifecycleEpoch, 10),
			Body: command.Content, AttachmentIDs: attachments})
	}
	return inputs, nil
}

func collaborationBatchTargetCompatible(squad pgtype.UUID, target db.CollaborationTarget) bool {
	return target.Kind != string(collaboration.TargetSquad) || !squad.Valid || squad == target.ID
}

// Input grouping and promotion measure the same immutable runtime wire shape.
func collaborationRunInputSize(input db.CollaborationCommand) (int, error) {
	wire, err := collaborationRunInputs([]db.CollaborationCommand{input})
	if err != nil {
		return 0, err
	}
	encoded, err := json.Marshal(wire)
	return len(encoded) - 2, err
}

// AppendCollaborationInputInTx is the comment writer's only queue primitive.
// It never commits or writes an event/notification. Domain refusals return a
// receipt so another valid target or human mention can still be committed.
// The caller holds sorted users and source issue/session/targets/channels before
// participants/grants. All authorization reads use the same transaction.
func (s *CollaborationService) AppendCollaborationInputInTx(ctx context.Context, tx pgx.Tx, p CollaborationSubmitCommandParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

type collaborationInputSelection struct {
	inputs  []db.CollaborationCommand
	target  db.CollaborationTarget
	refusal string
}

// The caller holds the source, channel, target and input locks. A held or
// invalid input never ends the scan; only a second eligible squad establishes
// a context boundary. Runtime support is checked after selecting the role so
// an unsupported squad is never silently executed as its direct-agent alias.
func (t *collaborationQueueTx) selectWaitingInputs(ctx context.Context, channel db.CollaborationChannel) (collaborationInputSelection, error) {
	var selection collaborationInputSelection
	waiting, err := t.q.ListCollaborationChannelWaitingInputs(ctx, channel.ID)
	if err != nil {
		return selection, err
	}
	checked := make(map[pgtype.UUID]bool)
	var squad pgtype.UUID
	encodedBytes := 2
	for _, input := range waiting {
		if input.GroupID.Valid {
			continue
		}
		target, ok := t.target(input.TargetID)
		if !ok || input.SessionID != t.session.ID || target.ChannelID != channel.ID {
			return selection, invalidCollaborationLedger("waiting input channel mismatch")
		}
		if code, err := collaborationCurrentBatchAuthors(ctx, t.q, t.access.Issue.ID, t.access.LifecycleEpoch, []db.CollaborationCommand{input}, "waiting"); err != nil {
			return selection, err
		} else if code != "" {
			cancelled, err := t.q.CancelWaitingCollaborationCommand(ctx, db.CancelWaitingCollaborationCommandParams{SessionID: t.session.ID, CommandID: input.ID, Reason: "stale_authority"})
			if err != nil {
				return selection, err
			}
			if err = t.recordCommandCancellation(ctx, cancelled); err != nil {
				return selection, err
			}
			selection.refusal = code
			continue
		}
		if target.HoldReason.Valid {
			selection.refusal = "target_held"
			continue
		}
		if !checked[target.ID] {
			code, err := t.authorizeTargetInput(ctx, target)
			if err != nil {
				return selection, err
			}
			if code != "" {
				if _, err = t.holdInvalidPromotion(ctx, target, code); err != nil {
					return selection, err
				}
				selection.refusal = code
				continue
			}
			checked[target.ID] = true
		}
		if !collaborationBatchTargetCompatible(squad, target) {
			break
		}
		size, err := collaborationRunInputSize(input)
		if err != nil {
			return selection, err
		}
		nextBytes := encodedBytes + size
		if len(selection.inputs) > 0 {
			nextBytes++
		}
		if len(selection.inputs) == maxCollaborationBatchInputs || nextBytes > maxCollaborationBatchBytes {
			selection.refusal = "batch_capacity_exceeded"
			break
		}
		selection.inputs = append(selection.inputs, input)
		encodedBytes = nextBytes
		if !selection.target.ID.Valid || target.Kind == string(collaboration.TargetSquad) {
			selection.target = target
		}
		if target.Kind == string(collaboration.TargetSquad) {
			squad = target.ID
		}
	}
	if err = t.q.CloseEmptyCollaborationBatches(ctx, t.session.ID); err != nil {
		return selection, err
	}
	if !selection.target.ID.Valid && selection.refusal == "" {
		selection.refusal = "batch_empty"
	}
	return selection, nil
}
