# Human collaboration and shared execution retirement

## 1. Scope / Trigger

Collaboration manages human responsibility, discussion, retained files, information requests and formal delivery. Shared AI registration, offers, consent, configuration changes, commands, execution, continuation and collaboration-specific managed stages are retired. This contract supersedes their positive admission sections in older collaboration specs. Ordinary workspace Agent/Squad, ordinary project/child artifact policies, description assistance and independent project knowledge remain separate.

## 2. Signatures

The [personal development issue contract](./collaboration-personal-work.md) adds a
private human-owned ordinary issue association. Its Agent execution remains
ordinary; explicit text transfer never grants shared execution or acceptance authority.

- `GET /api/collaboration/creation-options` and issue detail declare `human_delivery_version: 1`.
- Human create/comment/participant/information/delivery/lifecycle APIs keep their existing request identities, observations and receipt GETs.
- Authorized retired writers return HTTP `410`, code `collaboration_ai_removed`. Authentication and object authorization precede this refusal.
- Migration `890_collaboration_human_delivery` makes `issue_collaboration.ai_policy` nullable with no default, permanently constrains execution gates false and retains all historical rows.
- The original termination/proof/receipt interfaces remain only for retained identities. They cannot issue new launch authority or create business output.

## 3. Contracts

Human authority derives from current initiator/handler/participant/source facts. Human workflow transactions do not acquire execution queue/grant/target locks, stop/reopen queues, or wait for run settlement. `collaboration_session` remains the owner of human event sequences; its queue state cannot determine human completion. Admin list/detail parsers and original lifecycle receipts must also accept every retained queue state independently of human status. Derive admin actions and successor requirements from human status category; queue changes cannot invalidate a human input snapshot. Collaboration stage reports and managed execution are not human delivery prerequisites. Independent ordinary project/child rules still apply to those ordinary objects.

A new client verifies the v1 marker before collaboration writes, scoped to the server and credential identity. An old server without the marker permits reads only; preserve client drafts. Human comments send once without an AI preflight. Source-workspace members with discussion permission may have no participant write context: preserve null participant/account epochs rather than denying discussion or inventing participation. The server revalidates their actual source membership. Old clients may send empty execution-protocol fields or a pure human preview; none of these create execution. Structured nonempty AI intent is refused atomically.

Never change an unknown request payload under its original key. GET retrieves the original committed result. For an absent legacy mixed-comment result, an explicit retry may send the exact original payload after v1 confirmation to obtain its durable retirement refusal; only a subsequent explicit human send uses a new key and cleaned intent. Retired execution pending records do not auto-POST or disable human forms. Legacy drafts preserve text/files and translate manual intent to `legacyKnowledgeExcluded: true`; new creation persists that exclusion without exposing an AI mode.

Historical manual tasks remain excluded from automatic knowledge extraction, including retries/reopen. The v1 detail DTO exposes `legacy_knowledge_excluded` from the stored historical policy. Never infer this fact from the inert legacy `ai_policy: manual` response projection: that field exists for old-client compatibility and also appears on new tasks. Human acceptance is the knowledge closure fact; queue/proof settlement is not. Historical Agent authors, file attribution, source links and result bytes remain readable under current access. Run anchors safely return to the task description; no replacement execution-history screen is added.

Collaboration source-project moves and clears do not consult the retired managed-stage policy. Preserve source membership, lifecycle, parent/child and ordinary delivery policy checks, including the separate project-delete gate. Generic completion-authorization endpoints targeting a collaboration issue must verify the same v1 server contract as collaboration-prefixed writes; ordinary targets keep their own rules.

Upgrade stops old writers before migration. Waiting work is cancelled. Only a run with zero authorized attempts, no start and an eligible prelaunch state may become `never_launched_proven`. Permitted/unknown/running rows retain capacity until original valid terminal proof. Groups settle only when every retained descendant satisfies the canonical termination predicate. Offline daemons recover original ledgers/identities, never claim, permit, fork, expand or resume shared work. Old CLI environment cannot fall back to ordinary credentials.


### Independent initiator and preserved authorship

`issue_collaboration.initiator_user_id` is the sole human initiation/acceptance identity. The ordinary `issue.creator_type/id` remains historical attribution, including Agent authors. `CollaborationIssueAccess.InitiatorUserID` carries the authority; its legacy `Creator` boolean and the API `creator`/`creator_user_id` projections mean initiator, not original Issue author. Never authorize with `initiator OR issue.creator` or fall back to the old creator when the column is unavailable.

New create and conversion writes explicitly provide the initiator. Migration 896 validates and backfills existing human authors, including disabled accounts; missing/nonhuman historical identities refuse migration with a diagnostic rather than selecting a replacement. The column has no default and no foreign key. Downgrade is refused because dropping the identity would restore incorrect acceptance powers. Stop old writers before migrating or enabling conversion.

Workflow account-lock hints, removal/return target, submission/decision/self acceptance, information return, completion consumers, knowledge permissions, source/detail/admin projections and admin disabled-account checks must use the same initiator. A disabled original author does not enable administrative takeover when the initiator remains active. Ordinary task/child/chat authors and immutable past event/receipt bytes are not rewritten.

Focused evidence: `12-04-triage-iteration-collaboration-dispatch/research/w1-initiator.md` records current service/migration/handler tests and limits. These checks are not full Web/Electron release acceptance.

## 4. Validation & Error Matrix

| Condition | Behavior |
| --- | --- |
| Authorized retired mutation | `410 collaboration_ai_removed`, no new execution |
| Unauthenticated or unrelated object access | Original auth/not-found refusal, no object disclosure |
| Server has no v1 marker | Client writes refused, reads and drafts preserved |
| Original receipt exists | Return exact original outcome after current access checks |
| Unknown commit | Preserve key/payload; GET recovery, no implicit resubmission |
| Legacy manual task/draft | Excluded from automatic knowledge |
| Human task has closed/paused queue or legacy stage | Human authorized delivery remains possible |
| Uncertain launch or offline daemon | No inferred termination/capacity release |
| Old administrator opens execution / down migration | Refused; creation control remains independent |

## 5. Good / Base / Bad Cases

- Good: an external human submits, initiator returns to a named person, that person resubmits and the initiator accepts the exact result, with no shared runtime.
- Base: an existing manual task keeps comments, files, event sequence and knowledge exclusion after migration.
- Bad: set a default to manual while leaving registration/claim/ordinary-task bypasses enabled; treat a disconnected daemon as proof of termination.

## 6. Tests Required

`collaboration_human_delivery_test.go` protects role/lifecycle/legacy-stage independence. `collaboration_ai_retirement_test.go`, handler retirement tests and real router tests cover authorization and every retired entry. `migrate_collaboration_human_delivery_test.go` executes migration 890 against populated historical states, asserts exact retained values and uncertain reservations, and refuses downgrade. Daemon/CLI retirement tests run deterministic owned processes and check no new launches, original sealed proof replay and unknown capacity. Core human-contract/draft/pending tests verify old server, server switch and unknown request behavior. Production Web and actual Electron cover delivery, retained files, history/ACL, account scope and recovery; collection/build alone is not business evidence.

Native ledger recovery runs on Linux, macOS and Windows. Keep POSIX mode checks
in Unix tests and Windows DACL checks in Windows tests; a generic fixture must
not skip Windows when its production ledger is supported. The native evidence
gate rejects skipped required descendants as well as failed/missing tests.
`TestHostRetiredRecordingRestartReplaysOriginalCheckpointWithoutExecution`
reopens durable state after a lost checkpoint receipt, replays the exact original
identity/content/credential and advances recording acknowledgement without a new
claim, permit, proof or launch. Do not retain a removed positive handoff test name
as the gate's required evidence, or replace it with a name-only synthetic pass.

Recording-gap identity tests use the normal caller context and retain the
production one-second shared telemetry budget. An artificial two-second parent
deadline reduces that budget to under500ms; it makes ordinary Windows durable
writes a deadline-exhaustion test instead of a gap-settlement test. Keep the
separate backlog/deadline regression proving original proof priority and durable
pending-record retention when the budget expires; never raise the production
budget or retry assertions until they pass.

## 7. Wrong vs Correct

Wrong: close `collaboration_session.queue_state` when a human accepts, or require a QA run before accepting an old stage task.

Correct: persist the exact human delivery decision and lifecycle independently, retain the human event sequence, and let only original terminal evidence settle retained execution facts.
