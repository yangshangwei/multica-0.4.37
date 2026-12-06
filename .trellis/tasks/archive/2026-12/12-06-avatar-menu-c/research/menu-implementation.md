# Menu integration implementation

## Change boundary and sequence

The approved C menu replaces first-level mode controls with a theme row and Sidebar settings submenu, adds account-safe personal destinations, and reuses assistance content. The behavior owners are AppSidebar, existing Menu/Sheet primitives, the sidebar resize context, native/shared theme adapter and existing modal host.

Owned changes: extract HelpMenuContent from HelpLauncher; extract SidebarWidthOptions within the existing UI sidebar module; implement SidebarAccountMenu; integrate the always-mounted PersonalSettingsPanel host; inject Desktop AppearanceSettingsTab; update affected locale keys and focused interaction/platform tests. Existing unrelated changes are preserved. No dependency, backend, route, durable preference or shell redesign is included.

Characterization coverage already exists in help-launcher, help-sidebar-width and sidebar-resize tests and is run before extraction. Existing menu tests will change only the intentional submenu entry and Escape sequence; their persistence/draft/focus assertions remain. Feedback receives a narrow transient return-focus callback through its existing modal data, and Sidebar exposes its existing Sheet final-focus option for handoffs.

## Evidence

Implementation and focused checks in progress. Product/native acceptance is owned by the coordinating session.

## Completed implementation

- `sidebar-account-menu.tsx`: reusable real Base UI account menu, clickable identity, exact C rows, awaited/pending/error-aware theme selection, preserved System mode, sidebar submenu/favorites/width, shared help, existing logout. Stable avatar trigger survives rail expansion. Session replacement closes the menu and suppresses stale theme feedback.
- `app-sidebar.tsx`: mounts PersonalSettingsPanel outside responsive Sidebar and keeps it mounted while closed; supplies per-destination open callbacks and a visible return-focus resolver. Feedback uses the same existing modal host and closes outgoing compact navigation.
- `help-launcher.tsx`: extracts HelpMenuContent with real route workspace admission and existing version Group ancestry; both triggers use it. Width is removed from assistance.
- `ui/sidebar.tsx`: exports direct SidebarWidthOptions using the same resize context/constants and removes the unused nested SidebarWidthMenu; adds compactFinalFocus forwarding for deliberate handoffs.
- `feedback.tsx`: accepts an optional transient returnFocus callback in existing modal data, validates its returned element, and forwards it to DialogContent. No feedback send/draft behavior changes.
- Desktop layout injects existing AppearanceSettingsTab as personalAppearanceSlot; shared code imports no platform router/native API.
- English/Chinese layout and personal-panel translations are present. Chinese ellipses follow the repository three-period convention.

## Verification performed

- Before extraction: help-launcher/help-sidebar-width/sidebar-resize, 3 files / 18 tests passed.
- Final complete focused run: 11 files / 226 tests passed, zero skips. Command: `pnpm --filter @multica/views exec vitest run layout/sidebar-account-menu.test.tsx layout/app-sidebar.test.tsx layout/help-launcher.test.tsx layout/help-sidebar-width.test.tsx layout/sidebar-resize.test.tsx layout/sidebar-accessibility.test.tsx layout/sidebar-navigation-editor.test.tsx layout/sidebar-display-mode.test.tsx modals/feedback.test.tsx modals/feedback-host.test.tsx locales/parity.test.ts --maxWorkers=1`. Log: `/private/tmp/avatar-menu-focused-final.log`.
- Three subsequently added tests passed: compact question-mark feedback handoff, compact account-submenu feedback handoff, Chinese long-identity/logout. Focused name filter executed 3 tests and skipped 121 unrelated tests; the skips are not additional passing evidence. Log: `/private/tmp/avatar-menu-handoff-r2.log`.
- Desktop focused regression: desktop-layout.workspace-gate/sidebar-version/appearance-settings-tab/desktop-settings-route, 4 files / 35 tests passed, zero skips. Log: `/private/tmp/avatar-menu-desktop.log`.
- Owned views files, UI sidebar primitive and desktop layout/test ESLint checks all passed; logs `/private/tmp/avatar-menu-eslint-final.log`, `/private/tmp/avatar-menu-ui-eslint.log`, `/private/tmp/avatar-menu-desktop-eslint.log`.
- An earlier concurrent views typecheck saw two unused imports (now removed) and in-progress panel test `exact` options (reported to owner). Parent reports current views/UI typecheck and exports clean; this lane does not claim a new typecheck run after parent's checks.

## Remaining evidence / integration notes

Production Web, actual Electron geometry/zoom, appearance restart persistence and independent check remain with the coordinating session. Existing E2E helpers that select mode must open Sidebar settings first; width is also now directly in that submenu. The separate feedback primitive test verifies real Dialog final-focus plumbing, while sidebar tests verify outgoing trap closure and the existing host's conditional mount lifetime.
