package service

import (
	"context"
	"errors"
	"net/http"
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// A group generation survives settlement. A delayed stop can pause the ended
// group, but must never stop a later group that now occupies the same target.
type CollaborationTargetControl struct {
	TargetID                pgtype.UUID `json:"target_id"`
	ExpectedTargetEpoch     int64       `json:"expected_target_epoch,string"`
	ExpectedConfigVersion   int64       `json:"expected_config_version,string"`
	ExpectedHoldVersion     int64       `json:"expected_hold_version,string,omitempty"`
	ExpectedControlVersion  int64       `json:"expected_control_version,string"`
	ObservedGroupID         pgtype.UUID `json:"observed_group_id"`
	ObservedGroupGeneration int64       `json:"observed_group_generation,string"`
}

type CollaborationStopQueueParams struct {
	CollaborationQueueRequest
	Scope                    collaboration.ControlScope
	ExpectedControlVersion   int64
	ExpectedTargetSetVersion int64
	Targets                  []CollaborationTargetControl
}

type CollaborationResumeQueueParams struct {
	CollaborationStopQueueParams
	ExpectedExecutionEpoch int64
}

type CollaborationTargetControlResult struct {
	TargetID        pgtype.UUID `json:"target_id"`
	ChannelID       pgtype.UUID `json:"channel_id"`
	Code            string      `json:"code"`
	QueueState      string      `json:"queue_state"`
	ControlVersion  int64       `json:"control_version,string"`
	GroupGeneration int64       `json:"group_generation,string"`
	GroupID         pgtype.UUID `json:"group_id"`
	GroupSettled    bool        `json:"group_settled"`
	StoppedRuns     int         `json:"stopped_runs"`
	UnsettledRuns   int         `json:"unsettled_runs"`
}

type CollaborationChannelControlResult struct {
	ChannelID       pgtype.UUID `json:"channel_id"`
	Code            string      `json:"code"`
	QueueState      string      `json:"queue_state"`
	ControlVersion  int64       `json:"control_version,string"`
	GroupGeneration int64       `json:"group_generation,string"`
	GroupID         pgtype.UUID `json:"group_id"`
	GroupSettled    bool        `json:"group_settled"`
	StoppedRuns     int         `json:"stopped_runs"`
	UnsettledRuns   int         `json:"unsettled_runs"`
}

type CollaborationTargetHoldResult struct {
	TargetID    pgtype.UUID                     `json:"target_id"`
	ChannelID   pgtype.UUID                     `json:"channel_id"`
	Code        string                          `json:"code"`
	HoldReason  *collaboration.TargetHoldReason `json:"hold_reason"`
	HoldVersion int64                           `json:"hold_version,string"`
}

func (r CollaborationTargetControlResult) channelResult() CollaborationChannelControlResult {
	return CollaborationChannelControlResult{ChannelID: r.ChannelID, Code: r.Code, QueueState: r.QueueState,
		ControlVersion: r.ControlVersion, GroupGeneration: r.GroupGeneration, GroupID: r.GroupID,
		GroupSettled: r.GroupSettled, StoppedRuns: r.StoppedRuns, UnsettledRuns: r.UnsettledRuns}
}

func normalizeCollaborationControl(p *CollaborationStopQueueParams) bool {
	if p.Scope != collaboration.ControlIssue && p.Scope != collaboration.ControlTarget {
		return false
	}
	if p.Scope == collaboration.ControlTarget {
		if len(p.Targets) != 1 || p.ExpectedControlVersion != 0 || p.ExpectedTargetSetVersion != 0 {
			return false
		}
	} else if p.ExpectedControlVersion < 1 || p.ExpectedTargetSetVersion < 1 {
		return false
	}
	p.Targets = append([]CollaborationTargetControl(nil), p.Targets...)
	seen := make(map[pgtype.UUID]bool, len(p.Targets))
	for _, target := range p.Targets {
		if !target.TargetID.Valid || target.ExpectedTargetEpoch < 1 || target.ExpectedConfigVersion < 1 ||
			target.ExpectedControlVersion < 1 || target.ObservedGroupGeneration < 0 || seen[target.TargetID] ||
			(target.ObservedGroupID.Valid && target.ObservedGroupGeneration == 0) {
			return false
		}
		seen[target.TargetID] = true
	}
	sort.Slice(p.Targets, func(i, j int) bool {
		return string(p.Targets[i].TargetID.Bytes[:]) < string(p.Targets[j].TargetID.Bytes[:])
	})
	return true
}

func (t *collaborationQueueTx) checkControl(ctx context.Context, p CollaborationStopQueueParams) (string, error) {
	if p.Scope == collaboration.ControlIssue {
		if p.ExpectedTargetSetVersion != t.session.TargetSetVersion || len(p.Targets) != len(t.targets) {
			return "stale_scope", nil
		}
		if p.ExpectedControlVersion != t.session.ControlVersion {
			return "stale_control_version", nil
		}
	}
	for _, observed := range p.Targets {
		target, ok := t.target(observed.TargetID)
		if !ok {
			return "stale_scope", nil
		}
		if channel, exists := t.channel(target.ChannelID); exists {
			target.ActiveGroupID, target.GroupGeneration = channel.ActiveGroupID, channel.GroupGeneration
			target.ControlVersion = channel.ControlVersion
		}
		if target.GroupGeneration != observed.ObservedGroupGeneration ||
			(target.ActiveGroupID.Valid && target.ActiveGroupID != observed.ObservedGroupID) {
			return "stale_execution", nil
		}
		if !target.ActiveGroupID.Valid && observed.ObservedGroupID.Valid {
			previous, err := t.q.GetCollaborationExecutionGroup(ctx, db.GetCollaborationExecutionGroupParams{SessionID: t.session.ID, ID: observed.ObservedGroupID})
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && ((previous.TargetID != target.ID && (!target.ChannelID.Valid || previous.ChannelID != target.ChannelID)) || !previous.SettledAt.Valid || previous.Generation != observed.ObservedGroupGeneration)) {
				return "stale_execution", nil
			}
			if err != nil {
				return "", err
			}
		}
		if target.TargetEpoch != observed.ExpectedTargetEpoch || target.ConfigVersion != observed.ExpectedConfigVersion {
			return "stale_target", nil
		}
		if target.ControlVersion != observed.ExpectedControlVersion {
			return "stale_control_version", nil
		}
	}
	return "", nil
}

func (t *collaborationQueueTx) controlReceipt(code string, status int, p CollaborationStopQueueParams) CollaborationQueueReceipt {
	if p.Scope == collaboration.ControlTarget {
		if target, ok := t.target(p.Targets[0].TargetID); ok {
			return t.targetReceipt(code, status, target)
		}
	}
	return t.receipt(code, status)
}

// StopQueue persists two distinct control scopes. Sealing a group and stopping
// all its descendants share the source/target/group transaction; neither action
// supplies a proof for a run that may have obtained a launch permit.
func (s *CollaborationService) StopQueue(ctx context.Context, p CollaborationStopQueueParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

// ResumeQueue validates an individual target atomically. Issue Resume first
// checks global authority, then resolves channel proof and target holds as
// independent results. Neither path records an intention to resume later.
func (s *CollaborationService) ResumeQueue(ctx context.Context, p CollaborationResumeQueueParams) (CollaborationQueueReceipt, error) {
	return CollaborationQueueReceipt{}, s.retiredCollaborationWrite(ctx, p.IssueID)
}

func (t *collaborationQueueTx) channel(id pgtype.UUID) (db.CollaborationChannel, bool) {
	if id.Valid {
		for _, channel := range t.channels {
			if channel.ID == id {
				return channel, true
			}
		}
	}
	return db.CollaborationChannel{}, false
}

func (t *collaborationQueueTx) mirrorChannel(ctx context.Context, channel db.CollaborationChannel) error {
	aliases, err := t.q.MirrorCollaborationChannelControl(ctx, channel.ID)
	if err != nil {
		return err
	}
	for i := range t.channels {
		if t.channels[i].ID == channel.ID {
			t.channels[i] = channel
			break
		}
	}
	for _, alias := range aliases {
		t.replaceTarget(alias)
	}
	return nil
}

// stopRun changes only this run. Typed command/group settlement belongs to the
// group owner; the parent's proof cannot release its descendants' FIFO barrier.
func (t *collaborationQueueTx) stopRun(ctx context.Context, run db.CollaborationRun, disposition, reason string) (CollaborationQueueReceipt, error) {
	if run.SessionID != t.session.ID {
		return CollaborationQueueReceipt{}, invalidCollaborationLedger("run session mismatch")
	}
	neverLaunched := collaborationRunNeverLaunched(run)
	if disposition == "cancelled" && !neverLaunched {
		disposition = "stopped"
	}
	var err error
	switch disposition {
	case "stopped":
		run, err = t.q.RequestCollaborationRunStop(ctx, db.RequestCollaborationRunStopParams{RunID: run.ID, DispositionReason: reason})
	case "cancelled":
		run, err = t.q.RequestCollaborationRunCancellation(ctx, db.RequestCollaborationRunCancellationParams{RunID: run.ID, Reason: reason})
	default:
		return CollaborationQueueReceipt{}, errors.New("invalid collaboration disposition")
	}
	if err != nil {
		return CollaborationQueueReceipt{}, err
	}
	if err = t.q.RequestCollaborationTerminationStop(ctx, run.ID); err != nil {
		return CollaborationQueueReceipt{}, err
	}
	if err = t.q.RevokeCollaborationRunBusinessCapabilities(ctx, run.ID); err != nil {
		return CollaborationQueueReceipt{}, err
	}
	r := t.receipt("stop_requested", http.StatusOK)
	r.RunID = run.ID
	if !neverLaunched {
		return r, nil
	}
	run, err = t.q.SettleNeverLaunchedCollaborationRun(ctx, run.ID)
	if err != nil {
		return CollaborationQueueReceipt{}, err
	}
	r.Code, r.RunSettled = "stopped_before_launch", true

	return r, nil
}

func collaborationRunNeverLaunched(run db.CollaborationRun) bool {
	switch run.ProgressState {
	case "prepared", "dispatched", "preparing":
		return run.AuthorizedAttemptSeq == 0 && !run.StartedAt.Valid && run.ProofState == "unknown" && (!run.BusinessOutcome.Valid || run.BusinessOutcome.String == "failure")
	default:
		return false
	}
}
