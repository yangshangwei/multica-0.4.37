package service

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// Change the current authority after the consistent read snapshot commits.
// A projection-only implementation would disclose the stale private preview.
type inboxEntryFenceStarter struct {
	TxStarter
	afterCommit func() error
}

type inboxEntryFenceTx struct {
	pgx.Tx
	afterCommit func() error
}

func (s inboxEntryFenceStarter) Begin(ctx context.Context) (pgx.Tx, error) {
	tx, err := s.TxStarter.Begin(ctx)
	if err != nil {
		return nil, err
	}
	return inboxEntryFenceTx{Tx: tx, afterCommit: s.afterCommit}, nil
}

func (tx inboxEntryFenceTx) Commit(ctx context.Context) error {
	if err := tx.Tx.Commit(ctx); err != nil {
		return err
	}
	return tx.afterCommit()
}

func TestUnifiedInboxInformationProjectionRetainsPostCommitReadFence(t *testing.T) {
	for _, mode := range []string{"entry", "window", "legacy"} {
		t.Run(mode, func(t *testing.T) {
			f := newCollaborationHandoffFixture(t)
			id := f.issue.Issue.ID
			if _, err := f.svc.RequestInformation(collaborationContext(f.handler), handoffAsk(t, f, 1, f.creator, "PRIVATE_ENTRY_INFORMATION")); err != nil {
				t.Fatal(err)
			}
			page, err := f.svc.ListNotifications(f.ctx, CollaborationNotificationsQuery{Limit: 100})
			if err != nil {
				t.Fatal(err)
			}
			var anchor pgtype.UUID
			for _, item := range page.Items {
				if item.Kind == "information_requested" {
					anchor = item.ID
					if item.InformationPreview == nil || *item.InformationPreview != "PRIVATE_ENTRY_INFORMATION" || item.InformationHandoffID == nil {
						t.Fatal("fixture never disclosed its authorized information target")
					}
				}
			}
			if !anchor.Valid {
				t.Fatal("information notification fixture missing")
			}
			positive, err := f.svc.UnifiedInboxEntry(f.ctx, pgtype.UUID{})
			if err != nil || positive.Collaboration.NewestActive == nil || positive.Collaboration.NewestActive.Notification.InformationPreview == nil {
				t.Fatalf("entry projection lost authorized information: %+v %v", positive, err)
			}
			window, err := f.svc.NotificationWindow(f.ctx, CollaborationNotificationWindowQuery{Limit: 1, View: "unread", AnchorID: anchor})
			if err != nil || len(window.Items) != 1 || window.Items[0].InformationPreview == nil {
				t.Fatalf("window lost authorized information: %+v %v", window, err)
			}
			hits := 0
			f.svc.TxStarter = inboxEntryFenceStarter{TxStarter: f.pool, afterCommit: func() error {
				hits++
				_, err := f.pool.Exec(f.ctx, "UPDATE issue_collaboration SET revision=revision+1 WHERE issue_id=$1", id)
				return err
			}}
			switch mode {
			case "entry":
				result, readErr := f.svc.UnifiedInboxEntry(f.ctx, pgtype.UUID{})
				err = readErr
				if result.Collaboration.NewestActive != nil || result.Collaboration.OldestUnread != nil {
					t.Fatal("failed entry fence retained private candidates")
				}
			case "window":
				result, readErr := f.svc.NotificationWindow(f.ctx, CollaborationNotificationWindowQuery{Limit: 1, View: "unread", Position: window.PositionCursor})
				err = readErr
				if len(result.Items) != 0 {
					t.Fatal("failed window fence retained private rows")
				}
			default:
				_, err = f.svc.ListNotifications(f.ctx, CollaborationNotificationsQuery{Limit: 100})
			}
			if hits != 1 || !collaborationErrorCode(err, "information_context_changed") {
				t.Fatalf("post-commit authority change was not fenced: hits=%d err=%v", hits, err)
			}
		})
	}
}
