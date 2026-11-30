package service

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
	"github.com/multica-ai/multica/server/pkg/protocol"
)

// This private snapshot retains the original approval and immutable code facts.
// It is never projected as an approval or taken from the report producer.
type collaborationBoundTestSubject struct {
	Version          int                                  `json:"version"`
	Reference        protocol.CollaborationTestSubjectRef `json:"reference"`
	Code             stageCodeContent                     `json:"code"`
	ReviewDecisionID string                               `json:"review_decision_id"`
	LifecycleEpoch   int64                                `json:"lifecycle_epoch"`
}

type collaborationFrozenTestSubject struct {
	Version        int                                  `json:"version"`
	Identity       protocol.CollaborationRunIdentity    `json:"identity"`
	Subject        protocol.CollaborationTestSubject    `json:"subject"`
	Binding        collaborationBoundTestSubject        `json:"binding"`
	CommandIDs     []string                             `json:"command_ids"`
	ManifestDigest string                               `json:"manifest_digest"`
	Git            protocol.CollaborationPreparationGit `json:"git"`
	// A random private salt makes the public binding digest opaque even when
	// private manifest instructions have a small, guessable value space.
	Salt string `json:"salt"`
}

func loadFrozenTestSubject(ctx context.Context, q *db.Queries, run, issue pgtype.UUID, identity protocol.CollaborationRunIdentity) (collaborationFrozenTestSubject, error) {
	var f collaborationFrozenTestSubject
	e, err := q.GetCollaborationRuntimeEvent(ctx, db.GetCollaborationRuntimeEventParams{RunID: run, ProducerEventID: "test-subject"})
	if errors.Is(err, pgx.ErrNoRows) {
		return f, collaborationError(409, "test_subject_unavailable")
	}
	if err != nil {
		return f, err
	}
	if e.Kind != "test_subject" || e.IssueID != issue || decodeCollaborationPreparationJSON(e.Payload, &f) != nil || f.Version != 1 || f.Identity != identity || protocol.ValidateCollaborationTestSubject(f.Subject) != nil || !stageUUID(f.Salt) {
		return f, collaborationError(503, "test_report_unavailable")
	}
	digest := f.Subject.BindingDigest
	f.Subject.BindingDigest = ""
	_, expected, err := stageJSONDigest(f)
	f.Subject.BindingDigest = digest
	if err != nil || expected != digest {
		return f, collaborationError(503, "test_report_unavailable")
	}
	return f, nil
}

// Runtime content authority includes the humans who selected the private code.
// Current participant/command authority is already checked by lockRuntimeBusiness.
func checkRuntimeTestSource(ctx context.Context, r *collaborationRuntimeState, f collaborationFrozenTestSubject) error {
	ids := make([]pgtype.UUID, 0, len(f.CommandIDs))
	for _, id := range f.CommandIDs {
		ids = append(ids, util.MustParseUUID(id))
	}
	rows, err := r.q.ListCollaborationCommandTestSubjects(ctx, db.ListCollaborationCommandTestSubjectsParams{IssueID: r.access.Issue.ID, Column2: ids})
	if err != nil {
		return err
	}
	if len(rows) == 0 {
		return collaborationError(409, "test_subject_unavailable")
	}
	for _, row := range rows {
		members, err := r.q.LockArtifactMembers(ctx, db.LockArtifactMembersParams{WorkspaceID: r.access.Issue.WorkspaceID, UserIds: []pgtype.UUID{row.BoundByUserID}})
		if err != nil {
			return err
		}
		if len(members) != 1 {
			return collaborationError(403, "forbidden")
		}
	}
	return nil
}
