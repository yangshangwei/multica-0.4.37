package service

import (
	"context"
	"encoding/json"
	"errors"
	"html"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/text"
)

func (s *CollaborationService) projectInformationNotification(ctx context.Context, q *db.Queries, notification db.CollaborationNotification, view *CollaborationNotificationView, fences map[pgtype.UUID]*informationState) error {
	if notification.Kind != "information_requested" && notification.Kind != "information_returned" || notification.SourceKind != "issue" || notification.SourceID.Valid || notification.IsMention || notification.RunID.Valid {
		return nil
	}
	access, err := s.ResolveIssueAccess(ctx, q, notification.IssueID)
	if err != nil {
		var accessError *CollaborationError
		if errors.As(err, &accessError) && (accessError.Code == "not_found" || accessError.Code == "forbidden") {
			return nil
		}
		return err
	}
	event, err := q.GetCollaborationInformationNotificationEvent(ctx, db.GetCollaborationInformationNotificationEventParams{IssueID: notification.IssueID, EventSeq: notification.EventSeq})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var payload struct {
		HandoffID pgtype.UUID `json:"handoff_id"`
	}
	if event.Kind != notification.Kind || json.Unmarshal(event.Payload, &payload) != nil || !informationUUID(&payload.HandoffID) {
		return nil
	}
	row, err := q.GetCollaborationInformationHandoff(ctx, db.GetCollaborationInformationHandoffParams{IssueID: notification.IssueID, HandoffID: payload.HandoffID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if notification.Kind == "information_requested" && row.Purpose != "information" || notification.Kind == "information_returned" && row.Purpose != "information_return" {
		return nil
	}
	item, err := informationHistoryItem(ctx, q, row)
	if err != nil {
		return err
	}
	if item.Provenance.State != "linked" || item.Provenance.EventID != event.ID {
		return nil
	}
	if _, present := fences[notification.IssueID]; !present {
		fence, err := informationHistoryState(ctx, q, access)
		if err != nil {
			return err
		}
		fences[notification.IssueID] = fence
	}
	view.InformationHandoffID = util.UUIDToPtr(row.ID)
	preview := informationNotificationPreview(row.Note)
	if preview != "" {
		view.InformationPreview = &preview
	}
	return nil
}

// Render text only: link destinations, HTML and Markdown punctuation are not previews.
func informationNotificationPreview(note string) string {
	source := []byte(note)
	root := goldmark.DefaultParser().Parse(text.NewReader(source))
	var out strings.Builder
	_ = ast.Walk(root, func(node ast.Node, entering bool) (ast.WalkStatus, error) {
		if !entering {
			if node.Type() == ast.TypeBlock {
				out.WriteByte(' ')
			}
			return ast.WalkContinue, nil
		}
		switch value := node.(type) {
		case *ast.Text:
			out.Write(value.Segment.Value(source))
			if value.SoftLineBreak() || value.HardLineBreak() {
				out.WriteByte(' ')
			}
		case *ast.String:
			out.Write(value.Value)
		case *ast.AutoLink:
			out.Write(value.Label(source))
		case *ast.CodeBlock, *ast.FencedCodeBlock:
			for i := 0; i < node.Lines().Len(); i++ {
				line := node.Lines().At(i)
				out.Write(line.Value(source))
			}
		case *ast.RawHTML, *ast.HTMLBlock:
			return ast.WalkSkipChildren, nil
		}
		return ast.WalkContinue, nil
	})
	plain := []rune(strings.Join(strings.Fields(html.UnescapeString(out.String())), " "))
	if len(plain) > 240 {
		return string(plain[:239]) + "…"
	}
	return string(plain)
}
