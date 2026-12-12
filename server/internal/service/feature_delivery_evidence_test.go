package service

import (
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestDeliveryReportRequiresOneExplicitResult(t *testing.T) {
	commit := strings.Repeat("a", 40)
	good := `{"commit":"` + commit + `","verdict":"pass","command":"go test ./...","passed":2,"failed":0,"skipped":0}`
	block := func(body string) string { return "Evidence\n\n```multica-delivery\n" + body + "\n```" }
	for _, tc := range []struct {
		name, report string
		ok           bool
	}{
		{"complete", block(good), true}, {"prose", "everything passed", false},
		{"two reports", block(good) + "\n" + block(good), false},
		{"missing failure count", block(strings.Replace(good, `"failed":0,`, "", 1)), false},
		{"no tests", block(strings.Replace(good, `"passed":2`, `"passed":0`, 1)), false},
		{"old revision", block(strings.Replace(good, commit, strings.Repeat("b", 40), 1)), false},
		{"skipped", block(strings.Replace(good, `"skipped":0`, `"skipped":1`, 1)), false},
		{"duplicate key", block(strings.Replace(good, `"failed":0`, `"failed":3,"failed":0`, 1)), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			report := parseFeatureReport(tc.report, "qa-engineer", commit)
			if (report != nil && report.Verdict == "pass") != tc.ok {
				t.Fatalf("unexpected result: %+v", report)
			}
		})
	}
}

func TestFeatureDeliveryRequiredChecks(t *testing.T) {
	t.Setenv("MULTICA_FEATURE_DELIVERY_GITHUB_REPOSITORY", "acme/retry")
	t.Setenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS", "unit,compat")
	now := time.Now()
	sha := strings.Repeat("a", 40)
	entry := db.ListFeatureDeliveryChecksRow{
		ID: testUUID(1), RepoOwner: "acme", RepoName: "retry", HeadSha: sha, SnapshotHeadSha: sha, SnapshotComplete: true,
		SnapshotFetchedAt: pgtype.Timestamptz{Time: now, Valid: true}, Name: pgtype.Text{String: "unit", Valid: true},
		Status: pgtype.Text{String: "completed", Valid: true}, Conclusion: pgtype.Text{String: "success", Valid: true},
		DetailsUrl: pgtype.Text{String: "https://example.invalid/run/23", Valid: true}, IsStatusContext: pgtype.Bool{Valid: true},
	}
	for _, kind := range []string{"ok", "skipped", "neutral", "failure", "queued", "incomplete", "old SHA", "unlinked", "duplicate", "missing", "wrong repo", "mixed PR", "no configuration", "stale"} {
		t.Run(kind, func(t *testing.T) {
			other := entry
			other.Name.String = "compat"
			switch kind {
			case "skipped", "neutral", "failure":
				other.Conclusion.String = kind
			case "queued":
				other.Status.String = "queued"
			case "incomplete":
				other.SnapshotComplete = false
			case "old SHA":
				other.SnapshotHeadSha = strings.Repeat("b", 40)
			case "unlinked":
				other.DetailsUrl = pgtype.Text{}
			case "missing":
				other.Name.String = "lint"
			case "wrong repo":
				other.RepoName = "other"
			case "mixed PR":
				other.ID = testUUID(2)
			case "no configuration":
				t.Setenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS", "")
			case "stale":
				other.SnapshotFetchedAt.Time = now.Add(-time.Hour)
			}
			rows := []db.ListFeatureDeliveryChecksRow{entry, other}
			if kind == "duplicate" {
				rows = append(rows, other)
			}
			if got := deliveryChecksPassed(rows, sha, now); got != (kind == "ok") {
				t.Fatalf("admission=%v", got)
			}
		})
	}
}
