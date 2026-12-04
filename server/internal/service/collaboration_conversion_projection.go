package service

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type ConversionImportOrigin struct {
	SourceAttachmentID pgtype.UUID      `json:"source_attachment_id"`
	OriginalUploader   ConversionOrigin `json:"original_uploader"`
	OriginalCreatedAt  time.Time        `json:"original_created_at"`
}

func conversionImportedProjection(ctx context.Context, q *db.Queries, issue pgtype.UUID) (map[string]string, map[pgtype.UUID]*ConversionImportOrigin, error) {
	rows, e := q.ListConversionImportedFiles(ctx, issue)
	if e != nil {
		return nil, nil, e
	}
	links := map[string]string{}
	origins := map[pgtype.UUID]*ConversionImportOrigin{}
	for _, r := range rows {
		var snap conversionSnapshot
		if e = json.Unmarshal(r.Snapshot, &snap); e != nil {
			return nil, nil, e
		}
		for _, f := range snap.Files {
			if f.View.SourceAttachmentID != r.SourceAttachmentID {
				continue
			}
			target := "/api/collaboration/issues/" + util.UUIDToString(issue) + "/attachments/" + util.UUIDToString(r.TargetAttachmentID) + "/content"
			links[f.URL] = target
			links["/api/attachments/"+util.UUIDToString(r.SourceAttachmentID)+"/content"] = target
			links["/api/attachments/"+util.UUIDToString(r.SourceAttachmentID)+"/download"] = target
			origins[r.TargetAttachmentID] = &ConversionImportOrigin{r.SourceAttachmentID, f.View.OriginalUploader, f.View.OriginalCreatedAt}
		}
	}
	return links, origins, nil
}

// Replace only exact Markdown destinations; arbitrary text or foreign URLs with
// matching basenames retain their original bytes. Stored historical text stays.
func projectConversionMarkdown(content string, links map[string]string) string {
	for old, target := range links {
		content = strings.ReplaceAll(content, "]("+old+")", "]("+target+")")
		content = strings.ReplaceAll(content, "](<"+old+">)", "](<"+target+">)")
		titled := regexp.MustCompile(`(\]\(<?)` + regexp.QuoteMeta(old) + `(>?[ \t]+["'])`)
		content = titled.ReplaceAllStringFunc(content, func(match string) string { return strings.Replace(match, old, target, 1) })
		reference := regexp.MustCompile(`(?m)^([ \t]{0,3}\[[^\]\n]+\]:[ \t]*<?)` + regexp.QuoteMeta(old) + `(>?)([ \t]*(?:["'].+)?$)`)
		content = reference.ReplaceAllStringFunc(content, func(match string) string { return strings.Replace(match, old, target, 1) })
	}
	return content
}
func ProjectConversionDescription(ctx context.Context, q *db.Queries, issue pgtype.UUID, content string) (string, error) {
	links, _, e := conversionImportedProjection(ctx, q, issue)
	if e != nil {
		return "", e
	}
	return projectConversionMarkdown(content, links), nil
}
