package service

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/auth"
)

type ConversionIdentity struct {
	ProtocolVersion   int         `json:"protocol_version"`
	RequestID         pgtype.UUID `json:"request_id"`
	ActorUserID       pgtype.UUID `json:"actor_user_id"`
	SourceWorkspaceID pgtype.UUID `json:"source_workspace_id"`
	IssueID           pgtype.UUID `json:"issue_id"`
}
type ConversionFieldError struct {
	Field string `json:"field"`
	Code  string `json:"code"`
}
type ConversionReceipt struct {
	ConversionIdentity
	OperationKind         string                  `json:"operation_kind,omitempty"`
	Outcome               string                  `json:"outcome,omitempty"`
	Code                  string                  `json:"code"`
	PreparationID         *pgtype.UUID            `json:"preparation_id,omitempty"`
	PreparationRevision   string                  `json:"preparation_revision,omitempty"`
	PreparationState      string                  `json:"preparation_state,omitempty"`
	Mode                  string                  `json:"mode,omitempty"`
	EventID               *pgtype.UUID            `json:"event_id,omitempty"`
	EventSeq              string                  `json:"event_seq,omitempty"`
	IssueRevision         string                  `json:"issue_revision,omitempty"`
	CollaborationRevision string                  `json:"collaboration_revision,omitempty"`
	FieldErrors           *[]ConversionFieldError `json:"field_errors,omitempty"`
}
type ConversionCreateInput struct {
	ExpectedIssueRevision string `json:"expected_issue_revision"`
	SnapshotToken         string `json:"snapshot_token"`
}
type ConversionAdvanceInput struct {
	ExpectedPreparationRevision string `json:"expected_preparation_revision"`
}
type ConversionCommitInput struct {
	ProtocolVersion             int                        `json:"protocol_version"`
	Mode                        string                     `json:"mode"`
	ExpectedIssueRevision       string                     `json:"expected_issue_revision"`
	PreparationID               pgtype.UUID                `json:"preparation_id"`
	ExpectedPreparationRevision string                     `json:"expected_preparation_revision"`
	ConfirmedSnapshotToken      string                     `json:"confirmed_snapshot_token"`
	ShareScope                  string                     `json:"share_scope"`
	SharingConfirmed            bool                       `json:"sharing_confirmed"`
	HandlerUserID               pgtype.UUID                `json:"handler_user_id"`
	AcceptanceFields            map[string]json.RawMessage `json:"acceptance_fields,omitempty"`
}
type ConversionOrigin struct {
	Type      string      `json:"type"`
	ID        pgtype.UUID `json:"id"`
	Name      *string     `json:"name"`
	AvatarURL *string     `json:"avatar_url"`
}
type ConversionTotals struct {
	Description    int   `json:"description"`
	Comments       int   `json:"comments"`
	Files          int   `json:"files"`
	ChildSummaries int   `json:"child_summaries"`
	FileBytes      int64 `json:"file_bytes"`
}
type ConversionDescription struct {
	IssueID     pgtype.UUID `json:"issue_id"`
	Title       string      `json:"title"`
	Description string      `json:"description"`
}
type ConversionComment struct {
	ID            pgtype.UUID      `json:"id"`
	Revision      string           `json:"revision"`
	Author        ConversionOrigin `json:"author"`
	Content       string           `json:"content"`
	Type          string           `json:"type"`
	ParentID      pgtype.UUID      `json:"parent_id"`
	CreatedAt     time.Time        `json:"created_at"`
	UpdatedAt     time.Time        `json:"updated_at"`
	AttachmentIDs []pgtype.UUID    `json:"attachment_ids"`
}
type ConversionFileReference struct {
	Kind string      `json:"kind"`
	ID   pgtype.UUID `json:"id"`
}
type ConversionPreparedFile struct {
	State       string  `json:"state"`
	FailureCode *string `json:"failure_code"`
	ContentPath *string `json:"content_path"`
}
type ConversionFile struct {
	SourceAttachmentID pgtype.UUID               `json:"source_attachment_id"`
	Filename           string                    `json:"filename"`
	ContentType        string                    `json:"content_type"`
	SizeBytes          int64                     `json:"size_bytes"`
	OriginalUploader   ConversionOrigin          `json:"original_uploader"`
	OriginalCreatedAt  time.Time                 `json:"original_created_at"`
	References         []ConversionFileReference `json:"references"`
	Prepared           *ConversionPreparedFile   `json:"prepared"`
}
type conversionSourceFile struct {
	View ConversionFile `json:"view"`
	URL  string         `json:"url"`
}
type ConversionChild struct {
	ID         pgtype.UUID `json:"id"`
	Identifier string      `json:"identifier"`
	Title      string      `json:"title"`
	CanOpen    bool        `json:"can_open"`
}
type conversionSnapshot struct {
	Description   ConversionDescription  `json:"description"`
	Comments      []ConversionComment    `json:"comments"`
	Files         []conversionSourceFile `json:"files"`
	Children      []ConversionChild      `json:"children"`
	IssueRevision string                 `json:"issue_revision"`
	Acceptance    map[string]any         `json:"acceptance"`
}
type conversionToken struct {
	Actor       pgtype.UUID `json:"actor"`
	Source      pgtype.UUID `json:"source"`
	Issue       pgtype.UUID `json:"issue"`
	Digest      string      `json:"digest"`
	Expires     int64       `json:"expires"`
	Preparation pgtype.UUID `json:"preparation"`
	Section     string      `json:"section,omitempty"`
	Offset      int         `json:"offset,omitempty"`
}

func conversionVersion(v string) (int64, error) {
	if v == "" || v[0] == '0' || strings.Trim(v, "0123456789") != "" {
		return 0, collaborationError(400, "invalid_request")
	}
	n, e := strconv.ParseInt(v, 10, 64)
	if e != nil || n < 1 {
		return 0, collaborationError(400, "invalid_request")
	}
	return n, nil
}
func conversionDigest(v any) (string, error) {
	if snap, ok := v.(conversionSnapshot); ok && snap.Acceptance != nil {
		// Responsibility-only settings do not change the fields being shared.
		clone := make(map[string]any, len(snap.Acceptance))
		for k, value := range snap.Acceptance {
			clone[k] = value
		}
		if settings, ok := clone["settings"].(map[string]any); ok {
			clone["settings"] = map[string]any{"acceptance_status": settings["acceptance_status"], "require_priority": settings["require_priority"]}
		}
		snap.Acceptance = clone
		v = snap
	}
	b, e := json.Marshal(v)
	if e != nil {
		return "", e
	}
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:]), nil
}
func signConversionToken(t conversionToken) (string, error) {
	if auth.ValidateJWTSecret(string(auth.JWTSecret())) != nil {
		return "", collaborationError(503, "collaboration_unavailable")
	}
	b, e := json.Marshal(t)
	if e != nil {
		return "", e
	}
	mac := hmac.New(sha256.New, auth.JWTSecret())
	mac.Write([]byte("collaboration-conversion-v1:"))
	mac.Write(b)
	return base64.RawURLEncoding.EncodeToString(b) + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}
func readConversionToken(raw string, actor, source, issue pgtype.UUID) (conversionToken, error) {
	var t conversionToken
	parts := strings.Split(raw, ".")
	if len(parts) != 2 {
		return t, collaborationError(400, "invalid_request")
	}
	b, e := base64.RawURLEncoding.DecodeString(parts[0])
	if e != nil {
		return t, collaborationError(400, "invalid_request")
	}
	sig, e := base64.RawURLEncoding.DecodeString(parts[1])
	if e != nil {
		return t, collaborationError(400, "invalid_request")
	}
	mac := hmac.New(sha256.New, auth.JWTSecret())
	mac.Write([]byte("collaboration-conversion-v1:"))
	mac.Write(b)
	if !hmac.Equal(sig, mac.Sum(nil)) || json.Unmarshal(b, &t) != nil || t.Actor != actor || t.Source != source || t.Issue != issue {
		return t, collaborationError(400, "invalid_request")
	}
	if t.Expires <= time.Now().Unix() {
		return t, collaborationError(409, "preparation_stale")
	}
	return t, nil
}
func DecodeConversionInput(raw []byte, target any) error {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if e := d.Decode(target); e != nil {
		return collaborationError(400, "invalid_request")
	}
	var extra any
	if e := d.Decode(&extra); e != io.EOF {
		return collaborationError(400, "invalid_request")
	}
	return nil
}
