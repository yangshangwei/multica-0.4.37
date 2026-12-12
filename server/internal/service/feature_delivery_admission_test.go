package service

import (
	"errors"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func TestFeatureDeliveryGatedRequiresExactProject(t *testing.T) {
	const project = "dec0de00-aaaa-4000-8000-000000000001"
	target := util.MustParseUUID(project)
	t.Setenv("FF_FEATURE_DELIVERY_REVIEW_PROJECT", project)
	for _, value := range []string{"", "true", "*", "100%", project + " ", strings.ToUpper(project), project + "0", "00000000-0000-0000-0000-000000000000", project} {
		t.Setenv("MULTICA_FEATURE_DELIVERY_GATE_PROJECT", value)
		if FeatureDeliveryGated(target) != (value == project) || FeatureDeliveryGated(pgtype.UUID{}) || FeatureDeliveryGated(pgtype.UUID{Valid: true}) || FeatureDeliveryGated(util.MustParseUUID("dec0de00-aaaa-4000-8000-000000000002")) {
			t.Fatalf("unexpected project selection for %q", value)
		}
	}
}

func TestFeatureDeliveryRefreshIssuePinned(t *testing.T) {
	issue := db.Issue{ID: testUUID(1), ProjectID: testUUID(2), Revision: 3}
	ctx := WithFeatureDeliveryRefresh(t.Context(), &FeatureDeliveryRefreshRequired{IssueID: issue.ID, ProjectID: issue.ProjectID, Revision: issue.Revision})
	if err := CheckFeatureDeliveryRefreshIssue(ctx, issue); err != nil {
		t.Fatal(err)
	}
	for _, change := range []string{"issue", "project", "revision"} {
		next := issue
		switch change {
		case "issue":
			next.ID = testUUID(4)
		case "project":
			next.ProjectID = testUUID(5)
		case "revision":
			next.Revision++
		}
		var hold DeliveryCompletionError
		if err := CheckFeatureDeliveryRefreshIssue(ctx, next); !errors.As(err, &hold) || hold.Code != "feature_delivery_issue_changed" {
			t.Errorf("%s: %v", change, err)
		}
		if err := CheckFeatureDeliveryRefreshIssue(t.Context(), next); err != nil {
			t.Errorf("unrelated write: %v", err)
		}
	}
}
