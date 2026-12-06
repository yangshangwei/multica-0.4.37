# Personal development issues

## 1. Scope / trigger

Apply when changing the private bridge from a human collaboration handler to an ordinary Agent-assigned issue, or transferring reviewed text between their drafts. This does not restore collaboration execution. Human delivery and ordinary execution remain independent.

## 2. Signatures

- `GET/POST /api/collaboration/issues/{id}/my-work-issue`
- `GET /api/collaboration/issues/{id}/my-work-issue/operations/{requestId}`
- Workspace-scoped `GET /api/issues/{id}/my-collaboration`
- Detail capability `personal_work_issue_version: 1`, independent of `human_delivery_version`.
- `collaboration_work_issue`: source and target workspace/issue references, actor, request ID and normalized payload hash. Migrations 892–894 create the table and separate concurrent unique indexes. No foreign keys.
- `CollaborationService.CreatePersonalWorkIssue`, `ReadPersonalWorkIssue`, `ReadWorkIssueCollaboration`; Core `personal-work.ts`, `personal-work-schema.ts`, `personal-work-draft.ts`; Views `personal-work-*.tsx`.

## 3. Contracts

Only the authenticated current active human handler can read/create their association while the collaboration is in backlog/todo/in_progress, without a pending information request or delivery. Reverse reads additionally require ordinary target access. Never put mappings in shared events, ordinary issue payloads, prompts or participant projections.

Reverse lookup rechecks ordinary issue existence and current target membership in
the same read snapshot before looking for the viewer's mapping. An authorized
viewer with no personal mapping receives HTTP 200 with JSON `null`, including
when another target member owns a mapping. These two cases must be identical so
ordinary issue rendering neither logs expected 404 failures nor reveals another
person's association. Missing ordinary issues, nonmembers, machine callers and
lost source authority retain hidden-resource refusals. Core accepts null as a
valid response while rejecting malformed non-null references.

Creation locks the actor, sorted distinct workspaces, status catalogs/iteration fences and collaboration issue before rechecking authority. Ordinary `CreateInTx` and mapping insertion share one transaction. Only a successful first commit publishes and invokes ordinary assignment enqueue. Replay and recovery never enqueue. A lost commit acknowledgment can retain an ordinary issue with no execution; use ordinary retry rather than recreating it.

POST contains explicit target workspace/Agent, final title/description/status/priority, `allow_duplicate`, `request_id` and all four authority observations. Reject unknown fields. Limit title to 1024 UTF-8 bytes, description to 1 MiB and encoded body to 2 MiB; client validation occurs before retaining an immutable request. Same request and normalized input replay; changed input conflicts. A different request cannot replace the actor's existing association.

Forward results are `create`, `available` (with navigation IDs) or `unavailable` (without target identifiers). Target issue/workspace deletion retains a no-recreate reference; source deletion cleans its mappings and preserves ordinary targets. Populated down migrations refuse to remove mappings or unique indexes: roll back the feature by hiding entry points, retaining data.

Core owns identity/server scoped query keys and retained request snapshots. Mapping existence alone never proves a particular request's input was accepted. Preserve exact request recovery even when a refreshed mapping is available. Unknown outcomes keep their original request ID and text. Confirmed stale authority can release the request only after exact recovery is absent and current authorized state is `create`.

The shared creation form uses a searchable workspace picker and places the full
initial-status directory beside the individual Agent picker. Workspace identity
is its UUID; names and slugs are search/display values. Preserve per-workspace
title, description, Agent and status drafts. A deliberate workspace change
remounts that workspace's fields and returns keyboard focus to the replacement
workspace trigger. Search, selection and preview never create an issue.

Status, Agent and squad directory queries must pass the target `workspaceId` and
AbortSignal through the API's `workspaceRequestInit`. A workspace-bearing Query
key or query parameter alone is insufficient: the server resolves an ambient
workspace slug before the query parameter. Explicit requests clear that slug;
never change the global route workspace mirror to make this account form work.

Only this confirmation form opts into `previewIssueTrigger`'s
`requireValidResult`. Its schema requires a nonnegative integer count equal to
the trigger-array length, validates any blocked entries and accepts additive
fields. New-issue trigger entries may have an empty issue ID. A malformed result
or a single creation containing both blocked and triggered entries is an error,
not a zero-trigger confirmation. Other preview consumers retain their existing
compatible parsing. Loading/refetch/error and unconfirmed current selections
disable both the button and the create handler; retrying the preview only reads.

An empty/compatible-fallback status directory still offers existing built-in
options, subject to strict preview confirmation. Preserve an unresolved custom
key and offer refresh/reselection; do not silently choose Todo or assert deletion.
An explicitly archived entry is unavailable. Custom names and category-based
descriptions come from the target catalog. Backlog means no trigger from this
creation; Todo means ordinary rule-dependent triggering, not immediate running.
Other status outcomes come from the server preview. Unknown blocked reasons use
generic copy without exposing their technical code or inventing a creation ban.

Transfers carry selected plain text and explicit ordinary links, never source comment IDs, private attachment references or executable mentions. Recipient drafts must be reviewed before append; reads and refresh never send. Save appended content and its transfer ID in the same destination storage write before retiring the proposal. Reopening after a failure between those writes must not duplicate text. Recheck persisted destination drafts after preview; another tab's changes require renewed confirmation. Return proposals identify the actual decision using submission ID plus event sequence.

## 4. Validation and error matrix

| Condition | Result |
| --- | --- |
| Former handler, initiator-only, machine caller | Hidden resource response; no private target/source identifiers |
| Reverse lookup by an authorized target member with no own mapping | 200 JSON `null`; no source identifiers or other members' mapping existence |
| Exact retry | 200, original reference, no publish/enqueue |
| First successful creation | 201, one ordinary issue + one mapping |
| Same key, changed input | 409 `idempotency_conflict` |
| Another key already created actor association | 409 `work_issue_exists`; newer text not accepted |
| Active title duplicate | 409 `active_duplicate_issue`; explicit fresh duplicate confirmation |
| Stale responsibility or lifecycle | `stale_revision` / `stale_authority`, or hidden resource after access loss |
| Missing/deleted target | `unavailable`; no automatic recreation |
| Old server without personal capability | Hide personal entry; preserve supported human workflow |
| Old server without human contract | Existing read-only/draft protection |
| Draft storage failure | Keep original draft/proposal; no submit or auto-send |

## 5. Good / base / bad cases

- Good: Li transfers to Wang and Zhang, then back to Li; each actor owns a different ordinary issue, and Li resumes the original discussion.
- Base: handler completes manually without creating any association.
- Bad: deduplicate by title, assume any existing mapping accepted new input, publish the mapping or automatically submit an Agent response.

## 6. Required tests

- `collaboration_work_issue_test.go` in service: concurrent exact/different requests, opposing workspaces, both transfer race orders, rollback, backlog/active enqueue counts, source cleanup, target tombstone, lost commit acknowledgment and two delivery versions with return reason.
- Handler tests: strict body, actual target membership and Agent invocation checks, privacy, large UTF-8 input.
- Migration tests: invalid concurrent-index registry and populated down refusal preserves mappings and indexes.
- Core tests: malformed/old API, identity changes, unknown result, exact request retention, byte limits, draft markers/storage failures and return decision deduplication.
- Views tests: explicit merge/cancel, locked delivery, revised persisted draft, restored recovery with available mapping, manual return send.
- `e2e/collaboration-personal-work.spec.ts`: production Web and real Electron lost-response recovery, chain/reuse, existing result draft, reviewed return comment, resubmission and original initiator acceptance. Synthetic ordinary Agent queue evidence does not establish real-model execution.

## 7. Wrong versus correct

Wrong: create an ordinary issue via HTTP, then separately save the association; on timeout repeat both calls.

Correct: one transaction commits ordinary issue and association with the request hash. Recover that exact request read-only; only the original winning commit may dispatch.

Wrong: save copied text, remove the transfer, and treat either successful call as proof of completion.

Correct: persist destination content with its applied transfer ID, then retire the proposal. A retry sees the marker and retires without copying again.
