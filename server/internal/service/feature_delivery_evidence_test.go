package service

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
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

func TestDeliveryReportSupportsSpecialistGateRoles(t *testing.T) {
	commit := strings.Repeat("a", 40)
	passBlock := "Evidence\n\n```multica-delivery\n{\"commit\":\"" + commit + "\",\"verdict\":\"pass\",\"must_fix\":[],\"resolved\":[\"F1\"]}\n```"
	failBlock := "Evidence\n\n```multica-delivery\n{\"commit\":\"" + commit + "\",\"verdict\":\"fail\",\"must_fix\":[\"F2\"],\"resolved\":[]}\n```"
	badPass := "Evidence\n\n```multica-delivery\n{\"commit\":\"" + commit + "\",\"verdict\":\"pass\",\"must_fix\":[\"F2\"],\"resolved\":[]}\n```"

	for _, role := range []string{
		"code-reviewer",
		"security-reviewer",
		"migration-reviewer",
		"experience-validation-engineer",
		"agent-evaluator",
	} {
		t.Run(role, func(t *testing.T) {
			if r := parseFeatureReport(passBlock, role, commit); r == nil || r.Verdict != "pass" || len(r.Resolved) != 1 || r.Resolved[0] != "F1" {
				t.Fatalf("pass report rejected: %+v", r)
			}
			if r := parseFeatureReport(failBlock, role, commit); r == nil || r.Verdict != "fail" || len(r.MustFix) != 1 || r.MustFix[0] != "F2" {
				t.Fatalf("fail report rejected: %+v", r)
			}
			if r := parseFeatureReport(badPass, role, commit); r != nil {
				t.Fatalf("inconsistent pass with open must_fix accepted: %+v", r)
			}
		})
	}
	if r := parseFeatureReport(passBlock, "implementer", commit); r != nil {
		t.Fatalf("non-verifier role accepted: %+v", r)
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
			target := protocol.DeliveryVerificationTarget{Candidate: protocol.LocalWorktreeCandidate{Commit: sha}}
			if got := checkDeliverySnapshot(t.Context(), db.Issue{}, target, rows, now) == nil; got != (kind == "ok") {
				t.Fatalf("admission=%v", got)
			}
		})
	}
}

func TestFeatureDeliveryCheckDecisions(t *testing.T) {
	t.Setenv("MULTICA_FEATURE_DELIVERY_GITHUB_REPOSITORY", "acme/retry")
	t.Setenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS", "unit")
	now := time.Now()
	sha := strings.Repeat("a", 40)
	issue := db.Issue{ID: testUUID(2), ProjectID: testUUID(3), Revision: 12}
	target := protocol.DeliveryVerificationTarget{
		SourceTaskID: "aaaa2222-1111-4000-8000-000000000001", ResourceID: "aaaa2222-1111-4000-8000-000000000002",
		Candidate: protocol.LocalWorktreeCandidate{BaseCommit: strings.Repeat("b", 40), Commit: sha, Tree: strings.Repeat("c", 40)},
	}
	row := db.ListFeatureDeliveryChecksRow{
		ID: testUUID(1), RepoOwner: "ACME", RepoName: "retry", HeadSha: sha, SnapshotHeadSha: sha, SnapshotComplete: true,
		SnapshotFetchedAt: pgtype.Timestamptz{Time: now.Add(-15 * time.Minute), Valid: true}, Name: pgtype.Text{String: "unit", Valid: true},
		Status: pgtype.Text{String: "completed", Valid: true}, Conclusion: pgtype.Text{String: "success", Valid: true},
		DetailsUrl: pgtype.Text{String: "https://example.invalid/test", Valid: true}, IsStatusContext: pgtype.Bool{Valid: true},
	}
	for _, tc := range []struct {
		scenario, reason string
		refresh          bool
	}{
		{"boundary", "", false}, {"expired", "stale", true}, {"absent", "stale", true},
		{"ambiguous expired", "unverified", false}, {"wrong repo expired", "unverified", false}, {"wrong head expired", "head_changed", false},
		{"missing PR", "missing", false}, {"missing check", "missing", false}, {"missing url", "missing", false},
		{"skipped", "failed", false}, {"neutral", "failed", false}, {"failure", "failed", false}, {"queued", "pending", false}, {"in_progress", "pending", false},
		{"duplicate", "unverified", false}, {"future", "unverified", false}, {"incomplete", "stale", true}, {"old snapshot head", "stale", true},
		{"invalid configuration", "unverified", false}, {"status context", "unverified", false},
	} {
		t.Run(tc.scenario, func(t *testing.T) {
			rows := []db.ListFeatureDeliveryChecksRow{row}
			r := &rows[0]
			if strings.Contains(tc.scenario, "expired") {
				r.SnapshotFetchedAt.Time = r.SnapshotFetchedAt.Time.Add(-time.Nanosecond)
			}
			switch tc.scenario {
			case "absent":
				r.SnapshotFetchedAt = pgtype.Timestamptz{}
				r.SnapshotHeadSha = ""
				r.SnapshotComplete = false
				r.Name = pgtype.Text{}
			case "ambiguous expired":
				rows = append(rows, row)
				rows[1].ID = testUUID(4)
			case "wrong repo expired":
				r.RepoName = "other"
			case "wrong head expired":
				r.HeadSha = strings.Repeat("b", 40)
			case "old snapshot head":
				r.SnapshotHeadSha = strings.Repeat("b", 40)
			case "missing PR":
				rows = nil
			case "missing check":
				r.Name = pgtype.Text{}
			case "missing url":
				r.DetailsUrl = pgtype.Text{}
			case "skipped", "neutral", "failure":
				r.Conclusion.String = tc.scenario
			case "queued", "in_progress":
				r.Status.String = tc.scenario
				r.Conclusion = pgtype.Text{}
			case "duplicate":
				rows = append(rows, row)
			case "future":
				r.SnapshotFetchedAt.Time = now.Add(time.Second)
			case "incomplete":
				r.SnapshotComplete = false
			case "invalid configuration":
				t.Setenv("MULTICA_FEATURE_DELIVERY_REQUIRED_CHECKS", "")
			case "status context":
				r.IsStatusContext.Bool = true
			}
			err := checkDeliverySnapshot(t.Context(), issue, target, rows, now)
			if tc.reason == "" {
				if err != nil {
					t.Fatal(err)
				}
				return
			}
			var hold DeliveryCompletionError
			var pending *FeatureDeliveryRefreshRequired
			if !errors.As(err, &hold) || hold.Code != "feature_delivery_checks_"+tc.reason || hold.Status != 409 || errors.As(err, &pending) != tc.refresh {
				t.Fatalf("decision: %T %v", err, err)
			}
			if !tc.refresh {
				return
			}
			if pending.PRID != row.ID || pending.Head != sha || pending.Target != target || pending.IssueID != issue.ID || pending.ProjectID != issue.ProjectID || pending.Revision != issue.Revision || !pending.ObservedAt.Equal(r.SnapshotFetchedAt.Time) {
				t.Fatalf("wrong refresh binding: %+v", pending)
			}
			ctx := WithFeatureDeliveryRefresh(t.Context(), pending)
			pending.Target.SourceTaskID = "changed after binding"
			if err := checkDeliverySnapshot(ctx, issue, target, []db.ListFeatureDeliveryChecksRow{row}, now); err != nil {
				t.Fatalf("refreshed success: %v", err)
			}
			err = checkDeliverySnapshot(ctx, issue, target, rows, now)
			if !errors.As(err, &hold) || hold.Code != "feature_delivery_checks_stale" || errors.As(err, &pending) {
				t.Fatalf("second refresh attempted: %T %v", err, err)
			}
			for _, change := range []string{"PR", "execution", "tree", "resource"} {
				different, check := target, row
				switch change {
				case "PR":
					check.ID = testUUID(4)
				case "execution":
					different.SourceTaskID = "aaaa2222-1111-4000-8000-000000000009"
				case "tree":
					different.Candidate.Tree = strings.Repeat("f", 40)
				case "resource":
					different.ResourceID = "aaaa2222-1111-4000-8000-000000000008"
				}
				err = checkDeliverySnapshot(ctx, issue, different, []db.ListFeatureDeliveryChecksRow{check}, now)
				if !errors.As(err, &hold) || hold.Code != "feature_delivery_checks_head_changed" || errors.As(err, &pending) {
					t.Errorf("%s change: %T %v", change, err, err)
				}
			}
		})
	}
}
