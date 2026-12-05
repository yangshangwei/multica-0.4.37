# Scheme A — verification and delivery plan

Planning only. Inspected existing source, tests, fixtures and project guidance on 2026-12-05. **No tests, application launch, service allocation, or product edits were performed in this planning pass.** All listed paths exist today; proposed additions are test cases in existing suites unless expressly described as an implementation choice.

## Selected concept and proposed implementation boundaries

Move the participant entry beside the current handler in the shared detail header. Use an anchored desktop popup and a narrow-screen bottom panel, with one roster and action state. Preserve lazy loading, current capability checks, original-request recovery and source-workspace access. No backend protocol/count addition, new role model, copied Query cache, new store, dependencies or speculative realtime system.

The count policy confirmed by the parent is:

- No initial count fetch and no numeric count before a successful roster read.
- Show no count during active refetch, any read error, or collaboration-revision mismatch.
- A closed, successfully loaded, matching-revision count is a **last confirmed snapshot**. Its tooltip/accessibility description must say so; never present it as an online or real-time population.
- Derive the count from the returned unrevoked roster, including unavailable accounts. It is not an active-account count.
- Do not use TanStack `isStale` as the count gate: `collaborationParticipantsOptions` has `staleTime: 0`, which makes successful data stale immediately for caching purposes.
- Same-revision invalidation while the query is disabled can leave a last-confirmed count visible until reopening. This is acceptable only as explicitly labelled snapshot information; it cannot prove no membership/account change occurred. Record the caveat, do not broaden the API or invent a freshness subsystem.

## Existing canonical coverage and harnesses

| Existing file | Responsibility already covered | Reuse / change policy |
| --- | --- | --- |
| `packages/core/collaboration/participant.test.ts` | Creator + capability + current scope/revision + real non-self participant checks | Keep the authority matrix here. If a small pure count projection is extracted into the existing participant module, add its state table here; do not duplicate that table through every component mount. |
| `packages/core/collaboration/participant-schema.test.ts` | Disabled accounts retained; malformed availability, duplicates and invalid versions rejected | Reuse unchanged; no API schema addition is needed. |
| `packages/core/collaboration/presentation.test.ts` | Human roles, allowed workflow actions, legacy/blocked/review states and missing write context | Keep workflow/capability derivation here. The popup consumes it, not a second action model. |
| `packages/core/collaboration/operation.test.ts` | Save-before-send, original-key unknown-result recovery, refusals, access fences, waiting for issue refresh | Keep the recovery protocol matrix here. Views adds only the new popup-to-workflow lifecycle regression. |
| `packages/core/collaboration/access.test.ts` | Scoped protected reads and access-loss fencing | Reuse for late-response/cache privacy guarantees. |
| `packages/views/collaboration/workflow.test.tsx` | Keyboard/lazy participant opening in Chinese; captured-revision removal; unknown transfer recovery | Existing participant test at line 432 and removal regression at line 565 must be adapted to the new entry/composition, not deleted. Preserve the captured-revision assertion. Own real participant-to-workflow wiring here. |
| `packages/views/collaboration/collaboration-detail.test.tsx` | Header/detail composition, sibling identity, scroll/history/focus ownership | Own header placement and stable surrounding content. This suite currently mocks Workflow and Query; do not treat it as proof of real participant fetch/mutation behavior. |
| `packages/views/layout/animated-right-sidebar.test.tsx` | Hidden retained surfaces close portaled Popover/Sheet/Dialog/menus, prevent revival and retain unrelated drafts | Reuse the visibility-provider patterns. Do not clone the generic primitive matrix into participant tests. |
| `packages/views/common/popup-maximize.test.tsx` | Retained popup/backdrop lifetime and nested popup independence | Shared primitive regression only; rerun if new usage or primitive changes justify it. |
| `server/internal/collaboration/access_test.go` | `TestCollaborationAccessKeepsMembershipAndParticipationIndependent` | Canonical pure authorization rule; source membership can retain read/comment without participation. |
| `server/internal/service/collaboration_test.go` | `TestCollaborationAccessRevocationFallsBackOnlyToCurrentSourceMembership` | Existing database-backed fallback contract; do not write another equivalent server matrix for a UI relocation. |
| `server/internal/service/collaboration_workflow_test.go` | `TestCollaborationWorkflowRemovalPreservesRetiredExecutionHistory`; `TestCollaborationWorkflowVoluntaryLeaveAndMinimalRecovery` | Existing removal/retired execution/recovery contract. UI copy must follow these, never implement its old stop/cancel promises. |

Views harness: `packages/views/test/i18n.tsx` exports `renderWithI18n` with production resources and `locale: "en" | "zh-Hans"`. `packages/views/vitest.config.ts` uses jsdom and `test/setup.ts`; setup stubs `matchMedia`, ResizeObserver and scrolling and **cannot establish physical layout or touch geometry**. For responsive lifecycle tests, explicitly drive `innerWidth` and media change notifications, following the event-driven mock in `layout/animated-right-sidebar.test.tsx`. `packages/ui/hooks/use-mobile.ts` reads both media events and `window.innerWidth`.

Workflow's current harness uses a real `QueryClient`, `ApiClient`, `withHumanDeliveryContract`, controlled fetch promises, production translations, and user-event. Reuse those patterns rather than returning hand-written fake query states for fetch/count/recovery integration.

## Acceptance coverage

### A1. Lazy roster and snapshot count

Canonical state table belongs in one pure test location only if implementation introduces a pure projection; otherwise cover these states once through the actual Query-backed participant integration in `workflow.test.tsx`.

| State / transition | Expected evidence |
| --- | --- |
| First render, closed, issue contains creator/handler | No participants GET. Entry has an understandable name, no fabricated 0/2 and no roster content. |
| Open by keyboard | One enabled scoped read; named loading state; no count while pending. Enter/Space works and disclosure/popup state is announced. |
| Successful matching-revision roster with N rows, one unavailable account | Exactly N, including that account. Each user appears once; count description says last confirmed snapshot. No invented online/active meaning. |
| Successful matching-revision empty array | Real empty state and count 0 permitted; no generic-error masquerading as empty. |
| Close after success | No new read merely to maintain the header badge; matching-version snapshot can remain. |
| Reopen with cached data / manual refresh | Count disappears while fetching. Existing rows can remain readable with an updating state; destructive controls remain guarded. Closing does not create a second query owner. |
| Successful refresh | Count and roster reflect the returned response only after validation; no optimistic decrement/increment. |
| Initial failure or failed refresh with cached data | No numeric count, visible scoped failure/retry, retained data is not represented as current. A failed retry is not 0 participants. |
| Participant response revision differs from issue revision | No numeric count; stale guidance; removal disabled. Manual Refresh invalidates the issue subtree to bring authority and roster versions into alignment. |
| Issue/viewer/server changes or authoritative denial | No old count, identity, menu or removal selection appears in the new scope; late old response cannot revive them. Reuse Core access tests for the underlying fence matrix. |
| Disabled cached query invalidated at the same issue revision | May retain labelled last-confirmed snapshot, as above. Reopening revalidates and suppresses number while fetching. Do not assert unobservable real-time freshness. |

Count rule tests must not assert TanStack `isStale === false`; `staleTime: 0` is intentional. Name/availability changes can occur without a collaboration revision change, which is another reason snapshot wording matters.

### A2. Role, capability and truthful consequence projection

- One self marker per viewer row. Creator and current handler can coexist as distinct facts without rendering the viewer twice. Ordinary participants, source-only readers, external identity and unavailable account state remain distinguishable in both locales.
- UI action visibility consumes current capabilities plus existing workflow state, not role labels alone. Creator may remove another participant; current handler alone cannot remove; creator cannot remove self; read-only/source-member context cannot acquire collaboration-management actions. Verify one representative denied case in Views; leave the complete authorization table in Core/Go.
- The optional permission explanation is labelled as a summary of principal actions, not an exhaustive inventory. No duplicate always-visible viewer-role paragraph returns to the workflow body.
- Removal confirmation states loss of participation, conditional return of responsibility, and possible retained source-workspace read/discussion access. No claim that it cancels queued inputs, stops execution, or revokes every resource permission.
- Source-member-after-removal UI regression: accept a current issue projection with `write_context: null`, `read/comment: true` and management capabilities false. The page and discussion remain usable, former participant is absent from the roster, and creator-only controls are unavailable. This tests rendering/wiring only; the server rule remains covered by existing Go tests.
- External removed participant without source membership still loses protected issue data on authoritative denial. Do not change denial handling to fix source-member messaging.

### A3. Invite handoff to the existing workflow

- “Add participant” appears only when existing invite capability and workflow-state derivation permit it. The popup entry and existing workflow route invoke the same selector/submission path.
- Choosing Add closes/suspends the roster surface and opens the existing invitation form with an intentional focus handoff. The roster must not unmount the form or tear down its query state; no two simultaneously active modals trap focus.
- Opening, closing or canceling the invitation sends no POST. Selection uses the existing account picker and exact user ID. Confirm sends exactly one existing `/participants` POST with the current captured observations and idempotency key.
- Success revalidates issue/roster; cancel returns focus to the surviving header entry. An unknown invitation result remains accessible through the existing original-result recovery even after the roster closes or viewport mode changes.
- This is UI-to-workflow handoff; **inviting does not transfer responsibility**. The handler identity must remain unchanged after a participant is added.

### A4. Row menu, removal and unknown-result recovery

- Each row's more-action trigger has an accessible name identifying the person. Menu selection opens a named alertdialog. No POST occurs before explicit confirmation. Cancel/Escape/backdrop, where supported, do not submit.
- Preserve existing captured-version regression: select removal at revision R, update issue to R+1 before confirming, POST still contains R and is allowed to receive a durable stale refusal. Never silently rewrite original intent with newer versions.
- While pending, show local dialog progress; prevent duplicate confirmation, no optimistic disappearance/count decrement. Closing the roster must not destroy the owned confirmation or durable request. A resize across the responsive boundary cannot submit, replace the draft, or remove recovery.
- Add one Views wiring regression with a lost removal response: preserve the original target, request key and revision; close the roster; expose “Check original result” in the surviving workflow host; recover through GET `/operations/{originalKey}` with no second POST; retire the original record only on a validated receipt. Core already owns detailed refusal/replay/access-loss variations.
- On success, the removed row disappears only after authoritative refresh. If the menu trigger no longer exists, focus returns to a surviving intentional control (header entry or appropriate next row), never to document body or a detached element.
- If removing the current handler, the refreshed header returns responsibility to the creator. Confirmation/copy tests retain that conditional explanation.

### A5. Desktop popup isolation and responsive continuity

- Header entry is after the current handler. Opening/closing does not shift description/result/discussion document coordinates. Compare document-space position (`boundingClientRect + relevant scroll offset`) rather than viewport position when modal scroll locking can move the viewport.
- Desktop anchored popup opens inside viewport near its header trigger; narrow bottom panel uses the same roster query and selection, not two hidden independently mounted copies with duplicate reads or focusable controls.
- Switching desktop account issue, workspace tab, viewer/server, or closing its window removes the owned portal/menu/confirmation. Returning does not revive a stale selection. No previous issue's names leak into another tab/window.
- Reuse `PopupVisibilityProvider`/`useScopedPopup` through existing shared primitives. Verify participant-specific composition once; generic popup visibility matrix remains in `animated-right-sidebar.test.tsx`.
- Browser test must verify focus after row-menu exit animation → confirm/invite and after success/cancel → surviving entry. jsdom alone cannot establish Base UI/Chromium final-focus behavior.
- Native acceptance uses actual Electron renderer/preload and the existing controlled Main harness. Check header entry and close/menu controls with ordinary pointer hit-target checks; if any control overlaps the native 48px drag region, assert `-webkit-app-region: no-drag` and separately verify OS-pointer delivery when claiming that scope. Playwright `page.mouse` is **not** OS cursor proof.

### A6. Visual/responsive/localization matrix

Batch one verification pass, then at most one confirmation pass after fixes. Use actual browser views for each of 320×720 and 390×844, each in en/zh-Hans and light/dark; include the chosen desktop Paper light/dark presentation plus a wider 1280–1440px layout. These are layout/interaction checks, not a multiplication of the business-rule test matrix.

For every narrow combination: no horizontal document or panel overflow; full long names and role/availability tags remain readable; header trigger remains reachable after handler wrapping; roster has bounded scroll; bottom action/close/menu/confirmation targets reach 44px on coarse-pointer devices; no inaccessible hidden duplicate content. Open, refresh and close the panel; confirm long-name removal remains readable and cancellable. In the chosen baseline locale/theme, exercise keyboard tab/Escape, touch taps and list scroll; when crossing the 768px breakpoint, close the read-only roster and return focus to its stable trigger, cancel any queued menu/roster handoff without sending a request, and preserve already-open invitation/removal dialogs, their input, frozen draft and dispatched request. Use BrowserContext `hasTouch`/appropriate device emulation plus actual taps for touch evidence, not viewport resize alone.

Desktop: native 200% zoom capture and overflow check using existing compositor helpers; keyboard focus visibly survives the open/menu/confirm/cancel sequence. Reduced-motion emulation should preserve immediate state changes without excessive popup motion. Do not infer contrast solely from screenshots; inspect computed colors for normal, muted, focus and destructive states in the rendered themes.

## Existing E2E/native helpers and exact extension points

| Existing helper / suite | Reuse and boundary |
| --- | --- |
| `e2e/fixtures.ts` → `TestApiClient` | Synthetic account/fixture setup and authenticated API assertions. Do not use personal accounts or real provider sessions. |
| `e2e/fixtures/collaboration-offline-handoff.ts` → `offlineHandoffEnvironment`, `passwordActor`, `seedOfflineHandoff`, `selectCollaborationRecipient`, `selectHandoffRecipient` | Explicit loopback nondefault database/password environment guard, real auth, real account picker. Do not bypass its gate or mix a legacy API with password opt-in. |
| `e2e/fixtures/collaboration-human-workflow.ts` → `inviteThroughUI`, `gapWorkflowObservations`, `commentThroughUI` | Reuse invitation request/receipt and discussion assertions. Update only action discovery for the new participant entry when needed; preserve actual request observation. |
| `e2e/fixtures/collaboration-business-scenarios.ts` → `removeParticipantInUI`, `simpleWorkflow`, `readIssue`, `rawCall`, `showIssue`, `Evidence` | `removeParticipantInUI` currently assumes an exact “Participants” button followed by a visible “Remove NAME” button. Update this **single existing helper** for header snapshot label and row-menu discovery; avoid scattering new selectors into each business suite. Invite discovery must handle the canonical header entry if it moves out of More. |
| `e2e/fixtures/collaboration-disclosures.ts` → `revealCollaborationDisclosure` | Current union does **not** include Participants; do not assume it already opens the new participant popup. Keep resource-drawer semantics intact. Add participant discovery in the existing business helper only if needed. |
| `e2e/collaboration-business-scenarios.spec.ts` → existing “S3 governance…” case | Principal real API/UI journey for participant removal; extend with source-member retained access and header invitation/removal instead of writing a duplicate full workflow suite. |
| `e2e/collaboration-four-role-acceptance.spec.ts` | Existing real external removal and original delivery recovery consume shared helpers. Useful affected-helper regression; not the owner of a new duplicate capability matrix. |
| `e2e/collaboration-workbench-web.spec.ts` | Existing 390px overflow check and external revocation journey. Reuse geometry pattern; do not claim existing test already covers 320px, Chinese, dark theme or new popup lifecycle. |
| `e2e/fixtures/collaboration-native.ts` → `openDesktop`, `deepLink`, `selectDesktopWorkspace`, `nativeScreenshot`, `captureNativeSection` | Actual Electron, identity-scoped profile, renderer/preload, account navigation, compositor capture and 200% native zoom. Helpers are exported; reuse rather than a new Electron launcher. Controlled fixture Main is not packaged/full Main acceptance. |
| `e2e/collaboration-drawer-pointer.spec.ts` | Already clicks Participants at lines 117–121 using old inline disclosure assumptions. Update this affected assertion and add one native popup/menu/focus continuity case. Its local `pointerClick` is a reusable pattern, **not an exported helper and not OS-pointer automation**. |
| `e2e/collaboration-account-desktop.spec.ts` | Existing “Desktop account links retain one tab…” and “Desktop viewer and server changes…” own tab/popout isolation. Add participant-open precondition to the relevant boundary assertion rather than clone account routing tests. |
| `e2e/desktop-appearance.spec.ts` | Established `desktopAPI.appearance.set({skin, colorMode})`, assertions on `<html data-desktop-skin>` and light/dark, real appearance IPC. Reuse the approach for task screenshots; do not duplicate the entire five-skin persistence suite. |

Important fixture compatibility: helpers often match `name: "Participants", exact: true`. If count enters the accessible name, deliberately update participant discovery in the shared helper (or preserve a stable name with count in description). Do not weaken all selectors to `.first()` or broad text matching that can accidentally hit a hidden panel or duplicate add control. Scope each row/menu and final dialog explicitly.

## Delivery ownership

The authoritative task map is `../implement.md`: T1 semantics and bilingual copy → T2 header/popover/Sheet and Workflow integration → T3 real Web/Desktop acceptance. T1 and T2 do not edit the same Views/locale files concurrently. Core production code remains read-only by default; no helper is required merely to implement a count. This research document owns test evidence and harness notes, not a second development ownership map.

The embedded SourceAction regression must use the real Workflow: enter edit data, open the existing roster, select removal and cancel, then assert the original form key/input and outer dialog remain. Removal confirmation uses a temporary Workflow-owned overlay selection without replacing the underlying form selection. While dispatching, outer dismissal is blocked; success follows existing onApplied/dismiss. Source-bridge tests that mock Workflow cannot prove input retention by themselves. Only full detail gets the new roster Add entry; embedded surfaces retain their existing invite route.

## Runnable command inventory for implementation/acceptance phase

All commands start at `/Volumes/artisan/code/2026/multica-0.4.37`. **Listed, not run in this pass.** Run narrow gates first; repeat only after relevant changes/failures.

### Local rule and component gates

```sh
pnpm --filter @multica/core exec vitest run collaboration/participant.test.ts collaboration/participant-schema.test.ts collaboration/presentation.test.ts collaboration/operation.test.ts collaboration/access.test.ts
pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx layout/animated-right-sidebar.test.tsx common/popup-maximize.test.tsx
pnpm --filter @multica/core typecheck
pnpm --filter @multica/views typecheck
pnpm --filter @multica/web typecheck
pnpm --filter @multica/desktop typecheck
pnpm --filter @multica/core exec eslint collaboration/participant.ts collaboration/participant.test.ts
pnpm --filter @multica/views exec eslint collaboration/participants.tsx collaboration/workflow.tsx collaboration/collaboration-detail.tsx collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx
git diff --check
go -C server test ./internal/collaboration -run TestCollaborationAccessKeepsMembershipAndParticipationIndependent -count=1
```

If T1/T2 do not touch Core source, rerun its existing tests as regression but do not manufacture Core edits to satisfy the plan. If no primitive changes, generic popup suites are a small existing regression baseline, not an invitation to expand primitive scope.

The following existing service tests require the repository's **separately allocated test database**, never an arbitrary default or live API database. Run through the established test environment when warranted by integration uncertainty; no server code change is planned:

```sh
go -C server test ./internal/service -run 'TestCollaboration(WorkflowRemovalPreservesRetiredExecutionHistory|AccessRevocationFallsBackOnlyToCurrentSourceMembership|WorkflowVoluntaryLeaveAndMinimalRecovery)$' -count=1
```

### Browser/native acceptance

`playwright.config.ts` runs Chromium, one worker, no automatic server startup. `e2e/env.ts` loads `.env.worktree` before `.env`. Project rule requires production Web, not Next dev. The current fixture environment must provide matching loopback API, Web, database and native renderer; password-gated scenarios require the **actual password API** plus `E2E_PASSWORD_AUTH=1`. Missing gates mean not-run/skipped, not acceptance.

Existing startup/provenance commands, to be used only during implementation verification. The name below is a proposed task-owned environment: inspect `make list` first, reuse only a suitable owned environment, or choose a unique name if it already belongs to another run. The password/native gates below still need explicit configuration; these launch commands alone do not satisfy them:

```sh
make up C=api,web ARGS="--name participants-a-acceptance --ephemeral --web-mode production"
make status ARGS="participants-a-acceptance --json"
pnpm --filter @multica/desktop build
```

Desktop build alone does not start a renderer preview. Before native runs, use the existing allocation/check setup to serve that checkout's built `apps/desktop/out/renderer` and set `COLLABORATION_ELECTRON_RENDERER_URL`, `COLLABORATION_ELECTRON_SOURCE_ROOT`, API/WS URLs and allowed renderer origin. Do not assume a port, a stale listener, or a previous build. `make check` already owns a production Web+Desktop preview lane, but its default legacy-auth lane does not replace a separately enabled password acceptance lane.

With the correct configured task environment:

```sh
make env-exec ARGS="participants-a-acceptance -- pnpm exec playwright test e2e/collaboration-business-scenarios.spec.ts --grep 'S3 governance' --project=chromium --workers=1 --retries=0"
make env-exec ARGS="participants-a-acceptance -- pnpm exec playwright test e2e/collaboration-drawer-pointer.spec.ts --project=chromium --workers=1 --retries=0"
make env-exec ARGS="participants-a-acceptance -- pnpm exec playwright test e2e/collaboration-account-desktop.spec.ts --grep 'Desktop account links retain one tab|Desktop viewer and server changes' --project=chromium --workers=1 --retries=0"
make env-exec ARGS="participants-a-acceptance -- pnpm exec playwright test e2e/collaboration-workbench-web.spec.ts --project=chromium --workers=1 --retries=0"
```

If shared invitation/removal helper edits affect the existing four-role retained-data lane, run its existing affected case with that lane's own configured fixture requirements, not a newly guessed environment:

```sh
make env-exec ARGS="participants-a-acceptance -- pnpm exec playwright test e2e/collaboration-four-role-acceptance.spec.ts --grep 'retains seven additional lifecycle and permission samples' --project=chromium --workers=1 --retries=0"
```

After scoped gates and the requested visual/native evidence, final repository verification can use `make check` when the leader's change-risk assessment requires the full pipeline. Preserve pass/fail/skip/not-run separately. A default run passing while password/native cases skip is not proof of their acceptance.

## Completion evidence

Record integrated revision/build identity, exact commands, gates and skip reasons, assertion outcomes, network original keys/methods without credentials, and screenshot/geometry paths. The final report must show which tests already existed, which regressions were added, which component behaviors were verified in jsdom, and which were exercised in real Chromium/Electron. Confirm no backend protocol, permission model, copied server-state store or historical execution behavior changed.
