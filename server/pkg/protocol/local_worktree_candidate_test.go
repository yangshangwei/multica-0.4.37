package protocol

import (
	"strings"
	"testing"
)

func TestDeliveryVerificationTargetValid(t *testing.T) {
	target := DeliveryVerificationTarget{SourceTaskID: "22222222-2222-4222-8222-222222222222", ResourceID: "33333333-3333-4333-8333-333333333333", Candidate: LocalWorktreeCandidate{BaseCommit: strings.Repeat("a", 40), Commit: strings.Repeat("b", 40), Tree: strings.Repeat("c", 40)}}
	if !target.Valid() || (*DeliveryVerificationTarget)(nil).Valid() {
		t.Fatal("unexpected delivery verification validity")
	}
	for _, bad := range []string{"", "00000000-0000-0000-0000-000000000000", "not-a-uuid", "11111111-1111-4111-8111-AAAAAAAAAAAA"} {
		next := target
		next.SourceTaskID = bad
		if next.Valid() {
			t.Fatalf("accepted source %q", bad)
		}
		next = target
		next.ResourceID = bad
		if next.Valid() {
			t.Fatalf("accepted resource %q", bad)
		}
	}
	target.Candidate.Tree = "short"
	if target.Valid() {
		t.Fatal("accepted invalid candidate")
	}
}
