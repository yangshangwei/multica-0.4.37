# Knowledge preparation and physical launches

> Shared collaboration claims/preparation/authorization are retired under [human delivery](./collaboration-human-delivery.md). The ordinary task, Chat and independent project knowledge contracts below remain active. Historical collaboration identities remain only for required read/recovery; never re-enable shared launches.

## 1. Scope / trigger

Apply when changing ordinary claim/resume/pointer writers, agent launch lifecycle,
or collaboration host consumption of approved knowledge, including automatic
validity proofs and retained v1/v2 histories. The
[candidate contract](./collaboration-knowledge.md) owns adoption authority and source
availability. Existing [host execution](./collaboration-host-execution.md) and
[startup handoff](./collaboration-startup-handoff.md) remain authoritative for
their permits, accepted inputs and termination; knowledge adds current source
authorization to those boundaries.

## 2. Signatures

| Surface | Implemented contract |
| --- | --- |
| Ordinary claim request | Runtime `TaskKnowledgeInvocation {protocol_version:1\|2,provider,mode,builtin,configuration_id,extra_args}`; response `knowledge_context` is a source-free `TaskKnowledgeClaimDescriptor` of the negotiated version |
| `POST /api/daemon/tasks/{taskId}/knowledge-context/prepare` | `TaskKnowledgePrepareRequest`: original request UUID, finalized claim generation/dispatched time, exact session binding, invocation fingerprint; optional `resume_unavailable:true` only when the daemon's pre-launch gate dropped the claimed native session. First acceptance requires no preparation or launch attempt; replay with the identical original request ID, flag, claimed session and request hash returns the same server-minted fresh response binding after reauthorization. A new request cannot rebind an already prepared claim. |
| `POST .../knowledge-context/authorize` | Adds preparation ID, manifest/prompt hashes and physical `attempt_seq`/`attempt_nonce` |
| `POST .../knowledge-context/observations` | Original claim/preparation/attempt plus started, native-session or terminated fact; canonical `{"accepted":true}` required |
| Start/pin/complete/fail | `knowledge_fence {claim_generation,dispatched_at}` |
| Collaboration managed claim | URL `knowledge_version=1\|2`; source-free descriptor binds real run identity, configuration digest and run namespace |
| `POST /api/collaboration/runtime/runs/{runId}/knowledge-context/prepare` and `/authorize` | MDT-only, full `CollaborationRunIdentity`, original request UUID, frozen handoff ID and invocation fingerprint; authorize also binds manifest/prompt/permit sequence/nonce |
| `GET .../knowledge-context/status` | Termination `mct_` authority; identity, prepared-operation boolean and original request ID only |

Wire definitions: [`task_knowledge.go`](../../../server/pkg/protocol/task_knowledge.go)
and [`collaboration_knowledge_runtime.go`](../../../server/pkg/protocol/collaboration_knowledge_runtime.go).
Ordinary private endpoints require the current scoped `mdt_` daemon credential;
PAT/JWT/task-token fallback is not preparation authority. Collaboration business
`mcb_` tokens cannot call its preparation/authorization endpoints.

## 3. Contracts

### Startup and disclosure

`MULTICA_KNOWLEDGE_CONTEXT_ENABLED` defaults on when unset or empty. For a nonempty
value only literal `true` enables it; `false`, `1`, `TRUE` and whitespace variants
disable it. It is read at router construction into
`handler.Config.KnowledgeContextEnabled` and
the router-owned `TaskService`. Collaboration helpers copy that same instance
gate. It is not a database feature flag or live global toggle. Gate closure
blocks new positive negotiation, private preparation and launch authorization;
retained-history checks, observations, fences, receipts and cleanup remain active.
See the [operator guide](../../../docs/collaboration-knowledge-runtime.md).

### Automatic proof and version boundaries

V2 manifests bind each automatic entry's original candidate/version/content hash
and `validity {revision,accepted_event_seq,submission_id,validated_close_epoch}`.
Resolve, replay and authorize lock/recheck both original sources and the new
positive support dependencies against the current source epoch and formal
acceptance. Reopen commits before any later authorization can use that old proof;
no target outbox or UI refresh is needed to enforce it. A reacceptance proof is a
new binding: it cannot replace an old manifest or revive an exposed native
session. A separately authorized fresh execution prepares the current proof.

Legacy constants remain 1; latest constants are 2. Strict readers branch on each
retained `knowledge_context_version`. A monotonic v2 ordinary delivery envelope
may retain strictly decoded v1 nested claims; never overwrite them as v2. V1
runtime requests can use only complete representable legacy scopes/history and
refuse automatic proofs or retained v2 exposure rather than omitting entries.
Collaboration database slots remain `knowledge:claim:v1` and
`knowledge:prepare:v1`, with versioned payloads. Changing the slot key would hide
old private history from downgrade guards. Closing the startup/project gates
does not permit an older reader or deletion of retained history.

### Claim and disclosure

Single/batch HTTP, daemon WebSocket batch, managed claims and legacy fallback
share the claim builder. It finalizes only source-free configuration/session
metadata. Never disclose body, summary or source IDs during claim construction.
The daemon decodes each task's descriptor apart from the rest of the task. A
descriptor it cannot strictly decode refuses only that task with
`knowledge_context_changed` and zero processes, reporting its original fence when
the exact `claim_generation` and `dispatched_at` keys are valid. It never runs
that task as a base turn. Other tasks in the same single, batch, WebSocket or
managed response proceed. Descriptor session fields stay strictly decoded: adding
or changing a descriptor or session field requires a `TaskKnowledgeVersion` bump,
and the server emits the new shape only to a daemon whose
`TaskKnowledgeInvocation` negotiated that version.
The configuration namespace is task-independent and stable across ordinary token
refresh. It is distinct from the **real invocation fingerprint**, computed only
after finalized task cwd, executable/version, model, thinking, default/custom
args, managed MCP bytes and settings path are assembled. Claude rechecks that
fingerprint against actual command options. Prompt/session/credentials/liveness
are separate bindings; this is not a hash of external host config or settings
file contents.

Preparation borrows `ResolveApprovedKnowledge` under an independent transaction,
then checks `ValidateKnowledgeResolutionLocks` before commit/disclosure. The
server reconstructs actual originator, runtime owner, every accepted input
author, current target and output audience. Accountable/display attribution,
installer identity or task prose never fills a missing principal. Workspace
output requires the source workspace; private Chat verifies its creator and
agent access; collaboration output checks its current audience. Approval alone
does not make cross-workspace output eligible.

User/credential → ordered workspace/member → project/independent target revision
→ consumer/Chat/source/candidate locks precede late runtime/installation/agent/task
NOWAIT locks. Collaboration uses its real command/grant/group-run NOWAIT fences,
not an ordinary task fabricated for reuse. Fresh resolution may omit unavailable
sources; exact preparation replay/resume manifest revalidation cannot substitute
today's set. Both manifest and contributions sort by candidate ID. Enforce all
32-item/256KiB decoded-material, 2MiB complete JSON (including newline), and 64KiB
retained-delivery limits before commit. No prefix truncation or base-body copies.

The late installation-namespace fence and the member and collaboration status
fences are try-locks. Claim and finalize take the namespace with a blocking lock
before task, issue and token locks, so a blocking wait here would add the reverse
edge. A try-lock miss, NOWAIT conflict, serialization failure or a preparation
committed between the pre-read and the locked read rolls back the whole ordinary
preparation or authorization, or collaboration preparation or authorization. The
server then re-runs it, including its pre-transaction reads, with jittered backoff
for at most 1.5s, and starts no attempt with less than 250ms left on the caller's
deadline. It then returns 503 `knowledge_busy` (or `collaboration_busy` from
collaboration NOWAIT exhaustion). Replays are safe because prepare replays by
request ID and hash, authorize by request ID, and the collaboration preparation ID
is deterministic. A collaboration commit error is never retried. Never turn these
fences into blocking waits.

### Ordinary exact-session history and lifecycle

The selected binding is `(provider,runtime,agent,configuration,scope,generation,
native_session_id)`. Scope generation is a server UUID; claim generation is a
separate decimal value. Resume unions **every exposure in that exact session**,
including older, failed/cancelled/reclaimed turns and NULL-native rows. History
has no row cap: read every negotiated row in scope newest-first in 128-row
keyset pages (`created_at DESC, id DESC`) and decode each fail-closed. Length
alone never refuses; a corrupt row at any depth is refused, never truncated.
Legacy NULL-version rows carry no delivery by the metadata CHECK and are not
read. Valid claimed-only/empty history differs from actual private exposure
and from legacy NULL metadata.

Before returning any old `PriorSessionID`, unsupported/legacy clients also check
retained provider history across original/current runtime, current agent binding,
immutable daemon/provider and owner/provider identity. A scope/profile/owner
rewrite or a NULL current turn cannot erase older exposure. A known managed
session, meaning one whose history holds a committed preparation with a
non-empty manifest, is not resumable by an unsupported client, even when no
process was ever authorized for it. Claimed-only history and a preparation with
an empty manifest have disclosed nothing private: the claim descriptor is
source-free, preparation commits its manifest before any contribution leaves the
server, and launch authorization requires that preparation. An unsupported
client (gate off, a legacy daemon, or gate on with an option outside the
negotiation allowlist) therefore resumes such a session as ordinary work when
the namespace guard also proves no private exposure. A retained negotiated task
or any private exposure in that provider namespace refuses unsupported delivery,
even when the selected pointer is empty. Unsafe explicit selectors are refused
whatever the gate. For a v1 Claude invocation, any daemon-default or agent custom
argument refuses with `knowledge_invocation_unsupported` when, after the same
unshell-quoting as launch, it is a `--resume*`, `--continue*`, `--session*`,
`--fork-session*`, `--from-pr*`, `--teleport*`, `--cloud*`, `--remote*`,
`--attach*`, `--bg*`, `--background*`, `--desktop*`, `--environment*` or
`--tmux*` long option; a single-dash cluster containing `c` or `r`; exactly a
Claude subcommand name such as `attach`, `logs`, `respawn`, `stop`, `kill`, `rm`,
`agents`, `purge` or `remote-control`; or a bare `--`, which stops option parsing
for later configured arguments. The lists follow
`claude --help` for Claude Code 2.1.316 and live in
[`knowledge_launch.go`](../../../server/pkg/agent/knowledge_launch.go). Agent
`custom_args` JSON that does not decode to a string array refuses the same way;
it is never read as no arguments. Option values are scanned too, so a value
spelled like a subcommand refuses (`--debug mcp`; write `--debug=mcp`), and the
selector is never stripped. Any other option outside the negotiation allowlist
only makes the invocation unsupported, and the history guard then chooses base
execution or refusal. Base execution requires a complete relevant history
proving no private exposure. The runtime guard collects the complete relevant
namespace keys in one index-driven UNION pass, then reads delivery rows by ID
in batches of 128. A selected row that disappears or loses its negotiated
metadata refuses. Namespace size alone never refuses, and the first actual
exposure refuses without reading further. This remains O(negotiated rows) per
claim; no exposure summary or cross-workspace owner rule changes.
Proven legacy sessions preserve their existing behavior.

Supported resume selection scans all relevant matching preparations before an
incompatible binding can take the legacy fresh-binding path. Native refusal or
configuration/session disagreement is retained while the complete history is
decoded. If any matching preparation contains an automatic validity proof,
incompatibility returns 409 `knowledge_context_changed`; it never silently
advertises an empty prior pointer. A pure human legacy fallback preserves the
highest matching manifest version, so a v1 request cannot discard retained v2
history. An explicit empty resume selector remains a fresh execution and does
not relabel or delete the older history.

When the daemon owns a Claude settings file, `buildClaudeArgs` emits its
`--settings <managed path>` pair before filtered default/custom options and
still removes competing configured settings. A dangling required-value option
must not consume the managed flag or make parsing stop before the policy.
Malformed options may fail as ordinary CLI configuration; they do not silently
disable the managed policy. This ordering adds no option allowlist and does not
broaden knowledge launch admission.

Use one `NewOrdinaryLaunchLifecycle(observer)` per logical input. It preserves
the already assembled ordinary environment; any callback `Environment` replacement
is refused. `BeforeLaunch` authorizes each actual physical Provider attempt,
including retries. Callback closures retain exact preparation/claim/attempt
identity. `NativeSessionObserved` synchronously sends raw system/result IDs before
lossy public messages or legacy fallback; the server atomically binds exposure
and pointer and the daemon requires positive canonical ACK.

Process start, native ID, termination, usage and business outcome are separate
facts. Missing native observations publish no pointer; a changed native ID is
retained as a mismatch and refused, never relabeled onto prior exposure. Start,
pin, complete and fail validate the original fence even after gate/negotiation
changes. HTTP supplies a fence argument even for legacy nil; only trusted server
transitions may omit it. Completion's failure reroute preserves it.

Unreachable resume: when the daemon's reachability gate drops the claimed native
session (collected or locked workdir, non-reusable scope, missing session store),
it sends the original binding with `resume_unavailable`. Only while the claim has
no preparation and no attempts, the server replaces the descriptor session with a
new scope generation and an empty native ID in the disclosing transaction,
resolves current knowledge fresh and returns that binding. The dropped session's
history is neither relabeled nor revalidated for this turn and stays bound to its
own generation. A replay needs the original request ID and hash. Any other
flagged request is refused. The daemon launches without `--resume` with the
ordinary continuity notice, and binds only a response that differs from the
claim in generation and native ID alone. An older API rejects the field, so an
upgraded daemon reports `knowledge_unavailable` there; an older daemon never sends
it and stays refused with `knowledge_context_changed` until upgraded.

First launch refusal is terminal with zero processes. Later refusal retains prior
usage, messages and termination, then seals the lifecycle. All knowledge failure
reasons are excluded from automatic fresh fallback, requeue and input replay.
A transient dependency read while building a claim, before any descriptor is
finalized, is not a knowledge failure reason. A typed refusal from claim
finalization, such as the 32-claim bound of one task row or a retained delivery
that no longer matches, settles the task with that reason like a build-time
refusal; requeueing it would rebuild the same refused claim on every poll.
The unreachable-resume rebind is not a failure fallback: it happens before any
disclosure or process of the same input.
`Result.KnowledgeOutput` retains failure evidence separately from failed final
`Output`; both it and `KnowledgeFailure` have `json:"-"`. Deduplicate transcript
evidence and keep private input/Provider stderr out of generic runtime/server logs.
Use persisted task metadata to classify private server failures, not a claimed
client flag or only a `knowledge_*` error string.

### Collaboration host policy

Private support admits **built-in local Claude and Codex** through their respective
knowledge adapters. A custom profile, remote runtime, launch prefix or unsupported
options cannot claim it. Codex contracts are detailed below; adapter support does
not imply real model, platform or release acceptance. Configuration probes revalidate current host options before retained
work runs; a changed safe-selector/persistence contract does not inherit an old
admission.

Each admitted collaboration run, including an empty approved set, uses a unique
actual host directory/session key and neither reads nor saves reusable native
pointers. Every Claude print invocation includes the official
[`--no-session-persistence`](https://code.claude.com/docs/en/cli-reference.md)
**before fingerprinting**. The retained vendor excerpt/hash is in the
[C4 provenance record](../../tasks/archive/2026-11/10-30-collaboration-knowledge-promotion/research/collaboration-runtime-integration-2026-11-01/claude-session-persistence-reference.json).
A unique cwd alone is not
native-store isolation. Missing, valued, negated or reenable forms refuse; an old
CLI rejecting the flag has no flag-removal/base-only fallback. Ordinary resumable
knowledge never negotiates with this flag: a fresh unexposed task takes base
execution, while a retained negotiated task refuses with
`knowledge_invocation_unsupported`. Do not merge the two policies.

The preparation UUID is `uuid.NewSHA1(runID, []byte("multica:collaboration-knowledge:v1"))`.
Original replay reauthorizes the same manifest and frozen handoff. Knowledge
authorization runs inside each existing launch permit before local burn/start.
`NewLaunchLifecycle`, refreshed `mcb_` business credentials, `mct_` termination,
Stop/nonlaunch/proof recovery and record budgets keep their existing meanings.
Knowledge events retain metadata only and are excluded from public records,
checkpoints and handoff-source allowlists. Status remains available for recovery
after source/gate loss; prepared empty sets prevent it being a contribution-count
oracle. No body goes into a supervisor ledger or stable base/CLAUDE file.

## 4. Validation & error matrix

| Condition | Required result |
| --- | --- |
| Switch false / unsupported safe fresh runtime (including safe options outside the negotiation allowlist and ordinary `--no-session-persistence`) | No positive private negotiation; retain history guard and ordinary eligible base behavior |
| Unsupported/unsafe selector could recover managed history, a subcommand or bare `--` would replace the managed argv, or `custom_args` is not a string array | Refuse before native launch; never silently strip the selector |
| Unsupported invocation resumes a session whose history is claimed-only or prepared with an empty manifest | Ordinary resume when the namespace guard proves no private exposure; nothing private was disclosed |
| Stale claim, session, preparation, manifest, prompt or invocation | `knowledge_context_changed`; no replacement snapshot or automatic replay |
| Daemon reports bound native session unreachable before first preparation (the one stale-session case not refused above) | Fresh generation, current manifest, same-turn continuity notice; flagged replay mismatch → `idempotency_conflict`; flagged fresh claim → `invalid_knowledge_request`; altered binding or echoed stale response → `knowledge_context_changed` with zero processes |
| Current consumer/source/credential denied | `knowledge_authorization_denied` |
| Bound exceeded, corrupt proof, missing/ambiguous observation ACK or dependency failure | Fail closed (`knowledge_unavailable` or the precise typed refusal) |
| Transient read failure while building a claim, before descriptor finalization | Requeue that exact claim generation with no failure reason; typed refusals and missing rows stay terminal, including a typed refusal from claim finalization |
| Lock contention exhausts the server's bounded whole-transaction retry (at most 1.5s) and the daemon's three attempts | `knowledge_busy`; terminal for the logical input |
| Missing lifecycle support/mandatory persistence | `knowledge_invocation_unsupported` or collaboration unsupported refusal |
| Source/gate loss after launch | Preserve started/terminated facts and original cleanup authority; refuse another launch |
| Reopened source or reacceptance changed an exposed automatic proof | Refuse old manifest/session; no latest-proof substitution or automatic fresh replay |
| V1 request needs an automatic proof or encounters retained v2 exposure | Explicit protocol/context refusal; no filtered empty manifest or base fallback |

## 5. Good / base / bad cases

- Good: resolve after claim finalization, disclose exact sources once authorized,
  reauthorize every process, and persist raw native observation before a pointer.
  An unreachable claimed session is rebound to a fresh generation at first
  preparation.
- Base: unexposed legacy work and a safe unsupported backend retain base execution.
- Bad: fingerprint provisional cwd, check only the latest successful turn, reuse
  an exposed session after toggling the gate, or treat process start as native ID.

## 6. Tests required

Current automation consumption suites assert both source-lock commit orders for
prepare/reopen and authorize/reopen, positive support-source invalidation, old
manifest refusal after reacceptance, fresh v2 preparation and unchanged human
knowledge. Protocol/storage/daemon suites assert strict dual readers, monotonic
ordinary envelopes and discoverable collaboration slots. The production Web and
native Desktop journey in `e2e/project-knowledge-automation.spec.ts` must include
actual controlled daemon input, old-session refusal and fresh proof restoration;
building a renderer alone is not that acceptance.

`pkg/agent/knowledge_launch_test.go` owns physical process/argv/environment/native
callback contracts. Service `task_knowledge*` suites own current locks, all-status
history, fences and cross-runtime downgrade checks, plus the unreachable-resume
rebind, replay and refusal matrix (`task_knowledge_resume_test.go`) and the
namespace/member-fence holder retry and its bound
(`task_knowledge_concurrency_test.go`; collaboration in
`TestCollaborationKnowledgePrepareWaitsOutSiblingNamespaceHolder`); daemon
`knowledge_context*` suites own each claim transport, actual fake stdin, the
unreachable-workdir drop and the echoed-stale refusal, plus per-task descriptor
isolation (`TestKnowledgeClaimDescriptorDecodeFailureRefusesOnlyThatTask`,
`TestKnowledgeBatchClaimSurvivesOneUndecodableDescriptor`). Collaboration service,
handler and `host_knowledge*` suites own MDT/status/retained-options/persistence.
`task_knowledge_config_test.go` owns exact startup parsing and instance propagation.

`knowledge_context_rebind_boundary_test.go` owns the daemon's local rebind
acceptance matrix: only its recorded drop of the claimed native ID permits a
fresh request; both task and execution resume pointers must be empty. A prepared
binding may change only generation and native ID, and prompt construction must
validate and use that returned fresh binding. These tests do not launch a
Provider. Overlay mutation evidence proves each acceptance check matters; it
does not imply a product defect in an unmutated implementation.

Tagged `internal/daemon/knowledge_server_integration_test.go` and
`cmd/server/collaboration_knowledge_host_composite_test.go` combine real server/DB
with fake Provider processes. Assert exact original-key loss/replay, canonical
ACK, purge/withdraw/expiry before disclosure/start, first/later refusal, source-free
logs, retained termination and unchanged base strings. Run database tests only
with the [explicit isolated database contract](./database-test-isolation.md).
Fake processes and source-bound passing suites do not establish real
Provider/version/OS acceptance; G2 and final integrated evidence remain explicit
[task gates](../../tasks/archive/2026-11/10-30-collaboration-knowledge-promotion/implement.md).

## 7. Wrong vs correct

Wrong: disable knowledge and deploy an older claim reader, or regard a private
manifest as permission to launch again.

Correct: keep guarded readers/history/outbox on rollback, recheck the exact
manifest at every disclosure and physical authorization, and preserve cleanup
facts independently of whether another launch is allowed.

Wrong: let an older reader skip unknown `knowledge_delivery` fields.
Prepare, authorize and observe decode the stored row, change it and re-encode all
of it, so a tolerant reader would erase exposure facts a newer release recorded.

Correct: `knowledge_delivery` stays strictly decoded and fails closed: unknown
fields or an unknown `knowledge_context_version` refuse the task with
`knowledge_context_changed`. Any change to the stored shape bumps
`knowledge_context_version`. Ship a reader that accepts the new version before any
writer emits it, and roll back only to a release whose reader accepts every
version the newer release may have written.

## Codex knowledge adapter

### 1. Scope / trigger

Apply to ordinary or collaboration knowledge executed through the built-in local
Codex app-server. Use the shared default-on startup gate with explicit disable;
preserve existing nonknowledge Codex recovery and the Claude invocation fingerprint.

### 2. Signatures

`ExecOptions.CodexEphemeral bool` is a host-owned execution option.
`KnowledgeCodexConfigFingerprint(env map[string]string)` hashes configuration
sources without exposing credential bytes. Existing knowledge wire shapes and
provider-namespaced session bindings remain unchanged.

### 3. Contracts

The initial Codex contract accepts no default/custom CLI arguments or launch
prefix. Model, thinking and service tier use existing typed options. Invocation
fingerprints bind effective arguments/RPC options, executable/version, cwd, MCP,
configuration sources and persistence policy. Configuration reads fail closed.
Trusted operator configuration remains trusted; this does not disable global
hooks or claim to sandbox arbitrary operator-installed code.

For ordinary managed knowledge, require physical start authorization, then an
actual thread/start or exact thread/resume result with a canonical native ID.
The raw native observation must receive the server's positive ACK before any
knowledge-bearing turn/start or reusable pointer publication. The sent prompt
must match the prepared bytes; finalize any continuity notice before preparation.
Missing IDs, changed resume IDs or failed ACKs cannot fall back to a fresh thread.
Managed execution does not automatically retry a failed app-server process.

Ordinary threads must be persisted for controlled K2 continuation. Collaboration
sets CodexEphemeral=true before fingerprinting, sends thread/start ephemeral=true,
requires an affirmative ephemeral response with no persisted path, and saves no
reusable pointer. It never translates Claude --no-session-persistence into a Codex
flag or removes an unsupported policy to make a launch succeed.

Private stderr, RPC error bodies and asynchronous error notifications stay out of
generic logs and public errors. Preserve precise KnowledgeFailure, already
observed usage/termination and private KnowledgeOutput through existing fields.

### 4. Validation & error matrix

| Condition | Required outcome |
| --- | --- |
| Config, arguments, persistence or invocation cannot be proven | knowledge_invocation_unsupported or exact typed refusal; no unprotected fallback |
| Missing/mismatched native ID or ACK | knowledge_context_changed / knowledge_unavailable; zero knowledge turn/start |
| Exact resume fails | Terminal failure; no thread/start replacement or business-input replay |
| Host response omits or rejects ephemeral policy | Refuse before knowledge turn/start |
| Provider changes across claim/preparation | Reject exact binding; never relabel retained exposure |
| Private provider error | Generic content-free failure with private evidence retained |

### 5. Good / base / bad cases

Good: exact ordinary thread acknowledged before input, or a verified ephemeral
Host thread. Base: ordinary nonknowledge recovery retains its existing behavior.
Bad: broaden the provider allowlist while retaining Claude session assumptions.

### 6. Tests required

Use test-created fake app-server processes for start/ACK/input ordering, exact
resume, missing/mismatched IDs, failed ACK, no second process, unchanged admitted
prompt, config drift, stderr/RPC sentinel privacy and ephemeral rejection.
Service tests must cover fresh/retained history, withdrawal and downgrade guards
on dedicated databases. Host tests prove the actual RPC policy and provider
binding. Real-model evidence remains a separate, explicitly budgeted gate.

### 7. Wrong versus correct

Wrong: substitute a Codex executable in the Claude stream-json harness and call
the existing fake report Codex acceptance. Correct: exercise the production Codex
RPC adapter, current server authorization and provider-specific session policy,
then retain independently bound input and model-behavior evidence.
