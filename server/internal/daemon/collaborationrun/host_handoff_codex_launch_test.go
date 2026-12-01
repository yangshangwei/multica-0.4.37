package collaborationrun

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"strconv"
	"strings"
)

func init() {
	if mode := os.Getenv("COLLAB_HANDOFF_CODEX_MODE"); mode != "" {
		os.Exit(runLaunchHandoffCodexFixture(mode))
	}
}

// A test-owned copy of the test binary speaks the ordinary app-server RPC
// protocol. It never discovers a Codex CLI or opens a real account.
func runLaunchHandoffCodexFixture(mode string) int {
	countPath := os.Getenv("COLLAB_HANDOFF_CODEX_COUNTER")
	raw, _ := os.ReadFile(countPath)
	count, _ := strconv.Atoi(string(raw))
	count++
	if os.WriteFile(countPath, []byte(strconv.Itoa(count)), 0600) != nil {
		return 51
	}
	f, err := os.OpenFile(os.Getenv("COLLAB_HOST_TEST_CAPTURE"), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0600)
	if err != nil {
		return 52
	}
	defer f.Close()
	output := json.NewEncoder(os.Stdout)
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 4096), 3<<20)
	for scanner.Scan() {
		var request struct {
			ID     json.RawMessage `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if json.Unmarshal(scanner.Bytes(), &request) != nil {
			return 53
		}
		if len(request.ID) == 0 {
			continue
		}
		response := map[string]any{"jsonrpc": "2.0", "id": request.ID, "result": map[string]any{}}
		switch request.Method {
		case "thread/resume":
			if mode == "resume_rejected" {
				delete(response, "result")
				response["error"] = map[string]any{"code": -32602, "message": "unknown thread"}
			} else {
				response["result"] = map[string]any{"thread": map[string]any{"id": hostFixtureSession}}
			}
		case "thread/start":
			thread := map[string]any{"id": hostFixtureSession}
			if strings.HasPrefix(mode, "knowledge_") {
				var params map[string]any
				if json.Unmarshal(request.Params, &params) != nil || params["ephemeral"] != true {
					return 62
				}
				if mode != "knowledge_missing" {
					thread["ephemeral"] = mode != "knowledge_persistent"
				}
				if os.WriteFile(os.Getenv("COLLAB_KNOWLEDGE_CODEX_THREAD"), request.Params, 0600) != nil {
					return 63
				}
			}
			response["result"] = map[string]any{"thread": thread}
		case "turn/start":
			var params struct {
				ThreadID string `json:"threadId"`
				Input    []struct {
					Text string `json:"text"`
				} `json:"input"`
			}
			if json.Unmarshal(request.Params, &params) != nil || len(params.Input) != 1 {
				return 54
			}
			if json.NewEncoder(f).Encode(map[string]any{"method": request.Method, "prompt": params.Input[0].Text, "attempt": count}) != nil {
				return 55
			}
			if output.Encode(response) != nil {
				return 56
			}
			turn := "turn-" + strconv.Itoa(count)
			if output.Encode(map[string]any{"jsonrpc": "2.0", "method": "turn/started", "params": map[string]any{"threadId": params.ThreadID, "turn": map[string]any{"id": turn}}}) != nil {
				return 57
			}
			if mode == "catalog_retry" && count == 1 {
				_, _ = fmt.Fprintln(os.Stderr, "ERROR codex_models_manager::manager: failed to refresh available models: timeout waiting for child process to exit")
				continue
			}
			if output.Encode(map[string]any{"jsonrpc": "2.0", "method": "item/completed", "params": map[string]any{"threadId": params.ThreadID, "item": map[string]any{"type": "agentMessage", "id": "message-1", "text": "Verified the assigned database."}}}) != nil {
				return 58
			}
			if output.Encode(map[string]any{"jsonrpc": "2.0", "method": "turn/completed", "params": map[string]any{"threadId": params.ThreadID, "turn": map[string]any{"id": turn, "status": "completed"}}}) != nil {
				return 59
			}
			continue
		}
		if output.Encode(response) != nil {
			return 60
		}
	}
	if scanner.Err() != nil {
		return 61
	}
	return 0
}
