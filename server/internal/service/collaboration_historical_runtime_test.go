package service

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/multica-ai/multica/server/pkg/redact"
)

// These helpers import historical facts into the isolated fixture. They never
// call retired writers and cannot be used by production execution paths.
func seedHistoricalPermit(t *testing.T, f *managedCollaborationFixture, runID pgtype.UUID, p protocol.CollaborationRunPermitRequest) protocol.CollaborationRunPermitResponse {
	t.Helper()
	token, hash, err := newCollaborationCapability(CollaborationBusinessTokenPrefix)
	if err != nil {
		t.Fatal(err)
	}
	run, err := f.svc.Queries.GetCollaborationRuntimeRun(f.ctx, runID)
	if err != nil {
		t.Fatal(err)
	}
	columns := testutil.Cols{"run_id": runID, "attempt_seq": 1, "attempt_nonce": p.AttemptNonce, "claim_generation": run.ClaimGeneration, "containment": run.Containment.String}
	if p.LaunchDescriptor != nil {
		raw, _ := json.Marshal(p.LaunchDescriptor)
		columns["launch_descriptor"] = raw
	}
	f.fx.InsertNoID(t, "collaboration_attempt", columns, "run_id=$1", runID)
	if err = f.svc.Queries.CreateCollaborationBusinessCapability(f.ctx, db.CreateCollaborationBusinessCapabilityParams{RunID: runID, AttemptSeq: 1, TokenHash: hash, TokenCiphertext: []byte("fixture-only")}); err != nil {
		t.Fatal(err)
	}
	f.fx.Exec(t, `UPDATE collaboration_run SET authorized_attempt_seq=1,progress_state='launch_authorized' WHERE id=$1`, runID)
	return protocol.CollaborationRunPermitResponse{ProtocolVersion: p.ProtocolVersion, Identity: p.Identity, AttemptSeq: "1", AttemptNonce: p.AttemptNonce, BusinessToken: token}
}

func seedHistoricalOutcome(t *testing.T, f *managedCollaborationFixture, runID pgtype.UUID, p protocol.CollaborationRunOutcome) {
	t.Helper()
	raw, err := json.Marshal(collaborationStoredOutcome{CollaborationRunOutcome: p})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.svc.Queries.CreateCollaborationBusinessEvent(f.ctx, db.CreateCollaborationBusinessEventParams{IssueID: f.issue.Issue.ID, RunID: runID, EventID: p.EventID, Kind: "outcome", Payload: raw}); err != nil {
		t.Fatal(err)
	}
	incomplete := p.Record != nil && p.Record.Completeness == "partial"
	f.fx.Exec(t, `UPDATE collaboration_run SET business_outcome=$2,recording_incomplete=$3 WHERE id=$1`, runID, p.Outcome, incomplete)
}

func seedHistoricalRuntimeComment(t *testing.T, f *managedCollaborationFixture, runID pgtype.UUID, p CollaborationRuntimeCommentParams) CollaborationRuntimeCommentReceipt {
	t.Helper()
	run, err := f.svc.Queries.GetCollaborationRuntimeRun(f.ctx, runID)
	if err != nil {
		t.Fatal(err)
	}
	if !p.CommentID.Valid {
		p.CommentID = util.MustParseUUID(uuid.NewString())
	}
	_, err = f.svc.Queries.CreateCollaborationRuntimeComment(f.ctx, db.CreateCollaborationRuntimeCommentParams{ID: p.CommentID, IssueID: f.issue.Issue.ID, WorkspaceID: f.issue.Issue.WorkspaceID, AuthorID: run.AgentID, ParentID: p.ParentID, Content: p.Content})
	if err != nil {
		t.Fatal(err)
	}
	receipt := CollaborationRuntimeCommentReceipt{CommentID: p.CommentID, RunIDs: []pgtype.UUID{}}
	raw, _ := json.Marshal(collaborationRuntimeCommentEvent{Input: collaborationRuntimeCommentInput{CollaborationRuntimeCommentParams: p}, Receipt: receipt})
	if _, err = f.svc.Queries.CreateCollaborationBusinessEvent(f.ctx, db.CreateCollaborationBusinessEventParams{IssueID: f.issue.Issue.ID, RunID: runID, EventID: "comment:" + util.UUIDToString(p.CommentID), Kind: "comment", Payload: raw}); err != nil {
		t.Fatal(err)
	}
	return receipt
}

func seedHistoricalCheckpoint(t *testing.T, f *managedCollaborationFixture, run pgtype.UUID, p protocol.CollaborationRecordingCheckpoint) {
	t.Helper()
	p.Messages = append([]protocol.CollaborationRecordedMessage(nil), p.Messages...)
	for i := range p.Messages {
		p.Messages[i].Body = redact.Text(p.Messages[i].Body)
	}
	raw, _ := json.Marshal(p)
	if _, err := f.svc.Queries.CreateCollaborationBusinessEvent(f.ctx, db.CreateCollaborationBusinessEventParams{IssueID: f.issue.Issue.ID, RunID: run, EventID: checkpointKey(p), Kind: "record_checkpoint", Payload: raw}); err != nil {
		t.Fatal(err)
	}
}
