package service

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/multica-ai/multica/server/internal/util"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

func stageQAReport(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, candidate db.CollaborationStageCandidate, id string, lock bool) (collaborationStoredTestReport, string, error) {
	return stageQAReportAs(ctx, tx, access, candidate, id, lock, completionRequestCredential(ctx))
}

func stageQAReportAs(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, candidate db.CollaborationStageCandidate, id string, lock bool, credential ArtifactCredentialSnapshot) (collaborationStoredTestReport, string, error) {
	return stageQAReportInTx(ctx, tx, access, candidate, id, lock, credential, false)
}

func stageQAReportReadAs(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, candidate db.CollaborationStageCandidate, id string, credential ArtifactCredentialSnapshot) (collaborationStoredTestReport, string, error) {
	return stageQAReportInTx(ctx, tx, access, candidate, id, true, credential, true)
}

func stageQAReportInTx(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, candidate db.CollaborationStageCandidate, id string, lock bool, credential ArtifactCredentialSnapshot, readProjection bool) (collaborationStoredTestReport, string, error) {
	q := db.New(tx)
	var p collaborationStoredTestReport
	if !access.SourceMember {
		return p, "stage_evidence_unavailable", nil
	}
	e, err := q.GetCollaborationStageTestReportEvent(ctx, db.GetCollaborationStageTestReportEventParams{IssueID: access.Issue.ID, ID: util.MustParseUUID(id)})
	if errors.Is(err, pgx.ErrNoRows) {
		return p, "stage_evidence_changed", nil
	}
	if err != nil {
		return p, "", err
	}
	p, err = decodeStoredTestReport(e)
	if err != nil {
		return p, "", err
	}
	if err = testReportSourceReadAs(ctx, tx, access, e, p, credential); err != nil {
		if collaborationErrorCodeForReport(err, "not_found") {
			return p, "stage_evidence_unavailable", nil
		}
		return p, "", err
	}
	if p.Report.Subject.CandidateID != util.UUIDToString(candidate.CandidateID) || p.Report.Subject.CandidateVersion != stageVersion(candidate.Version) || p.Report.Subject.CandidateDigest != candidate.ContentDigest {
		return p, "stage_evidence_changed", nil
	}
	if _, err = testReportLogs(ctx, q, e, p); err != nil {
		if collaborationErrorCodeForReport(err, "test_report_log_not_retained") {
			return p, "stage_evidence_unavailable", nil
		}
		return p, "", err
	}
	run, err := q.GetCollaborationRecordedRun(ctx, db.GetCollaborationRecordedRunParams{IssueID: access.Issue.ID, RunID: e.RunID})
	if err != nil {
		return p, "", err
	}
	if lock {
		if readProjection {
			tag, err := tx.Exec(ctx, `SELECT id FROM collaboration_run WHERE id=$1 FOR SHARE NOWAIT`, run.ID)
			if err != nil {
				return p, "", err
			}
			if tag.RowsAffected() != 1 {
				return p, "", pgx.ErrNoRows
			}
			run, err = q.GetCollaborationRecordedRun(ctx, db.GetCollaborationRecordedRunParams{IssueID: access.Issue.ID, RunID: run.ID})
		} else {
			run, err = q.LockCollaborationStageTestRun(ctx, run.ID)
		}
		if err != nil {
			return p, "", err
		}
	}
	app, err := testReportApplicability(ctx, q, access, run, e, p)
	if err != nil {
		return p, "", err
	}
	if app != "usable" || p.Report.ReportedResult() != "passed" {
		return p, "stage_test_report_unusable", nil
	}
	return p, "", nil
}

func stageQADependency(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, state *collaborationStageState, candidate db.CollaborationStageCandidate, content stageCodeContent, id string, observed CollaborationStageObserved, candidateCode string, now time.Time) (db.CollaborationStageDecision, string, error) {
	q := db.New(tx)
	d, err := q.GetCollaborationStageDecision(ctx, db.GetCollaborationStageDecisionParams{IssueID: access.Issue.ID, DecisionID: util.MustParseUUID(id)})
	if errors.Is(err, pgx.ErrNoRows) || err == nil && (d.CandidateID != candidate.CandidateID || d.Step != "code_review" || d.Decision != "approved") {
		return d, "stage_dependency_invalid", nil
	}
	if err != nil {
		return d, "", err
	}
	valid, _, err := stageReviewState(ctx, tx, access, state, candidate, content, d, observed, candidateCode, now)
	if err != nil {
		return d, "", err
	}
	if valid != "valid" {
		return d, stageDecisionRefusal(valid), nil
	}
	return d, "", nil
}

func stageQAStandingState(ctx context.Context, tx pgx.Tx, access CollaborationIssueAccess, state *collaborationStageState, candidate db.CollaborationStageCandidate, content stageCodeContent, payload stageReviewPayload, observed CollaborationStageObserved, candidateCode string, now time.Time) (bool, error) {
	if payload.Evidence.TestReportID == nil || len(payload.DependsOn) != 1 || payload.Evidence.DeploymentID != nil || payload.Evidence.RollbackTargetDigest != nil {
		return false, nil
	}
	_, code, err := stageQADependency(ctx, tx, access, state, candidate, content, payload.DependsOn[0], observed, candidateCode, now)
	if err != nil || code != "" {
		return false, err
	}
	report, code, err := stageQAReport(ctx, tx, access, candidate, *payload.Evidence.TestReportID, false)
	if err != nil || code != "" {
		return false, err
	}
	if payload.Evidence.Build != nil && (report.Report.Subject.ArtifactDigest == nil || *report.Report.Subject.ArtifactDigest != payload.Evidence.Build.ArtifactDigest) {
		return false, nil
	}
	return true, nil
}
