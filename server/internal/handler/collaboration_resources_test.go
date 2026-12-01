package handler

import (
	"net/http"
	"net/url"
)

func resourceHTTPQuery(r *http.Request, values url.Values) *http.Request {
	r.URL.RawQuery = values.Encode()
	return r
}
