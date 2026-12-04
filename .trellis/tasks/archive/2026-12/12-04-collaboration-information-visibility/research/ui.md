# UI and navigation research

## Confirmed intent

The user selected the combination of the first and third rendered concepts: a task-top question/reply card and notification summaries which open the exact round. Reference is `/Users/artisan/.codex/visualizations/2026/12/04/01a23efc-49c7-7b11-ba2a-01387241a1a0/information-flow-designs.html`. Its layout/copy express intent, not production contracts or a requirement to replace the established task toolbar. Preserve production semantic tokens, shared components, and the existing workflow dialogs.

## Existing integration points

- `packages/core/paths/account.ts:5`: `AccountTarget` has commentId, runId, submissionId, description/memory anchor, memoryVersion. Parser validates one exact hash target, builder rejects multiple targets. `accountRouteKey` at line 97 intentionally removes the fragment and retains view/filter/notification/issue identity.
- Both `apps/web/platform/account-workbench-route.tsx` and `apps/desktop/src/renderer/src/platform/account-workbench-route.tsx` delegate complete URL parsing to that shared helper. A new hash is therefore primarily a Core change; add platform wiring tests but no custom routing store or platform parser.
- `apps/web/platform/navigation.tsx:156` publishes matched committed query and hash during Next transitions. Existing `navigationKey`, `isScopeResume`, and `isHistoryTraversal` must remain authoritative. Do not bypass NavigationAdapter.
- `packages/views/collaboration/notifications-page.tsx:27`: the page protects list data before mounting selected issue content and keeps `CollaborationDetail` keyed by Server/viewer/issue. Changing the selected notification for the same issue deliberately retains detail/form state. `returnRestorationKey` coordinates history returns with matching complete paths. Fresh links and history restoration are different intents.
- `notifications-page.tsx:160`: `NotificationRow` currently targets run, comment, or body; otherwise opens issue without fragment. Its title is a native AppLink and row padding/summary/date use the same `useRowLink` target. Explicit mark-read/archive buttons shield navigation and await success. Merely opening content does not mark it read.
- `collaboration-detail.tsx` owns top workflow and auxiliary drawer, then description, delivery and discussion. It has a callback-based close-drawer-then-focus flow. Add the information card in this top composition without duplicating the entire task detail in notification pages.
- `delivery-panel.tsx:15` is the closest exact-target/focus precedent, but its bounded history search is not needed for information: an exact handoff endpoint already exists.
- `workflow.tsx:50` owns all formal action selection, permissions, locks, original-intent drafts, discard guard, modal life, and mutations. Its `select(action, button)` at line 160 is internal. `initialAction` only accepts transfer/change_status/edit and is initialization-only; expanding it alone does not handle repeated selections.
- Return-information forms already display the authoritative original question and bind `information_request_id`, so card actions should reuse them.

## Suggested smallest workflow interface

Add a narrow optional render prop to the existing `CollaborationWorkflow`, e.g. `information?: (actions: { request?: (opener: HTMLElement) => void; returnInformation?: (opener: HTMLElement) => void; disabled: boolean }) => ReactNode`.

Compute callbacks from the exact existing `available` action set and `locked`, and delegate into existing `select`. Render its content adjacent to the next-action section, outside the separate primary button row. The new card owns presentation/reads only. Do not instantiate a second CollaborationWorkflow, add a second mutation, or implement a parallel form in the card. Another valid narrow interface is a specifically typed imperative action handle, but a render slot avoids effects whose dependencies reopen forms accidentally.

Use the current active request ID as an additional condition for a card's return action. An older notification must never cause return of a historical request. Continue-asking can use the current request capability, with wording that it opens a new request rather than mutating the historical one. Do not make the original person the hardcoded recipient unless explicitly passed through existing picker behavior.

## Exact route and query design

1. Add optional `informationHandoffId?: string | null` to AccountTarget, canonical `#information-<uuid>` parse/build, mutual exclusion with all existing target kinds, and canonical lowercase.
2. Include it in `CollaborationDetail` fresh-target restoration guard. Let the card call `onInformationReady(element)` once for each `${navigationKey}:${handoffId}`. Parent closes the auxiliary drawer before focusing inside actual `account-detail` scroll root. Preserve latest-intent fencing for asynchronous reads.
3. For ordinary opens show active request first. When none is active, show the latest retained request/reply pair from an explicit server projection or exact latest handoff selector. Do not infer from source status or scan unbounded activity/history. Existing `collaborationInformationHistoryOptions` always requests 50 and includes repairs; choosing first returned record is not a safe universal latest-round rule.
4. For explicit notification target use existing `collaborationInformationHandoffOptions(client, scope, issueId, handoffId)` or a newly protected exact-pair endpoint. Current returned records contain `consumed_request_id`, enabling an exact second lookup to the original request. A request record does not currently identify the later return: server-side exact pair projection is preferable to scanning history.
5. Exact handoff schema is strict and exposes actor/from/to UUIDs only, not display names. If extending it, avoid adding fields to existing strict envelope when old-client compatibility matters. A new additive issue/notification summary can expose a pair or IDs, and a distinct response schema can resolve exact pairs with safe display summaries. Server/Core lane owns that decision.
6. Existing protected handoff reads have staleTime 0 and refetch-on-mount/focus/reconnect; individual missing handoffs probe issue access before treating the failure as local unavailability. Reuse these authority boundaries. Never turn failed read into no information, or missing link into guessed question/reply matching.
7. `CollaborationDetail` copy-link spreads destination and changes view to participating: new target must survive this copy. The activity comment link at `activity.tsx:55` also spreads destination but intentionally clears other targets; add `informationHandoffId: null` there or builder mutual-exclusion will throw.
8. Back/Forward or scope resume must load the selected content but restore memento rather than replay focus. Do not null the selected handoff simply because returning: that can paint latest-round content in a history target. Separate selected content ID from fresh reveal intent.
9. If showing an old round while a new active request exists, label the selected content historical and provide a clear current-round return path. Do not mislabel a past returned handoff as current handler assignment; current handler comes from issue.

## Notification summaries and compatibility

`content-schema.ts:134` uses a strict enum of source_kind issue/comment/body in installed clients. Prefer additive `information_handoff_id` and `information_preview` fields with source_kind still issue, similar to the existing optional run_id. Only present the fields when can_open is true and event kind is information_requested/information_returned; reject conflicting targets and strip data for unavailable/removed items. Rows from old servers without these fields still open the task normally. Do not claim exact historical targeting for an old row whose identity is unavailable. Backend may enrich legacy rows by their existing event link, if proven exact.

Use plain text/line-clamped preview for the list; full card uses restricted RichContent. The confirmed mock has “新回复”; only render new/unread text when a real notification read state supports it. A retained latest response alone is not proof it is unread. Neutral “补充回复” / “已补充” is accurate on ordinary task entry. Read notification must remain independent of task state and formal return.

## Tests and validation

Canonical Core: `paths/account.test.ts` (round trip, exclusivity, invalid/uppercase UUID, key exclusion); `collaboration/content-schema.test.ts` (optional fields, legacy, malformed/private leakage); `collaboration/information-queries.test.ts` (exact identity, denied/404 isolation, stale scope); new pure selector test only if there is meaningful selection logic.

Canonical Views: new `information-panel.test.tsx` (current request + latest returned pair, selected historical pair, local loading/error/retry, long content, names, capabilities, no read/write on mount); `notifications-page.test.tsx` (preview and exact links, unread/read semantics, action isolation); `run-navigation.test.tsx` (same-issue different handoffs, repeated navigation, delayed targets, retained drafts, history offsets); `collaboration-detail.test.tsx` (top composition and drawer-close focus); `information-workflow.test.tsx` for existing formal return/request behavior only if touched. Add activity comment target clearing regression.

Commands: `pnpm --filter @multica/core exec vitest run paths/account.test.ts collaboration/content-schema.test.ts collaboration/information-queries.test.ts`; `pnpm --filter @multica/views exec vitest run collaboration/information-panel.test.tsx collaboration/notifications-page.test.tsx collaboration/run-navigation.test.tsx collaboration/collaboration-detail.test.tsx collaboration/information-workflow.test.tsx`; package lint/typecheck afterwards.

Real UI: `.trellis/spec/web/frontend/e2e-run-environment.md:34` requires production Web. `make up C=api,web ARGS="--web-mode production"`, verify `make status ARGS="--json"`, and `make env-exec ARGS="-- pnpm exec playwright test <focused-spec> --workers=1 --retries=0"`. Existing `e2e/collaboration-notifications-page.spec.ts` covers Web and real Electron and requires task API/database variables plus built native renderer for Desktop. Existing information-recovery suite is a larger opt-in PAY241 suite, not a quick prerequisite. A narrow public-API two-account information flow spec is more targeted for this change. Reuse fixture authentication, native harness and recorded origin rules; do not claim native acceptance from browser-only checks.

## Existing dirty files to preserve

At research start: `packages/views/collaboration/activity.tsx`, `activity.test.tsx`, `workflow.test.tsx`; both `packages/views/locales/{en,zh-Hans}/collaboration.json`; Core activity-schema and tests, discussion-schema, personal-work-schema. Notification page, core account routes, information-schema/queries, workflow implementation and collaboration-detail implementation were clean. Do not overwrite unrelated dirty changes; translations will require a scoped addition.
