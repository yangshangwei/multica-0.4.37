package service

import (
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func squadBudgetDeliveredFile(t *testing.T, f *managedCollaborationFixture, body string) CollaborationAttachmentView {
	t.Helper()
	p := attachmentUploadParams(f.collaborationFixture)
	p.SourceWorkspaceID, p.IssueID, p.Data = pgtype.UUID{}, f.issue.Issue.ID, []byte(body)
	file, err := f.svc.UploadAttachmentDraft(f.ctx, p)
	if err != nil {
		t.Fatal(err)
	}
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment WHERE id=$1`, file.ID)
	f.fx.Cleanup(t, `DELETE FROM collaboration_attachment_reference WHERE attachment_id=$1`, file.ID)
	if _, err = f.svc.DeliverAttachments(f.ctx, CollaborationAttachmentDelivery{IssueID: f.issue.Issue.ID, DraftID: &p.DraftID,
		AttachmentIDs: []pgtype.UUID{file.ID}, RequestID: uuid.NewString()}); err != nil {
		t.Fatal(err)
	}
	return file
}
