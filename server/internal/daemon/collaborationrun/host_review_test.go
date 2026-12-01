package collaborationrun

import (
	"net/http"
)

type hostReviewTransport func(*http.Request) (*http.Response, error)

func (f hostReviewTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	return f(request)
}
