package service

import (
	"context"

	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func (t *collaborationQueueTx) detachUnreadInput(ctx context.Context, group db.CollaborationExecutionGroup, command db.CollaborationCommand, state, reason string) error {
	if command.GroupID != group.ID || command.State != "waiting" {
		return invalidCollaborationLedger("detach requires an unread joined input")
	}
	if err := t.q.DetachCollaborationGroupDependency(ctx, db.DetachCollaborationGroupDependencyParams{GroupID: group.ID, CommandID: command.ID, Reason: reason}); err != nil {
		return err
	}
	state, reason = "cancelled", collaborationAIRemoved
	batchID := command.BatchID
	detached, err := t.q.DetachCollaborationUnreadInput(ctx, db.DetachCollaborationUnreadInputParams{GroupID: group.ID, CommandID: command.ID, BatchID: batchID, State: state, Reason: reason})
	if err != nil {
		return err
	}
	if detached.State == "cancelled" {
		return t.recordCommandCancellation(ctx, detached)
	}
	return nil
}

func (t *collaborationQueueTx) detachGroupUnreadInputs(ctx context.Context, group db.CollaborationExecutionGroup, reason string) error {
	commands, err := t.q.ListCollaborationGroupCommands(ctx, group.ID)
	if err != nil {
		return err
	}
	for _, command := range commands {
		if command.State != "waiting" {
			continue
		}
		state := "cancelled"
		if err = t.detachUnreadInput(ctx, group, command, state, reason); err != nil {
			return err
		}
	}
	return nil
}
