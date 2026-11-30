package collaborationrun

import (
	"context"
	"errors"
	"time"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

var ErrProofPending = errors.New("collaboration sealed proof awaits acknowledgement")

// Launcher retains the legacy adapter shape. Production implementations refuse
// new launches; the runner uses only the saved ledger for recovery.
type Launcher interface {
	Probe(context.Context) error
	Start(context.Context, ProviderInput) (*Process, error)
}

// Runner recovers original termination and immutable receipts from its ledger.
type Runner struct {
	Ledger           *Ledger
	Client           *Client
	Controller       Launcher
	Host             *HostExecutor
	StopPollInterval time.Duration
	// Legacy configuration fields are inert; recovery never requests permits.
	PermitAttempts     int
	PermitBackoff      time.Duration
	RuntimeConfigEpoch string
}

const (
	defaultPermitAttempts = 3
	defaultPermitBackoff  = 250 * time.Millisecond
)

func (r *Runner) Run(ctx context.Context, runID string, request protocol.CollaborationRunClaimRequest) error {
	if r.Ledger == nil || r.Client == nil {
		return ErrUnsupported
	}
	local, err := r.Ledger.Lock(request.DeploymentID, request.InstallationID, runID)
	if err != nil {
		return err
	}
	defer local.Close()
	if request.ProtocolVersion == protocol.CollaborationHostRuntimeProtocolVersion || local.record != nil && local.record.Version == 2 {
		return r.runHost(ctx, local, runID, request)
	}
	if local.record != nil {
		switch local.record.Phase {
		case phaseAcknowledged:
			return nil
		case phaseReaped, phaseNeverLaunched, phaseSealed, phaseProof:
			return r.finish(ctx, local)
		case phaseRegistered, phasePermitPending, phaseAuthorized:
			// Nothing forked before the durable burn. The original claim inputs
			// are not retained, so converge instead of relaunching. Recovery uses
			// the caller's shared deadline to send the original nonlaunch proof.
			if err := local.NeverLaunched(); err != nil {
				return err
			}
			return r.finish(ctx, local)
		default:
			return ErrUnconfirmed
		}
	}
	// Upgrade recovery only: absent ledger identity must never claim or launch.
	return ErrUnsupported
}

func (r *Runner) finish(ctx context.Context, local *RunLedger) error {
	proof, err := local.Seal()
	if err != nil {
		return err
	}
	proofCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	receipt, err := r.Client.Proof(proofCtx, proof, local.record.TerminationToken)
	if err != nil {
		return errors.Join(ErrProofPending, err)
	}
	return local.Acknowledge(receipt.ReceiptID)
}
