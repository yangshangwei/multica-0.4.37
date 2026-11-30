package collaborationrun

import (
	"context"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

type hostSupervisor struct {
	mu                sync.Mutex
	runner            *Runner
	local             *RunLedger
	claim             protocol.CollaborationRunClaimResponse
	lifecycle         *agent.LaunchLifecycle
	prepared          *hostPreparedRun
	handoffSnapshot   string
	handoffPromptHash string
	knowledge         *hostKnowledgeInput
}

func (r *Runner) runHost(ctx context.Context, local *RunLedger, runID string, request protocol.CollaborationRunClaimRequest) (runErr error) {
	if local.record == nil {
		return ErrUnsupported
	}
	if local.record.Version != 2 {
		return ErrProtocol
	}
	return r.recoverHost(ctx, local)
}

func (s *hostSupervisor) businessToken() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.local.record.Host.BusinessToken
}

func (s *hostSupervisor) authorize(ctx context.Context, kind string) error {
	return ErrUnsupported
}

func (s *hostSupervisor) BeforeLaunch(ctx context.Context, info agent.LaunchInfo) (agent.LaunchCallbacks, error) {
	return agent.LaunchCallbacks{}, ErrUnsupported
}

func (s *hostSupervisor) flushLaunches(ctx context.Context) error {
	s.mu.Lock()
	launches := append([]hostLaunchRecord(nil), s.local.record.Host.Launches...)
	token := s.local.record.TerminationToken
	s.mu.Unlock()
	for _, launch := range launches {
		if launch.Termination == nil || launch.TerminalAccepted {
			continue
		}
		observeCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		receipt, err := s.runner.Client.LaunchTermination(observeCtx, *launch.Termination, token)
		cancel()
		if err != nil {
			return errors.Join(ErrProofPending, err)
		}
		s.mu.Lock()
		err = s.local.acknowledgeHostLaunch(receipt)
		s.mu.Unlock()
		if err != nil {
			return err
		}
	}
	return nil
}

func definitiveHostRejection(err error) bool {
	var httpErr *HTTPError
	return errors.As(err, &httpErr) && httpErr.Status >= 400 && httpErr.Status < 500 &&
		httpErr.Status != http.StatusRequestTimeout && httpErr.Status != http.StatusTooManyRequests || errors.Is(err, ErrProtocol)
}

func (r *Runner) recoverHost(ctx context.Context, local *RunLedger) (recoveryErr error) {
	// This proof was already sealed after a business-report attempt. Give its
	// receipt priority so an unavailable outcome endpoint cannot starve proof
	// recovery on every shared, bounded recovery round.
	if local.record.Phase == phaseProof {
		if err := r.finish(ctx, local); err != nil {
			return err
		}
	}
	var recordingCtx context.Context
	var recordingCancel context.CancelFunc
	defer func() {
		if recordingCtx == nil {
			recordingCtx, recordingCancel = hostRecordingRecoveryContext(ctx)
		}
		defer recordingCancel()
		// Seal only metadata, after the original Stop/termination/proof path.
		// An exhausted budget still leaves the exact seal staged for recovery.
		recoveryErr = errors.Join(recoveryErr, r.sealHostRecording(recordingCtx, local))
	}()
	if local.record.Phase != phaseProof && local.record.Phase != phaseAcknowledged {
		if err := local.stopHost(); err != nil {
			return err
		}
		for _, launch := range local.record.Host.Launches {
			if launch.Termination != nil {
				continue
			}
			if launch.Phase != phasePermitPending && launch.Phase != phaseAuthorized {
				return ErrUnconfirmed
			}
			scope := "direct_process"
			if claim := local.record.Host.Claim; claim != nil && claim.Preparation != nil && claim.Preparation.Host != nil && len(claim.Preparation.Host.SupervisionScopes) > 0 {
				scope = claim.Preparation.Host.SupervisionScopes[0]
			}
			if err := local.observeHostTermination(launch.AttemptNonce, "not_started", protocol.CollaborationCleanupObservation{State: "unverified", Scope: scope}, nil); err != nil {
				return err
			}
		}
		supervisor := &hostSupervisor{runner: r, local: local}
		if err := supervisor.flushLaunches(ctx); err != nil {
			return err
		}
	}
	recordingCtx, recordingCancel = hostRecordingRecoveryContext(ctx)
	recordingErr := r.recoverHostRecording(recordingCtx, local)
	var outcomeErr error
	host := local.record.Host
	if hostOutcomePending(host) {
		outcomeTimeout := 10 * time.Second
		if deadline, bounded := ctx.Deadline(); bounded {
			// Reserve part of the recovery round for the independent final proof.
			outcomeTimeout = min(outcomeTimeout, time.Until(deadline)/2)
		}
		outcomeCtx, cancel := context.WithTimeout(ctx, outcomeTimeout)
		err := r.Client.Outcome(outcomeCtx, *host.Outcome, host.BusinessToken)
		cancel()
		if err != nil && !definitiveHostRejection(err) {
			outcomeErr = err
		} else if err := local.acknowledgeHostOutcome(err != nil); err != nil {
			return err
		}
	}
	// Business recording cannot hold the original termination receipt hostage.
	// After proof ACK, only original receipts and metadata remain recoverable.
	// The server rejects new business content after settlement.
	if local.record.Phase == phaseAcknowledged {
		return errors.Join(recordingErr, outcomeErr)
	}
	return errors.Join(recordingErr, outcomeErr, r.finish(ctx, local))
}
