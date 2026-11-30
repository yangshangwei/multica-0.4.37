package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/multica-ai/multica/server/internal/collaboration"
	"github.com/multica-ai/multica/server/internal/daemon/collaborationrun"
	"github.com/multica-ai/multica/server/internal/service"
	"github.com/multica-ai/multica/server/internal/testutil"
	"github.com/multica-ai/multica/server/internal/util"
)

const collaborationSquadFakeArg = "__multica_collaboration_squad_fake"
const collaborationSquadCLIFakeArg = "__multica_collaboration_squad_cli_fake"

func init() {
	if len(os.Args) == 3 && (os.Args[1] == collaborationSquadFakeArg || os.Args[1] == collaborationSquadCLIFakeArg) {
		os.Exit(collaborationSquadFake(os.Args[2]))
	}
}

// This test-owned static executable uses only the run's business capability.
// The supervisor alone holds the termination credential and seals OS evidence.
func collaborationSquadFake(address string) int {
	var input collaborationrun.ProviderInput
	if json.NewDecoder(os.Stdin).Decode(&input) != nil {
		return 30
	}
	base := os.Getenv("MULTICA_COLLABORATION_SERVER") + "/api/collaboration/runtime/runs/" + input.Identity.RunID
	call := func(method, path string, value any, out any) error {
		body, err := json.Marshal(value)
		if err != nil {
			return err
		}
		if os.Args[1] == collaborationSquadCLIFakeArg {
			if os.Getenv("MULTICA_TOKEN") != "" || os.Getenv("MULTICA_COLLABORATION_RUN_ID") != input.Identity.RunID || os.Getenv("MULTICA_COLLABORATION_ISSUE_ID") != input.Identity.IssueID {
				return fmt.Errorf("CLI did not receive only the admitted business identity")
			}
			var payload map[string]string
			if value != nil && json.Unmarshal(body, &payload) != nil {
				return fmt.Errorf("invalid fixture command payload")
			}
			args := []string{"issue", "get", input.Identity.IssueID, "--output", "json"}
			if path == "/comments" {
				args = []string{"issue", "comment", "add", input.Identity.IssueID, "--content", payload["content"], "--request-id", payload["comment_id"], "--output", "json"}
			} else if path == "/squad-activity" {
				args = []string{"squad", "activity", input.Identity.IssueID, payload["outcome"], "--reason", payload["reason"], "--request-id", payload["event_id"], "--output", "json"}
			}
			var stderr bytes.Buffer
			command := exec.Command("/multica", args...)
			command.Stderr = &stderr
			result, err := command.Output()
			if err != nil {
				return fmt.Errorf("test CLI command failed: %w: %s", err, stderr.String())
			}
			if out != nil {
				return json.Unmarshal(result, out)
			}
			return nil
		}
		r, err := http.NewRequest(method, base+path, bytes.NewReader(body))
		if err != nil {
			return err
		}
		r.Header.Set("Authorization", "Bearer "+os.Getenv("MULTICA_COLLABORATION_TOKEN"))
		r.Header.Set("Content-Type", "application/json")
		response, err := (&http.Client{Timeout: 10 * time.Second}).Do(r)
		if err != nil {
			return err
		}
		defer response.Body.Close()
		if response.StatusCode >= 400 {
			return fmt.Errorf("business endpoint status %d", response.StatusCode)
		}
		if out != nil {
			return json.NewDecoder(response.Body).Decode(out)
		}
		return nil
	}
	var view service.CollaborationRuntimeContext
	if call(http.MethodGet, "/context", nil, &view) != nil {
		return 31
	}
	if view.StepKind == "leader" {
		member := ""
		for _, candidate := range view.Roster {
			if candidate.Role == "member" {
				member = util.UUIDToString(candidate.AgentID)
			}
		}
		if member == "" {
			return 32
		}
		body := map[string]string{"comment_id": uuid.NewString(), "content": "[@Member](mention://agent/" + member + ") Check the implementation"}
		var receipt, replay service.CollaborationRuntimeCommentReceipt
		if call(http.MethodPost, "/comments", body, &receipt) != nil || call(http.MethodPost, "/comments", body, &replay) != nil ||
			len(receipt.RunIDs) != 1 || len(replay.RunIDs) != 1 || receipt.RunIDs[0] != replay.RunIDs[0] {
			return 33
		}
	}
	if view.StepKind == "member" {
		if view.DispatchComment == "" || call(http.MethodPost, "/comments", map[string]string{"comment_id": uuid.NewString(), "content": "Member found an issue; leader must decide"}, nil) != nil {
			return 34
		}
	}
	connection, err := net.DialTimeout("tcp", address, 5*time.Second)
	if err != nil {
		return 35
	}
	defer connection.Close()
	if json.NewEncoder(connection).Encode(view) != nil {
		return 36
	}
	var release [1]byte
	if _, err = io.ReadFull(connection, release[:]); err != nil {
		return 37
	}
	if view.StepKind == "member" {
		if json.NewEncoder(os.Stdout).Encode(map[string]string{"outcome": "failure", "body": "Member evaluation requires a leader decision"}) != nil {
			return 38
		}
		return 0
	}
	outcome := "no_action"
	if view.StepKind == "leader" {
		outcome = "action"
	}
	if call(http.MethodPost, "/squad-activity", map[string]string{"event_id": uuid.NewString(), "outcome": outcome, "reason": "Recorded turn decision"}, nil) != nil {
		return 39
	}
	return 0
}

func registerCollaborationRouteSquad(t *testing.T, f *collaborationRouteFixture) (string, string) {
	t.Helper()
	member := f.managed.fx.Agent(t, "Independent squad member", f.runtime, testutil.Cols{"owner_id": f.owner, "kind": "user", "max_concurrent_tasks": 1})
	squad := f.managed.fx.Squad(t, "Native capacity-one squad", f.agent)
	f.managed.fx.SquadMember(t, squad, "agent", member)
	base := "/api/collaboration/issues/" + f.issue
	var registered service.CollaborationQueueReceipt
	f.managed.request(t, f.ownerToken, false, http.MethodPost, base+"/targets", map[string]any{
		"expected_lifecycle_epoch": "1", "expected_participant_epoch": "1", "expected_account_epoch": "1", "expected_target_set_version": "2",
		"kind": "squad", "resource_id": squad, "roster": []collaboration.TargetResource{
			{Role: "leader", AgentID: f.agent, RuntimeID: f.runtime, OwnerUserID: f.owner, ExecutionWorkspaceID: f.managed.fx.WorkspaceID},
			{Role: "member", AgentID: member, RuntimeID: f.runtime, OwnerUserID: f.owner, ExecutionWorkspaceID: f.managed.fx.WorkspaceID},
		},
	}, nil).Want(http.StatusCreated).JSON(&registered)
	f.target = util.UUIDToString(registered.TargetID)
	for _, agent := range []string{f.agent, member} {
		copy := *f
		copy.agent = agent
		consentCollaborationRouteTarget(t, &copy)
	}
	return squad, member
}
