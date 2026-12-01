package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/cli"
	"github.com/multica-ai/multica/server/pkg/protocol"
	"github.com/spf13/cobra"
)

func collaborationCLIEnvironment(t *testing.T, server string) protocol.CollaborationRunIdentity {
	t.Helper()
	identity := protocol.CollaborationRunIdentity{DeploymentID: uuid.NewString(), InstallationID: uuid.NewString(), IssueID: uuid.NewString(), SessionID: uuid.NewString(),
		TargetID: uuid.NewString(), ChannelID: uuid.NewString(), BatchID: uuid.NewString(), GroupID: uuid.NewString(), RunID: uuid.NewString(), LaunchNonce: uuid.NewString(), Fence: "1", ClaimGeneration: "1"}
	encoded, err := json.Marshal(identity)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("MULTICA_COLLABORATION_TOKEN", "mcb_"+strings.Repeat("a", 64))
	t.Setenv("MULTICA_COLLABORATION_SERVER", server)
	t.Setenv("MULTICA_COLLABORATION_CONTEXT", string(encoded))
	t.Setenv("MULTICA_COLLABORATION_ISSUE_ID", identity.IssueID)
	t.Setenv("MULTICA_COLLABORATION_RUN_ID", identity.RunID)
	// A complete ordinary context is a trap: narrow commands must ignore it.
	t.Setenv("MULTICA_SERVER_URL", server)
	t.Setenv("MULTICA_WORKSPACE_ID", uuid.NewString())
	t.Setenv("MULTICA_TOKEN", "mul_fixture_must_not_be_used")
	t.Setenv("MULTICA_AGENT_ID", "")
	t.Setenv("MULTICA_TASK_ID", "")
	t.Setenv("MULTICA_DAEMON_PORT", "")
	t.Setenv(cli.TaskConfigRootEnv, t.TempDir())
	return identity
}

func TestRetiredCollaborationCLIRejectsEveryCommandBeforeHTTP(t *testing.T) {
	collaborationCLIEnvironment(t, "http://127.0.0.1:1")
	cmd := &cobra.Command{Use: "multica"}
	for _, op := range []string{"issue get", "issue comment add", "squad activity"} {
		handled, err := runCollaborationCLI(cmd, []string{}, op)
		if !handled || err == nil || !strings.Contains(err.Error(), "collaboration_ai_removed") {
			t.Fatalf("%s: %v %v", op, handled, err)
		}
	}
	if err := guardCollaborationCommand(cmd, nil); err == nil {
		t.Fatal("retired runtime bypassed command guard")
	}
}
