# Information exchange and notification research

## Current authoritative relations

- `server/internal/service/collaboration_handoff.go:155` / `:225` implement request/return using existing original-key workflow operations. Request `issue_handoff.purpose='information'`; return `purpose='information_return'` and `parent_request_id` is the consumed request UUID. Request `parent_request_id` instead means an open nested ancestor. Never use proximity or latest activity to pair.
- `server/internal/service/collaboration_workflow.go:322` emits exact `collaboration_event` with `handoff_id`; request/return facts also include `information_request_id`. Notifications retain `(issue_id,event_seq)` for this event but are currently created through `CreateCollaborationNotification`, leaving `source_kind='issue'`, `source_id=NULL`.
- Notification `source_kind` is restricted to `issue|comment|body` in both migration 651 and `packages/core/collaboration/content-schema.ts:134`. Changing it would break installed clients. Add optional fields instead.
- `server/internal/service/collaboration_information_history.go:169` projects validated request/return/repair history. `informationEvent` validates unique event linkage, actor, target and handoff identity. Missing legacy link is `legacy_unlinked`; malformed evidence is content-free `unavailable`.
- Return history's `consumed_request_id` comes from `parent_request_id`; exact event's `information_request_id` must match. Existing detailed restoration facts are validated, including actual restored status and fallback.

## Existing reads and limits

- `GET /api/collaboration/issues/{id}/handoffs?limit=1` already yields the latest **information-only** item, including repairs; ordering is real `(created_at,id) DESC`, not general activity. It can supply a bounded default selection without any scanning. Do not ignore a latest repair/unavailable row and show an older answer as current.
- `GET /api/collaboration/issues/{id}/handoffs/{handoffID}` returns exact handoff. API client methods already exist at `packages/core/api/client.ts:1770` and `:1776` and validate exact issue/handoff IDs.
- These v1 history item AND envelope schemas are closed `z.strictObject` shapes (`information-schema.ts`). Adding optional names to existing server responses unconditionally breaks old clients.
- `current_information_request` on issue detail already has named requester/recipient, note, timestamp, block and authoritative return status. It disappears when fully returned, and a nested return restores the parent request.
- `collaborationParticipantsOptions` supplies current unrevoked participants only. Revoked historical actors may be absent, so it cannot authoritatively name all historical exchanges. `collaborationContentAccounts` is the reusable service projector for bounded historical account IDs; unavailable account rows should remain null.

## Agreed minimal extension

Parent chose one protected bounded read:

`GET /api/collaboration/issues/{id}/information-exchange?handoff_id=<optional UUID>`

Use the existing authorized repeatable-read content transaction, five-second information read budget, final `informationReadFence`, and existing history item projector. Recommended envelope fields are `protocol_version:1`, `issue_id`, `collaboration_revision`, `lifecycle_epoch`, selected exact `handoff_id` (nullable when no history), nullable projected `request`/`response`, and bounded named `accounts` (at most actors/from/to of the two rows). Parent will finalize exact names/shape.

- Default: prefer current active request; otherwise latest information-only handoff. Latest repair means no outstanding exchange; don't silently skip it to stale data.
- Selected request: load its exact row, then the return whose `parent_request_id=request.id` and `purpose='information_return'`. Query at most two rows and refuse ambiguous multiple returns, rather than picking arbitrarily.
- Selected return: load exactly that return and the request referenced by `parent_request_id`.
- Every linked pair must have same issue, complementary purpose, matching exact consumed request, and source/target identities consistent with request requester/recipient; validate through `informationHistoryItem`/`informationEvent` rather than reconstructing metadata.
- Selected repair or unavailable source should show honest unavailable/no exchange state; no fabricated text or actor.
- An old request notification should resolve the same original question plus its eventual return even after later rounds. Exact selected handoff ID remains separate from currently actionable request ID.
- Actions remain controlled only by current issue capabilities/current request ID, never by historical `resolution` alone.

## Notification addition

Add optional `information_handoff_id` and `information_preview` to `CollaborationNotificationView` and the non-strict Core notification schema. Preserve `source_kind/source_id` exactly. Derive fields during authorized reads from retained notification `(issue_id,event_seq)` joined to the exact event, then exact handoff; accept only `information_requested|information_returned` and matching event/actor/handoff/purpose. Existing rows gain correct targets without migration/backfill. Current permissions must gate previews; denied/removed rows omit both fields, names and prose. Preview should be bounded plain text suitable for one/two lines; do not retain full note text in the notification table. A missing/corrupt legacy event omits additions while keeping ordinary issue navigation.

Route addition: `AccountTarget.informationHandoffId?: string|null`, `#information-<UUID>`, mutual exclusion with comment/run/delivery/memory/body anchors. `NotificationRow` uses only validated optional ID and displays preview; comment/body/run behavior stays intact. Existing notification processing stays explicit: selecting a row does not mark read, and reading does not close/resolve the workflow.

## Files and tests

Likely server scope: new information-exchange service/handler files; `queries/collaboration_information.sql` and regenerated SQLC file for paired return lookup; notifications service + query + generated file for exact source projection; route registration in `server/cmd/server`; focused service/handler tests. Reuse rather than modify closed v1 history endpoints.

Core scope: new exchange schema/query and API method; notification content schema; `paths/account.ts`; exports and tests. UI scope belongs to parent/other lane.

Canonical existing tests to extend/reference:
- `server/internal/service/collaboration_information_history_test.go`: exact provenance, source-only access, cursor revocation, byte budgets.
- `server/internal/service/collaboration_handoff_test.go`: nested requests and return chain.
- `server/internal/service/collaboration_notifications_test.go:112`: denial drops title/anchors.
- `server/internal/handler/collaboration_notifications_test.go:141`: filtered privacy and exact targets.
- `server/internal/handler/collaboration_information_test.go:49`: read authority and strict query validation.
- `packages/core/collaboration/information-schema.test.ts`, `information-queries.test.ts`, `content-schema.test.ts`; `packages/core/api/collaboration-notifications.test.ts`; `packages/core/paths/account.test.ts`.

Required new cases: no history, active request, completed pair, exact old request/return after newer rounds, nested parent and child, latest repair, ambiguous or dangling relation, revoked participant, source-member read-only, malformed optional metadata, wrong issue/ID response, bounded plain-text preview, no implicit read/resolve.

## Dirty state before this task

Already modified: `packages/core/api/client.ts`; in nearby Core area also `packages/core/api/personal-work.test.ts`, `collaboration/activity-schema.ts`, `activity-schema.test.ts`, `discussion-schema.ts`, `personal-work-schema.ts`. Proposed history/notifications services, handler files, SQL query/generated files, Core information schemas/queries and account paths were clean when checked. Preserve those existing changes; never reset them.

No product code changed by this research lane. No tests run (read-only research).
