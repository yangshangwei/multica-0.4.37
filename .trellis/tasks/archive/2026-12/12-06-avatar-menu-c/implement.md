# Implementation plan — avatar menu C

Phase: execution. Final plan explicitly approved on 2026-12-06; `task.py start` succeeded. Checklists are updated only with implementation and verification evidence.

## Preflight

- Confirm task remains the selected C plan and no new product decisions are required.
- Re-read current HEAD, branch and scoped changes; the source repository may have other concurrent work. Do not reuse a branch merely because it was active during planning.
- Reuse a suitable attached worktree or isolate implementation if concurrent sidebar edits require it; branch names use `codex/`. Preserve unrelated modifications/staging.
- Confirm PRD/design/research manifests are valid; use Trellis implement/check sub-agents. Every prompt starts with this task path and explicit file ownership. Shared sidebar integration has one writer.

## W1 — Protect existing behavior and prepare reusable content

Depends: approved plan. Own: shared settings extraction, help content, optional generic width options and corresponding tests.

- [x] Add meaningful characterization coverage where absent: profile/shortcuts without workspace, existing personal General settings behavior, help capability/version semantics.
- [x] Extract General personal preferences once; compose it back into PreferencesTab. Workspace-specific create/chat sections remain on the existing page.
- [x] Extract help contents for two triggers while preserving real Menu.Group and version slot behavior.
- [x] Expose width options using the existing resize context only if necessary for direct submenu composition.
- [x] Run focused component tests and review the extraction diff before integrating new behavior.

Rollback point: shared helpers can be reverted without route/data changes.

## W2 — Build the C root menu and sidebar/help submenus

Depends: W1. Own: app-sidebar.tsx/account menu component, views locales, layout interaction tests.

- [x] Implement identity action and exact six-row first-level IA using existing primitives/tokens.
- [x] Implement theme radio semantics, pending/failed save behavior and keep-open selection.
- [x] Move mode/favorites/width to Sidebar settings and reuse help content in Help and feedback.
- [x] Keep width/mode persistence and route independence; edit favorites in Full without switching modes.
- [x] Keep logout flow unchanged and absence of public download/Discord/billing promotions.
- [x] Test pointer/keyboard, disabled-before-hydration, long identity, no-workspace help, version ancestry and menu dismissal.

## W3 — Add transient personal settings and platform appearance

Depends: W1; integrate with W2 under one shared-file owner. Own: personal-settings-panel and tests; desktop layout injection/tests.

- [x] Mount one shared panel outside responsive Sidebar replacement; open requested Profile/Preferences/Shortcuts section.
- [x] Reuse AccountTab, safe preference content and KeyboardShortcutsTab. Desktop injects AppearanceSettingsTab; Web omits it.
- [x] Close on route/identity teardown; no new route grammar, fake workspace providers, durable stores or background workspace reads.
- [x] Add bounded Profile leave-guard wiring: close/section change awaits latest valid save; invalid/failed saves retain draft with retry/correction and explicit discard. No-change close stays immediate. Test close before debounce and during failure.
- [x] Cover pending A→B→A reversion and edits during close-save; do not close on an obsolete revision. After 10 seconds of unresolved save, allow Continue waiting or explicit Close with unconfirmed-result wording; cancel unissued work only, guard late results and reconcile profile on reopen.
- [x] Guard reused profile/avatar/timezone/language callbacks and reload timers by API/session/viewer ownership before write and after await; queued old drafts must not write through a new session. Identity teardown bypasses normal leave confirmation.
- [x] Transfer focus from root/submenu/compact drawer to panel, editor and feedback. Restore only a visible trigger.
- [x] Test account scope with zero/pending/failed workspace directory, section selection, recording Escape, theme rejection and focus after exit.
- [x] Validate desktop skin changes use the existing native authority and existing full settings stays functional.

## W4 — Integration, visual and native acceptance

Depends: W2 + W3. Own: E2E journeys and evidence, no unrelated source edits.

- [x] Update existing sidebar-display-mode selectors to open Sidebar settings; retain favorites, mode, identity, draft-node and compact focus assertions.
- [x] Verify all six root rows plus header, no duplicate profile row, and exact destination sections in production Web and actual Electron.
- [x] Capture zh-Hans and English, light/dark, expanded/icon rail, 390px compact viewport, a low-height window and 200% native zoom.
- [x] Inspect all desktop skins for the new menu/panel's readability and overflow using existing skin tokens; do not rerun all appearance internals without a reason.
- [x] Demonstrate theme persistence after restart, System mode semantics, and no orphan popups after theme selection.
- [x] Exercise feedback and settings handoffs from compact navigation; check focus after the animation and ensure only one active modal trap.
- [x] Store a visual verdict and evidence manifest under this task's research directory. Concept image is a style/content guide, not a pixel-perfect full-window fixture.
- [x] Run the targeted appearance persistence/native fixture as well as the sidebar suite when claiming restart/System behavior; do not count a generic native renderer fixture as native appearance-controller evidence.

## W5 — Independent check and handoff

- [x] Dispatch trellis-check with curated check context after integration; resolve actionable findings.
- [x] Update `.trellis/spec/core/frontend/global-scope-navigation.md` for the intentional mode relocation, help reuse and personal panel lifecycle; update related views/desktop specs only where new reusable contracts warrant it.
- [x] Run package checks, static analysis, required focused E2E and inspect actual outputs before claiming success.
- [x] Report changed files, reuse/deletions, evidence and known platform limits. Commit only task-owned changes using the repository Lore/conventional intent format when the execution workflow reaches that phase.

## Verification commands (to execute during implementation)

Use current package scripts as authority. These are planned checks, not completed checks.

```sh
pnpm --filter @multica/views exec vitest run layout/app-sidebar.test.tsx layout/sidebar-display-mode.test.tsx layout/help-launcher.test.tsx layout/help-sidebar-width.test.tsx layout/sidebar-navigation-editor.test.tsx layout/sidebar-accessibility.test.tsx settings/components/preferences-tab.test.tsx settings/components/account-tab.test.tsx settings/components/keyboard-shortcuts-tab.test.tsx
pnpm --filter @multica/desktop exec vitest run src/renderer/src/components/sidebar-version.test.tsx src/renderer/src/components/appearance-settings-tab.test.tsx src/renderer/src/components/desktop-settings-route.test.tsx src/renderer/src/platform/desktop-appearance-provider.test.tsx
pnpm --filter @multica/views --filter @multica/ui --filter @multica/desktop --filter @multica/web typecheck
pnpm --filter @multica/views --filter @multica/ui --filter @multica/desktop --filter @multica/web lint
pnpm --filter @multica/views --filter @multica/desktop --filter @multica/web test
pnpm knip
pnpm exec playwright test e2e/sidebar-display-mode.spec.ts --project=chromium --workers=1
```

Add newly created interaction suites to the focused commands; use actual filenames. The UI package has no independent test script; existing width/sidebar primitive coverage lives in the views suites (`layout/help-sidebar-width.test.tsx`, `layout/sidebar-resize.test.tsx`, `layout/sidebar-accessibility.test.tsx`). Run those when width primitives change. If shared core contracts change unexpectedly, stop and review scope rather than silently broadening them.

E2E requires the existing isolated API/database environment, built Web and the desktop renderer/fixture settings documented by `.trellis/spec/web/frontend/e2e-run-environment.md` and the E2E source. Read the current environment variable names before launch. A skipped native test is not a pass. Do not treat Next development cold compilation as production verification. Avoid deleting user environments or accounts; fixtures own their cleanup.

## Acceptance mapping

| Requirement | Delivery | Primary evidence |
| --- | --- | --- |
| R1 / AC1 Menu structure | W2 | Real-menu component + screenshot |
| R2 / AC2 Theme | W2/W4 | Deferred/failure component + native persistence |
| R3 / AC3 Sidebar | W1/W2 | Existing preference tests + updated sidebar E2E |
| R4 / AC4 Personal settings | W1/W3 | Account-safe host + destination wiring tests |
| R5 / AC5 Help | W1/W2 | Shared capability/slot test + feedback handoff |
| R6 / AC6 Logout/identity | W2/W3 | Existing logout plus stale-host dismissal |
| R7 / AC7 Accessibility/layout | W2–W4 | Keyboard/portal tests + real-browser geometry |
| R8 / AC8 Boundaries/regression | W1–W5 | Package checks, source review and retained draft journey |

## Execution evidence status

W1–W3 implementation and focused verification complete; see research lane reports and independent-check.md. W4 final unified runtime run passed16 tests with zero skips; previous failed fixture runs remain recorded. W5 independent review and consolidated evidence complete; code commit and task bookkeeping follow. Full Views baseline failures and static-analysis baseline findings are explicitly recorded in research/views-suite-baseline.md and static-analysis-baseline.json.
