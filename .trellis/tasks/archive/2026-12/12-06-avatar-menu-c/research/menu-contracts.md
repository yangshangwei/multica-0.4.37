# Existing menu, theme and sidebar contracts

Research date: 2026-12-06. Planning only.

## Evidence

| Source | Observed behavior | Planning implication |
| --- | --- | --- |
| `packages/views/layout/app-sidebar.tsx:448` | Displayed navigation workspace can differ from the actual route workspace. | Never install a preview workspace to open personal settings. |
| `packages/views/layout/app-sidebar.tsx:463` | Sidebar already resolves a visible fallback focus target. | Reuse this policy when a compact drawer unmounts the avatar trigger. |
| `packages/views/layout/app-sidebar.tsx:566` | Help and avatar share the footer. | Preserve shell placement; the option-C image is not a shell redesign. |
| `packages/views/layout/app-sidebar.tsx:583` | Avatar menu owns theme-independent identity/header, mode radios and logout. | Replace this menu's first-level contents without remounting page content. |
| `packages/views/layout/app-sidebar.tsx:613` | Escape restoration and editor final-focus suppression are explicit. | New submenu/panel handoffs must preserve both. |
| `packages/views/layout/help-launcher.tsx:29` | Help uses route slug, not sidebar preview; docs/changelog are omitted without a real workspace. | Keep this admission rule when reusing help items. |
| `packages/views/layout/help-launcher.test.tsx:28` | Version GroupLabel requires a Menu.Group ancestor; omission historically crashed the shell. | Shared help contents must preserve primitive hierarchy. |
| `apps/desktop/src/renderer/src/components/sidebar-version.tsx:39` | Actual desktop version comes from preload; version opens updates only with route workspace, otherwise renders text. | Reuse versionSlot, do not invent versions or unconditional update actions. |
| `packages/ui/components/common/theme-provider.tsx:6` | Shared theme adapter setter can return void or Promise<boolean>. | Await setter; false means failure, void does not mean failure. |
| `apps/desktop/src/renderer/src/platform/desktop-appearance-provider.tsx:54` | Native theme save returns false on failure and emits its own error. | Do not publish selection early or double-report errors. |
| `packages/views/layout/use-sidebar-navigation-preferences.ts:24` | Mode/favorites are Server/viewer-owned, hydration-gated, and reject stale-owner writes. | Reuse hook, never introduce a second mode store. |
| `packages/ui/components/ui/sidebar.tsx:157` | Width is a separate local preference; width commit opens the sidebar. | Keep persistence scope and visible expansion behavior unchanged. |
| `packages/ui/components/ui/sidebar.tsx:633` | Width menu is unavailable in compact layouts; presets use existing constants. | Reuse these bounds/options; do not invent a business width store. |
| `packages/views/layout/sidebar-navigation-editor.tsx:33` | Existing editor is a Sheet with explicit finalFocus. | Menu-to-editor handoff closes outgoing menu and compact navigation first. |
| `e2e/sidebar-display-mode.spec.ts:180` | E2E explicitly expects top-level mode radios, editor handoff, compact focus and Chinese labels. | Update entry sequence for C while preserving behavioral assertions. |

## Intentional specification changes required after implementation

`.trellis/spec/core/frontend/global-scope-navigation.md:534` currently requires mode radios directly beside identity in the avatar menu. Option C deliberately moves them under Sidebar settings. Update that paragraph and its E2E contract in the implementation change; do not report the selected design as accidental noncompliance. Preserve all remaining account-scope, preference ownership and draft-retention rules.

Help currently contains sidebar width. C groups width with Sidebar settings; shared help becomes documentation/feedback/changelog/version only. Both the question-mark trigger and avatar submenu reuse one help-content implementation so capabilities and localized labels cannot drift.

## Proposed interaction decisions for final plan review

- Root menu: clickable identity plus theme, sidebar settings, preferences, shortcuts, help and feedback, logout.
- Sidebar settings opens one submenu: mode radios, favorites editor action, then existing width presets on wide layouts. In full mode favorites may be edited without switching modes; a localized explanation states they appear in simple mode. This matches the existing Preferences editor behavior and preserves stored choices.
- Extract the width options into a generic UI composition if needed to avoid another nested submenu. It consumes the existing resize context and constants; it must not import core.
- Help uses a real submenu with existing links, feedback action and platform version slot. Keep docs/changelog hidden when no route workspace exists; no fallback public URL or silent workspace switch.
- Profile/preferences/shortcuts use a shared transient personal-settings panel (see settings-entrypoints.md), with no new URL grammar.
- Personal preference edits do not promise cross-device sync unless the existing owner provides it. Desktop theme/skin is device-local; sidebar mode is Server/viewer-local; width keeps its current device-local scope.

## Validation ownership

Real-menu component tests own new interactions and focus, not flattened mocks. Existing core tests keep authority for preference parsing and identity matrices. Production Web and actual Electron own geometry, portal visibility and native persistence acceptance. A generated concept image is design evidence only.
