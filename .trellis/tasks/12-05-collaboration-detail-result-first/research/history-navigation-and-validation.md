# Delivery history, navigation, and bounded validation

Research date: 2026-12-05. Read-only inspection of the working tree at observed HEAD `b7acfb6608c4ff25a024fc20693f1ac3f2295f02`; the assignment initially named `7a01aa4533`. No production files, task lifecycle state, services, or tests were changed/run. This document supports selected Scheme A; it is not implementation evidence.

## 1. Current facts and the no-backend boundary

| Fact | Evidence | Design consequence |
| --- | --- | --- |
| `has_history` means at least one delivery exists, including the displayed delivery. | `server/internal/service/collaboration_delivery.go:362`: summary reads one event and sets `Latest, HasHistory` together. | It cannot answer “are there earlier deliveries?” or provide a version count. Do not hide the initial history affordance or show a zero count solely from this flag. |
| `current` is the unresolved submission within the nonterminal/current lifecycle; `latest` survives decisions and reopening. | Server summary `:378`; `packages/core/collaboration/delivery-schema.ts:37`; `presentation.test.ts:64`. | “本次待验收” must refer to real `current`; a fallback `latest` is “最近一次交付”, including a prior lifecycle. An accepted prior result does not make the reopened task accepted. |
| When both exist, `current` and `latest` must be the identical submission. | `delivery-schema.ts:39`. | There is exactly one primary record: `current ?? latest`. Exclude that ID from earlier history so it does not appear twice. |
| History is descending by `event_seq`; cross-page order, conflicting duplicates, and cursor cycles are validated. | `delivery-schema.ts:44`; `delivery-queries.ts:6`. | Preserve the existing protected infinite query and ordering; do not synthesize version ordinals from partial pages. |
| Result, basis, source comment, and file IDs are immutable submission evidence. | `delivery-panel.tsx:65`; `workflow.tsx:565`. | Reuse `CollaborationSubmissionRecord`, including in the existing decision dialog. History remains read-only and has no independent workflow controller. |

Sources above are repository-relative. The existing detail spec currently mandates requirements → result → discussion (`.trellis/spec/views/frontend/collaboration-detail.md`, “Hierarchy and role-specific actions”). The eventual implementation must update that sentence to the approved phase-dependent order while preserving its navigation, recovery, and authority rules.

## 2. History states without an eager query

The existing history query is enabled only when the disclosure is open or a fresh deep link requests an earlier submission, and `has_history === true` (`delivery-panel.tsx:24–25`). Retain that boundary. `delivery-queries.ts:33` intentionally uses `staleTime: 0`, no automatic retry, and refetch on mount/focus/reconnect while enabled.

| State | Presentation | Allowed read behavior |
| --- | --- | --- |
| Delivery projection missing | Existing protocol/unavailable wording, distinct from no delivery. | No history discovery request. |
| `has_history === false` | No earlier-history disclosure. | No history request. |
| History not inspected for this observation | A compact “查看交付历史” affordance, without a fabricated count or “暂无”. | First click enables the existing query. |
| Loading | Local status at the history position; primary record stays readable. | Existing request only. |
| Failed initial/next-page/refetch read | Local error and explicit refresh; retain already readable authorized records. | Retry remains GET-only. Do not turn failure into an empty state. |
| Successful partial result | Show loaded prior records and “加载更多”; no claim that there are no earlier records even if the first page contains only the primary record. | Explicit pagination, except bounded deep-link discovery below. |
| Successful exhausted result with prior records | Collapsed/expanded history with real records. | Preserve normal lazy behavior. A count, if shown, must say loaded count until exhausted. |
| Successful exhausted result with zero prior records, observed for the current revision | A lightweight “暂无更早的交付记录” message. | No extra request to prove the empty message. |
| Revision changes after a known-empty read | The old absence is no longer current; return to unknown presentation. | If closed, wait for the next explicit open or fresh target. Do not eagerly refetch. |

**Known-empty predicate:** successful, no active failure, settled, exhausted, zero prior records, and a successful history observation bound to the current scope/issue, primary submission identity, lifecycle, and `collaboration_revision`. Do not derive this from `has_history`, `prior.length`, `hasNextPage`, or Query `isStale` alone.

The history response has no revision field (`delivery-schema.ts:44`). Therefore “revision current” requires an explicit client observation contract: capture the current issue revision when the relevant existing history read begins; certify the completed result only if that issue observation is still current when the read settles. A revision change during the read leaves the state unknown. Cached data with no matching observation cannot be relabelled current merely because the component remounted. This is local observation metadata, not a second server-data store; keep submission data in Query. Do not compare unrelated timestamps or infer freshness from request completion time.

Preserve the user's focus when empty becomes known. The safe minimal behavior is to keep the disclosure/trigger stable for the opening interaction and show the quiet empty message inside it. A design that replaces the trigger with plain text must explicitly transfer focus to a surviving named history heading/message, or defer removal while the trigger is focused; never silently detach the active control. Avoid a disabled decorative button.

## 3. Selected design: one owner with a layout callback

The final design keeps `CollaborationDeliveryPanel` as the single query and submission-anchor owner. A `renderLayout({ current, history })` callback lets Detail insert requirements and choose the order without extracting a second controller:

- `CollaborationDeliveryPanel` retains `historyOpen`, the existing infinite query, the revision-bound known-empty observation, primary-ID deduplication, pagination, read errors, target discovery, and its existing `consumed` ref. Its `root` becomes a generic, unnamed composition container enclosing both supplied nodes and the inserted requirements.
- `current` is the primary `current ?? latest` region, with the exact evidence, factual current/latest label, and provided action surface. Keep `id="delivery"`, its accessible region name, and `id="delivery-{submission.id}"` on the exact record here; the outer composition root must not inherit the delivery region label.
- `history` is a separate read-only visual region inside that same root, with a stable distinct target such as `delivery-history`. It does not own another query or anchor-consumption protocol.
- `CollaborationDetail` invokes the layout composition with delivery → requirements → history for the approved review case and requirements → delivery → history for execution. Discussion remains outside and after the composition. Keep the current and history nodes as stable keyed siblings; insert requirements as another stable keyed sibling rather than introducing phase-dependent wrapper subtrees.
- `CollaborationSubmissionRecord` remains shared by the primary region, history, and existing acceptance/revision dialog. Workflow remains the sole mutation/dialog controller.

**Deep-link boundary:** retain the existing root-scoped `querySelector` for `delivery-{submissionId}` (`delivery-panel.tsx:34`) on the generic outer root, which now encloses both primary and historical records. Do not attach that ref to only the inner `#delivery` region, place history outside the root, or broaden the lookup to `document`; the acceptance dialog also renders the same submission record (`workflow.tsx:565`). Excluding the primary ID from history keeps the root's target unique. Requirements nested inside this generic root remain descendants of Detail, so its existing `#description` lookup still works.

Keep the existing `${navigationKey}:${submissionId}` consumption identity and identity-scoped DeliveryPanel mount. The one owner can observe a record moving between primary and history without resetting its consumed ref, while a new explicit navigation key may reveal the same record again. Its existing `onSubmissionReady` callback continues to delegate auxiliary closure and actual container scrolling/focus to Detail. Do not add a new global focus-consumption protocol or duplicate either region in the returned layout.

**Rejected alternative:** extracting history into a separate query/anchor-owning component was considered, then rejected because it splits the current root lookup and consumption ownership. It would require routing exact targets between roots and coordinating duplicate focus consumption. The selected callback achieves the visual separation with the existing query and navigation owner.

## 4. Pagination, failures, and exact links

Preserve these existing behaviors from `delivery-panel.tsx:29–59` and `delivery-queries.ts:30`:

1. A fresh link to an older ID opens history even when the user has not clicked its trigger. A link to the primary ID does not fetch history.
2. Each page requests the existing limit of 50. Automatic target discovery follows `next_cursor` only while a target is absent, a page is available, and no fetch is running, with the existing ten-page bound. Manual “加载更多” remains available beyond that bound.
3. Scope resume/history traversal suppresses fresh target discovery and focus. Notification return suppresses `submissionId` separately; retain that suppression on the single DeliveryPanel owner.
4. When an earlier target is not loaded, retain factual “该交付尚未加载” wording and recovery access. Exhausted history is not permission to substitute the newest result for the requested record.
5. A history failure must not remove the primary result. Structured authorization denial remains the existing Core protected-read behavior, which removes protected issue data; a missing route on an older server is unavailable rather than automatic authorization loss (`delivery-history.test.ts:34,52`).

Keep a bounded stop-on-error regression requirement: the current automatic pagination effect checks `!historyFetching` but not `history.error`. Verify that a failed later page with retained data/`hasNextPage` does not trigger further automatic reads; expose explicit retry and retain the ten-page cap. This is a source-derived risk requiring a regression test, not a proven existing runtime bug or a reason to broaden the redesign.

## 5. Root reordering must preserve navigation and mounted identity

`collaboration-detail.tsx:35–143` coordinates more than simple scroll-to-element behavior:

- `isScopeResume || isHistoryTraversal` restores the saved `account-detail` scroll position and suppresses anchor replay.
- `returnRestorationKey` distinguishes normal opens (`undefined`), waiting for a notification target (`null`), and a matching history memento (string). Preserve all three states and the stale-callback guards.
- Restoration/fresh anchors wait for the information conversation's settled observation, including a late linked Q&A comment. Keep `informationReady === informationObservation`; moving the information slot is not permission to remove the readiness barrier.
- `runId` intentionally falls back to `description`; fresh explicit comment/description/memory/submission links still work. Keep existing IDs, `tabIndex={-1}`, actual `data-tab-scroll-root="account-detail"`, and auxiliary `closeForNavigation` handoff.
- Do not add a generic auto-scroll effect when `stage` changes. The same issue can change stage through refresh while the person is reading or has a draft open.

For phase-dependent DOM order, the selected `renderLayout` must return current, requirements, and history as stable keyed siblings under DeliveryPanel's one stable composition root, changing only their order. Invoke it as a render callback, not as a dynamically defined component type. Avoid two mutually exclusive parent subtrees that remount Workflow, history, information host, or composer when a query refresh changes stage. Merely repeating the same `key` under a different parent does not preserve React identity. Do not render a second hidden copy for the other phase. CSS visual ordering alone would leave reading/tab order inconsistent with the selected layout.

Keep a single Workflow controller/dialog and participant entry. If current actions move into the delivery card, expose the existing controls through a composition surface; do not mount another Workflow instance or duplicate available-action state. Preserve the composer and information portal host across reordering. Browser scroll anchoring may respond to moved content, so actual Web/Electron verification remains necessary even when DOM tests pass.

## 6. Minimal test scope and reusable fixtures

Prefer extending the existing canonical suites rather than creating a new end-to-end matrix.

| Suite | Existing coverage to retain | Minimal new/updated assertions |
| --- | --- | --- |
| `packages/views/collaboration/delivery-panel.test.tsx` | Lazy read, exact current/prior records, selected evidence only, errors/retry, linked two-page submission, legacy evidence, empty optional basis, bilingual completion without acceptance. | Known-empty only after exhausted success for current revision; unknown/partial/error/stale revision are not empty; changed primary ID cannot reuse old empty fact; with requirements inserted, root lookup still finds both primary and historical targets; current link does not fetch; automatic pagination stops on error and at ten pages; one query owner and no duplicate primary record. Retain these cases in the existing suite. |
| `packages/views/collaboration/collaboration-detail.test.tsx` | Section order, requirements file link and return focus, repeated anchors, information readiness, draft retention, actual scroll root, 800px history return. | Parameterize only the new order cases: executing vs real pending delivery vs reopened prior result. Keep one Workflow, DeliveryPanel, and composer across revision/stage change; same keyed current/history nodes survive order changes and consumed links do not replay. Update existing order assertion at `:222`; do not delete it. |
| `packages/views/collaboration/workflow.test.tsx` | Exact observed acceptance (`:219`), explicit revision (`:242`), discussion closes dialog before focus and retains form (`:784`), uncertain original acceptance recovery (`:815`). | One test proving the relocated action opens this same controller/dialog and binds the same submission. Keep existing recovery tests; do not repeat their whole request matrix in Detail tests. |
| `e2e/collaboration-detail-journey.spec.ts` | Real Web/Electron chain, ordinary comments, immutable submission, revision/resubmit/acceptance, history/source-comment links, restoration, long/narrow content, Chinese self-completion/reopen. | Preserve executing order at `:69`; add review order plus action adjacency, and factual latest label after reopen. Change old `#delivery`-scoped history selectors at `:282,302,329` to the named history region; preserve exact IDs/evidence assertions. Update heading-capture selectors only when necessary. |
| `e2e/global-scope-navigation.spec.ts` | Actual Web/Desktop saved 620px and anchored 800px returns, failed reads, sidebar/scope navigation. | Run unchanged as the root-reorder regression; do not relax the expected scroll position. |

Core's `presentation.test.ts`, `delivery-result.test.ts`, and `delivery-history.test.ts` already own role/state/schema/page validation. Run these focused existing files if presentation derivation/query composition changes; otherwise no new Core tests or backend test suite is needed for a Views-only layout change. No backend changes are proposed.

Useful fixtures:

- `delivery-panel.test.tsx:19–50`: exact current/prior submissions and endpoint-routed real Query setup; `withHumanDeliveryContract`, `renderWithI18n`, real `NavigationProvider`.
- `collaboration-detail.test.tsx:15–65`: navigation flags/key, readiness gate, draft-preserving composer; currently mocks all `useInfiniteQuery` calls alike. If the new layout assertions need real history behavior here, route mocks by query key; otherwise keep query behavior in `delivery-panel.test.tsx`.
- `e2e/fixtures/collaboration-detail-journey.ts`: `seedDetailJourney`, `openJourneySession`, `submissionRecord`, `readJourneyHistory`, `captureJourney`, `assertJourneyScopeRestoration`. It seeds synthetic creator/external handler, source parent, shared and self tasks through `TestApiClient`.
- `captureJourney` waits for fonts/finite animations/frames, verifies target geometry and overflow, and captures actual Electron compositor output. Reuse it for a bounded desktop/narrow/200%-text review instead of adding a parallel capture harness.

## 7. Commands for the implementation phase — not run in this research

Run from the repository root. Package scripts are `test: vitest run`, `typecheck: tsc --noEmit`, and `lint: eslint .` in `packages/views/package.json`.

```sh
pnpm --filter @multica/views test collaboration/delivery-panel.test.tsx collaboration/collaboration-detail.test.tsx collaboration/workflow.test.tsx
pnpm --filter @multica/views typecheck
pnpm --filter @multica/views lint
```

If Core derivation/query wiring changes:

```sh
pnpm --filter @multica/core test collaboration/presentation.test.ts collaboration/delivery-result.test.ts collaboration/delivery-history.test.ts
```

For a task-owned production runtime after ownership/build provenance has been established:

```sh
make env-exec ARGS="-- pnpm exec playwright test e2e/collaboration-detail-journey.spec.ts e2e/global-scope-navigation.spec.ts --project=chromium --workers=1 --retries=0"
```

`playwright.config.ts` does not start services; its base URL comes from `PLAYWRIGHT_BASE_URL`, then `FRONTEND_ORIGIN`, then localhost:3000. `.trellis/spec/web/frontend/e2e-run-environment.md` requires production Next builds. The journey spec additionally requires `COLLABORATION_DETAIL_PROVENANCE_FILE`, `COLLABORATION_DETAIL_TASK`, and `COLLABORATION_DETAIL_ALLOCATION_FILE`; its fixture verifies task/source/commit, owned listeners, source/artifact hashes, production Web and renderer, local test database, API configuration, and verification-code setup before writing fixtures. Missing setup causes a skip or refusal, not acceptance. The Chromium project also runs the spec's actual Electron case via its native fixture; it is not a second Playwright project.

Do not substitute `collaboration-delivery-web.spec.ts` for the detail journey: it primarily covers creation/upload recovery. The notifications and requirements-history suites can remain out of the minimum run unless implementation changes those controllers or description version semantics.

## 8. Implementation ownership and risks

1. **One integration owner:** `collaboration-detail.tsx`, `workflow.tsx`, their tests, and shared bilingual copy. This owner integrates the selected `renderLayout({ current, history })` API, action composition, stable keyed order, and single mutation owner while retaining Detail's existing close-before-focus callback. Root composition and Workflow must not be edited independently against guessed interfaces.
2. **Bounded delivery slice after interface agreement:** `delivery-panel.tsx` and its existing test file. This owner retains the single query/anchor owner and consumed ref; adds the generic enclosing root and distinct inner regions; handles current/latest labels, revision-bound empty state, lazy reads, target discovery, exact record reuse, and the stop-on-error pagination regression. No new query-owning history component is planned. Coordinate `CollaborationSubmissionRecord` imports with the integration owner.
3. **Validation owner after integration:** update the existing detail journey's selectors/order assertions, then run focused component checks and the two browser specs. Preserve source hashes and report skipped native/browser coverage accurately. Update the detail spec after the implementation is settled.

Highest risks are inaccurate empty-history claims, accidentally narrowing the generic lookup root to the primary region, focus replay if the retained DeliveryPanel is remounted, stage-driven remounts losing drafts/recovery, and tests passing through obsolete mocks while actual Electron scrolling regresses. The requirements do not justify new endpoints, dependencies, global state, a new focus protocol, backend policy changes, or a rewrite of notification navigation.
