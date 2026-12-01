package collaborationrun

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

func validDigest(value string) bool {
	_, err := hex.DecodeString(value)
	return len(value) == 64 && strings.ToLower(value) == value && err == nil
}

func (c *Client) capabilities(ctx context.Context, runtimeID string) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
	var out protocol.CollaborationRuntimeCapabilitiesResponse
	var raw struct {
		RuntimeID          string          `json:"runtime_id"`
		RuntimeConfigEpoch string          `json:"runtime_config_epoch"`
		Registration       json.RawMessage `json:"registration"`
	}
	if c.managedToken == "" || !validUUID(runtimeID) {
		return out, ErrProtocol
	}
	if err := c.request(ctx, http.MethodGet, "/api/collaboration/runtime/capabilities?runtime_id="+runtimeID, c.managedToken, nil, &raw); err != nil {
		return out, err
	}
	if raw.RuntimeID != runtimeID || !positiveDecimal(raw.RuntimeConfigEpoch) || len(raw.Registration) == 0 {
		return out, ErrProtocol
	}
	out.RuntimeID, out.RuntimeConfigEpoch = raw.RuntimeID, raw.RuntimeConfigEpoch
	if string(raw.Registration) != "null" && decodeStrict(raw.Registration, &out.Registration) != nil {
		return out, ErrProtocol
	}
	if out.Registration != nil && !validCapabilityRegistration(*out.Registration) {
		return out, ErrProtocol
	}
	return out, nil
}

func validCapabilityRegistration(r protocol.CollaborationRuntimeCapabilityRegistration) bool {
	return validUUID(r.DeploymentID) && validUUID(r.InstallationID) && validUUID(r.BindingID) && positiveDecimal(r.BindingEpoch) &&
		positiveDecimal(r.RuntimeConfigEpoch) && protocol.ValidateCollaborationRuntimeCapabilities(r.Capabilities) == nil
}

// EnsureCapabilities never adopts a newer epoch to replace a registration. A
// lost write is resolved by a read of the exact current full summary; a stale
// registration requires a new, explicit local configuration observation.
func (c *Client) EnsureCapabilities(ctx context.Context, identity protocol.CollaborationRunClaimRequest, expectedEpoch string, caps protocol.CollaborationRuntimeCapabilities) (protocol.CollaborationRuntimeCapabilitiesResponse, error) {
	return protocol.CollaborationRuntimeCapabilitiesResponse{}, ErrUnsupported
}

func businessPreparationToken(token string) bool {
	return strings.HasPrefix(token, "mcb_") && len(token) > 4 && !strings.ContainsAny(token, "\r\n\x00")
}

// CheckPreparation rechecks current admission without replacing any frozen
// field. A changed manifest cannot become a new local preparation implicitly.
func (c *Client) CheckPreparation(ctx context.Context, expected protocol.CollaborationPreparation, inputs []protocol.CollaborationRunInput, token string) error {
	return ErrUnsupported
}

// DownloadAttachment writes only exact, run-bound bytes to the caller's private
// staging file. Names are display metadata, never paths. Partial staging must
// be discarded by the caller on any error, including a short/long response.
func (c *Client) DownloadAttachment(ctx context.Context, manifest protocol.CollaborationPreparation, file protocol.CollaborationPreparationAttachment, token string, dst io.Writer) error {
	return ErrUnsupported
}

func (c *Client) ObservePreparation(ctx context.Context, observation protocol.CollaborationPreparationObservation, token string) error {
	return ErrUnsupported
}
