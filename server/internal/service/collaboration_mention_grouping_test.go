package service

import (
	"encoding/json"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

type previewGroupingWire struct {
	Kind                string        `json:"kind"`
	TargetIDs           []pgtype.UUID `json:"target_ids"`
	HasExistingInputs   bool          `json:"has_existing_inputs"`
	FollowsPendingBatch bool          `json:"follows_pending_batch"`
}

func previewGrouping(t *testing.T, preview CollaborationCommentPreview, target pgtype.UUID) *previewGroupingWire {
	t.Helper()
	encoded, err := json.Marshal(preview)
	if err != nil {
		t.Fatal(err)
	}
	var wire struct {
		Targets []struct {
			TargetID pgtype.UUID          `json:"target_id"`
			Grouping *previewGroupingWire `json:"grouping"`
		} `json:"targets"`
	}
	if err = json.Unmarshal(encoded, &wire); err != nil {
		t.Fatal(err)
	}
	for _, item := range wire.Targets {
		if item.TargetID == target {
			return item.Grouping
		}
	}
	t.Fatalf("target %s missing from preview", util.UUIDToString(target))
	return nil
}

func previewMention(target db.CollaborationTarget) string {
	return "[@target](mention://" + target.Kind + "/" + util.UUIDToString(target.ResourceID) + ") "
}
