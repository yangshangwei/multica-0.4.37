package service

import (
	"context"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
)

func TestConversionPreparationConcurrentOriginalRequest(t *testing.T) {
	for _, operation := range []string{"same_create", "create_after_cancel"} {
		t.Run(operation, func(t *testing.T) {
			f, source, issue := newConversionFixture(t)
			options, err := f.svc.ConversionOptions(f.ctx, source, issue)
			if err != nil {
				t.Fatal(err)
			}
			input := ConversionCreateInput{options["expected_issue_revision"].(string), options["snapshot_token"].(string)}
			var preparation ConversionReceipt
			if operation == "create_after_cancel" {
				preparation, _, err = f.svc.CreateConversionPreparation(f.ctx, source, issue, util.MustParseUUID(uuid.NewString()), input)
				if err != nil {
					t.Fatal(err)
				}
			}
			ctx, cancel := context.WithTimeout(f.ctx, 15*time.Second)
			defer cancel()
			release := make(chan struct{})
			var once sync.Once
			unblock := func() { once.Do(func() { close(release) }) }
			defer unblock()
			barrier := recipientCommitStarter{TxStarter: f.pool, reached: make(chan int, 1), release: release}
			svc := *f.svc
			svc.TxStarter = barrier
			request := util.MustParseUUID(uuid.NewString())
			first := make(chan conversionCommitAnswer, 1)
			go func() {
				var result conversionCommitAnswer
				if operation == "same_create" {
					result.receipt, result.status, result.err = svc.CreateConversionPreparation(ctx, source, issue, request, input)
				} else {
					result.receipt, result.status, result.err = svc.CancelConversionPreparation(ctx, source, issue, request, *preparation.PreparationID, ConversionAdvanceInput{preparation.PreparationRevision})
				}
				first <- result
			}()
			var blocker int
			select {
			case blocker = <-barrier.reached:
			case out := <-first:
				t.Fatalf("first operation did not reach commit: %+v", out)
			case <-ctx.Done():
				t.Fatal(ctx.Err())
			}
			var second conversionCommitAnswer
			done := make(chan error, 1)
			go func() {
				second.receipt, second.status, second.err = f.svc.CreateConversionPreparation(ctx, source, issue, request, input)
				done <- second.err
			}()
			waitWorkflowBlocked(t, &collaborationQueueFixture{collaborationFixture: f}, blocker, done)
			unblock()
			original := <-first
			<-done
			if original.err != nil {
				t.Fatal(original.err)
			}
			if operation == "same_create" {
				if second.err != nil || second.status != 200 {
					t.Fatalf("concurrent create did not replay original: status=%d error=%v", second.status, second.err)
				}
				a, _ := json.Marshal(original.receipt)
				b, _ := json.Marshal(second.receipt)
				if string(a) != string(b) {
					t.Fatal("concurrent create returned a different preparation")
				}
			} else if !collaborationErrorCode(second.err, "idempotency_conflict") {
				t.Fatalf("concurrent different kind did not return identity conflict: status=%d error=%v", second.status, second.err)
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_conversion_operation WHERE actor_user_id=$1 AND source_workspace_id=$2 AND issue_id=$3 AND request_id=$4`, f.creator, source, issue, request) != 1 {
				t.Fatal("concurrent request identity was not unique")
			}
			recovered, status, err := f.svc.ConversionResult(ctx, source, issue, request, pgtype.UUID{}, "")
			if err != nil || status != 200 || recovered.OperationKind != original.receipt.OperationKind {
				t.Fatalf("concurrent conflict changed original recovery: %+v %d %v", recovered, status, err)
			}
		})
	}
}
