package service

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/realtime"
	"github.com/multica-ai/multica/server/internal/util"
)

func TestConversionCommitLostResponseAndOutboxRetryDoNotDuplicateAssignment(t *testing.T) {
	for _, self := range []bool{false, true} {
		t.Run(map[bool]string{false: "external_recipient", true: "self"}[self], func(t *testing.T) {
			f, issue, input := conversionCommitFixture(t, false)
			source := util.MustParseUUID(f.workspace)
			if self {
				input.HandlerUserID = util.MustParseUUID(f.creator)
			}
			request := util.MustParseUUID(uuid.NewString())
			svc := *f.svc
			svc.TxStarter = &queueFaultStarter{TxStarter: f.pool, lostCommit: true}
			if _, _, err := svc.CommitConversion(f.ctx, source, issue, request, input); err == nil {
				t.Fatal("fault did not lose the committed response")
			}
			recovered, status, err := f.svc.ConversionResult(f.ctx, source, issue, request, pgtype.UUID{}, "")
			if err != nil || status != 200 || recovered.Outcome != "converted" {
				t.Fatalf("original committed result not recovered: %+v %d %v", recovered, status, err)
			}
			replayed, status, err := f.svc.CommitConversion(f.ctx, source, issue, request, input)
			if err != nil || status != 200 {
				t.Fatalf("exact replay: %+v %d %v", replayed, status, err)
			}
			a, _ := json.Marshal(recovered)
			b, _ := json.Marshal(replayed)
			if string(a) != string(b) {
				t.Fatal("response recovery/replay changed the result")
			}
			publisher := &collaborationPublisher{failScope: realtime.ScopeWorkspace}
			worker := &CollaborationRealtime{Queries: f.svc.Queries, TxStarter: f.pool, Publisher: publisher}
			if _, err := worker.DeliverPending(f.ctx, 100); err == nil {
				t.Fatal("source relay failure was not retained")
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1 AND outbox_state='pending'`, issue) != 1 {
				t.Fatal("failed relay lost original outbox event")
			}
			publisher.failScope = ""
			if _, err := worker.DeliverPending(f.ctx, 100); err != nil {
				t.Fatal(err)
			}
			before := len(publisher.frames)
			if count, err := worker.DeliverPending(f.ctx, 100); err != nil || count != 0 || before != len(publisher.frames) {
				t.Fatalf("delivered conversion event repeated: %d %v", count, err)
			}
			var sourceEvent string
			sourceAttempts := 0
			for _, frame := range publisher.frames {
				if frame.scope == realtime.ScopeWorkspace && frame.id == f.workspace {
					if sourceEvent != "" && sourceEvent != frame.event || string(frame.data) != `{"type":"collaboration:workbench_changed","payload":{}}` {
						t.Fatal("retry changed source delivery identity or exposed task content")
					}
					sourceEvent = frame.event
					sourceAttempts++
				}
			}
			if sourceAttempts != 2 {
				t.Fatalf("source retry not observed: %d", sourceAttempts)
			}
			wantNotifications, wantParticipants := 1, 2
			if self {
				wantNotifications, wantParticipants = 0, 1
			}
			if f.fx.Count(t, `SELECT count(*) FROM collaboration_notification WHERE issue_id=$1`, issue) != wantNotifications || f.fx.Count(t, `SELECT count(*) FROM issue_participant WHERE issue_id=$1`, issue) != wantParticipants || f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, issue) != 1 || f.fx.Count(t, `SELECT count(*) FROM agent_task_queue WHERE issue_id=$1`, issue) != 0 {
				t.Fatal("recovery or outbox retry duplicated assignment, participation or execution")
			}
			if f.fx.Count(t, `SELECT count(*) FROM member WHERE workspace_id=$1 AND user_id=$2`, source, f.handler) != 0 {
				t.Fatal("dispatch enrolled the external handler into the source workspace")
			}
		})
	}
}
