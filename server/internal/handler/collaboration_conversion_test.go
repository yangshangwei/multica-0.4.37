package handler

import (
	"context"
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/auth"
	"github.com/multica-ai/multica/server/internal/testutil"
)

func TestCollaborationConversionMalformedVersionAndIdentity(t *testing.T) {
	// Boundary validation happens before database writes. The recovery scope does
	// not resolve the issue, which allows original receipts after object deletion.
	h := &Handler{}
	for _, tc := range []struct{ name, path, source, key, body string }{
		{"bad request id", "/api/issues/" + uuid.NewString(), uuid.NewString(), "bad", `{}`},
		{"bad source", "/api/issues/" + uuid.NewString(), "bad", uuid.NewString(), `{}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := testutil.JSONRequest(http.MethodPost, tc.path, tc.body)
			req.Header.Set("X-Workspace-ID", tc.source)
			req.Header.Set("Idempotency-Key", tc.key)
			req.Header.Set("Content-Type", "application/json")
			req = req.WithContext(auth.WithAuthenticatedPrincipal(context.Background(), auth.AuthenticatedPrincipal{UserID: uuid.NewString(), Kind: auth.CredentialJWT}))
			req = testutil.WithURLParams(req, "id", uuid.NewString())
			testutil.Call(t, h.CreateCollaborationConversionPreparation, req).Want(400)
		})
	}
}
