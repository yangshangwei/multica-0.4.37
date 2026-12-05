# Research: T3 fixture and interaction recipe

- Query: Minimal real-data fixture for 20 participants, removal recovery, SourceAction input retention, locale/theme matrix and an Electron window available for OS pointer verification.
- Scope: internal, read-only; no product/test/service changes.
- Date: 2026-12-05 (Asia/Shanghai)
- Allocations supplied by root: password `check-20261205102800-81691` (18572 / 13492 / 5666); legacy `check-20261205103823-89733` (18574 / 13494 / 5668), registry `.multica/participants-a-registry`.

## Findings

### Minimal 20-person fixture

Use **one set of 20 synthetic password accounts** across visual variants, not 20 accounts per viewport or theme. `bizActor()` in `e2e/fixtures/collaboration-business-scenarios.ts:22` already registers, onboards and authenticates synthetic users. The root password API can run this; keep the seed below the existing 30 registrations per IP per five minutes (`server/internal/handler/auth_password.go:132`), accounting for other suites.

1. Create a creator with `bizActor`; create a source workspace with its `client.ensureWorkspace`.
2. Create 19 more accounts with short unique ASCII usernames (`key`+suffix must fit 32 characters) and display names including two exactly equal names, one long bilingual name, and one intended unavailable account. One existing member can be the long-name case. Creator is also the initial handler, giving one real row with both duties; a second small issue using an external handler can cover handler-removal return-to-creator separately.
3. Create the issue through `POST /api/collaboration/issues` with source workspace, `handler_user_id: creator.id`, title/description and empty attachment IDs. Parse/assert the real human-delivery response.
4. For each of 19 accounts, read the creator's **fresh** issue and call `POST /api/collaboration/issues/:id/participants` with a new Idempotency-Key and `{...gapWorkflowObservations(fresh), target_user_id}`. The helper at `collaboration-human-workflow.ts:18` supplies all four actual revision/epoch observations. Invitations must be sequential because each advances the collaboration revision. Assert `participant_added` receipts.
5. For the source-member-removal sample, use the existing **public share-link API**, not fabricated email or a new privileged permission model: creator POSTs `/api/workspaces/:workspace/share-links` with `{role:'member', expires_in:1, max_uses:1}`, chosen synthetic actor POSTs `/api/share-links/join` with that code. Assert returned workspace/member/user identity and role. Pattern: `collaboration-recovery-subscriptions.ts:130-142` and `collaboration-recovery-extras.ts:682-694`. This supersedes the older direct `member` INSERT pattern in source-surface fixtures.
6. To represent an unavailable participant without enabling platform administration, use the existing isolated DB fixture pattern from `collaboration-delivery-web.spec.ts:239`: only after invitation, `UPDATE "user" SET disabled_at=now(), disabled_reason='participants-a synthetic fixture' WHERE id=$1` for that exact task-created actor; require one affected row. Never disable the creator or handler. The task DB name must equal the recorded allocation and `SELECT current_database()` before the write. Keep a cleanup `UPDATE ... SET disabled_at=NULL, disabled_reason=NULL WHERE id=$1` if the fixture is reused after screenshots, or explicitly record that this synthetic fixture stays disabled in the retained task DB.
7. Read `/participants` and assert exactly 20 unique user IDs, both same-name accounts retained, creator/handler appears once, unavailable row has `account_active:false`, and source member's `external:false`. Counts must use this full real roster, not 19 active accounts.

`server/internal/service/collaboration_participants_view.go:22-48` intentionally keeps unrevoked disabled participants and computes actual eligibility per row. No extra API or direct `issue_participant` insertion is needed.

Use the same fixture for screenshots and readonly keyboard/responsive checks. Perform mutation scenarios on separate small issues or after visual captures so the 20-person baseline remains stable. Capture the real roster identities/count in nonsecret evidence; do not record credentials, tokens or share codes.

### Real removal lost-response recovery

No focused existing real-browser **participant-removal response-loss** test was found. Existing tests prove removal success and external revocation, while generic workflow recovery demonstrates the reusable transport technique:

- `collaboration-business-scenarios.ts:106` owns `removeParticipantInUI`; update its entry/row-menu discovery once after T2.
- `collaboration-four-role-acceptance.spec.ts:324-360` forwards the actual POST with `route.fetch()`, captures the real success receipt/key/input, aborts delivery, reloads, clicks “Check original result”, expects GET `/operations/:originalKey`, and asserts a single POST.
- `collaboration-recovery.ts:397-455` exports `HeldRequest` and uses `route.fetch({maxRetries:0,timeout:15000})`. Its surrounding `RecoverySession`/provenance fixture is broad; for the small T3 test reuse the technique rather than importing its complete recovery framework solely for one route.

Focused recipe for a small issue with creator + target:

1. Observe POSTs only at `/api/collaboration/issues/:issue/participants/:target/remove`; open real header roster, scoped target row menu, then removal confirmation. Record frozen request facts when the actual UI POST arrives.
2. Intercept that exact URL and POST method; forward unchanged via `route.fetch({maxRetries:0})`, assert HTTP 200 and `participant_removed`, capture original key/receipt, then abort only the response. Dispose upstream response; report handler exceptions through an awaited deferred promise, not unhandled async rejection.
3. Assert confirmation remains visible with unknown feedback, ordinary confirm is disabled/absent, no optimistic success, only one recovery button. Exercise width crossing after unknown: confirmation and request remain.
4. Click recovery inside confirmation, assert **GET** `/api/collaboration/issues/:issue/operations/:key` returns the same receipt; no second POST. Assert confirmation closes, focus returns to stable participant trigger, fresh roster no longer contains target.
5. A second response-loss sample can close the unknown confirmation, reload, and recover from Workflow's normal recovery entry; this proves persistence without retesting the entire Core protocol matrix.
6. For definite rejection, freeze a real confirmation, mutate the issue via another authorized synthetic session/API, then submit the old confirmation. Assert 409 feedback, no automatic new key and no repeat POST; user closes/refreshes/reselects before a new intent. Keep this separate from response loss.

The existing S3 governance case (`collaboration-business-scenarios.spec.ts:179`) already proves external actor gets 404 after removal, retained comments survive, and cancellation/reopen/delivery still work. Extend it (or a focused new case sharing its helpers) with a source-member participant removal: real API still grants `read/comment`, `write_context` no longer grants participation, and a new real comment succeeds. Do not change the external-removal assertion into a blanket access-revocation promise.

### True SourceAction quick edit

`revealCollaborationEditingAction` opens a full detail workflow, so **it does not exercise SourceAction**. Use source workspace issue table instead:

- Navigate creator to `/:workspaceSlug/issues`, then existing `chooseView(page,'Table')` from `collaboration-source-surface.ts:133`.
- Scope the table row by the exact seeded issue title. Its Priority cell button has an accessible `Priority:` prefix and routes directly to `{action:'edit'}` (`packages/views/issues/components/table-view.tsx:1130-1150`). Clicking title normally navigates; do not use that as the edit trigger. A rename action also routes edit (`:1169`) if the visible table exposes it.
- Expect the real outer `dialog[name='Issue actions']`, nested `heading[name='Edit issue']`, then fill Description or Title. Retain element handles to the original outer dialog, form and input.
- Open Participants within that outer dialog, select a legal target's menu/remove, cancel temporary alertdialog. Assert original handles are still connected and identical, same input value, outer dialog still visible, and no request sent. This proves actual key/mount retention.
- Repeat with a held POST: cancellation, outer X and Escape cannot dismiss while pending; after forwarded success outer dialog closes per existing `onApplied/dismiss` behavior.
- Existing `collaboration-source-surface.spec.ts:63-71` proves the source action's outer name and transfer close path; `source-bridge.tsx:51-81` is the actual busy/dismiss boundary. The new test must use it rather than a mock or full detail route.
- Native workspace navigation can reuse `selectDesktopWorkspace` + sidebar Issues and `chooseView`; `navigateNative` in the source-surface fixture is available if the fixture shape matches. Native account `multica://` links cannot directly select the source workspace route.

### Locale, theme, geometry and touch

- Web locale: set `localStorage['multica-locale']` **and** cookie `multica-locale=<locale>; path=/; SameSite=Lax`, then reload. Existing cross-platform example: `collaboration-information-visibility.spec.ts:215-221`. Do not rely only on localStorage for SSR locale. If `openActor`/`openDesktop` installed a startup script forcing en, use a new context initialized to the desired locale or ensure its one-time seed will not overwrite the chosen locale on reload.
- Web theme: the shared `ThemeProvider` uses next-themes default storage key `theme`, class attribute, system default (`packages/ui/components/common/theme-provider.tsx:21-37`). Initialize the browser context's `theme` to light/dark before navigation or drive the actual theme control; assert html class before geometry/screenshot. Do not just add a DOM class, which bypasses the real preference path.
- Desktop theme: call real `desktopAPI.appearance.set({skin:'paper',colorMode:'light'|'dark'})`, assert `html[data-desktop-skin='paper']` and class. Reuse `desktop-appearance.spec.ts:78-84`.
- Web visual contexts: `1360×900` desktop and `390×844`/`320×720` narrow, en/zh-Hans × light/dark. Use `browser.newContext({viewport,hasTouch:true,isMobile:true})` for touch baseline and `.tap()`. Viewport-only resize is not coarse-pointer proof.
- Before/after roster geometry: measure requirements/result in document/scroll-root coordinates, not viewport-only rects. Assert no horizontal document/popup overflow, panel scrollHeight > clientHeight for 20 rows, fixed title/footer reachable, targets >=44px under coarse-pointer.
- Native 200%: `webContents.setZoomFactor(2)` + `setContentSize` and compositor `nativeScreenshot`/`captureNativeSection` from `collaboration-native.ts:92`; do not replace with CSS zoom. Restore zoom 1 after check.
- Reduced motion: `page.emulateMedia({reducedMotion:'reduce'})`, assert computed transition/animation and immediate reachable final state. Screenshots alone do not prove preference compliance.
- Compute actual foreground/background colors for muted, normal, destructive and focus states; record contrast result separately from screenshot inspection.

### Keep one owned Electron window for root OS pointer

No small existing exported “hold native window for manual evidence” helper was found. `openDesktop()` already returns `{app,page,start}`, and the harness only closes when caller closes app. T3 can open it from a task-only temporary runner, seed a unique title such as `Participants A native pointer <suffix>`, and retain that process/session until root reports pointer verification done. Use a controlled stdin/readline release signal or a bounded task-owned release file; no long blocking tool wait and no product changes. Write only nonsecret `{pid,window_title,issue_id,profile_path,ready:true}` readiness data, and close the owned app/profile in `finally` after release.

Use real `native.app.browserWindow(page)` to show/focus the owned window, then let root CUA select it from fresh observed state. Harness display app name is `Multica Collaboration Acceptance`, but bundle is shared `com.github.Electron`; unique issue/window content distinguishes it from existing main-preview. Root should click header trigger and close/menu via actual OS pointer and retain outcomes separately from Playwright `page.mouse` assertions. Do not invoke CGEvent/osascript.

## Minimal T3 ownership and sequence

1. Wait for T2 stable handoff; snapshot changed-file ownership before edits. Root reports unrelated concurrent changes in `e2e/collaboration-account-desktop.spec.ts`, `collaboration-workbench-web.spec.ts` and possibly other e2e files. Do not overwrite, revert, stage wholesale, or claim those changes as this task. Prefer a small focused participants acceptance suite + one shared helper update, and request root to integrate any necessary overlapping hunks.
2. Adapt only `removeParticipantInUI` selector (stable exact Participants name → named roster row → row More menu → exact Remove menuitem). Scope by account ID if T2 exposes one; same-name cases cannot safely select by text alone. Keep the helper's real response assertions.
3. Run existing password S3 + affected drawer case, then focused real participants suite covering lazy fetch/count, invite handoff, source edit retention, definite refusal and original-key response-loss recovery.
4. Capture visual matrix against the same 20-person fixture; use existing native harness for Paper themes/200%/retained surface smoke. Keep readonly screenshot matrix separate from mutation scenarios.
5. Hold one window for root's native CUA check; record OS-pointer evidence separately.
6. Root runs legacy account/tab and workbench regression against the separate legacy allocation as needed. Avoid product rebuilds racing the shared `.next`/desktop out directories.

## Files found / references

- `e2e/fixtures/collaboration-business-scenarios.ts`: reusable synthetic actors, issue navigation, removal helper and evidence.
- `e2e/fixtures/collaboration-human-workflow.ts:18`: four revision/epoch write observations.
- `e2e/fixtures/collaboration-recovery-subscriptions.ts:130`: actual source membership share-link join.
- `e2e/collaboration-delivery-web.spec.ts:239`: exact synthetic disabled-account DB fixture.
- `e2e/collaboration-four-role-acceptance.spec.ts:324`: actual committed POST response-loss then original GET technique.
- `e2e/fixtures/collaboration-recovery.ts:397`: held request utility and transport safety details.
- `e2e/fixtures/collaboration-source-surface.ts`: table selection/native source navigation.
- `packages/views/issues/components/table-view.tsx:1130`: actual source edit/transfer/status bridge triggers.
- `packages/views/collaboration/source-bridge.tsx:51`: actual outer dialog lifecycle.
- `e2e/fixtures/collaboration-native.ts`: production renderer/preload Electron launch/compositor/zoom.
- `e2e/desktop-appearance.spec.ts:78`: real appearance IPC.
- Related specs: `.trellis/spec/web/frontend/e2e-run-environment.md`, `.trellis/spec/views/frontend/collaboration-detail.md`, parent `research/verification-plan.md`.
- No external references needed; recipe derives from current repository implementation.

## Caveats / Not Found

- Research only: no fixture/API writes, product edits, service changes or tests executed.
- T2 selectors are not frozen yet; resolve actual row/menu accessible names once its handoff arrives. Stable header name is a planned contract, not an already-tested result.
- No existing dedicated removal response-loss E2E found; generic recovery tests are reusable patterns, not proof that the new removal overlay passes.
- No existing small native hold helper found. Keep any acceptance-only runner outside product code and do not add runtime dependencies.
- Final evidence must distinguish jsdom, actual Chromium, Electron renderer/preload, OS pointer, touch emulation, and unexecuted physical device/other OS coverage.
