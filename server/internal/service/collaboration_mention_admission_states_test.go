package service

import (
	"encoding/json"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

func mentionAdmissionComment(t *testing.T, f *managedCollaborationFixture, content string) CollaborationCreateCommentParams {
	t.Helper()
	access := mustAccess(t, f.collaborationQueueFixture, f.ctx)
	request := f.request()
	request.ExpectedLifecycleEpoch = access.LifecycleEpoch
	target := queueTarget(t, f.collaborationQueueFixture, f.targetID)
	return CollaborationCreateCommentParams{CollaborationQueueRequest: request, CollaborationCommentInput: CollaborationCommentInput{Content: content},
		TargetVersions: []CollaborationCommentTargetVersion{{TargetID: target.ID, ExpectedTargetEpoch: target.TargetEpoch, ExpectedConfigVersion: target.ConfigVersion}}}
}

func mentionAdmissionStoredComment(t *testing.T, f *managedCollaborationFixture, actor string, p CollaborationCreateCommentParams, r CollaborationCommentReceipt) {
	t.Helper()
	if r.Code != "comment_created" || !r.CommentID.Valid || !r.EventID.Valid || r.EventSeq < 1 ||
		f.fx.Count(t, `SELECT count(*) FROM comment WHERE id=$1 AND issue_id=$2 AND author_id=$3 AND content=$4 AND dispatch_eligible=false
			AND parent_id IS NOT DISTINCT FROM $5::uuid`, r.CommentID, f.issue.Issue.ID, actor, p.Content, p.ParentID) != 1 ||
		f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE id=$1 AND issue_id=$2 AND event_seq=$3 AND actor_user_id=$4
			AND kind='comment_created' AND payload->>'comment_id'=$5 AND payload->>'request_id'=$6`,
			r.EventID, f.issue.Issue.ID, r.EventSeq, actor, util.UUIDToString(r.CommentID), p.RequestID) != 1 {
		t.Fatal("public comment lost its persisted human body/parent/event identity or became ordinary-dispatch eligible")
	}
}

func mentionAdmissionClaim(t *testing.T, f *managedCollaborationFixture, input CollaborationCommentTargetResult, actor, body string, run pgtype.UUID, claim protocol.CollaborationRunClaimResponse) {
	t.Helper()
	if len(claim.Inputs) != 1 || claim.Inputs[0].CommandID != util.UUIDToString(input.CommandID) || claim.Inputs[0].AuthorUserID != actor || claim.Inputs[0].Body != body ||
		claim.Identity.IssueID != util.UUIDToString(f.issue.Issue.ID) || claim.Identity.SessionID != util.UUIDToString(f.issue.SessionID) ||
		claim.Identity.TargetID != util.UUIDToString(input.TargetID) || claim.Identity.ChannelID != util.UUIDToString(input.ChannelID) ||
		claim.Identity.BatchID != util.UUIDToString(input.BatchID) || claim.Identity.RunID != util.UUIDToString(run) || claim.Identity.GroupID == "" ||
		f.fx.Count(t, `SELECT count(*) FROM collaboration_group_input WHERE command_id=$1 AND channel_id=$2 AND batch_id=$3 AND consuming_run_id=$4`,
			input.CommandID, input.ChannelID, input.BatchID, run) != 1 {
		t.Fatal("managed Claim lost the original typed @ command/author/body/target/channel/batch membership")
	}
}

func mentionAdmissionCommands(t *testing.T, f *managedCollaborationFixture) []db.CollaborationCommand {
	t.Helper()
	commands, err := f.svc.Queries.ListCollaborationCommands(f.ctx, f.issue.SessionID)
	if err != nil {
		t.Fatal(err)
	}
	return commands
}

func mentionAdmissionRetainsCommand(commands []db.CollaborationCommand, old db.CollaborationCommand) bool {
	for _, command := range commands {
		if command.ID == old.ID {
			return reflect.DeepEqual(command, old)
		}
	}
	return false
}

func mentionAdmissionSnapshot(t *testing.T, f *managedCollaborationFixture, allowAppend bool) string {
	t.Helper()
	var snapshot map[string]json.RawMessage
	if err := json.Unmarshal([]byte(controlStateSnapshot(t, f.collaborationQueueFixture)), &snapshot); err != nil {
		t.Fatal(err)
	}
	var session map[string]json.RawMessage
	if err := json.Unmarshal(snapshot["session"], &session); err != nil {
		t.Fatal(err)
	}
	delete(session, "event_seq") // Human comment events legitimately advance it.
	encoded, err := json.Marshal(session)
	if err != nil {
		t.Fatal(err)
	}
	snapshot["session"] = encoded
	delete(snapshot, "events")
	if allowAppend {
		// Successful @ changes only staging input and allocation counters here.
		// Every old command is still compared byte-for-byte by the caller.
		delete(snapshot, "commands")
		var channels []map[string]json.RawMessage
		if err := json.Unmarshal(snapshot["channels"], &channels); err != nil {
			t.Fatal(err)
		}
		for _, channel := range channels {
			delete(channel, "next_command_seq")
			delete(channel, "next_batch_seq")
		}
		encoded, err = json.Marshal(channels)
		if err != nil {
			t.Fatal(err)
		}
		snapshot["channels"] = encoded
	} else {
		var batches string
		f.fx.QueryRow(t, `SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.id),'[]'::jsonb)::text
			FROM collaboration_batch b WHERE b.session_id=$1`, f.issue.SessionID).Scan(&batches)
		snapshot["batches"] = json.RawMessage(batches)
	}
	encoded, err = json.Marshal(snapshot)
	if err != nil {
		t.Fatal(err)
	}
	return string(encoded)
}
