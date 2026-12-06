# Avatar C E2E authoring

## Owned files

- `e2e/avatar-menu-c.spec.ts`: four explicit cases — Web behavior/recovery, Web visual/focus matrix, real Electron behavior/recovery, real Electron visual/focus matrix.
- `e2e/sidebar-display-mode.spec.ts`: enter the new Sidebar settings submenu; Escape closes submenu before root; Full mode retains favorites editing with its explanation. Existing draft-node, favorites persistence, compact target and native zoom assertions remain.
- `e2e/sidebar-navigation-identity.spec.ts`: only submenu entry/dismissal sequence changes; logout/login and server/viewer ownership assertions remain.
- `e2e/desktop-settings.spec.ts`: Help keyboard sequence omits relocated sidebar width and explicitly verifies its absence, preserving version-to-updates keyboard navigation.

## New journey scope

Synthetic password actors and their own workspace use `TestApiClient` setup/cleanup. Prerequisites require explicit loopback API/database and production renderer, with `E2E_PASSWORD_AUTH=1`; missing prerequisites fail rather than producing skipped acceptance.

The behavior cases cover exact root information architecture; theme keep-open and System resolution; preferences/profile/shortcut direct sections with unchanged current page/native tabs; profile close before debounce; pending A→B→A reversion; failed save retained/retried; a held request with 10-second unconfirmed-close/reopen/reconciliation; consistent help content; real removal of the test workspace followed by empty/pending/failed directory personal editing with non-vacuous no-workspace-header assertions; existing logout.

The visual cases capture both languages/themes at wide, icon rail, 390px, low-height and actual native 200% zoom; compact theme targets retain 44px height. Native skin changes go through the real appearance IPC API, not DOM classes. Both menu and panel geometry are recorded after animations/fonts/layout settle; compact feedback has one active dialog with focus, then returns to visible sidebar toggle.

The shared native fixture installs the production appearance controller but isolates daemon/updater services. `e2e/desktop-appearance.spec.ts` still needs to run separately for its existing restart/disk/first-frame evidence. These authored cases are not installed full-Main/other-OS proof.

## Static validation completed

- Playwright discovery: **11 tests across four touched files**, including the four new Avatar C cases. Discovery is not execution.
- Focused TypeScript: passed using repository-installed `tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --esModuleInterop --skipLibCheck --types node` with all four files.
- `git diff --check`: passed for the touched E2E files.
- No browser/native test has been executed by this authoring lane. Root owns acceptance source binding, build/runtime and observed results.

## Native r2 follow-up

Read `/private/tmp/avatar-menu-c-native-r2.json` after completion: **0 passed / 2 failed / 0 skipped**. Behavior failed in existing native `start()` waiting 20 seconds for `domcontentloaded` after reaching the renderer URL. Visual reached its initial locale reload but found no application navigation within the normal assertion deadline. No error/screenshot attachments existed in this run, so neither result establishes the feature's runtime behavior. Root separately reported a transient PostgreSQL deadline/connection-refused interval during heavy verification load; no database changes were made by this lane.

Updated only the original `e2e/avatar-menu-c.spec.ts`:

- Startup and test failure attach page/console errors, failed requests, visible body, URL, readiness/resource/navigation state, native window loading state and best-effort screenshot. Keep existing deadlines; collect evidence instead of silently widening them.
- The start helper closes its owned Electron process and profile when startup fails before its caller can receive the runtime. Diagnostic screenshot failure cannot mask the original failure or prevent cleanup.
- Added held Profile→Preferences and failed Profile→Shortcuts save-before-switch assertions. Focus must remain inside the panel during waiting/failure; successful settlement/retry selects and focuses the destination tab. Existing latest-draft, failure retention and no-workspace assertions remain.
- Preserved the reviewer's explicit `data-state` assertion before labelling captures as expanded or icon rail.
- Focused TypeScript and Playwright discovery passed after changes. No subsequent runtime was launched; root owns sync/build/rerun scheduling.

## Long identity email visual fixture

The password registration fixture yields no email, and both `UpdateMeRequest` contracts (Go handler and TypeScript API type) omit email. No email mutation or database edit was introduced.

The existing visual matrix now obtains the synthetic actor's real `/api/me` identity, then intercepts only exact `GET /api/me` responses with no query and the matching verified actor ID. It forwards to the actual API and retains the entire real response, replacing only `email` with a long `example.invalid` fixture address. Non-GET calls, non-success responses and foreign identities pass through unchanged. The behavior/recovery cases remain fully genuine API profile data.

Every locale/theme/size menu capture checks that the email line is visible and in the viewport, constrained inside the identity header, actually truncated with ellipsis, and exposed in full alongside the name through the identity action's accessible description. Native skin captures reuse the same check. Attachments `identity-email-display-fixture` and `identity-email-checks`, plus `visual-scope.json`, explicitly mark this as display/accessibility evidence only. A final direct API read verifies the stored email is unchanged.

Focused TypeScript, four-case discovery and diff whitespace checks pass. Updated visual runtime evidence remains the root's next run; previous passing visual runs did not include this email fixture.

## Behavior r4 lifecycle ordering correction

Read `/private/tmp/avatar-menu-c-behavior-r4.json`: both platforms passed through profile save/revert/retry/unconfirmed reconciliation and then failed at the zero-workspace setup. Web `goto('/account')` was aborted; native reload was aborted. Runtime `errors` arrays were empty, and diagnostics showed `/workspaces/new` navigation rather than a login failure. This matches the existing `workspace:deleted` handler in `packages/core/realtime/use-realtime-sync.ts`: deleting the currently active workspace deliberately runs `window.location.assign(resolvePostAuthDestination(...))`, racing the test's next navigation.

The test now commits `/account` **before** deleting its own final workspace. Web verifies the account URL and mounted account heading; Electron verifies persisted `activeScope=account`, null active workspace, exact account tab URL and mounted account content. After deletion, a real API directory read must return `[]`, the sidebar must show its no-workspace message, and account scope must remain committed. The redundant immediate reload was removed. Pending/failed-directory reloads remain explicit, with account-scope assertions after each. No navigation failure is swallowed, no fixture database behavior was changed, and the existing actual empty-directory proof is stronger.

Focused TypeScript, four-case discovery and whitespace checks pass. Runtime rerun remains root-owned; this lane did not launch tests.

## Final r5 contract and display-transport corrections

Read `/private/tmp/avatar-menu-c-final-r5.json`: **1 passed (Web visual), 3 failed, 0 skipped**. Web behavior reached an account page with the deleted workspace still displayed from its prior directory snapshot; the direct API had returned `[]`. Native behavior was already in correct account scope with a null workspace, but its canonical route was `/account?view=current`, rejected by the test's overly exact string assertion. Native visual failed after the synthetic email override: repeated `/api/me` status-0 errors led to the real connection-recovery screen. This was not an empty-body timeout.

Corrections remain E2E-only:

- Account route checks use the existing `parseAccountPath`, retaining account scope, null active workspace and current/no-issue destination requirements while accepting canonical URLs.
- After account scope is committed and the external test deletion returns a real empty directory, reload to establish a fresh client directory snapshot. This does not claim live external-deletion invalidation is verified.
- The controlled email GET forwards full request headers and the actual renderer Origin to the upstream API. Cross-origin responses must contain that exact server-authorized ACAO value. The fixture does not synthesize a permissive CORS policy. It explicitly preserves status/headers, removes decoded-body compression/transfer encoding, and recalculates the replacement JSON length. A transport attachment records status, origin and CORS headers without credentials.

TypeScript, four-test discovery and whitespace checks pass. The corrected transport has not yet been rerun by this lane; root owns runtime confirmation.

## Native final r6: replace response interception with owned fixture data

`/private/tmp/avatar-menu-c-native-final-r6.json` records **0 passed / 2 failed / 0 skipped**. The behavior case reached account-empty help dismissal and failed its real avatar-focus restoration assertion (left unchanged for the product checker). Native visual still entered connection recovery: each intercepted upstream `/api/me` response was HTTP 200 with the exact renderer ACAO and `allow-credentials: true`, yet the renderer fetch saw status 0. These transport attachments disprove the earlier assumption that merely adding correct CORS headers would resolve the Electron interception artifact.

Per the parent-approved fixture correction, removed the email route interception entirely. The existing `p1DB` helper now seeds one long email before starting the visual client. The parameterized update is restricted to the exact freshly registered actor ID, matching synthetic password username, and an absent original email. It returns one row including the original email; a genuine API read must return the seeded address. The usual fixture cleanup deletes the test-owned actor after its workspace.

All client `/api/me` reads are now genuine transport responses. Evidence identifies the address as isolated database fixture data, records the original absent email and cleanup ownership, and makes no claim that a product email-edit operation exists. Existing locale/theme/320px/text-range/email/accessibility captures and behavior focus assertions remain unchanged. Focused TypeScript, four-case discovery and diff checks pass; runtime replay remains root-owned.

## Native final r7: held directory route teardown

`/private/tmp/avatar-menu-c-native-final-r7.json` records **4 passed / 1 failed / 0 skipped**: the complete native visual matrix and three existing sidebar/identity regressions passed. Avatar behavior stopped after the account-pending capture; it did not reach account-failed or final logout evidence. The error was `route.continue: Route is already handled!` in the held directory callback.

The installed Playwright implementation confirms that plain `page.unroute()` uses default teardown without awaiting active handlers. Releasing a held callback and immediately disabling interception can race that callback's native `continue()`. The directory phase has only its own remaining route (all profile routes are explicitly removed beforehand), so it now releases the gate and awaits `page.unrouteAll({ behavior: "wait" })` before moving to the next state. Final cleanup also releases every gate, drains handlers, then closes runtime and deletes test fixtures through nested finally blocks. No `ignoreErrors`, broad exception suppression or weakened product assertions were added.

Focused TypeScript, four-test discovery and whitespace checks pass. No runtime execution was launched by this lane; root controls the behavior replay.

## Retained native System authority and 320px section reachability

`/private/tmp/avatar-menu-c-retained-r1.json` recorded 4 passes and one native global-scope failure. Its `setSidebarTheme` successfully confirmed the saved mode, then compared the DOM against renderer `matchMedia` while restoring System. Production `apps/desktop/src/main/appearance.ts` resolves System from Electron `nativeTheme.shouldUseDarkColors`, exposed as `appearance.get().resolvedTheme`; renderer media state is not the authority. The fixture does not explicitly call `emulateMedia`, so the exact observed divergence must not be attributed to a particular test override without new evidence.

The existing global-scope helper now preserves its saved-mode assertion and compares native DOM classes with the native appearance snapshot; Web retains the browser media expectation. A native-System attachment records the snapshot, renderer media and document classes for the next run. This changes no product code or theme persistence contract.

The Avatar C 320px panel sample now scrolls the selected Preferences, first Profile and last section into view. It verifies complete item visibility and actual text-Range bounds inside the visible horizontal scroll container, selects each section, then restores Preferences before its existing capture. Measurement attachments precede assertions. The independent checker owns the local panel tablist layout repair.

Focused TypeScript, six-case discovery across the two specs and whitespace checks pass. Root owns runtime replay.
