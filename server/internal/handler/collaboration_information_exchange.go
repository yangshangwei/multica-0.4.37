package handler

import (
	"net/http"
	"net/url"

	"github.com/jackc/pgx/v5/pgtype"
)

func informationExchangeQuery(w http.ResponseWriter, r *http.Request) (pgtype.UUID, bool) {
	query, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_information_query", "error": "Invalid information query"})
		return pgtype.UUID{}, false
	}
	for name, values := range query {
		if name != "handoff_id" || len(values) != 1 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_information_query", "error": "Invalid information query"})
			return pgtype.UUID{}, false
		}
	}
	if !query.Has("handoff_id") {
		return pgtype.UUID{}, true
	}
	id, valid := parseUUIDOrBadRequest(w, query.Get("handoff_id"), "handoff_id")
	if !valid {
		return pgtype.UUID{}, false
	}
	if !id.Valid || id.Bytes == [16]byte{} {
		writeJSON(w, http.StatusBadRequest, map[string]string{"code": "invalid_information_query", "error": "Invalid information query"})
		return pgtype.UUID{}, false
	}
	return id, true
}

func (h *Handler) GetCollaborationInformationExchange(w http.ResponseWriter, r *http.Request) {
	ctx, cancel, id, svc, valid := h.informationReadRequest(w, r)
	if !valid {
		return
	}
	defer cancel()
	handoff, valid := informationExchangeQuery(w, r)
	if !valid {
		return
	}
	page, err := svc.InformationExchange(ctx, id, handoff)
	if err != nil {
		writeCollaborationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}
