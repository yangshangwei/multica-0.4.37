package ghsnapshot

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// ErrDeliveryHeadChanged requires a new candidate check, never a retry
// accepting evidence for the original commit.
var ErrDeliveryHeadChanged = errors.New("ghsnapshot: pull request head changed")
var errDeliveryUnavailable = errors.New("ghsnapshot: delivery refresh unavailable")

type refreshFlight struct {
	inFlight, trailing, superseded bool
	delivery                       *deliveryObservation
	// Written before closing done and never changed afterwards.
	next *refreshFlight
	done chan struct{}
	head string
	err  error
}

type deliveryObservation struct {
	id        pgtype.UUID
	head      string
	fetchedAt time.Time
}

func (o deliveryObservation) refreshed(pr db.GithubPullRequest) bool {
	return pr.SnapshotFetchedAt.Valid && pr.SnapshotFetchedAt.Time.After(o.fetchedAt) && pr.SnapshotHeadSha == o.head && pr.SnapshotComplete
}

// RefreshForDelivery waits for one address refresh outside the caller's
// transaction. A successful refresh only means the snapshot was replaced.
// Admission must re-read all evidence and authority in its own transaction.
func (m *Manager) RefreshForDelivery(ctx context.Context, prID pgtype.UUID, expectedHead string, observedAt time.Time) error {
	if !m.Enabled() || !prID.Valid || expectedHead == "" {
		return errDeliveryUnavailable
	}
	m.mu.Lock()
	worker := m.ctx
	m.mu.Unlock()
	if worker == nil || worker.Err() != nil {
		return errDeliveryUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	observed := deliveryObservation{prID, expectedHead, observedAt}
	pr, err := m.queries.GetGitHubPullRequestByID(ctx, prID)
	if err != nil {
		return err
	}
	if pr.HeadSha != expectedHead {
		return ErrDeliveryHeadChanged
	}
	addr := address{pr.InstallationID, pr.RepoOwner, pr.RepoName, pr.PrNumber}
	if pause := m.rateLimitPause(addr.InstallationID); pause > 0 {
		return &RateLimitError{RetryAfter: pause}
	}
	m.mu.Lock()
	flight := m.active[addr]
	if flight == nil {
		if observed.refreshed(pr) {
			m.mu.Unlock()
			return nil
		}
		flight = m.enqueueLocked(addr, &observed)
	} else if flight.delivery != nil && *flight.delivery != observed {
		// One address may mirror to multiple rows across workspaces.
		flight.delivery = nil
	}
	m.mu.Unlock()
	if flight == nil {
		return errDeliveryUnavailable
	}
	for ; flight != nil; flight = flight.next {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-worker.Done():
			return worker.Err()
		case <-flight.done:
		}
		if flight.err != nil {
			return flight.err
		}
		if flight.head != expectedHead {
			return ErrDeliveryHeadChanged
		}
	}
	// A matching remote result can still lose a local push race, or succeed
	// only for a different workspace's mirror of the same PR.
	current, err := m.queries.GetGitHubPullRequestByID(ctx, prID)
	if err != nil {
		return err
	}
	if current.HeadSha != expectedHead {
		return ErrDeliveryHeadChanged
	}
	if !observed.refreshed(current) {
		return errDeliveryUnavailable
	}
	return nil
}

func (m *Manager) processFlight(ctx context.Context, addr address, observed *deliveryObservation) (string, error) {
	// A previous fetch may have committed and left the queue between the
	// caller's initial lookup and enqueue. Never suppress webhook-driven work.
	if observed != nil {
		pr, err := m.queries.GetGitHubPullRequestByID(ctx, observed.id)
		if err != nil {
			return "", err
		}
		if pr.HeadSha != observed.head {
			return "", ErrDeliveryHeadChanged
		}
		if observed.refreshed(pr) {
			return observed.head, nil
		}
	}
	return m.process(ctx, addr)
}
