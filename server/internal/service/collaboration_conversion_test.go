package service

import (
	"context"
	"io"
	"strings"
	"testing"

	"github.com/multica-ai/multica/server/internal/storage"
)

type conversionStoreProbe struct{ storage.Storage }

func (conversionStoreProbe) KeyFromURL(raw string) string { return raw[strings.LastIndex(raw, "/")+1:] }
func (conversionStoreProbe) ObjectURL(key string) string {
	return "https://files.example.test/uploads/" + key
}
func (conversionStoreProbe) GetReader(context.Context, string) (io.ReadCloser, error) {
	panic("validation must not read bytes")
}
func TestCollaborationConversionStorageRejectsForeignBasename(t *testing.T) {
	for _, raw := range []string{"https://attacker.test/uploads/a.png", "https://files.example.test/uploads/a.png?secret=x", "https://files.example.test/elsewhere/a.png", "https://user:pass@files.example.test/uploads/a.png", "https://files.example.test/uploads/../a.png", "https://files.example.test/uploads/a.png#x"} {
		if _, e := conversionStorageKey(conversionStoreProbe{}, raw); e == nil {
			t.Errorf("accepted unowned object %q", raw)
		}
	}
	if key, e := conversionStorageKey(conversionStoreProbe{}, "https://files.example.test/uploads/a.png"); e != nil || key != "a.png" {
		t.Fatalf("owned object refused: %q %v", key, e)
	}
}
func TestCollaborationConversionVersionPreservesInt64(t *testing.T) {
	for _, raw := range []string{"1", "9007199254740993", "9223372036854775807"} {
		if _, e := conversionVersion(raw); e != nil {
			t.Fatalf("valid revision %s: %v", raw, e)
		}
	}
	for _, raw := range []string{"", "0", "01", "-1", "+1", "1.0", "1e3", "9223372036854775808", " 1"} {
		if _, e := conversionVersion(raw); e == nil {
			t.Errorf("accepted revision %q", raw)
		}
	}
}
func TestCollaborationConversionInputRejectsTrailingAndUnknown(t *testing.T) {
	for _, raw := range []string{`{"expected_preparation_revision":"1","extra":true}`, `{"expected_preparation_revision":"1"} {}`, `{"expected_preparation_revision":"1"} invalid`} {
		var input ConversionAdvanceInput
		if e := DecodeConversionInput([]byte(raw), &input); e == nil {
			t.Errorf("accepted malformed input %s", raw)
		}
	}
}

func TestCollaborationConversionProjectionExactDestination(t *testing.T) {
	source := "https://files.example.test/uploads/a.png"
	target := "/api/collaboration/issues/i/attachments/f/content"
	text := "![old](" + source + ") and https://evil.test/a.png"
	got := projectConversionMarkdown(text, map[string]string{source: target})
	if got != "![old]("+target+") and https://evil.test/a.png" {
		t.Fatalf("unsafe mapping %s", got)
	}
}
