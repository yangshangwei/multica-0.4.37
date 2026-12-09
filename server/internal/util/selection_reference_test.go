package util

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// The shared editor test verifies this fixture against an actual Tiptap
// parse/serialize/parse roundtrip. Test the resulting wire text with the real
// server parser, rather than a second JavaScript approximation of its regex.
func TestSelectionReferenceEditorRoundtripDoesNotRouteQuotedMentions(t *testing.T) {
	raw, err := os.ReadFile("testdata/selection-reference.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		SelectedText        string `json:"selectedText"`
		FinalPayload        string `json:"finalPayload"`
		ExplicitInstruction string `json:"explicitInstruction"`
		WithInstruction     string `json:"withInstruction"`
	}
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if fixture.FinalPayload == "" || fixture.SelectedText == "" {
		t.Fatal("editor fixture must contain selected text and serialized payload")
	}
	if len(ParseMentions(fixture.SelectedText)) == 0 {
		t.Fatal("fixture must exercise a routable literal mention before encoding")
	}
	if mentions := ParseMentions(fixture.FinalPayload); len(mentions) != 0 {
		t.Fatalf("quoted material routed %d mentions after the editor roundtrip", len(mentions))
	}
	want := ParseMentions(fixture.ExplicitInstruction)
	if len(want) != 1 {
		t.Fatal("fixture must preserve one explicit instruction target")
	}
	if got := ParseMentions(fixture.WithInstruction); !reflect.DeepEqual(got, want) {
		t.Fatalf("explicit instruction targets = %+v, want %+v", got, want)
	}
}
