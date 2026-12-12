//go:build agentintegration && !windows

package handler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
)

func TestDeliveryProviderBridgeOptIn(t *testing.T) {
	t.Setenv("MULTICA_RUN_REAL_AGENT_SMOKE", "")
	t.Setenv("MULTICA_DELIVERY_SMOKE_PROVIDER", "claude")
	for _, name := range []string{"claude", "codex", "other"} {
		if _, err := runDeliveryProvider(t, name, "", nil); err == nil || err.Error() != "delivery_provider_disabled" {
			t.Fatalf("unexpected gate for %s: %v", name, err)
		}
	}
}

func TestDeliveryProviderBridgeStdio(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	bridge, err := newDeliveryBridge(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer bridge.close()
	var cfg struct {
		Servers map[string]struct {
			Command string
			Args    []string
		} `json:"mcpServers"`
	}
	if err = json.Unmarshal(bridge.config, &cfg); err != nil || len(cfg.Servers) != 1 {
		t.Fatal("expected one server")
	}
	server := cfg.Servers["delivery"]
	// Only invoke our own test binary. No provider discovery, credentials or database.
	cmd := exec.CommandContext(ctx, server.Command, server.Args...)
	cmd.Env = []string{}
	cmd.Stdin = strings.NewReader(`{"jsonrpc":"2.0","id":"hello","method":"initialize","params":{"protocolVersion":"2025-06-18"}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"other","arguments":{"action":"write"}}}
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"delivery","arguments":{"action":"write","path":"outside"}}}
{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"delivery","arguments":{"action":"read"}}}
{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"delivery","arguments":{"action":"post","value":"hello"}}}
`)
	messages := make(chan agent.Message)
	results := make(chan agent.Result, 1)
	var raw []byte
	var runErr error
	go func() {
		raw, runErr = cmd.Output()
		results <- agent.Result{Status: "completed", Output: "test", Usage: map[string]agent.TokenUsage{"fake": {OutputTokens: 4}}}
		close(messages)
	}()
	var calls []string
	result, err := runDeliverySession(ctx, &agent.Session{Messages: messages, Result: results}, bridge, func(action, value string) (string, error) {
		calls = append(calls, action+"="+value)
		if action == "post" {
			return "try_again", errors.New("private_error")
		}
		return "read_ok", nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if runErr != nil || result.Usage["fake"].OutputTokens != 4 || strings.Join(calls, ",") != "read=,post=hello" {
		t.Fatalf("subprocess=%v calls=%v result=%v", runErr, calls, result)
	}
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	if len(lines) != 6 || !strings.Contains(lines[0], `"id":"hello"`) || strings.Count(lines[1], `"name":"delivery"`) != 1 ||
		!strings.Contains(lines[2], `"error"`) || !strings.Contains(lines[3], `"error"`) ||
		!strings.Contains(lines[4], "read_ok") || !strings.Contains(lines[5], "try_again") ||
		!strings.Contains(lines[5], `"isError":true`) || strings.Contains(string(raw), "private_error") {
		t.Fatalf("unexpected MCP frames: %s", raw)
	}
}

func TestDeliveryProviderBridgeBudget(t *testing.T) {
	n := 0
	invoke := func(action, value string) (string, error) { n++; return "ok", nil }
	var bridge deliveryBridge
	for i := 1; i <= 19; i++ {
		raw := fmt.Sprintf(`{"jsonrpc":"2.0","id":%d,"method":"tools/call","params":{"name":"delivery","arguments":{"action":"read"}}}`, i)
		_, err := bridge.reply([]byte(raw), invoke)
		if (err != nil) != (i == 19) {
			t.Fatalf("call %d: %v", i, err)
		}
	}
	if n != 18 {
		t.Fatalf("executed %d actions", n)
	}
}

func TestDeliveryProviderBridgeRejectsUnsupportedEvidence(t *testing.T) {
	for _, tc := range []struct {
		name, tool, status, want string
	}{
		{"unrelated tool", "Bash", "completed", "delivery_provider_unexpected_tool"},
		{"text only", "", "completed", "delivery_provider_no_action"},
		{"reported call without invocation", "mcp__delivery__delivery", "completed", "delivery_provider_no_action"},
		{"provider failed", "", "failed", "delivery_provider_incomplete"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			messages := make(chan agent.Message, 1)
			if tc.tool != "" {
				messages <- agent.Message{Type: agent.MessageToolUse, Tool: tc.tool}
			}
			close(messages)
			results := make(chan agent.Result, 1)
			results <- agent.Result{Status: tc.status, Output: "private", Error: "private", KnowledgeOutput: "private", SessionID: "private", Usage: map[string]agent.TokenUsage{"fake": {InputTokens: 7}}}
			got, err := runDeliverySession(t.Context(), &agent.Session{Messages: messages, Result: results}, &deliveryBridge{}, nil)
			if err == nil || err.Error() != tc.want || got.Output != "" || got.Error != "" || got.SessionID != "" || got.KnowledgeOutput != "" {
				t.Fatal("unsafe or missing refusal")
			}
			if tc.status == "failed" && got.Usage["fake"].InputTokens != 7 {
				t.Fatal("failure usage was lost")
			}
		})
	}
}

func TestDeliveryProviderBridgeFailureCategory(t *testing.T) {
	messages := make(chan agent.Message)
	close(messages)
	results := make(chan agent.Result, 1)
	results <- agent.Result{Status: "failed", Error: "401 not logged in private text"}
	_, err := runDeliverySession(t.Context(), &agent.Session{Messages: messages, Result: results}, &deliveryBridge{}, nil)
	if err == nil || err.Error() != "delivery_provider_auth_or_access" {
		t.Fatalf("expected a content-free category, got %v", err)
	}
}
