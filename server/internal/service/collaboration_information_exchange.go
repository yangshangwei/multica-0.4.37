package service

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	db "github.com/multica-ai/multica/server/pkg/db/generated"
)

// The separate envelope leaves the closed v1 history records unchanged.
type CollaborationInformationExchange struct {
	ProtocolVersion       int                                  `json:"protocol_version"`
	IssueID               pgtype.UUID                          `json:"issue_id"`
	CollaborationRevision string                               `json:"collaboration_revision"`
	LifecycleEpoch        string                               `json:"lifecycle_epoch"`
	State                 string                               `json:"state"`
	SelectedHandoffID     pgtype.UUID                          `json:"selected_handoff_id"`
	Request               *CollaborationInformationHistoryItem `json:"request"`
	Response              *CollaborationInformationHistoryItem `json:"response"`
	Accounts              []CollaborationContentAccount        `json:"accounts"`
}

func (s *CollaborationService) InformationExchange(ctx context.Context, issueID, handoffID pgtype.UUID) (CollaborationInformationExchange, error) {
	out := CollaborationInformationExchange{ProtocolVersion: 1, IssueID: issueID, State: "none", Accounts: []CollaborationContentAccount{}}
	ctx, cancel := context.WithTimeout(ctx, informationReadTimeout)
	defer cancel()
	var fence *informationState
	err := s.readCollaborationContent(ctx, issueID, func(q *db.Queries, access CollaborationIssueAccess) error {
		var err error
		fence, err = informationHistoryState(ctx, q, access)
		if err != nil {
			return err
		}
		out.CollaborationRevision, out.LifecycleEpoch = stageVersion(access.Revision), stageVersion(access.LifecycleEpoch)
		selected := handoffID
		if !selected.Valid {
			selected = fence.RawActive
		}
		var row db.IssueHandoff
		if selected.Valid {
			out.SelectedHandoffID, out.State = selected, "unavailable"
			row, err = q.GetCollaborationInformationHandoff(ctx, db.GetCollaborationInformationHandoffParams{IssueID: issueID, HandoffID: selected})
			if errors.Is(err, pgx.ErrNoRows) {
				if handoffID.Valid {
					return collaborationError(http.StatusNotFound, "not_found")
				}
				return nil
			}
		} else {
			var rows []db.IssueHandoff
			rows, err = q.ListCollaborationInformationHandoffs(ctx, db.ListCollaborationInformationHandoffsParams{IssueID: issueID, RowLimit: 1})
			if err == nil && len(rows) == 0 {
				return nil
			}
			if err == nil {
				row = rows[0]
				out.SelectedHandoffID, out.State = row.ID, "unavailable"
			}
		}
		if err != nil {
			return err
		}
		request, response, available, err := informationExchangePair(ctx, q, row)
		if err != nil || !available {
			return err
		}
		out.Request, out.Response, out.State = request, response, "available"
		ids := make([]pgtype.UUID, 0, 6)
		seen := map[pgtype.UUID]bool{}
		for _, item := range []*CollaborationInformationHistoryItem{request, response} {
			if item == nil {
				continue
			}
			for _, id := range []pgtype.UUID{item.row.ActorUserID, item.row.FromUserID, item.row.ToUserID} {
				if informationUUID(&id) && !seen[id] {
					seen[id], ids = true, append(ids, id)
				}
			}
		}
		accounts, err := collaborationContentAccounts(ctx, q, access.Issue.WorkspaceID, ids)
		if err != nil {
			return err
		}
		for _, id := range ids {
			if account := accounts[id]; account != nil {
				out.Accounts = append(out.Accounts, *account)
			}
		}
		var size int
		if err = collaborationRecallJSONBytes(&out, &size); err != nil {
			return err
		}
		if size > 256*1024 {
			return collaborationError(http.StatusServiceUnavailable, "information_context_unavailable")
		}
		return nil
	})
	if err == nil {
		err = s.informationReadFence(ctx, fence)
	}
	return out, err
}

func informationExchangePair(ctx context.Context, q *db.Queries, selected db.IssueHandoff) (request, response *CollaborationInformationHistoryItem, available bool, err error) {
	if selected.Purpose != "information" && selected.Purpose != "information_return" {
		return nil, nil, false, nil
	}
	item, err := informationHistoryItem(ctx, q, selected)
	if err != nil || item.Provenance.State == "unavailable" {
		return nil, nil, false, err
	}
	if selected.Purpose == "information" {
		request = &item
	} else {
		response = &item
		if !selected.ParentRequestID.Valid {
			// Only a readable legacy return can lack the consumed request.
			return nil, response, item.Provenance.State == "legacy_unlinked", nil
		}
		row, readErr := q.GetCollaborationInformationRequest(ctx, db.GetCollaborationInformationRequestParams{IssueID: selected.IssueID, RequestID: selected.ParentRequestID})
		if errors.Is(readErr, pgx.ErrNoRows) {
			return nil, nil, false, nil
		}
		if readErr != nil {
			return nil, nil, false, readErr
		}
		projected, readErr := informationHistoryItem(ctx, q, row)
		if readErr != nil || projected.Provenance.State == "unavailable" {
			return nil, nil, false, readErr
		}
		request = &projected
	}
	returns, err := q.ListCollaborationInformationReturns(ctx, db.ListCollaborationInformationReturnsParams{IssueID: selected.IssueID, RequestID: request.HandoffID})
	if err != nil || len(returns) > 1 {
		return nil, nil, false, err
	}
	if len(returns) == 0 {
		return request, nil, response == nil, nil
	}
	if response != nil && response.HandoffID != returns[0].ID {
		return nil, nil, false, nil
	}
	returned, err := informationHistoryItem(ctx, q, returns[0])
	if err != nil || returned.Provenance.State == "unavailable" || !informationExchangeLinked(request.row, returned.row) {
		return nil, nil, false, err
	}
	return request, &returned, true, nil
}

func informationExchangeLinked(request, response db.IssueHandoff) bool {
	return request.Purpose == "information" && response.Purpose == "information_return" && request.IssueID == response.IssueID &&
		response.ParentRequestID == request.ID && request.Resolution == "returned" &&
		informationUUID(&request.RequesterUserID) && informationUUID(&request.ToUserID) &&
		request.ActorUserID == request.RequesterUserID && request.FromUserID == request.RequesterUserID &&
		response.ActorUserID == request.ToUserID && response.FromUserID == request.ToUserID && response.ToUserID == request.RequesterUserID
}
