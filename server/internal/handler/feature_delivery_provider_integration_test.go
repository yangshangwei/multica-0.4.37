//go:build agentintegration && !windows

package handler

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/multica-ai/multica/server/pkg/agent"
	"github.com/multica-ai/multica/server/pkg/taskfailure"
)

const deliveryStdioFlag = "--multica-test-delivery-stdio"

// The MCP subprocess is only a byte relay. It must exit before TestMain can
// initialize a database. The parent alone owns the task, Git and test fixtures.
func init() {
	if len(os.Args) != 3 || os.Args[1] != deliveryStdioFlag {
		return
	}
	socket, err := net.DialTimeout("unix", os.Args[2], 5*time.Second)
	if err != nil {
		os.Exit(2)
	}
	go func() {
		_, _ = io.Copy(socket, os.Stdin)
		_ = socket.(*net.UnixConn).CloseWrite()
	}()
	_, err = io.Copy(os.Stdout, socket)
	_ = socket.Close()
	if err != nil {
		os.Exit(2)
	}
	os.Exit(0)
}

type deliveryFrame struct {
	line     []byte
	response chan any
}

type deliveryBridge struct {
	config  json.RawMessage
	frames  chan deliveryFrame
	close   func()
	calls   int
	invoked int
}

func newDeliveryBridge(ctx context.Context) (*deliveryBridge, error) {
	exe, err := os.Executable()
	if err != nil {
		return nil, err
	}
	// Keep the pathname within macOS's short Unix socket limit. MkdirTemp
	// gives each launch its own mode-0700 directory.
	dir, err := os.MkdirTemp("/tmp", "multica-delivery-")
	if err != nil {
		return nil, err
	}
	path := filepath.Join(dir, "mcp")
	ln, err := net.Listen("unix", path)
	if err != nil {
		_ = os.RemoveAll(dir)
		return nil, err
	}
	ctx, cancel := context.WithCancel(ctx)
	b := &deliveryBridge{frames: make(chan deliveryFrame), close: func() {
		cancel()
		_ = ln.Close()
		_ = os.RemoveAll(dir)
	}}
	b.config, err = json.Marshal(map[string]any{"mcpServers": map[string]any{"delivery": map[string]any{"command": exe, "args": []string{deliveryStdioFlag, path}}}})
	if err != nil {
		b.close()
		return nil, err
	}
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
			b.serve(ctx, conn)
			stop()
			_ = conn.Close()
		}
	}()
	return b, nil
}

// One request at a time keeps MCP responses in order even if a provider
// batches writes. The test goroutine owns all decisions and fixture calls.
func (b *deliveryBridge) serve(ctx context.Context, conn net.Conn) {
	scan := bufio.NewScanner(conn)
	encoder := json.NewEncoder(conn)
	for scan.Scan() {
		frame := deliveryFrame{line: scan.Bytes(), response: make(chan any, 1)}
		select {
		case <-ctx.Done():
			return
		case b.frames <- frame:
		}
		select {
		case <-ctx.Done():
			return
		case response := <-frame.response:
			if response != nil && encoder.Encode(response) != nil {
				return
			}
		}
	}
}

func (b *deliveryBridge) reply(line []byte, invoke func(string, string) (string, error)) (any, error) {
	var req struct {
		JSONRPC string
		ID      json.RawMessage
		Method  string
		Params  struct {
			Name            string
			ProtocolVersion string
			Arguments       map[string]any
		}
	}
	if json.Unmarshal(line, &req) != nil || req.JSONRPC != "2.0" {
		return nil, errors.New("delivery_bridge_invalid_frame")
	}
	if len(req.ID) == 0 {
		return nil, nil
	}
	response := map[string]any{"id": req.ID, "jsonrpc": "2.0"}
	var result any
	switch req.Method {
	case "initialize":
		result = map[string]any{"protocolVersion": req.Params.ProtocolVersion, "capabilities": map[string]any{"tools": struct{}{}},
			"serverInfo": map[string]string{"name": "delivery", "version": "1.0.0"}}
	case "ping":
		result = struct{}{}
	case "tools/list":
		result = json.RawMessage(`{"tools":[{"name":"delivery","description":"Perform one action on the isolated delivery fixture as specified in your task.","inputSchema":{"type":"object","properties":{"action":{"type":"string","minLength":1},"value":{"type":"string"}},"required":["action"],"additionalProperties":false}}]}`)
	case "tools/call":
		b.calls++
		if b.calls > 18 {
			return nil, errors.New("delivery_bridge_budget_exceeded")
		}
		args := req.Params.Arguments
		action, actionOK := args["action"].(string)
		value, valueOK := args["value"].(string)
		_, hasValue := args["value"]
		if req.Params.Name != "delivery" || !actionOK || strings.TrimSpace(action) == "" || (hasValue && !valueOK) || len(args) > 2 || len(args) == 2 && !hasValue {
			response["error"] = map[string]any{"code": -32602, "message": "Invalid delivery arguments"}
			return response, nil
		}
		b.invoked++
		text, err := invoke(action, value)
		if err != nil && text == "" {
			text = "action_rejected"
		}
		result = map[string]any{"isError": err != nil, "content": []map[string]string{{"type": "text", "text": text}}}
	default:
		response["error"] = map[string]any{"code": -32601, "message": "Method not found"}
		return response, nil
	}
	response["result"] = result
	return response, nil
}

func runDeliverySession(ctx context.Context, session *agent.Session, bridge *deliveryBridge, invoke func(string, string) (string, error)) (agent.Result, error) {
	messages := session.Messages
	for messages != nil {
		select {
		case <-ctx.Done():
			return agent.Result{}, errors.New("delivery_provider_timeout")
		case frame := <-bridge.frames:
			reply, err := bridge.reply(frame.line, invoke)
			if err != nil {
				return agent.Result{}, err
			}
			frame.response <- reply
		case msg, ok := <-messages:
			if !ok {
				messages = nil
				continue
			}
			if msg.Type == agent.MessageToolUse && msg.Tool != "delivery" && msg.Tool != "mcp__delivery__delivery" {
				return agent.Result{}, errors.New("delivery_provider_unexpected_tool")
			}
		}
	}
	select {
	case <-ctx.Done():
		return agent.Result{}, errors.New("delivery_provider_timeout")
	case result, ok := <-session.Result:
		safe := agent.Result{Status: result.Status, DurationMs: result.DurationMs, Usage: result.Usage, ProcessExited: result.ProcessExited}
		if !ok || result.Status != "completed" || result.BusinessOutcomeMissing {
			if reason := taskfailure.Classify(result.Error); reason != taskfailure.ReasonAgentUnknown {
				return safe, errors.New("delivery_" + strings.TrimPrefix(reason.String(), "agent_error."))
			}
			return safe, errors.New("delivery_provider_incomplete")
		}
		if bridge.invoked == 0 {
			return safe, errors.New("delivery_provider_no_action")
		}
		safe.Output = result.Output
		return safe, nil
	}
}

// Backends merge an overlay with os.Environ. Blank inherited values that
// belong to the test runner, unrelated accounts or local daemon configuration.
// Only the selected provider may use its normal account for this opt-in run.
func deliveryProviderEnv(provider, work string) map[string]string {
	env := map[string]string{}
	for _, entry := range os.Environ() {
		key, _, _ := strings.Cut(entry, "=")
		switch key {
		case "PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "USER", "LOGNAME", "SHELL", "SSL_CERT_FILE", "SSL_CERT_DIR", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY":
			continue
		case "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN":
			if provider == "claude" {
				continue
			}
		case "OPENAI_API_KEY", "OPENAI_BASE_URL", "CODEX_API_KEY":
			if provider == "codex" {
				continue
			}
		}
		env[key] = ""
	}
	env["PWD"], env["OLDPWD"] = work, work
	return env
}

func runDeliveryProvider(t *testing.T, provider, prompt string, invoke func(string, string) (string, error)) (agent.Result, error) {
	t.Helper()
	if testing.Short() || os.Getenv("MULTICA_RUN_REAL_AGENT_SMOKE") != "1" ||
		(provider != "claude" && provider != "codex") || os.Getenv("MULTICA_DELIVERY_SMOKE_PROVIDER") != provider {
		return agent.Result{}, errors.New("delivery_provider_disabled")
	}
	path, err := exec.LookPath(provider)
	if err != nil || !filepath.IsAbs(path) {
		return agent.Result{}, errors.New("delivery_provider_unavailable")
	}
	const timeout = 150 * time.Second
	ctx, cancel := context.WithTimeout(t.Context(), timeout)
	defer cancel()
	bridge, err := newDeliveryBridge(ctx)
	if err != nil {
		return agent.Result{}, errors.New("delivery_bridge_unavailable")
	}
	defer bridge.close()
	work := t.TempDir()
	cfg := agent.Config{ExecutablePath: path, BuiltinRuntime: true, PrivateInput: true, Env: deliveryProviderEnv(provider, work),
		Logger: slog.New(slog.NewTextHandler(io.Discard, nil))}
	opts := agent.ExecOptions{Cwd: work, Timeout: timeout, Model: os.Getenv("MULTICA_DELIVERY_SMOKE_MODEL"), McpConfig: bridge.config}
	if provider == "codex" {
		home := t.TempDir()
		cfg.Env["CODEX_HOME"] = home
		opts.CodexEphemeral = true
		const settings = `sandbox_mode = "read-only"
approval_policy = "never"
web_search = "disabled"
project_doc_max_bytes = 0
[features]
shell_tool = false
shell_snapshot = false
multi_agent = false
apps = false
plugins = false
hooks = false
`
		if err := os.WriteFile(filepath.Join(home, "config.toml"), []byte(settings), 0600); err != nil {
			return agent.Result{}, errors.New("delivery_provider_config_failed")
		}
	} else {
		opts.MaxTurns = 20
		opts.ExtraArgs = []string{"--tools", "", "--setting-sources", "user", "--disable-slash-commands", "--no-session-persistence", "--settings", `{"disableAllHooks":true,"autoMemoryEnabled":false,"enabledPlugins":{}}`}
		cfg.Env["ENABLE_TOOL_SEARCH"] = "false"
	}
	backend, err := agent.ResolveBackend(provider, cfg)
	if err != nil {
		return agent.Result{}, errors.New("delivery_provider_unavailable")
	}
	session, err := backend.Execute(ctx, prompt, opts)
	if err != nil {
		return agent.Result{}, errors.New("delivery_provider_start_failed")
	}
	return runDeliverySession(ctx, session, bridge, invoke)
}
