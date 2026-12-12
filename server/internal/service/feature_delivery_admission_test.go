package service

import (
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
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
