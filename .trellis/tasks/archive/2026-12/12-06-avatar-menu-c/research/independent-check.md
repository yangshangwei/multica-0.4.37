# Independent implementation check

Date: 2026-12-06. Reviewer: native `trellis-check` child `independent_check`, inherited model. Full task artifact/spec review, source review, bounded component tests, lint and type checks. No production Web or native runtime was launched by this reviewer.

## Findings fixed

### P2 — Reconciliation read could replace a newer same-account preference

`layout/personal-settings-panel.tsx` previously fenced its reconciliation `getMe` only by API/session/viewer ownership. After explicitly closing with an unconfirmed profile save, the user can reopen, let that write settle, and switch to Preferences while the reconciliation read is pending. A successful timezone save updates the auth user, but the older full-user read could subsequently reset the client timezone to its old value.

A new component regression reproduced the failure: expected `Asia/Tokyo`, received `null`. Reconciliation now captures the auth-user snapshot at dispatch and discards a response when that snapshot advanced in the meantime. It performs a fresh read before releasing the profile editor. A synchronous read guard prevents overlapping reconciliation dispatch. This uses the existing account state and endpoint; it adds no persistence or global synchronization framework.

Files: `packages/views/layout/personal-settings-panel.tsx`, its test, and `.trellis/spec/views/frontend/settings-recovery.md`.

### Acceptance assertion — Confirm icon-rail state before naming its capture

The visual matrix now asserts actual sidebar `data-state` for both expanded and rail captures. SidebarProvider already auto-collapses in the 1024–1279px band, so the 1100px setup was valid; an additional forced toggle would have been wrong. This is an evidence-strengthening change, not a product fix.

File: `e2e/avatar-menu-c.spec.ts`.

### P2 — Recovery actions lost native focus when removed

Root's actual Electron r3 run passed ordinary dirty-profile tab focus, then failed the Retry-save-to-Shortcuts assertion. Its `behavior-document-state` attachment showed focus on the Sheet root while Shortcuts was already selected. The retry button itself disappeared as saving began, so Base UI could only restore the fallback root.

Retry/discard now move focus to the retained destination tab before their recovery controls disappear. A close request and Continue waiting use the stable Close control; reconciliation Retry uses Profile. The synchronous action owns this transition, with no timeout or settlement-time focus stealing. Regression assertions cover successful retry, explicit discard, Continue waiting and failed reconciliation retry. Root must rebuild and repeat native acceptance for this fix.

Files: `packages/views/layout/personal-settings-panel.tsx`, its test, and `.trellis/spec/views/frontend/settings-recovery.md`.

## Reviewed contracts

- Exact identity + six visual rows; three theme radio items stay native menu controls, stored System selection and failed/void/pending setter semantics are preserved.
- Existing mode/favorites/width owners remain authoritative; Full can edit favorites; compact width controls are absent.
- Personal General content is extracted once and composes into the existing full PreferencesTab. No workspace-dependent full tab is mounted in account context.
- Desktop appearance uses the existing platform-owned slot and native persistence adapter; shared views contain no Next/Electron/router imports.
- Profile leave serialization handles final keystroke, pending reversion, invalid/failed save, explicit discard, unresolved-result close, pending-token retention and session fencing.
- Same-user relogin and stale upload/timezone/language completions are guarded; language reload retains existing same-session close behavior.
- Help shares content and version context; documentation/changelog remain actual-route-workspace gated, account feedback remains available.
- Menu/compact-Sheet handoff suppresses outgoing final focus. Shortcut recording and nested avatar dialogs keep first-Escape ownership. Compact/coarse authored controls use 44px minimums.
- New layout preserves the original shell, routes, tabs and persistence sources; no backend, migration or dependency changes.

## Investigated and rejected finding

The panel tabs use `disabled={saving}`, but the actual installed Base UI `TabsTab` calls `useButton` with `focusableWhenDisabled: true`. It emits `aria-disabled`, not native `disabled`, and retains focus while preventing activation. No product change was made based on the generic native-disabled concern. The E2E author added runtime assertions around dirty-profile section switching and failure/retry; those still need actual browser/native execution.

## Verification

- Independent focused run: **6 files / 68 tests passed, zero skipped**. Account menu, personal panel, AccountTab, useAutoSave, personal preferences, AvatarUploadControl. Log: `/private/tmp/avatar-independent-tests.log`.
- Added reconciliation regression: failed before the fix with the exact newer-timezone overwrite; after the fix **panel suite 9/9 passed, zero skipped**. Logs: `/private/tmp/avatar-independent-reconcile.log`, `/private/tmp/avatar-independent-reconcile-fixed.log`.
- Changed product-file ESLint passed with zero output; panel + added regression lint also passed. Logs: `/private/tmp/avatar-independent-lint.log`, `/private/tmp/avatar-independent-reconcile-lint.log`.
- Views package type check after the fix exited 0. Log: `/private/tmp/avatar-independent-types-final.log`.
- Focused E2E TypeScript check exited 0 (`tsc --noEmit --skipLibCheck --moduleResolution bundler --module preserve --target es2022 --esModuleInterop --jsx react-jsx e2e/avatar-menu-c.spec.ts`). Log: `/private/tmp/avatar-independent-e2e-types.log`.
- `git diff --check` over reviewer-touched files passed.

## Remaining work and limits

No known source-review blockers remain. Root owns production Web/real Electron execution, post-animation focus, screenshots/visual verdict, restart/native appearance persistence and broad-suite evidence. These are pending acceptance responsibilities, not passing claims from the component results. Root must resync/rebuild the product after the reconciliation source fix before collecting final evidence. Unrelated collaboration-form edits and historical evidence/archive changes were not touched.

## Native follow-up verification

The initial recovery-focus patch passed the complete panel suite (10 tests, zero skips). Final coverage adds Continue waiting and read-Retry focus assertions to the same suite; final results are recorded below after execution. Native evidence used for diagnosis: `/private/tmp/avatar-menu-c-native-r3.json`, `behavior-document-state` attachment, with the active element being the Sheet root.

Final recovery-focus verification: panel **10/10 passed, zero skipped**, 3.76s (`/private/tmp/avatar-independent-recovery-focus-final.log`). Changed panel/test ESLint passed with zero output. Views typecheck exited 0 (`/private/tmp/avatar-independent-types-focus.log`). Diff whitespace check passed. Product source stable and root notified to rebuild.

Broad-suite status reported by root (not independently rerun here): Web 36 files/324 tests passed; Desktop 109 files/1355 tests passed. Full views first run was **not fully passing**: 641/647 files and 8177/8183 tests passed, with four unrelated timeout cases being rerun serially and two unchanged legacy agent tests expecting an outdated one-argument API call. Root is proving those two against HEAD and must report that limitation rather than treating the entire views suite as passed.

## Pointer submenu follow-up

The original production Web/native sidebar regressions failed first Escape after pointer-selecting a mode: the child closed, root remained visible, and focus fell to body. A bounded production Web diagnostic reproduced this on three consecutive Simple/Full cycles and recorded focus/hover/Escape events in `research/submenu-pointer-diagnostic-before.json`. This rejected the initial theory that root's eager Escape callback closed both levels: the root stayed open.

Base UI's default submenu is hover-owned (`openOnHover=true`; mouse clicks are ignored for toggle). That allowed pointer travel to retire the popup before a target click in the identity regression and gave pointer-close focus different lifetime from keyboard ArrowRight entry. The fix is local to the two avatar submenus: explicit click/keyboard-owned triggers, immediate trigger focus on the native submenu Escape event, and suppression of delayed child final-focus work that could compete with a sibling or a new panel. Native arrow navigation stays intact; no generic dropdown wrapper was changed.

The focused menu/AppSidebar run passes **2 files / 126 tests / zero skips** (21.17s), including new pointer-mode and pointer-help regressions. Changed-file lint is clean. Runtime after this product fix remains root's next acceptance step; the pre-fix diagnostic is not a passing acceptance test.

## Root Escape completion follow-up

The first submenu repair passed five of six sidebar regressions, but one Web case still lost avatar focus after the second Escape; the separate no-workspace personal journey reproduced body focus on both platforms. A bounded Web event diagnostic showed why this is a completion-order race: root Escape initially focused the avatar, then retiring child cleanup briefly focused the submenu trigger again; removal could leave body while the built-in return was suppressed. The diagnostic is saved as `submenu-root-escape-diagnostic-before.json` (three cycles; captures include a successful eventual recovery and the intermediate focus reversal).

Root Escape now records a return intent instead of focusing eagerly. Native `onOpenChangeComplete(false)` triggers a post-commit effect that only restores the visible avatar/fallback if focus is body/disconnected. Reopening, route/session replacement, or a new surface handoff clears the intent; a live outside control's deliberate focus is respected. There are no timeout/frame repairs or generic wrapper changes. Menu/AppSidebar verification: **2 files / 127 tests / zero skips**, including outside-dismiss focus retention. Lint is clean. Root owns rebuilt Web/native verification of final completion order.

## Final source follow-up and 320px panel correction

Final source review rechecked the complete task diff, including theme-operation generation, root close completion, sidebar scope/help admission, panel save/reconcile ownership, uploader session predicate and desktop slot injection. No scope drift or new source blocker was found. The theme operation uses a symbol per accepted save: session/API/viewer replacement resets the pending UI, and an old completion cannot clear a newer operation. An added overlap regression proves that sequence; the menu suite passes **13/13**, zero skipped, with clean test lint. No product modification was required for that review.

The 320px native screenshot revealed actual clipping in the panel's section strip: a centered full-width tablist put Profile's start outside its reachable scroll origin. The visual reviewer recorded `visual-verdict-panel320-r7.json` (revise85) before the correction. The list is now content-sized, start-aligned and at least the scrollport width; labels remain unshrunk and on one line. Existing horizontal scrolling and native keyboard focus remain the owners. E2E now checks first/selected/last tab text and control geometry, selecting and returning to Preferences before capture. Panel component suite passes **10/10**, zero skipped; changed-file lint is clean. Root must rebuild and repeat the 320px native/browser geometry before calling this visual correction accepted.

Latest actual-runtime evidence supplied by root at this checkpoint: production Web r7 and actual Electron r7 each pass the visual matrix plus three sidebar/mode/draft/identity journeys, zero skips. Both behavior journeys reached all profile debounce/pending-revert/retry/unconfirmed-close/reconciliation and empty/pending account interactions but then failed on test route teardown (`route.continue` already handled). That fixture is being repaired by its owner; those two behavior tests are **not counted as passed** until rerun completes. Native appearance restart/System persistence and configured desktop Settings separately passed one test each. Packaged installers/full production Main, other OSes and spoken screen-reader output remain outside the exercised evidence scope.

Baseline classification remains explicit: Web **324/324** and Desktop **1355/1355** passed. Full Views first run was **8177/8183**, with four load-related timeouts later passing unchanged; the two remaining obsolete agent API-call expectations reproduce on HEAD-only source (**26 passed / 2 failed**) and were preserved. Clean acceptance static analysis has **10 unused files, 1 unused dev dependency, 3 unlisted dependencies**, all unchanged baseline paths, zero task findings. These are not reported as a globally green suite or static analysis.

Final task ownership inventory: `research/task-owned-paths.json` records 34 product/test/E2E paths and two specification files. No backend/interface/migration/dependency or persistent-state source was added. Unrelated work, including a newer other-task HEAD, remains preserved.
