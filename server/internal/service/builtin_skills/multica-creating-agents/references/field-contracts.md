# Field contracts: thinking_level, service_tier, and mcp_config

## `thinking_level`

`thinking_level` is validated only at the provider level: fixed-vocabulary providers reject an unrecognized literal (400), while dynamic-vocabulary providers (Codex, OpenCode) accept a syntactically safe token.

- **Pi:** fixed provider vocabulary `off|minimal|low|medium|high|xhigh|max`; exact model-supported subset is discovered from the local Pi RPC model catalog. An unsupported value for the chosen model is logged as a warning and omitted at execution time.
- **ACP runtimes (`reasonix`, `hermes`):** take the safe-token path and are checked against the discovered catalog by the daemon (currently covers the model the discovery session was on). `hermes` covers two binaries (jcode advertises effort; Hermes Agent advertises none), so a `hermes` runtime that has never been discovered is refused with a distinct 400 rather than assumed capable; `reasonix` is allowed in that state.
- **No reasoning control (e.g. `copilot`):** rejects every non-empty value with 400 (capability answer, not a bad token).

CLI flag: `--thinking-level` on `agent create` and `agent update`; `--thinking-level ""` on update clears it back to runtime default. The CLI does not enumerate valid levels — it forwards the token to server/daemon checks.

## `service_tier`

First-class Codex speed control. Set with `--service-tier <catalog-id>` on create/update; `--service-tier ""` on update clears it. The runtime model catalog owns availability and display copy (e.g. `priority`, shown as Fast). The server accepts safe Codex catalog IDs, while the daemon verifies the exact model/tier pair before execution and omits a stale incompatible override. Agents without an explicit model fail closed because the effective `config.toml` model is unknown.

## `mcp_config`

`mcp_config` is the agent's MCP server configuration (a JSON object such as `{"mcpServers": {...}}`). It is secret material and supports the same three input channels as `custom_env` on both `agent create` and `agent update`:

```bash
multica agent create --name <name> --runtime-id <runtime-id> --mcp-config-file <0600-json> --output json
multica agent update <agent-id> --mcp-config-stdin --output json
multica agent update <agent-id> --mcp-config 'null'   # clears the config
```

- `--mcp-config-stdin` / `--mcp-config-file` keep values out of shell history and `ps`; inline `--mcp-config <json>` does not.
- CLI requires a JSON **object** or literal `null`; arrays/primitives and empty stdin/file input are rejected client-side.
- **Settable via `agent update` (`PUT /api/agents/{id}`):** tri-state — omitted → no change; `null` → clear; object → replace (at create, literal `null` is a no-op).
- **Redacted on read:** `agent get`/`list` return `mcp_config` only to callers allowed to view agent secrets; otherwise `null` with `mcp_config_redacted: true`. Agent actors never see it, and a workspace may force redaction for everyone.
- **Provider specifics:** Qwen Code accepts a managed `mcp_config` through a daemon-owned 0600 temporary JSON file passed with `--mcp-config` (removed on exit); leave unset (`null`) to inherit Qwen Code native settings.
