package ghsnapshot

import (
	"context"
	"errors"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func deliveryManager(t *testing.T) (*Manager, db.GithubPullRequest) {
	t.Helper()
	if strings.TrimSpace(os.Getenv("DATABASE_URL")) == "" {
		t.Skip("requires an explicit isolated DATABASE_URL")
	}
	pool := testDBPool(t)
	q := db.New(pool)
	pr := seedPR(t, pool, q, "A")
	t.Cleanup(func() {
		if err := q.DeleteGitHubPRCheckRuns(context.Background(), pr.ID); err != nil {
			t.Error(err)
		}
		if _, err := pool.Exec(context.Background(), "DELETE FROM github_pull_request WHERE id=$1", pr.ID); err != nil {
			t.Error(err)
		}
	})
	m := NewManager(enabledClient(t), q, pool, nil)
	m.jitter = func() time.Duration { return 0 }
	m.sweepInterval = time.Hour
	m.now = func() time.Time { return time.Now().Add(-16 * time.Minute) }
	applied, err := m.applySnapshot(t.Context(), address{}, pr.ID, deliverySuccess("A"))
	if err != nil || !applied {
		t.Fatalf("seed: %t %v", applied, err)
	}
	pr, err = q.GetGitHubPullRequestByID(t.Context(), pr.ID)
	if err != nil {
		t.Fatal(err)
	}
	m.now = time.Now
	return m, pr
}

func deliverySuccess(head string) *PRSnapshot {
	return &PRSnapshot{HeadSHA: head, complete: true, Mergeable: "MERGEABLE", HasChecks: true, RollupState: "SUCCESS", Contexts: []CheckContext{{Name: "unit", Status: "completed", Conclusion: "success", DetailsURL: "https://example.test/unit"}}}
}

func TestRefreshForDeliveryCoalescesAndRechecks(t *testing.T) {
	m, pr := deliveryManager(t)
	var calls atomic.Int32
	started, release := make(chan struct{}), make(chan struct{})
	m.fetch = func(ctx context.Context, _ *Client, i int64, o, r string, n int32) (*PRSnapshot, error) {
		if i != pr.InstallationID || o != pr.RepoOwner || r != pr.RepoName || n != pr.PrNumber {
			t.Error("wrong PR address")
		}
		if calls.Add(1) == 1 {
			close(started)
		}
		select {
		case <-release:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
		return deliverySuccess("A"), nil
	}
	m.Start(t.Context())
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	refresh := func(ctx context.Context) error {
		return m.RefreshForDelivery(ctx, pr.ID, "A", pr.SnapshotFetchedAt.Time)
	}
	first, stop := context.WithCancel(ctx)
	done := make(chan error, 1)
	go func() { done <- refresh(first) }()
	select {
	case <-started:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	stop()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled waiter: %v", err)
	}
	const workers = 24
	results := make(chan error, workers)
	for range workers {
		go func() { results <- refresh(ctx) }()
	}
	close(release)
	for range workers {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	if err := refresh(ctx); err != nil {
		t.Fatal(err)
	}
	latest, err := m.queries.GetGitHubPullRequestByID(ctx, pr.ID)
	if err != nil || !latest.SnapshotFetchedAt.Time.After(pr.SnapshotFetchedAt.Time) || latest.SnapshotHeadSha != "A" || !latest.SnapshotComplete || calls.Load() != 1 {
		t.Fatalf("calls=%d snapshot=%s complete=%t err=%v", calls.Load(), latest.SnapshotHeadSha, latest.SnapshotComplete, err)
	}
}

func TestRefreshForDeliveryFailsClosed(t *testing.T) {
	var disabled *Manager
	if err := disabled.RefreshForDelivery(t.Context(), pgtype.UUID{}, "A", time.Time{}); err == nil {
		t.Fatal("disabled succeeded")
	}
	for _, scenario := range []string{"local", "remote", "network", "limited", "unstarted", "shutdown"} {
		t.Run(scenario, func(t *testing.T) {
			m, pr := deliveryManager(t)
			var calls atomic.Int32
			m.fetch = func(ctx context.Context, _ *Client, _ int64, _, _ string, _ int32) (*PRSnapshot, error) {
				calls.Add(1)
				switch scenario {
				case "local":
					tx, err := m.pool.Begin(ctx)
					if err != nil {
						return nil, err
					}
					defer tx.Rollback(ctx)
					if _, err = tx.Exec(ctx, "UPDATE github_pull_request SET head_sha='B' WHERE id=$1", pr.ID); err != nil {
						return nil, err
					}
					if err = tx.Commit(ctx); err != nil {
						return nil, err
					}
					return deliverySuccess("A"), nil
				case "remote":
					return deliverySuccess("B"), nil
				case "limited":
					return nil, &RateLimitError{RetryAfter: time.Hour}
				case "network":
					if calls.Load() > 1 {
						return deliverySuccess("A"), nil
					}
					return nil, errors.New("temporary network error")
				default:
					return nil, errors.New("fetch failed")
				}
			}
			ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
			defer cancel()
			if scenario != "unstarted" {
				managerCtx, stop := context.WithCancel(t.Context())
				defer stop()
				if scenario == "shutdown" {
					stop()
				}
				m.Start(managerCtx)
			}
			refresh := func() error { return m.RefreshForDelivery(ctx, pr.ID, "A", pr.SnapshotFetchedAt.Time) }
			if err := refresh(); err == nil || errors.Is(err, context.DeadlineExceeded) || errors.Is(err, ErrDeliveryHeadChanged) != (scenario == "local" || scenario == "remote") {
				t.Fatalf("unexpected result: %v", err)
			}
			if scenario == "limited" {
				var limited *RateLimitError
				if err := refresh(); !errors.As(err, &limited) || calls.Load() != 1 {
					t.Fatalf("ignored rate limit: calls=%d err=%v", calls.Load(), err)
				}
			}
			if (scenario == "unstarted" || scenario == "shutdown") && calls.Load() != 0 {
				t.Fatal("inactive manager fetched")
			}
			latest, err := m.queries.GetGitHubPullRequestByID(ctx, pr.ID)
			if err != nil || !latest.SnapshotFetchedAt.Time.Equal(pr.SnapshotFetchedAt.Time) {
				t.Fatalf("stale evidence changed: %v", err)
			}
			if scenario == "network" {
				if err := refresh(); err != nil || calls.Load() != 2 {
					t.Fatalf("retry failed: calls=%d err=%v", calls.Load(), err)
				}
			}
		})
	}
}

type deliveryWebhookAtBegin struct {
	TxBeginner
	notify func()
}

func (p deliveryWebhookAtBegin) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := p.TxBeginner.Begin(ctx)
	if err == nil {
		p.notify()
	}
	return tx, err
}

func TestRefreshForDeliveryWaitsForTrailingWebhook(t *testing.T) {
	for _, scenario := range []string{"check_failed", "network_failed", "webhook_during_write"} {
		t.Run(scenario, func(t *testing.T) {
			m, pr := deliveryManager(t)
			var calls atomic.Int32
			retry := make(chan struct{})
			second := make(chan struct{})
			webhook := func() { m.Enqueue(pr.InstallationID, pr.RepoOwner, pr.RepoName, pr.PrNumber) }
			if scenario == "webhook_during_write" {
				m.pool = deliveryWebhookAtBegin{m.pool, webhook}
			}
			m.fetch = func(ctx context.Context, _ *Client, _ int64, _, _ string, _ int32) (*PRSnapshot, error) {
				snap := deliverySuccess("A")
				switch calls.Add(1) {
				case 1:
					// A new check event arrives while this response is already in flight.
					if scenario != "webhook_during_write" {
						webhook()
					}
				case 2:
					close(second)
					select {
					case <-retry:
					case <-ctx.Done():
						return nil, ctx.Err()
					}
					if scenario != "check_failed" {
						return nil, errors.New("trailing refresh offline")
					}
					snap.RollupState = "FAILURE"
					snap.Contexts[0].Conclusion = "failure"
				default:
					t.Error("multiple trailing refreshes")
				}
				return snap, nil
			}
			m.Start(t.Context())
			ctx, cancel := context.WithTimeout(t.Context(), 3*time.Second)
			defer cancel()
			result := make(chan error, 1)
			go func() { result <- m.RefreshForDelivery(ctx, pr.ID, "A", pr.SnapshotFetchedAt.Time) }()
			select {
			case <-second:
			case <-ctx.Done():
				t.Fatal(ctx.Err())
			}
			select {
			case err := <-result:
				t.Fatalf("admission resumed while a newer webhook was pending: %v", err)
			case <-time.After(50 * time.Millisecond):
			}
			assertNoNewSnapshot := func() {
				t.Helper()
				row, err := m.queries.GetGitHubPullRequestByID(ctx, pr.ID)
				if err != nil || !row.SnapshotFetchedAt.Time.Equal(pr.SnapshotFetchedAt.Time) {
					t.Errorf("superseded success visible to concurrent admission: %v", err)
				}
			}
			assertNoNewSnapshot()
			close(retry)
			err := <-result
			if scenario != "check_failed" {
				if err == nil {
					t.Fatal("admission resumed after trailing fetch failed")
				}
				assertNoNewSnapshot()
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			row, err := m.queries.GetGitHubPullRequestByID(ctx, pr.ID)
			if err != nil || row.ChecksRollupState.String != "FAILURE" {
				t.Fatalf("latest result unavailable: %v", err)
			}
		})
	}
}

func TestRefreshForDeliveryViewDoesNotSupersedeEvidence(t *testing.T) {
	m, pr := deliveryManager(t)
	var calls atomic.Int32
	second := make(chan struct{})
	m.fetch = func(ctx context.Context, _ *Client, _ int64, _, _ string, _ int32) (*PRSnapshot, error) {
		if calls.Add(1) == 1 {
			m.MaybeEnqueueOnView(pr.InstallationID, pr.RepoOwner, pr.RepoName, pr.PrNumber, pr.SnapshotFetchedAt.Time, true)
			return deliverySuccess("A"), nil
		}
		close(second)
		return nil, errors.New("optional view refresh failed")
	}
	m.Start(t.Context())
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Second)
	defer cancel()
	if err := m.RefreshForDelivery(ctx, pr.ID, "A", pr.SnapshotFetchedAt.Time); err != nil {
		t.Fatal(err)
	}
	select {
	case <-second:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	row, err := m.queries.GetGitHubPullRequestByID(ctx, pr.ID)
	if err != nil || !row.SnapshotFetchedAt.Time.After(pr.SnapshotFetchedAt.Time) {
		t.Fatalf("view discarded valid snapshot: %v", err)
	}
}
