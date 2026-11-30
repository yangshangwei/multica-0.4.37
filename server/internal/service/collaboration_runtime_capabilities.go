package service

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"reflect"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func collaborationRuntimeVersion(value string, zero bool) (int64, bool) {
	if zero && value == "0" {
		return 0, true
	}
	if len(value) == 0 || len(value) > 19 || value[0] < '1' || value[0] > '9' {
		return 0, false
	}
	for _, c := range value {
		if c < '0' || c > '9' {
			return 0, false
		}
	}
	n, err := strconv.ParseInt(value, 10, 64)
	return n, err == nil
}

func newCollaborationCapability(prefix string) (string, string, error) {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		return "", "", err
	}
	token := prefix + hex.EncodeToString(secret)
	return token, collaborationCapabilityHash(token), nil
}

func collaborationCapabilityHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func collaborationCapabilityMatches(token, prefix, expectedHash string) bool {
	if len(token) != len(prefix)+64 || !strings.HasPrefix(token, prefix) {
		return false
	}
	for _, c := range token[len(prefix):] {
		if (c < '0' || c > '9') && (c < 'a' || c > 'f') {
			return false
		}
	}
	return subtle.ConstantTimeCompare([]byte(collaborationCapabilityHash(token)), []byte(expectedHash)) == 1
}

func collaborationFrozenIdentity(term db.CollaborationTermination) (protocol.CollaborationRunIdentity, error) {
	var identity protocol.CollaborationRunIdentity
	decoder := json.NewDecoder(bytes.NewReader(term.RuntimeIdentity))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&identity) != nil || decoder.Decode(new(any)) != io.EOF {
		return identity, invalidCollaborationLedger("termination identity unavailable")
	}
	if identity.RunID != util.UUIDToString(term.RunID) || identity.IssueID != util.UUIDToString(term.IssueID) || identity.InstallationID != util.UUIDToString(term.InstallationID) ||
		identity.DeploymentID != util.UUIDToString(term.DeploymentID) || identity.LaunchNonce != util.UUIDToString(term.LaunchNonce) || identity.Fence != strconv.FormatInt(term.Fence, 10) {
		return identity, invalidCollaborationLedger("termination identity mismatch")
	}
	if _, ok := collaborationRuntimeVersion(identity.ClaimGeneration, false); !ok {
		return identity, invalidCollaborationLedger("termination delivery identity unavailable")
	}
	return identity, nil
}

func (s *CollaborationService) ClaimRuntimeRun(ctx context.Context, runID pgtype.UUID, p protocol.CollaborationRunClaimRequest) (protocol.CollaborationRunClaimResponse, error) {
	runtimeID, err := util.ParseUUID(p.RuntimeID)
	if err != nil {
		return protocol.CollaborationRunClaimResponse{}, collaborationError(http.StatusForbidden, "managed_runtime_required")
	}
	if _, _, err = s.authorizeCollaborationDaemon(ctx, s.Queries, runtimeID); err != nil {
		return protocol.CollaborationRunClaimResponse{}, err
	}
	run, err := s.Queries.GetCollaborationRuntimeRun(ctx, runID)
	if err != nil || run.RuntimeID != runtimeID {
		return protocol.CollaborationRunClaimResponse{}, collaborationError(http.StatusNotFound, "not_found")
	}
	return protocol.CollaborationRunClaimResponse{}, collaborationError(http.StatusGone, collaborationAIRemoved)
}

func (s *CollaborationService) PermitRuntimeRun(ctx context.Context, runID pgtype.UUID, p protocol.CollaborationRunPermitRequest) (protocol.CollaborationRunPermitResponse, error) {
	run, err := s.Queries.GetCollaborationRuntimeRun(ctx, runID)
	if err != nil {
		return protocol.CollaborationRunPermitResponse{}, collaborationError(http.StatusNotFound, "not_found")
	}
	if _, _, err = s.authorizeCollaborationDaemon(ctx, s.Queries, run.RuntimeID); err != nil {
		return protocol.CollaborationRunPermitResponse{}, err
	}
	return protocol.CollaborationRunPermitResponse{}, collaborationError(http.StatusGone, collaborationAIRemoved)
}

func (s *CollaborationService) RecordRuntimeOutcome(ctx context.Context, runID pgtype.UUID, token string, p protocol.CollaborationRunOutcome) error {
	p = redactCollaborationCheckpointOutcome(p)
	seq, ok := collaborationRuntimeVersion(p.AttemptSeq, false)
	if !ok || len(p.EventID) == 0 || len(p.EventID) > 128 || protocol.ValidateCollaborationProviderResult(protocol.CollaborationProviderResult{Outcome: p.Outcome, Body: p.Body, Record: p.Record}) != nil {
		return collaborationError(http.StatusBadRequest, "invalid_runtime_outcome")
	}
	if !strings.HasPrefix(token, CollaborationBusinessTokenPrefix) || len(token) != 68 {
		return collaborationError(http.StatusForbidden, "business_capability_required")
	}
	_, err := collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (bool, error) {
		q := s.Queries.WithTx(tx)
		capability, err := q.GetCollaborationBusinessCapabilityByHash(ctx, db.GetCollaborationBusinessCapabilityByHashParams{RunID: runID, TokenHash: collaborationCapabilityHash(token)})
		if errors.Is(err, pgx.ErrNoRows) || err == nil && capability.AttemptSeq != seq {
			return false, collaborationError(http.StatusForbidden, "business_capability_required")
		}
		if err != nil {
			return false, err
		}
		// An issued capability may confirm its own already recorded event after
		// revocation or settlement. This branch performs no business write and
		// returns no stored content. New events are permanently refused.
		if recorded, err := acknowledgeRecordedRuntimeOutcome(ctx, q, runID, p); recorded || err != nil {
			return recorded, err
		}
		return false, collaborationError(http.StatusGone, collaborationAIRemoved)
	})
	return err
}

// Call only after finding the originally issued mcb hash for this run/attempt.
// Immutable termination and attempt identities survive current authority loss;
// their receipt acknowledgement must not require a fresh grant or reservation.
func acknowledgeRecordedRuntimeOutcome(ctx context.Context, q *db.Queries, runID pgtype.UUID, p protocol.CollaborationRunOutcome) (bool, error) {
	prior, err := q.GetCollaborationRuntimeEvent(ctx, db.GetCollaborationRuntimeEventParams{RunID: runID, ProducerEventID: p.EventID})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if prior.Kind != "outcome" {
		return false, collaborationError(http.StatusConflict, "outcome_conflict")
	}
	seq, _ := collaborationRuntimeVersion(p.AttemptSeq, false)
	attempt, err := q.GetCollaborationAttempt(ctx, db.GetCollaborationAttemptParams{RunID: runID, AttemptSeq: seq})
	if err != nil {
		return false, err
	}
	if attempt.AttemptNonce != p.AttemptNonce || strconv.FormatInt(attempt.ClaimGeneration, 10) != p.Identity.ClaimGeneration {
		return false, collaborationError(http.StatusConflict, "stale_execution")
	}
	if !collaborationRuntimeMessageMode(p.ProtocolVersion, p.Containment, attempt.Containment) {
		return false, collaborationError(http.StatusConflict, "execution_identity_mismatch")
	}
	term, err := q.GetCollaborationTermination(ctx, runID)
	if err != nil {
		return false, err
	}
	identity, err := collaborationFrozenIdentity(term)
	if err != nil {
		return false, err
	}
	if identity != p.Identity || prior.RunID != runID || util.UUIDToString(prior.IssueID) != identity.IssueID {
		return false, collaborationError(http.StatusConflict, "stale_execution")
	}
	saved, decodeErr := decodeCollaborationStoredOutcome(prior.Payload)
	if decodeErr != nil || !reflect.DeepEqual(saved.CollaborationRunOutcome, p) {
		return false, collaborationError(http.StatusConflict, "outcome_conflict")
	}
	return true, nil
}

func authorizeCollaborationTermination(ctx context.Context, q *db.Queries, runID pgtype.UUID, token string) (db.CollaborationTermination, error) {
	var empty db.CollaborationTermination
	if !strings.HasPrefix(token, CollaborationTerminationTokenPrefix) || len(token) != 68 {
		return empty, collaborationError(http.StatusForbidden, "termination_capability_required")
	}
	term, err := q.GetCollaborationTermination(ctx, runID)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && (term.RevokedAt.Valid || !collaborationCapabilityMatches(token, CollaborationTerminationTokenPrefix, term.TokenHash)) {
		return empty, collaborationError(http.StatusForbidden, "termination_capability_required")
	}
	return term, err
}

func (s *CollaborationService) RuntimeStopIntent(ctx context.Context, runID pgtype.UUID, token string) (protocol.CollaborationRunStopIntent, error) {
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationRunStopIntent, error) {
		var out protocol.CollaborationRunStopIntent
		q := s.Queries.WithTx(tx)
		term, err := authorizeCollaborationTermination(ctx, q, runID, token)
		if err != nil {
			return out, err
		}
		r, err := s.lockCollaborationRuntimeRun(ctx, tx, runID, false, false)
		if err != nil {
			return out, err
		}
		identity, err := collaborationFrozenIdentity(term)
		if err != nil {
			return out, err
		}
		out = protocol.CollaborationRunStopIntent{Identity: identity, StopRequested: true}
		if r.run.Containment.String == protocol.CollaborationContainmentHostProcessSupervision {
			out.ProtocolVersion, out.Containment = protocol.CollaborationHostRuntimeProtocolVersion, r.run.Containment.String
		}
		return out, nil
	})
}

func (s *CollaborationService) AcceptRuntimeProof(ctx context.Context, runID pgtype.UUID, token string, p protocol.CollaborationRunProof) (protocol.CollaborationRunProofReceipt, error) {
	last, okLast := collaborationRuntimeVersion(p.LastAuthorizedAttemptSeq, true)
	sealed, okSealed := collaborationRuntimeVersion(p.SealedAttemptSeq, true)
	host := p.ProtocolVersion == protocol.CollaborationHostRuntimeProtocolVersion && p.Containment == protocol.CollaborationContainmentHostProcessSupervision
	if host {
		if protocol.ValidateCollaborationHostProof(p) != nil {
			return protocol.CollaborationRunProofReceipt{}, collaborationError(http.StatusBadRequest, "invalid_runtime_proof")
		}
	} else if p.ProtocolVersion != 0 || p.Launches != nil || p.Cleanup != nil || !okLast || !okSealed || last != sealed || len(p.ReceiptID) == 0 || len(p.ReceiptID) > 128 || p.Containment != protocol.CollaborationContainmentLinuxPIDNamespace ||
		(p.State != "never_launched_proven" && p.State != "exited_proven") || p.ExitCode != nil && (*p.ExitCode < -255 || *p.ExitCode > 255) {
		return protocol.CollaborationRunProofReceipt{}, collaborationError(http.StatusBadRequest, "invalid_runtime_proof")
	}
	encoded, err := json.Marshal(p)
	if err != nil {
		return protocol.CollaborationRunProofReceipt{}, err
	}
	digest := collaborationCapabilityHash(string(encoded))
	return collaborationRuntimeMutation(ctx, s, func(tx pgx.Tx) (protocol.CollaborationRunProofReceipt, error) {
		var out protocol.CollaborationRunProofReceipt
		q := s.Queries.WithTx(tx)
		if _, err := authorizeCollaborationTermination(ctx, q, runID, token); err != nil {
			return out, err
		}
		r, err := s.lockCollaborationRuntimeRun(ctx, tx, runID, false, false)
		if err != nil {
			return out, err
		}
		term, err := q.LockCollaborationTermination(ctx, runID)
		if err != nil {
			return out, err
		}
		if term.RevokedAt.Valid || !collaborationCapabilityMatches(token, CollaborationTerminationTokenPrefix, term.TokenHash) {
			return out, collaborationError(http.StatusForbidden, "termination_capability_required")
		}
		identity, err := collaborationFrozenIdentity(term)
		if err != nil {
			return out, err
		}
		if identity != p.Identity {
			return out, collaborationError(http.StatusConflict, "stale_execution")
		}
		if r.run.Containment.String != p.Containment {
			return out, collaborationError(http.StatusConflict, "execution_identity_mismatch")
		}
		expected := collaborationRunIdentity(r.run, r.access.Issue.ID)
		expected.ClaimGeneration = identity.ClaimGeneration
		if expected != identity {
			return out, invalidCollaborationLedger("proof identity no longer matches retained run")
		}
		out = protocol.CollaborationRunProofReceipt{ReceiptID: p.ReceiptID, Identity: identity, Accepted: true}
		if host {
			out.ProtocolVersion = protocol.CollaborationHostRuntimeProtocolVersion
		}
		if term.ConfirmedAt.Valid {
			if term.ReceiptID.String != p.ReceiptID || term.ReceiptDigest.String != digest {
				return out, collaborationError(http.StatusConflict, "proof_conflict")
			}
			return out, nil
		}
		// A supervisor that requested a permit cannot know whether the server
		// committed it before a lost response or a racing Stop. When no permit
		// was ever authorized, its sealed nonlaunch for that attempt dominates:
		// settling the run also blocks any later permit from committing.
		if host {
			if err = validateHostProofAttempts(ctx, q, r.run, p); err != nil {
				return out, err
			}
		}
		unpermittedNonlaunch := !host && p.State == "never_launched_proven" && r.run.AuthorizedAttemptSeq == 0 && last == 1
		switch {
		case unpermittedNonlaunch:
			// No attempt row exists for an unauthorized permit request.
		case last != r.run.AuthorizedAttemptSeq:
			return out, collaborationError(http.StatusConflict, "stale_attempt_proof")
		case last > 0:
			attempt, err := q.GetCollaborationAttempt(ctx, db.GetCollaborationAttemptParams{RunID: runID, AttemptSeq: last})
			if err != nil {
				return out, err
			}
			if attempt.AttemptNonce != p.AttemptNonce || strconv.FormatInt(attempt.ClaimGeneration, 10) != identity.ClaimGeneration || attempt.Containment != p.Containment {
				return out, collaborationError(http.StatusConflict, "stale_attempt_proof")
			}
		case p.State != "never_launched_proven":
			return out, collaborationError(http.StatusConflict, "invalid_runtime_proof")
		}
		if p.State == "never_launched_proven" && (r.run.StartedAt.Valid || r.run.BusinessOutcome.String == protocol.CollaborationBusinessOutcomeSuccess) {
			return out, collaborationError(http.StatusConflict, "contradictory_runtime_proof")
		}
		// A Stop may already have settled an unpermitted run as nonlaunched
		// (sealed 0). The supervisor's own nonlaunch proof confirms that fact;
		// accept it without rewriting the settled run.
		if r.run.SettledAt.Valid && (r.run.ProofState != p.State || (r.run.SealedAttemptSeq.Int64 != sealed && !unpermittedNonlaunch)) {
			return out, collaborationError(http.StatusConflict, "proof_conflict")
		}
		if !r.run.SettledAt.Valid {
			r.run, err = q.RecordCollaborationRuntimeProof(ctx, db.RecordCollaborationRuntimeProofParams{RunID: runID, ProofState: p.State, SealedAttemptSeq: sealed})
			if err != nil {
				return out, err
			}
		}
		if !collaborationRunProvenEnded(r.run) {
			return out, invalidCollaborationLedger("settled run has contradictory termination evidence")
		}
		if _, err = q.RecordCollaborationTerminationProof(ctx, db.RecordCollaborationTerminationProofParams{RunID: runID, ReceiptID: p.ReceiptID, ReceiptDigest: digest, Proof: encoded}); err != nil {
			return out, err
		}
		if err = completeProvenRuntimeRun(ctx, r); err != nil {
			return out, err
		}
		return out, recordCollaborationExecutionChange(ctx, q, r.access.Issue.ID, r.group.ID, runID, "runtime_ended")
	})
}

// Both authenticated sealed proofs and the server's affirmative zero-permit
// fact use these same post-proof effects. The caller owns the aggregate locks;
// no current grant is required here because historical proof must survive it.
func completeProvenRuntimeRun(ctx context.Context, r *collaborationRuntimeState) error {
	if !collaborationRunProvenEnded(r.run) {
		return invalidCollaborationLedger("runtime completion requires proven termination")
	}
	if err := r.q.RevokeCollaborationRunBusinessCapabilities(ctx, r.run.ID); err != nil {
		return err
	}
	if err := r.q.ReleaseCollaborationRunReservation(ctx, r.run.ID); err != nil {
		return err
	}
	if err := r.q.SettleCollaborationRunDelegations(ctx, r.run.ID); err != nil {
		return err
	}
	if r.group.SettledAt.Valid {
		return nil
	}
	var err error
	r.group, err = r.q.SealCollaborationGroup(ctx, db.SealCollaborationGroupParams{GroupID: r.group.ID, Disposition: "stopped", Reason: collaborationAIRemoved})
	if err != nil {
		return err
	}
	if err = r.q.CancelCollaborationGroupDelegations(ctx, db.CancelCollaborationGroupDelegationsParams{GroupID: r.group.ID, Reason: collaborationAIRemoved}); err != nil {
		return err
	}
	_, err = r.settleProvenGroup(ctx, r.target, r.group)
	return err
}
