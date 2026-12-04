package service

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

const CollaborationBusinessTokenPrefix = "mcb_"
const CollaborationTerminationTokenPrefix = "mct_"

const (
	collaborationScanReserved               = "reserved"
	collaborationScanReservedContinuation   = "reserved_continuation"
	collaborationScanUnreserved             = "unreserved"
	collaborationScanUnreservedContinuation = "unreserved_continuation"
)

func (s *CollaborationService) collaborationRuntimeLookup(q *db.Queries) RuntimeLookup {
	if s.Issues != nil {
		return s.Issues.runtimeLookup(q)
	}
	return RuntimeLookup{Queries: q, Source: "task"}
}

func (s *CollaborationService) authorizeCollaborationDaemon(ctx context.Context, q *db.Queries, runtimeID pgtype.UUID) (db.AgentRuntime, db.InstallationDaemonBinding, error) {
	var runtime db.AgentRuntime
	var binding db.InstallationDaemonBinding
	source, ok := auth.PasswordSessionFromContext(ctx)
	if !auth.PasswordMode() || !ok || source.Kind != "daemon_token" || source.BindingID == "" || source.BindingEpoch < 1 || !runtimeID.Valid {
		return runtime, binding, collaborationError(http.StatusForbidden, "managed_runtime_required")
	}
	var err error
	runtime, err = s.collaborationRuntimeLookup(q).Get(ctx, runtimeID)
	if errors.Is(err, pgx.ErrNoRows) {
		return runtime, binding, collaborationError(http.StatusNotFound, "runtime_not_found")
	}
	if err != nil {
		return runtime, binding, err
	}
	binding, err = ValidateManagedRuntime(ctx, s.collaborationRuntimeLookup(q), runtime)
	if err != nil || !binding.ID.Valid {
		if err == nil || errors.Is(err, ErrManagedRuntimeSource) || errors.Is(err, auth.ErrPasswordSession) {
			err = collaborationError(http.StatusForbidden, "managed_runtime_required")
		}
		return runtime, binding, err
	}
	return runtime, binding, nil
}

// All current-authority writers lock users before the existing managed
// namespace fence, then the source aggregate. Proof writers deliberately skip
// users, grant and runtime authorization so resource cleanup cannot strand them.
func (s *CollaborationService) lockCollaborationRuntimeSource(ctx context.Context, tx pgx.Tx, sessionHint db.CollaborationSession, owner, runtimeID pgtype.UUID, current, daemon bool) (*collaborationQueueTx, error) {
	q := s.Queries.WithTx(tx)
	t := &collaborationQueueTx{q: q}
	issueHint, err := q.GetIssue(ctx, sessionHint.IssueID)
	if err != nil {
		return nil, err
	}
	idsParam := db.GetCollaborationWorkflowUserIDsParams{IssueID: sessionHint.IssueID, ActorID: owner}
	var ids []pgtype.UUID
	if current {
		ids, err = q.GetCollaborationWorkflowUserIDs(ctx, idsParam)
		if err != nil {
			return nil, err
		}
		if _, err = q.LockCollaborationUsers(ctx, ids); err != nil {
			return nil, err
		}
		if daemon {
			runtime, _, err := s.authorizeCollaborationDaemon(ctx, q, runtimeID)
			if err != nil {
				return nil, err
			}
			if runtime.OwnerID != owner {
				return nil, collaborationError(http.StatusForbidden, "runtime_owner_changed")
			}
			if _, err = LockManagedRuntime(ctx, s.collaborationRuntimeLookup(q), runtime); err != nil {
				return nil, err
			}
		}
		t.gate, err = q.LockCollaborationGateShared(ctx)
		if err != nil {
			return nil, err
		}
		if err = q.LockIssueStatusCatalogShared(ctx, issueHint.WorkspaceID); err != nil {
			return nil, err
		}
	}
	if _, err = q.LockWorkspaceForChatSessionCreate(ctx, issueHint.WorkspaceID); err != nil {
		return nil, err
	}
	issue, err := q.LockCollaborationIssue(ctx, sessionHint.IssueID)
	if err != nil {
		return nil, err
	}
	if issue.WorkspaceID != issueHint.WorkspaceID {
		return nil, collaborationError(http.StatusConflict, "stale_source")
	}
	state, err := q.LockIssueCollaboration(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	t.session, err = q.LockCollaborationSession(ctx, issue.ID)
	if err != nil {
		return nil, err
	}
	if t.session.ID != sessionHint.ID {
		return nil, invalidCollaborationLedger("runtime session changed")
	}
	t.access = CollaborationIssueAccess{Issue: issue, InitiatorUserID: state.InitiatorUserID, SessionID: t.session.ID, LifecycleEpoch: state.LifecycleEpoch, Revision: state.Revision, QueueState: t.session.QueueState, ControlVersion: t.session.ControlVersion, EventSequence: t.session.EventSeq, InformationRequestID: state.ActiveInformationRequestID, AIPolicy: state.AiPolicy.String}
	if current {
		currentIDs, err := q.GetCollaborationWorkflowUserIDs(ctx, idsParam)
		if err != nil {
			return nil, err
		}
		if !sameCollaborationUserIDs(ids, currentIDs) {
			return nil, &pgconn.PgError{Code: "40001", Message: "collaboration runtime authority set changed"}
		}
		access, err := q.GetCollaborationAccess(ctx, db.GetCollaborationAccessParams{ViewerID: owner, IssueID: issue.ID})
		if err != nil {
			return nil, err
		}
		t.access.StatusCategory = access.StatusCategory
	}
	t.channels, err = q.LockCollaborationChannels(ctx, t.session.ID)
	if err != nil {
		return nil, err
	}
	t.targets, err = q.LockCollaborationTargets(ctx, t.session.ID)
	if err != nil {
		return nil, err
	}
	if current {
		for _, target := range t.targets {
			if _, err = q.LockCollaborationTargetGrants(ctx, target.ID); err != nil {
				return nil, err
			}
		}
	}
	if _, err = q.LockCollaborationSessionCommands(ctx, t.session.ID); err != nil {
		return nil, err
	}
	if _, err = q.LockCollaborationBatches(ctx, t.session.ID); err != nil {
		return nil, err
	}
	return t, nil
}

type collaborationRuntimeState struct {
	*collaborationQueueTx
	run     db.CollaborationRun
	group   db.CollaborationExecutionGroup
	batch   db.CollaborationBatch
	channel db.CollaborationChannel
	target  db.CollaborationTarget
	grant   db.CollaborationGrant
	inputs  []db.CollaborationCommand
}

func (s *CollaborationService) lockCollaborationRuntimeRun(ctx context.Context, tx pgx.Tx, runID pgtype.UUID, current, daemon bool) (*collaborationRuntimeState, error) {
	q := s.Queries.WithTx(tx)
	hint, err := q.GetCollaborationRuntimeRun(ctx, runID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, collaborationError(http.StatusNotFound, "run_not_found")
	}
	if err != nil {
		return nil, err
	}
	session, err := q.GetCollaborationSessionByID(ctx, hint.SessionID)
	if err != nil {
		return nil, err
	}
	t, err := s.lockCollaborationRuntimeSource(ctx, tx, session, hint.ResourceOwnerUserID, hint.RuntimeID, current, daemon)
	if err != nil {
		return nil, err
	}
	r := &collaborationRuntimeState{collaborationQueueTx: t}
	r.group, err = q.LockCollaborationRuntimeGroup(ctx, hint.GroupID)
	if err != nil {
		return nil, err
	}
	r.run, err = q.LockCollaborationRuntimeRun(ctx, runID)
	if err != nil {
		return nil, err
	}
	var found bool
	r.target, found = t.target(r.run.TargetID)
	if !found {
		if current {
			return nil, invalidCollaborationLedger("runtime target missing")
		}
		// Proof authority is the retained group/run/termination identity. It
		// cannot disappear merely because a current target was removed.
		r.target = db.CollaborationTarget{ID: r.group.TargetID, ChannelID: r.group.ChannelID, GroupGeneration: r.group.Generation, ActiveGroupID: r.group.ID}
		if r.run.StepKind.String == "agent" {
			r.target.Kind = "agent"
		} else {
			r.target.Kind = "squad"
		}
	}
	r.batch, err = q.GetCollaborationBatch(ctx, r.run.BatchID)
	if err != nil {
		return nil, err
	}
	r.channel, err = q.GetCollaborationChannel(ctx, r.run.ChannelID)
	if err != nil {
		return nil, err
	}
	if r.run.SessionID != t.session.ID || r.group.SessionID != t.session.ID || r.group.ID != r.run.GroupID || r.group.CommandID != r.run.CommandID ||
		r.group.TargetID != r.target.ID || r.group.ChannelID != r.channel.ID || r.group.BatchID != r.batch.ID || r.batch.ChannelID != r.channel.ID ||
		r.batch.SessionID != t.session.ID || r.channel.SessionID != t.session.ID ||
		(r.target.ChannelID != r.channel.ID && (current || !r.group.SettledAt.Valid)) {
		return nil, invalidCollaborationLedger("runtime batch identity mismatch")
	}
	r.inputs, err = q.ListCollaborationBatchInputs(ctx, r.batch.ID)
	if err != nil {
		return nil, err
	}
	if current {
		r.grant, err = q.GetCollaborationGrant(ctx, r.run.GrantID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, collaborationError(http.StatusForbidden, "grant_required")
		}
		if err != nil {
			return nil, err
		}
	}
	return r, nil
}

func collaborationCurrentBatchAuthors(ctx context.Context, q *db.Queries, issueID pgtype.UUID, lifecycle int64, inputs []db.CollaborationCommand, state string) (string, error) {
	count := 0
	for _, input := range inputs {
		if input.State != state {
			continue
		}
		count++
		if input.LifecycleEpoch != lifecycle {
			return "stale_authority", nil
		}
		participant, err := q.GetCollaborationParticipant(ctx, db.GetCollaborationParticipantParams{IssueID: issueID, UserID: input.AuthorUserID})
		if errors.Is(err, pgx.ErrNoRows) || err == nil && (participant.RevokedAt.Valid || participant.Epoch != input.ParticipantEpoch) {
			return "stale_authority", nil
		}
		if err != nil {
			return "", err
		}
		fence, err := q.GetCollaborationAccountFence(ctx, input.AuthorUserID)
		if errors.Is(err, pgx.ErrNoRows) || err == nil && fence.Epoch != input.AuthorAuthEpoch {
			return "stale_authority", nil
		}
		if err != nil {
			return "", err
		}
		eligible, err := collaborationRecipientEligible(ctx, q, input.AuthorUserID, pgtype.UUID{})
		if err != nil {
			return "", err
		}
		if !eligible {
			return "stale_authority", nil
		}
	}
	if count == 0 {
		return "batch_empty", nil
	}
	return "", nil
}

func (r *collaborationRuntimeState) currentAdmission(ctx context.Context) error {
	return collaborationError(http.StatusGone, collaborationAIRemoved)
}

func (r *collaborationRuntimeState) targetByID(id pgtype.UUID) (db.CollaborationTarget, bool) {
	return r.collaborationQueueTx.target(id)
}

func collaborationRunIdentity(run db.CollaborationRun, issueID pgtype.UUID) protocol.CollaborationRunIdentity {
	return protocol.CollaborationRunIdentity{DeploymentID: util.UUIDToString(run.DeploymentID), InstallationID: util.UUIDToString(run.InstallationID), IssueID: util.UUIDToString(issueID),
		SessionID: util.UUIDToString(run.SessionID), TargetID: util.UUIDToString(run.TargetID), ChannelID: util.UUIDToString(run.ChannelID), BatchID: util.UUIDToString(run.BatchID),
		GroupID: util.UUIDToString(run.GroupID), RunID: util.UUIDToString(run.ID), Fence: strconv.FormatInt(run.Fence, 10), ClaimGeneration: strconv.FormatInt(run.ClaimGeneration, 10), LaunchNonce: util.UUIDToString(run.LaunchNonce)}
}

// A commit error never becomes a local refusal, even when its underlying error
// resembles a rolled-back conflict. Only the original identity may reconcile it.
type collaborationRuntimeCommitError struct{ err error }

func (e *collaborationRuntimeCommitError) Error() string {
	return "commit collaboration runtime operation: " + e.err.Error()
}

func (e *collaborationRuntimeCommitError) Unwrap() error { return e.err }

func collaborationRuntimeMutation[T any](ctx context.Context, s *CollaborationService, fn func(pgx.Tx) (T, error)) (T, error) {
	var empty T
	for attempt := 0; attempt < 3; attempt++ {
		tx, err := s.TxStarter.Begin(ctx)
		if err != nil {
			return empty, err
		}
		result, err := fn(tx)
		if err == nil {
			if err = tx.Commit(ctx); err != nil {
				rollbackCollaborationQueue(ctx, tx)
				return empty, &collaborationRuntimeCommitError{err: err}
			}
			return result, nil
		}
		rollbackCollaborationQueue(ctx, tx)
		var conflict *pgconn.PgError
		if !errors.As(err, &conflict) || (conflict.Code != "40001" && conflict.Code != "40P01" && conflict.Code != "55P03") {
			return empty, err
		}
		if attempt < 2 {
			timer := time.NewTimer(time.Duration(20+attempt*20) * time.Millisecond)
			select {
			case <-timer.C:
			case <-ctx.Done():
				timer.Stop()
				return empty, ctx.Err()
			}
		}
	}
	return empty, collaborationError(http.StatusServiceUnavailable, "collaboration_busy")
}

type collaborationRuntimeScanPosition struct {
	issueID   pgtype.UUID
	createdAt pgtype.Timestamptz
	id        pgtype.UUID
}

func (s *CollaborationService) ListRuntimeRuns(ctx context.Context, runtimeID pgtype.UUID) (protocol.CollaborationRunListResponse, error) {
	result := protocol.CollaborationRunListResponse{RunIDs: []string{}}
	_, _, err := s.authorizeCollaborationDaemon(ctx, s.Queries, runtimeID)
	return result, err
}

// A promotion may commit a durable authority refusal without creating a run.
// Other failures remain errors so the generic transaction helper rolls back.
type collaborationRuntimePromotion struct {
	RunID       pgtype.UUID
	RefusalCode string
}

func (s *CollaborationService) promoteCollaborationRuntimeBatch(ctx context.Context, tx pgx.Tx, sessionID, targetID, runtimeID pgtype.UUID) (collaborationRuntimePromotion, error) {
	return collaborationRuntimePromotion{}, collaborationError(http.StatusGone, collaborationAIRemoved)
}

// Only authoritative resource/configuration failures may commit a new hold.
// Offline, capacity, gate and database failures never become permanent holds.
func (t *collaborationQueueTx) holdInvalidPromotion(ctx context.Context, target db.CollaborationTarget, code string) (collaborationRuntimePromotion, error) {
	var reason collaboration.TargetHoldReason
	switch code {
	case "grant_required":
		reason = collaboration.HoldGrantRequired
	case "target_configuration_changed":
		reason = collaboration.HoldConfigInvalid
	default:
		return collaborationRuntimePromotion{}, collaborationError(http.StatusConflict, code)
	}
	previous := target.HoldVersion
	target, err := t.setTargetHold(ctx, target, reason, false)
	if err != nil {
		return collaborationRuntimePromotion{}, err
	}
	if target.HoldVersion != previous {
		r := t.targetReceipt(code, http.StatusConflict, target)
		r.TargetHolds = append(r.TargetHolds, collaborationTargetHoldResult(target, string(reason)))
		if err = t.event(ctx, "target_hold_changed", r); err != nil {
			return collaborationRuntimePromotion{}, err
		}
	}
	return collaborationRuntimePromotion{RefusalCode: code}, nil
}
