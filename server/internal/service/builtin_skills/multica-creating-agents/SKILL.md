---
name: multica-creating-agents
description: "Use when creating, inspecting, or debugging a Multica agent definition via the `multica agent` CLI or POST /api/agents. Not for assigning issues to agents that already exist, and not for runtime task prompts."
user-invocable: false
allowed-tools: Bash(multica *)
---

# Creating Multica agents

This is the contract for Multica's agent-creation path: what the create entry
points accept, what the server validates and rejects, how each field is
persisted, and which fields the daemon actually reads at claim time. It is
not a parameter manual — it states source-traced facts, and every claim is
backed by `file:line` in `references/creating-agents-source-map.md`.

## Quick start (read-only inspection)

These commands read state and have no side effects:

```bash
multica agent get <agent-id> --output json      # full persisted agent record
multica agent skills list <agent-id> --output json   # current skill bindings
multica agent env get <agent-id> --output json  # plaintext env (agent owner or ws owner/admin; agents denied)
```

An agent can also be **unbound**: `runtime_id` is `NULL` (served as `""` with
`runtime_bound: false`) after its runtime was deleted, which unbinds instead of
deleting its agents (MUL-5559). An unbound agent keeps everything it owns and
stays editable, but no trigger path will run it — they all refuse with
`agent_runtime_required` — until `agent update <id> --runtime-id <runtime-id>` binds
it again. Unbound is orthogonal to archived.

`agent get` returns the persisted agent including `runtime_id`, `model`,
`thinking_level`, `service_tier`, `custom_args`, `has_custom_env`,
`custom_env_key_count`, `skills`, and — for an agent created from a built-in role
template — `template_key`, `template_version` and `autonomy_level`. It never
returns plaintext `custom_env`.

## Core model

An agent is a workspace-scoped row (table `agent`). Creation is a single
`POST /api/agents` (`multica agent create`). At task claim time the daemon
re-reads the agent row and assembles the runtime payload — so the persisted
fields, not the create-time output, are what the agent runs on.

Two distinct text fields, often confused:

- `description` is a catalog summary. It is stored and shown in listings; the
  daemon does NOT inject it into the agent's runtime prompt. Treat it as
  human-facing metadata only. Capped at 255 Unicode code points.
- `instructions` is the runtime behavior contract. The daemon reads it at
  claim time and ships it to the provider as the agent's durable instructions.
  Persona, responsibilities, boundaries, output and escalation rules go here,
  not in `description`.

`category` is an optional user-defined directory label. It is independent of
role-template provenance and never changes instructions, autonomy or runtime
behavior. Empty means uncategorized. Create and update trim surrounding
whitespace, reject more than 50 Unicode code points and reject remaining control
characters. An omitted update preserves the category; `""` clears it. Manage
it through the agent creation/settings UI or the ordinary agent API, under the
same permissions as other profile edits. Builder drafts and duplicates preserve
the category.

## CLI / API entry points

Minimum create call (`--name` and `--runtime-id` are both required):

```bash
multica agent create --name <name> --runtime-id <runtime-id> \
  --description "<short catalog summary>" \
  --instructions "<runtime behavior contract>" \
  --output json
```

`runAgentCreate` builds a JSON body and posts it to `/api/agents`. It only
adds a key when its flag was provided — `description`/`instructions` on a
non-empty value, the rest (`runtime-config`, `custom-args`, `model`,
`thinking-level`, `service-tier`, `visibility`, …) on the flag being `Changed`
— so omitted flags fall through to server defaults rather than sending empty
strings. `--max-concurrent-tasks` is validated as 1–50 before the request is
sent.

The HTTP body (`CreateAgentRequest`) accepts: `name`, `description`, `category`,
`instructions`, `conversation_starters`, `avatar_url`, `runtime_id`, `runtime_config`, `custom_env`,
`custom_args`, `model`, `thinking_level`, `service_tier`, `visibility`,
`max_concurrent_tasks`, `mcp_config`, `skill_ids`.

The body accepts more than the CLI exposes. `category` and `conversation_starters` have no
`agent create` / `agent update` flags — the CLI can only carry them across an
`agent copy`. Setting them for a new agent means either calling `/api/agents`
directly or telling the human to use the web UI; see below for where they
will find it.

## Copying an agent

`multica agent copy <source-agent-id>` forks an existing agent's portable
configuration into a brand-new agent, leaving the source untouched. It is the
CLI/headless equivalent of the web "Duplicate" action. No dedicated server API
is involved: `runAgentCopy` reads the source with `GET /api/agents/<id>`, then
POSTs a `CreateAgentRequest` — passing the source's skill ids in `skill_ids` so
the bindings attach in the SAME create transaction (unlike `agent create`, which
binds nothing). The mutation is therefore a single atomic create.

```bash
multica agent copy <source-agent-id> --name "My Agent (copy)"   # same runtime
multica agent copy <source-agent-id> --runtime-id <target> --model <model>  # cross-runtime fork
```

- Copied by default without a dedicated override flag: `category`, `conversation_starters`.
- Copied by default, each overridable with the matching flag: `name` (suffixed
  `" (copy)"`), `description`, `instructions`, avatar, `custom_args`,
  `max_concurrent_tasks`, invocation permission (`permission_mode` +
  allow-list), and assigned workspace skills.
- A copied `max_concurrent_tasks` is included only when the source value is
  within 1–50. Historical out-of-range values are omitted so the new agent
  receives the server default (`6`); an explicit out-of-range
  `--max-concurrent-tasks` override is rejected before any API request.
- Runtime-specific fields (`model`, `thinking_level`, `service_tier`) are copied
  ONLY when the target runtime is unchanged. `--runtime-id` selecting a
  different runtime drops them and REQUIRES `--model` (pass `--model ""` to
  accept the target runtime default), mirroring the web Duplicate clearing model
  on a runtime switch.
- Never copied: `custom_env`, `mcp_config`, `runtime_config` (secret /
  machine-local; redacted or masked on read anyway). Supply fresh values with
  the same secret-safe flags as `agent create` (`--custom-env*`, `--mcp-config*`,
  `--runtime-config`), or with `agent env set` after the copy exists.
- `--no-skills` skips copying the source's skill bindings.

## Creating from a built-in role template

`POST /api/agents/from-template` creates an ordinary agent seeded from one of the
platform's fourteen listed role templates (`GET /api/agents/templates` lists them,
with the full instructions text). There is no CLI command for this yet — it is
the web creation flow's third starting point.

The request carries only `template_key`, `runtime_id` and the few things a person
chooses: `name`, `category`, `model`, `thinking_level`, `service_tier`, `permission_mode` +
`invocation_targets`, `language`. Instructions, default skills, concurrency cap
and `autonomy_level` come from the server. `POST /api/agents` accepts NEITHER
`template_key` NOR `autonomy_level` — a client cannot claim a template's
provenance or mint an autonomy level through the ordinary create.

What the template create does that the ordinary one does not:

- copies the role's instructions onto the row (editable afterwards; a release
  never overwrites them) and records `template_key` + `template_version`;
- materializes the role's skills as workspace skills and binds them in the same
  transaction — unlike `agent create`, which binds nothing. A workspace skill
  that already carries that name is reused AS IS and never overwritten;
- seeds the default `agent.name` from the role's localized label for the
  request's `language` when `name` is omitted (English fallback): `language=zh`
  creates a 产品分析师, not "Product Analyst". Squad template staffing seats its
  agents under the same rule;
- sets `autonomy_level` from the template.

For per-role API capability ceilings (`progress-reporter`, restricted reviewers, Observers), default role-skill bindings, `multica template check --diff`, and the separate default-disabled controlled artifact packaging API, read [references/role-templates.md](references/role-templates.md). For bound QA and review runs, follow the `Delivery verification target` section of `multica-working-on-issues` even with an older saved role skill.

`autonomy_level` (`observer` / `contributor` / `coordinator` / `operator`, or
empty for no declared policy) is enforced on the agent's OWN API requests, not
just displayed. An `observer` agent's issue status/assignee change and issue
create are rejected with 403 — on every route that writes those fields, including
`POST /api/issues/batch-update`, and including an explicitly null assignee;
automation and squad writes need `coordinator`;
recording a high-risk action needs `operator` plus an approved request
(`multica approval --help`). An empty level is unrestricted, which is what every
agent created before role templates carries. Only a person can change the value:
`PUT /api/agents/{id}` rejects `autonomy_level` from a task token, even though
that token carries the owner's user id.

Staffing through a role template requires at least `coordinator` when the caller
is an agent with a declared level. The selected role must be at or below that
caller's level: a Coordinator cannot create an Operator. Human callers and
agents without a declared level keep their existing access checks and behavior.

These are checks on the covered HTTP endpoints, not process or credential
isolation. The ordinary create route still produces an undeclared agent, and
webhook credentials and shell commands have separate access boundaries. An agent
must not use those paths, another agent, or another credential to bypass its
declared policy. The most direct such path is closed server-side: a task token
(`mat_`) or cloud PAT (`mcn_`) gets 403 from `POST /api/cli-token` and from
every `/api/tokens` route — create, list, renew and revoke — so an agent cannot
mint a JWT or personal access token in its owner's name and re-enter as a human
caller. A recorded approval does not sandbox the daemon host.

## Field contracts

For an HTTP instruction update that must preserve concurrent edits, first read
`GET /api/agents/{id}` and require `X-Multica-Instructions-Precondition: 1`.
Send `instructions`, `expected_instructions` (the exact original body), and
`expected_updated_at` (the complete returned timestamp) together to PUT. A stale
body or timestamp returns 409 without saving or publishing an update; reload and
review the new content before trying again. These optional fields have no CLI
flags and require a fully upgraded API deployment, since older servers ignore
unknown fields. Omitting both preserves ordinary update behavior.

| Field | Persisted as | Validated? | Consumed by |
|---|---|---|---|
| `name` | `agent.name` | required, 400 if empty | listings, runtime payload |
| `description` | `agent.description` | 400 if > 255 code points | catalog/listing only — NOT the runtime prompt |
| `category` | `agent.category` | trimmed; at most 50 Unicode code points; no remaining control characters; omission preserves on update, empty clears | directory search/filter/grouping only; independent of role and autonomy |
| `instructions` | `agent.instructions` | none | daemon → provider at claim time |
| `conversation_starters` | `agent.conversation_starters` (JSON array) | at most 3 items; each requires a label (≤80 code points) and prompt (≤4000 code points) | human-facing Chat empty state only; selecting one prefills the composer and does not start a run |
| `avatar_url` | `agent.avatar_url` | allowlisted `icon:<lucide-name>` values and legacy emoji markers are accepted; uploaded URLs retain publication checks; omitted/empty creates a random Lucide icon avatar | catalog/listing UI only — NOT the runtime prompt |
| `runtime_id` | `agent.runtime_id` (nullable) | required at create (400) + must resolve to a runtime in this workspace | selects runtime/provider; `NULL` means unbound — see below |
| `model` | `agent.model` (nullable) | none beyond runtime support | daemon reads; empty = runtime default |
| `thinking_level` | `agent.thinking_level` (nullable) | provider-level enum/safe-token gate (400 on unknown literal or incapable runtime); exact model subset checked by daemon; see `references/field-contracts.md` | daemon; empty = runtime default |
| `service_tier` | `agent.service_tier` (nullable) | Codex-only safe token; other providers reject; exact model/tier pair checked by daemon | daemon → Codex app-server; empty = local Codex config |
| `custom_args` | `agent.custom_args` (JSON array) | JSON shape checked CLI-side; server stores as-is | daemon (extra CLI switches); defaults to `[]` |
| `runtime_config` | `agent.runtime_config` (JSON) | JSON shape checked CLI-side; server stores as-is | runtime-specific config; defaults to `{}` |
| `custom_env` | `agent.custom_env` (JSON object) | — | daemon (process env); see Env & secrets |
| `mcp_config` | `agent.mcp_config` (raw JSON) | CLI checks it is a JSON object or `null`; server stores as-is. At create, literal `null` is dropped (no-op); at update, `null` clears the column | daemon → provider (provider-specific MCP handling); redacted on read |
| `visibility` | `agent.visibility` | — | access control; defaults to `private`; gates who can read/route a private agent (e.g. a private squad leader) — NOT the runtime prompt |
| `max_concurrent_tasks` | `agent.max_concurrent_tasks` | integer from 1 through 50; out-of-range values return 400 | scheduler task cap; defaults to `6` |

Defaults when omitted or explicitly `null`: `max_concurrent_tasks` → `6`.
Other defaults when omitted: `runtime_config` → `{}`, `custom_env` → `{}`,
`custom_args` → `[]`, `avatar_url` → a random `icon:<lucide-name>`, `visibility` →
`private`
(all materialized server-side before the insert). `custom_args`/`runtime_config`
are typed `[]string`/`any` and marshaled as-is — the JSON-shape rejection
happens in the CLI, not the create handler.

The 1–50 concurrency range applies consistently to create and update. On
create, an omitted field defaults to 6 while an explicitly supplied 0 is
rejected; on update, omission preserves the current value. The CLI performs the
same range check before sending create or update requests.

For `--thinking-level`, `--service-tier`, and `mcp_config` provider-specific gates, tri-state update semantics, and redaction rules, read [references/field-contracts.md](references/field-contracts.md).

### conversation_starters

The product calls this feature **Conversation starters** (中文：对话开场建议).
Use that name when talking to a human — the wire field `conversation_starters`
is an implementation detail they never see. A human configures them on the
agent's **Instructions** tab; the deep link is
`/<workspace>/agents/<id>?view=instructions&focus=conversation_starters`.

They are up to three label + prompt pairs shown above the composer when
someone opens a new Chat with this agent. Selecting one **only fills the
composer** — it never starts a run, so they are suggestions, not actions.
Omitting the field on create defaults to `[]`; omitting it on update preserves
the stored value, and an explicit `[]` clears it. An agent with none
configured still shows three built-in generic defaults in that empty state, so
"the Chat shows suggestions" does not mean this agent has any of its own.

### model vs custom_args

`model` is a first-class persisted column the daemon reads directly.
`custom_args` are normally raw provider CLI args. The CLI help notes that some
providers (codex app-server, openclaw) reject `--model` inside `custom_args` —
but that is documented CLI guidance, not a server-enforced invariant; nothing
in the create handler inspects `custom_args` for a model flag. Provider
backends may consume protocol selectors before launch:

- Pi filters `--thinking` because the first-class `thinking_level` field owns
  that flag and must be its only source.
- ZeroClaw consumes `--agent <alias>` / `--agent-alias <alias>` (including
  `=value` forms) and sends the value as the ACP `session/new.agentAlias`
  parameter. `zeroclaw acp` has no such CLI flag. Set one of these custom args
  when ZeroClaw has multiple agents and no `[acp].default_agent`; omit it for a
  sole-agent config so ZeroClaw can auto-select that agent.

Never put credentials or other secrets in `custom_args`. Daemon command logs
redact argument values, but values that a backend does not consume still live
in the provider process's argv and may be visible to other local processes
through `ps` or `/proc`. Put provider credentials in `custom_env` instead,
using its stdin or 0600 file input where possible.

## Env & secrets

`custom_env` is secret material. The CLI offers three input channels; two keep
secrets out of shell history and the process list:

```bash
multica agent create --name <name> --runtime-id <runtime-id> --custom-env-stdin --output json
multica agent create --name <name> --runtime-id <runtime-id> --custom-env-file <0600-json> --output json
```

`--custom-env-stdin` reads the JSON object from stdin; `--custom-env-file`
reads it from a file (suggested mode 0600). The third channel,
`--custom-env <json>`, puts the value on the command line where shell history
and `ps` can see it — avoid it for real secrets.

Read-side facts (these are the wrong assumptions to avoid):

- Agent resources never expose plaintext `custom_env`. `agent
  list/get/create/update` and WS events return only `has_custom_env` (bool) and
  `custom_env_key_count` (int).
- Reading plaintext values requires the dedicated `GET /api/agents/{id}/env`
  endpoint (`multica agent env get`). It is gated to the **agent's own human
  owner** or a workspace **owner/admin**, and **agent actors are denied**
  regardless of the backing member's role — a running agent cannot read another
  agent's secrets, not even one its own human owns.
- Writing values after creation does NOT go through `agent update`. The generic
  update handler rejects any `custom_env` field with a 400 ("use PUT
  /api/agents/{id}/env"). Plaintext env writes are handled by
  `PUT /api/agents/{id}/env` (`multica agent env set`), which carries the same
  gate and writes an audit row.

### mcp_config

`mcp_config` is secret material accepting `--mcp-config-file`, `--mcp-config-stdin`, or `--mcp-config <json|null>` on both `agent create` and `agent update`. Unlike `custom_env`, it IS settable via `PUT /api/agents/{id}` (tri-state: omitted/null/object) and is redacted on read for agent actors. See [references/field-contracts.md](references/field-contracts.md) for CLI examples and provider handling.

#### Workspace MCP servers

Workspace MCP configurations reach an agent only after explicit assignment;
saving a recipe does not verify connectivity. The agent's own `mcp_config`
wins on name collisions. Before creating, updating or assigning a workspace
MCP server, read [references/workspace-mcp.md](references/workspace-mcp.md)
for library commands, write-only secrets, built-in and deployment recipes,
input validation, version conflicts and runtime prerequisites.

## Skill binding

Creating an agent does NOT bind any workspace skill — binding is a separate
call after the agent exists. Two distinct verbs:

- `add` is additive — it merges the given ids with existing bindings
  (`POST /api/agents/{id}/skills/add`).
- `set` is replace-all — it overwrites the entire binding list with exactly
  the given ids (`PUT /api/agents/{id}/skills`); `--skill-ids ''` clears all.

```bash
multica agent skills add <agent-id> --skill-ids <skill-id> --output json
multica agent skills list <agent-id> --output json
```

At claim time the daemon assembles the agent's skills as workspace-bound skills
FIRST, then appends the platform built-in skills. `LoadAgentSkills` loads each
bound skill's content plus its supporting files; built-in skills are embedded
at compile time and loaded from `SKILL.md` + sibling files. Both reach the
provider as skill content — which is why capability belongs in a bound skill,
not pasted into `instructions`.

Skill updates and enabled bindings continue to affect ordinary agent execution.
Historical collaboration resource invalidation remains retirement bookkeeping;
shared collaboration targets cannot be reauthorized or resumed. An unchanged
bundle or binding set preserves its existing file and binding identities.

## Side effects needing approval

Read-only (safe): `agent get`, `agent skills list`, `agent env get`.

State-changing (require an explicit instruction — do not run speculatively):

- `multica agent create` — inserts a new agent row.
- `multica agent copy` — inserts a new agent row (a fork of an existing agent);
  the source is left untouched.
- `multica agent skills add` / `set` — mutate bindings (`set` is destructive:
  it drops bindings not in the new list).
- `multica agent env set` — overwrites the full `custom_env` map and writes an
  audit row.

## Common wrong assumptions

- "`description` is the prompt." It is not — only `instructions` reaches the
  runtime. A rich description with empty instructions yields a named shell with
  no operating contract.
- "Create binds the agent's skills." It does not; bind explicitly afterward.
- "`agent update` can rotate env." It cannot — it 400s on `custom_env`; use the
  env endpoint.
- "`mcp_config` behaves like `custom_env` on update." It does not — `mcp_config`
  IS settable via `agent update` (`--mcp-config`), with `--mcp-config null` to
  clear; only `custom_env` is gated behind the dedicated env endpoint.
- "`agent get` shows env values." It shows only `has_custom_env` and
  `custom_env_key_count`.
- "Every accepted body field has a CLI flag." `conversation_starters` does not
  — `agent create`/`agent update` cannot set it, and `agent copy` only carries
  an existing value forward.
- "An invalid `thinking_level`/`model` combo is caught at create." Only an
  unknown provider-level literal is — model-specific gaps fail at run time.
- "`set` and `add` are interchangeable for skills." `set` replaces all
  bindings; using it when you meant `add` silently removes capabilities.
- "A template agent is a special kind of agent." It is not — same table, same
  Access, same task lifecycle. `template_key` is provenance, not status.
- A Multica release never overwrites saved template instructions.

## References

- `references/creating-agents-source-map.md` lists sources, runtime effects, read-only checks, and human-only delivery/completion-hint boundaries.
- `references/role-templates.md` — per-role API capability ceilings, default role skills, and controlled artifact packaging.
- `references/field-contracts.md` — `thinking_level`, `service_tier`, and `mcp_config` details.
- `references/workspace-mcp.md` — workspace MCP server recipes and assignment.
