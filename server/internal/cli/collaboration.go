package cli

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"strings"

	"github.com/multica-ai/multica/server/pkg/protocol"
)

const (
	CollaborationTokenEnv   = "MULTICA_COLLABORATION_TOKEN"
	CollaborationServerEnv  = "MULTICA_COLLABORATION_SERVER"
	CollaborationContextEnv = "MULTICA_COLLABORATION_CONTEXT"
	CollaborationIssueEnv   = "MULTICA_COLLABORATION_ISSUE_ID"
	CollaborationRunEnv     = "MULTICA_COLLABORATION_RUN_ID"
)

type CollaborationContext struct {
	ProtocolVersion int
	Containment     string
	Identity        protocol.CollaborationRunIdentity
	Server          string
	Token           string
}

// Host runner configuration is not a provider identity. Only these five
// injected values select the narrow command surface, including partial input.
func HasCollaborationContext() bool {
	for _, name := range []string{CollaborationTokenEnv, CollaborationServerEnv, CollaborationContextEnv, CollaborationIssueEnv, CollaborationRunEnv} {
		if os.Getenv(name) != "" {
			return true
		}
	}
	return false
}

func ReadCollaborationContext() (*CollaborationContext, error) {
	if !HasCollaborationContext() {
		return nil, nil
	}
	return nil, errors.New("collaboration_ai_removed: shared AI execution has been removed; this runtime identity cannot use ordinary user credentials")
}

func CollaborationEnvironment(identity protocol.CollaborationRunIdentity, server, token string) ([]string, error) {
	var data bytes.Buffer
	if err := json.NewEncoder(&data).Encode(identity); err != nil {
		return nil, err
	}
	return []string{CollaborationTokenEnv + "=" + token, CollaborationServerEnv + "=" + server,
		CollaborationContextEnv + "=" + strings.TrimSpace(data.String()), CollaborationIssueEnv + "=" + identity.IssueID, CollaborationRunEnv + "=" + identity.RunID}, nil
}

func HostCollaborationEnvironment(identity protocol.CollaborationRunIdentity, server, token string) ([]string, error) {
	raw, err := json.Marshal(identity)
	if err != nil {
		return nil, err
	}
	context, err := json.Marshal(hostCollaborationContextWire{ProtocolVersion: protocol.CollaborationHostRuntimeProtocolVersion,
		Containment: protocol.CollaborationContainmentHostProcessSupervision, Identity: raw})
	if err != nil {
		return nil, err
	}
	return []string{CollaborationTokenEnv + "=" + token, CollaborationServerEnv + "=" + server, CollaborationContextEnv + "=" + string(context),
		CollaborationIssueEnv + "=" + identity.IssueID, CollaborationRunEnv + "=" + identity.RunID}, nil
}

// Kept only for decoding retained daemon launch identities; new CLI contexts
// are refused before they can construct a client.
type hostCollaborationContextWire struct {
	ProtocolVersion int             `json:"protocol_version"`
	Containment     string          `json:"containment"`
	Identity        json.RawMessage `json:"identity"`
}
