# Research: Preimplementation review of triage quick confirmation

- Query: Does the selected quick-confirm plan fit current frontend queries, assignment permissions and backend accept/retry contracts? What interfaces should D1/D2 expose?
- Scope: Internal, read-only product review; research output only.
- Date: 2026-12-06

## Verdict

**Approved for implementation within the supplied scope.** No product decision requires another UI selection round, new API, schema migration, dependency or backend eligibility change. The requirements already cover the substantive gaps below; treat these findings as implementation clarifications and required regressions. D1 can start after the coordinator records this review and activates the task.

The imported documents contain historical statements that implementation has not been authorized. Those describe the previous planning session. The current user request explicitly authorizes task creation, review and implementation after review, preserving R1–R9, AC01–AC19 and D1–D6.

## Current code and substantive gaps

### 1. Read membership query state, not only the retained role

`packages/core/permissions/use-current-member.ts:17` exposes userId/role/member/isLoading only. At line 24 it reads `memberListOptions`, but drops error, fetchStatus and placeholder state. A failed refresh can therefore leave an apparently valid role available. The old preview at `packages/views/triage/triage-execution-preview.tsx:133` only checks membership.isLoading and omits membership from its prerequisite error set.

D2 must also observe the member Query itself (same key, deduplicated request), or compose identity plus membership directly inside the new scoped hook. Check success, non-placeholder and `fetchStatus !== "paused"` before treating current membership as authority. Do not change the global membership hook merely to satisfy this feature. Keep an ordinary successful background refresh distinct from pending/paused/error; it need not erase identity.

### 2. Required queries differ by target and by action

The existing preview only enables squads after a squad is selected. A proposal must instead be checkable before selection. Read the workspace candidate lists while the feature is enabled and derive readiness separately for current target and the single first project configuration.

A failure in squads must not block a selected standalone agent, and a runtime/resource read failure must not independently block an otherwise legal plain acceptance. A missing/archived/denied assignee does block plain acceptance. Unknown target authorization must not produce a selectable authorized row or a ready badge. A failed resources read must remain unknown, not `[]`.

`packages/core/projects/execution-squad.ts:7` already normalizes the ordered project array and old singleton. Use its literal first configuration; never filter to ready configurations before choosing index zero. `getProjectSquadReadiness` at line 87 is intentionally unsuitable: it requires full roster and every member/runtime.

### 3. Explicit scope checks are necessary for shared list queries

`packages/core/workspace/queries.ts:49` scopes member API reads explicitly. Agent reads at line 56 include workspace_id. Squad reads at line 110 use a workspace-scoped query key but call `api.listSquads()` with the global request workspace. The existing runtime list should be checked for the same ambient-header pattern before use.

D2 must validate every consumed entity against wsId, plus project ID for project/resource data. Treat a successful nonempty list containing foreign-scope data as unavailable/error, not as an empty local list: otherwise an absent matching runtime could incorrectly enter the legitimate hidden-runtime fallback. Query keys alone do not establish returned data identity. Preserve existing query wrappers and do not broaden this into a repository-wide API refactor. If a necessary endpoint already accepts scoped request options, use them without inventing a new endpoint; otherwise scope-safe request adaptation must remain bounded to this feature and be covered by a switch test.

Project reads already have the required protection: `packages/core/projects/queries.ts:24` passes explicit workspace, signal and `protectProjectRequest`; `packages/core/projects/access.ts:108` rejects changed access/session epochs. Reuse this path.

### 4. Do not leak revoked cached details

A failed query can retain data. The returned context must redact current agent/squad/runtime/project/resource display data when the relevant authorization read is denied or no longer trustworthy. The form retains the identity pair for explicit clear/replace/restore, not the formerly visible name or runtime details. A neutral unavailable label is sufficient.

Assignment authorization mirrors `packages/core/permissions/rules.ts:57`: agent ownership or invocation targets, not runtime management rights. A hidden runtime remains executable only when the valid agent is bound and its current server-projected availability is online. A visible runtime must itself match workspace and be online. Do not require the invoking user to own that runtime.

### 5. Session identity must cover callbacks and reset drafts

`packages/views/triage/triage-page.tsx:1051` currently mounts the dialog without an identity key. Its fields are initialized once from item, and `triage-action-dialog.tsx` calls onSuccess/onClose after await without a session check. Use a keyed session for wsId/issueId/action plus an invalidated mounted/session token. Keying alone cannot stop an old asynchronous closure calling the parent's current setter.

Project transitions need a generation/epoch in addition to projectId: A→B→A must not accept an old A proposal merely because IDs match again. Readiness recomputation may use already-cached current data, but asynchronous proposal application must match the current project generation. A user selection or clear makes source=user and permanently outranks automatic suggestions for that confirmation session.

### 6. Freeze the complete uncertain intention

`packages/core/triage/mutations.ts:19` already captures workspace in each invocation and keeps cache updates scoped to the original command. Retain it. D5 owns one synchronous in-flight lock and a frozen complete request payload, including action, revision, fields and reason, with its request_id. On transport or malformed-response uncertainty, allow only replay of that frozen intention until resolved; do not re-evaluate execution readiness and silently create a changed request.

A known preacceptance validation failure can unlock editing. An ambiguous server/transport failure cannot be inferred to mean no acceptance. Replaying the original request resolves the durable receipt even when the live task is now accepted. A current-task refetch that returns accepted must route to result recovery, not merely update revision and expose Accept again.

`packages/core/api/triage-schemas.ts:27` validates receipt/item identity; unknown future execution statuses remain strings intentionally. Therefore a parsed HTTP 200 is not enough to close the dialog as a recognized success. Classify known action/admission/execution combinations, otherwise preserve result-check/replay UI.

### 7. Recovery presentation needs a small shared completion

`packages/views/triage/triage-page.tsx:255` preserves the selected task for pending/failed receipts but advances to the next task for queued. `TriageExecutionStatus` in `triage-history.tsx:374` only renders pending/failed and never queued. D5 should provide truthful queued acknowledgement at the handoff (for example existing feedback infrastructure) and retain the existing history status surface; do not create a competing execution state system.

History retry currently shows the raw error and leaves Retry available. A 409 whose message is `execution assignment or context changed; make a fresh explicit run decision` requires an explicit formal-task link and no automatic retry/reassignment. Since the existing server has no dedicated structured code for this conflict, bounded recognition of this known message/status belongs beside the existing recovery presentation; do not interpret every 409 as context change.

## Backend contract verification

- `server/internal/handler/triage_actions.go:44`: plain acceptance checks project, member/agent/squad references and invocation permission. Archived squad and leader are invalid. Runtime binding is not part of plain assignment validation, so offline/unbound valid AI can be accepted.
- `triage_actions.go:138`: omitted fields inherit candidate project/assignee. Explicit clearing must send both assignee fields as null.
- `triage_actions.go:212`: reference checks precede date/label/admission mutation. Dates reject start after due at line 223; acceptance status must resolve to active backlog/todo at line 196.
- `triage_actions.go:294`: squad execution targets only leader_id; no full-roster availability gate.
- `server/internal/service/agent_ready.go:129`: ordinary offline is waitable. Preserve this backend behavior while retaining the requested online-only confirmation UI.
- `triage_actions.go:359`: durable request replay is checked before normal new-action validation, so the original frozen request can recover an accepted result.
- `triage_actions.go:549`: acceptance and pending action commit before execution preparation. Lines 558–566 can return accepted + pending/failed after an execution error.
- `triage_actions.go:618`: only the original authorizer can retry. Line 629 returns an existing task immediately; lines 659 and 694 reject changed execution context; lines 702–707 create a task and save the action/task link in one transaction. A failed first start with no task can create the first task on recovery. A stored task ID prevents a second creation.

## Proposed D1 interface (freeze before parallel lanes)

Use one pure state owner for assignee identity and source. Names below are a concrete recommended contract, not mandatory API churn:

```ts
export type TriageAssignee =
  | { type: "member" | "agent" | "squad"; id: string }
  | { type: null; id: null };
export type SelectionSource =
  | { kind: "initial" }
  | { kind: "project-default"; projectId: string }
  | { kind: "user" };
export interface ExecutorSelection {
  assignee: TriageAssignee;
  source: SelectionSource;
  projectId: string | null;
  projectEpoch: number;
}
export type ExecutorSelectionEvent =
  | { type: "user-select"; assignee: TriageAssignee }
  | { type: "project-change"; projectId: string | null }
  | { type: "default-ready"; projectId: string; projectEpoch: number; squadId: string };
export function createExecutorSelection(initial: TriageAssignee, projectId: string | null): ExecutorSelection;
export function transitionExecutorSelection(state: ExecutorSelection, event: ExecutorSelectionEvent, initial: TriageAssignee): ExecutorSelection;
export function assigneeFields(assignee: TriageAssignee): Pick<TriageFields, "assignee_type" | "assignee_id">;
```

The dialog may embed these values in its existing draft state rather than duplicate assignee state. If fields remain the canonical state, the reducer should instead accept/return `{ fields, source, projectEpoch }`; do not maintain two independently writable identity pairs. `default-ready` means D2 already checked prospective readiness, not ordinary form fields. The reducer still checks current project/epoch, initial AI precedence and source. Explicit clear and restore are `user-select` with null pair/original member pair. Session-token checks surround asynchronous application at the UI boundary.

## Proposed D2 interface

```ts
export function useTriageExecutionContext(
  wsId: string,
  fields: TriageFields,
  enabled: boolean,
): TriageExecutionContext;
```

Recommended returned structure:

- `projectCandidates`, `workspaceCandidates`: arrays of agent/squad rows with stable typed identity, public display data, project-default flag, `assignment: valid|checking|check_failed|unavailable|invoke_denied`, and separate runtime readiness. Keep configured order and deduplicate by type+ID.
- `projectGroupState`, `workspaceGroupState`: distinguish loading/error/ready-empty and independent retries; a single aggregate failure must not discard the healthy group.
- `selectedAssignment`: current reference validity, independent of execution conditions; member and null pairs supported here though never offered as AI picker options.
- `originalMember` lookup can be returned from current member Query when the dialog supplies its original pair, or derived from the same Query by the form; never infer member validity from a cached name alone.
- `proposal: { projectId, squadId, readiness } | null`: exact first configured candidate, checked before selection. Its readiness cannot depend on fields.assignee or required priority.
- `readiness`, `canExecute`, `agent`, `squad`, `runtime`, `project`, `resources`, `resourcesKnown`, `hasProject`, `retry`, `isFetching`: preserve the existing summary's needed read-only data, with redaction and known/unknown semantics.

Keep D2 headless. Localized row labels and accessibility text belong in views. `canAccept` is finally composed by D5 from reference validity, normal field validation and submission state; D2 must not make runtime/resources a plain-accept gate.

## Files found and related specs

- `packages/views/triage/triage-action-dialog.tsx`: existing one-action draft and request signature, missing durable uncertain-state lock/session fencing.
- `packages/views/triage/triage-execution-preview.tsx`: existing read-only prerequisite composition and summary.
- `packages/views/triage/triage-fields.tsx:156`: controlled field editor already supports scoped IDs/date error wiring; add minimal hiding/disabled controls without changing generic picker behavior.
- `packages/views/triage/triage-history.tsx`: retained execution status/retry UI.
- `packages/core/projects/execution-squad.ts`: ordered defaults and deliberately stronger configuration-health helper.
- `packages/core/triage/{queries,mutations}.ts`: existing scoped reads, request/cache identity, no new API needed.
- `packages/core/api/triage-schemas.ts`: strict receipt shape and identity with forward-compatible status strings.
- `.trellis/spec/server/triage.md`: admission, assignment, two-phase execution and replay rules.
- `.trellis/spec/server/project-execution-squad.md`: ordered default configuration and project lead distinction.
- `.trellis/spec/core/frontend/index.md`, `.trellis/spec/views/frontend/index.md`, `CLAUDE.md`: boundaries, query state ownership, testing ownership.
- `.trellis/spec/web/frontend/e2e-run-environment.md`: production build, isolated environment, native verification requirements.

## Caveats / Not Found

- This is static preimplementation review, not product verification. No tests or real agent processes were run by this research lane.
- No external sources were needed; repository source is authoritative for these existing APIs.
- Existing list response fallbacks may normalize malformed payloads to empty arrays; the hook cannot prove original wire validity from such a normalized empty list. Preserve the stated limitation, do not pretend a local check repairs the entire parser layer.
- Existing preview tests mock the entire field editor (`triage-execution-preview.test.tsx:93`); they do not prove picker interaction. D3/D5 require actual picker keyboard/selection and payload assertions.
