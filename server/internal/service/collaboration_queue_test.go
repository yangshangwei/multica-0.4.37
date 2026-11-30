package service

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type collaborationQueueFixture struct {
	*collaborationFixture
	issue    CollaborationIssueAccess
	targetID pgtype.UUID
}

func newCollaborationQueueFixture(t *testing.T) *collaborationQueueFixture {
	t.Helper()
	f := newCollaborationFixture(t)
	issue, err := f.svc.Create(f.ctx, f.params(t))
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_command WHERE session_id=$1`, issue.SessionID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_grant WHERE issue_id=$1`, issue.Issue.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_operation WHERE scope_kind='issue' AND scope_id=$1`, issue.Issue.ID)
	target, _ := seedCollaborationTarget(t, f.fx, issue.Issue.ID, issue.SessionID, util.MustParseUUID(f.creator), 1)
	return &collaborationQueueFixture{collaborationFixture: f, issue: issue, targetID: target.ID}
}

func (f *collaborationQueueFixture) request() CollaborationQueueRequest {
	return CollaborationQueueRequest{IssueID: f.issue.Issue.ID, RequestID: uuid.NewString(), ExpectedLifecycleEpoch: 1, ExpectedParticipantEpoch: 1, ExpectedAccountEpoch: 1}
}

func (f *collaborationQueueFixture) submit(t *testing.T, actor, content string) CollaborationQueueReceipt {
	t.Helper()
	// Historical input fixture only. The public submission endpoint is retired.
	q := f.svc.Queries
	target := queueTarget(t, f, f.targetID)
	channel, err := q.EnsureCollaborationChannel(f.ctx, db.EnsureCollaborationChannelParams{SessionID: f.issue.SessionID, RootAgentID: target.ResourceID})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = q.BindCollaborationTargetChannel(f.ctx, db.BindCollaborationTargetChannelParams{TargetID: target.ID, SessionID: f.issue.SessionID, ChannelID: channel.ID}); err != nil {
		t.Fatal(err)
	}
	var seq int64
	if err = f.pool.QueryRow(f.ctx, `UPDATE collaboration_channel SET next_command_seq=next_command_seq+1 WHERE id=$1 RETURNING next_command_seq-1`, channel.ID).Scan(&seq); err != nil {
		t.Fatal(err)
	}
	var batchID pgtype.UUID
	err = f.pool.QueryRow(f.ctx, `SELECT id FROM collaboration_batch WHERE channel_id=$1 AND state='waiting' ORDER BY seq LIMIT 1`, channel.ID).Scan(&batchID)
	if errors.Is(err, pgx.ErrNoRows) {
		batch, e := q.CreateCollaborationBatch(f.ctx, db.CreateCollaborationBatchParams{SessionID: f.issue.SessionID, ChannelID: channel.ID, EffectiveTargetID: target.ID, Seq: seq})
		if e != nil {
			t.Fatal(e)
		}
		batchID = batch.ID
	} else if err != nil {
		t.Fatal(err)
	}
	return seedHistoricalCommand(t, f, target.ID, channel.ID, batchID, seq, actor, content, util.MustParseUUID(uuid.NewString()), nil)
}

func seedHistoricalCommand(t *testing.T, f *collaborationQueueFixture, targetID, channelID, batchID pgtype.UUID, seq int64, actor, content string, eventID pgtype.UUID, attachmentIDs []pgtype.UUID) CollaborationQueueReceipt {
	t.Helper()
	q := f.svc.Queries
	raw, _ := json.Marshal(attachmentIDs)
	if attachmentIDs == nil {
		raw = []byte(`[]`)
	}
	command, err := q.CreateCollaborationCommand(f.ctx, db.CreateCollaborationCommandParams{SessionID: f.issue.SessionID, TargetID: targetID, InputEventID: eventID, Seq: seq, AuthorUserID: util.MustParseUUID(actor), ParticipantEpoch: 1, AuthorAuthEpoch: 1, LifecycleEpoch: 1, Content: content, ChannelID: channelID, BatchID: batchID, Attachments: raw})
	if err != nil {
		t.Fatal(err)
	}
	return CollaborationQueueReceipt{CommandID: command.ID, TargetID: targetID, ChannelID: channelID, BatchID: batchID}

}

// Runs are fixtures only: this slice has no admission, promotion or launch API.
func (f *collaborationQueueFixture) run(t *testing.T, command CollaborationQueueReceipt, attempts int64) db.CollaborationRun {
	t.Helper()
	return seedCollaborationGroupRun(t, f.fx, f.issue.SessionID, command, attempts)
}

func (f *collaborationQueueFixture) stopParams(run db.CollaborationRun, version int64) CollaborationStopQueueParams {
	var holdVersion int64
	if err := f.pool.QueryRow(f.ctx, `SELECT hold_version FROM collaboration_target WHERE id=$1`, run.TargetID).Scan(&holdVersion); err != nil {
		panic(err)
	}
	return CollaborationStopQueueParams{CollaborationQueueRequest: f.request(), Scope: collaboration.ControlTarget,
		Targets: []CollaborationTargetControl{{TargetID: run.TargetID, ExpectedTargetEpoch: run.TargetEpoch.Int64,
			ExpectedConfigVersion: run.ConfigVersion.Int64, ExpectedHoldVersion: holdVersion, ExpectedControlVersion: version,
			ObservedGroupID: run.GroupID, ObservedGroupGeneration: f.groupGeneration(run.TargetID)}}}
}

func (f *collaborationQueueFixture) groupGeneration(target pgtype.UUID) int64 {
	var generation int64
	if err := f.pool.QueryRow(f.ctx, `SELECT group_generation FROM collaboration_target WHERE id=$1`, target).Scan(&generation); err != nil {
		panic(err)
	}
	return generation
}

func (f *collaborationQueueFixture) issueControl(t *testing.T) CollaborationStopQueueParams {
	t.Helper()
	session, err := f.svc.Queries.GetCollaborationSession(f.ctx, f.issue.Issue.ID)
	if err != nil {
		t.Fatal(err)
	}
	targets, err := f.svc.Queries.ListCollaborationTargets(f.ctx, f.issue.SessionID)
	if err != nil {
		t.Fatal(err)
	}
	p := CollaborationStopQueueParams{CollaborationQueueRequest: f.request(), Scope: collaboration.ControlIssue,
		ExpectedControlVersion: session.ControlVersion, ExpectedTargetSetVersion: session.TargetSetVersion}
	for _, target := range targets {
		p.Targets = append(p.Targets, targetControl(target))
	}
	return p
}

func targetControl(target db.CollaborationTarget) CollaborationTargetControl {
	return CollaborationTargetControl{TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion,
		ExpectedHoldVersion: target.HoldVersion, ExpectedControlVersion: target.ControlVersion, ObservedGroupID: target.ActiveGroupID, ObservedGroupGeneration: target.GroupGeneration}
}

type queueFaultStarter struct {
	TxStarter
	begins                                  atomic.Int32
	eventFailure, lostCommit, commitFailure bool
}
type queueFaultTx struct {
	pgx.Tx
	starter *queueFaultStarter
}
type queueFailureRow struct{ err error }

func (r queueFailureRow) Scan(...any) error { return r.err }
func (s *queueFaultStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	s.begins.Add(1)
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return &queueFaultTx{Tx: tx, starter: s}, nil
}
func (tx *queueFaultTx) QueryRow(ctx context.Context, sql string, args ...any) pgx.Row {
	if tx.starter.eventFailure && strings.Contains(sql, "INSERT INTO collaboration_event") {
		return queueFailureRow{errors.New("injected event failure")}
	}
	return tx.Tx.QueryRow(ctx, sql, args...)
}
func (tx *queueFaultTx) Commit(ctx context.Context) error {
	if tx.starter.commitFailure {
		return errors.New("injected commit failure")
	}
	err := tx.Tx.Commit(ctx)
	if err == nil && tx.starter.lostCommit {
		return &pgconn.PgError{Code: "40001", Message: "injected unknown commit reply"}
	}
	return err
}
