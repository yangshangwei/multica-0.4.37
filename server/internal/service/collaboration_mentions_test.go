package service

import (
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/util"
)

func TestCollaborationMentionParserKeepsTypedIdentityAndExplicitTargets(t *testing.T) {
	const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	content := "[@person](mention://member/" + id + ") [@all](mention://all/all) " +
		"[@agent](mention://agent/" + id + ") [@again](mention://agent/" + strings.ToUpper(id) + ") " +
		"[@squad](mention://squad/" + id + ")"
	mentions := parseCollaborationMentions(content)
	if !mentions.All || !mentions.People[util.MustParseUUID(id)] || len(mentions.People) != 1 {
		t.Fatalf("lost independent human mentions: %+v", mentions)
	}
	if len(mentions.Targets) != 2 || mentions.Targets[0].Kind != collaboration.TargetAgent || mentions.Targets[1].Kind != collaboration.TargetSquad ||
		mentions.Targets[0].ResourceID != mentions.Targets[1].ResourceID {
		t.Fatalf("typed targets must deduplicate UUID case while preserving agent/squad roles: %+v", mentions.Targets)
	}
}

func TestCollaborationMentionParserLeavesPlainNamesAndUnresolvedTargetsInert(t *testing.T) {
	for _, content := range []string{"@AI @person", "[@AI](mention://agent/-)", "[@all](mention://all/aaaaaaaa)", "[issue](mention://issue/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa)"} {
		mentions := parseCollaborationMentions(content)
		if mentions.All || len(mentions.People) != 0 || len(mentions.Targets) != 0 {
			t.Fatalf("unresolved content gained authority: %+v", mentions)
		}
	}
}

func TestCollaborationCommentPreviewIsReadOnlyAndKeepsIndependentPeopleAndTargets(t *testing.T) {
	f := newCollaborationQueueFixture(t)
	target := queueTarget(t, f, f.targetID)
	input := CollaborationCommentInput{Content: "[@H](mention://member/" + f.handler + ") [@A](mention://agent/" + util.UUIDToString(target.ResourceID) + ")"}
	before := f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, f.issue.Issue.ID)
	preview, err := f.svc.PreviewComment(f.ctx, f.issue.Issue.ID, input)
	if err != nil || len(preview.Targets) != 0 || len(preview.Recipients) != 1 || preview.Recipients[0].Recipient.UserID != util.MustParseUUID(f.handler) {
		t.Fatalf("human preview: %+v %v", preview, err)
	}
	input.SuppressedTargetIDs = []pgtype.UUID{target.ID}
	if _, err = f.svc.PreviewComment(f.ctx, f.issue.Issue.ID, input); !collaborationErrorCode(err, collaborationAIRemoved) {
		t.Fatalf("retired preview accepted: %v", err)
	}
	if f.fx.Count(t, `SELECT count(*) FROM collaboration_command WHERE session_id=$1`, f.issue.SessionID) != 0 || f.fx.Count(t, `SELECT count(*) FROM collaboration_event WHERE issue_id=$1`, f.issue.Issue.ID) != before {
		t.Fatal("preview wrote execution or audit")
	}

}

func TestCollaborationCommentPreviewDoesNotPromoteSourceMembershipToExecution(t *testing.T) {
	f := newCollaborationQueueFixture(t)
	target := queueTarget(t, f, f.targetID)
	f.fx.Member(t, f.workspace, f.outsider, "member")
	preview, err := f.svc.PreviewComment(collaborationContext(f.outsider), f.issue.Issue.ID, CollaborationCommentInput{Content: "[@A](mention://agent/" + util.UUIDToString(target.ResourceID) + ")"})
	if err != nil || len(preview.Targets) != 0 || preview.WriteContext != nil {
		t.Fatalf("source member preview: %+v %v", preview, err)
	}
}
