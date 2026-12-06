# Avatar menu C — lightweight personal controls

## Goal and authorization

Make the bottom-left avatar menu easy to scan and useful for everyday personal actions, following the selected C design. Keep the user's current work visible while they adjust personal settings.

On 2026-12-06 the user explicitly selected C and authorized creating this Trellis task and entering implementation planning. This authorizes the planning artifacts only. Status remains **planning** until the user approves the final planning summary for implementation.

## Background and evidence

The previous design conversation produced A and B, and this conversation added C. The approved visual direction is preserved at `design/option-c.jpg`; the earlier comparison is `output/design/avatar-menu-20261206/design-notes.md`. Decorative app content in the image is illustrative.

Current behavior and constraints:

- Avatar menu offers identity, navigation mode, favorites editing and logout (`packages/views/layout/app-sidebar.tsx:583`). Help and versions live beside it (`packages/views/layout/help-launcher.tsx:29`).
- Existing personal settings are presented through workspace Settings routes; the account route cannot accept arbitrary settings query keys (`packages/core/paths/account.ts:38`). Profile and shortcuts can be reused independently, while the whole PreferencesTab includes workspace-persisted controls. See `research/settings-entrypoints.md`.
- Theme already has one shared API with Web and native Desktop persistence (`packages/ui/components/common/theme-provider.tsx:6`). Language changes currently save and reload; desktop skins are device-local. This task does not change those semantics.
- Existing specification requires navigation mode at the top level (`.trellis/spec/core/frontend/global-scope-navigation.md:534`). C intentionally moves it under Sidebar settings; the implementation must update that contract and its tests together.

## Scope and requirements

### R1 — Compact, predictable first-level menu

Use the existing authenticated user's avatar/name/email as one clickable Profile header. Below it show exactly six action rows, in this order: Theme, Sidebar settings, Preferences, Keyboard shortcuts, Help and feedback, Logout. Theme contains Light/Dark/System choices; sidebar settings displays the current Simple/Full mode. Do not duplicate Profile as another row. Retain the existing footer placement and product shell.

### R2 — Immediate and truthful theme control

Theme selection applies without closing the menu or leaving the current page. The selected option describes the stored choice, including System. Existing durable save success/failure remains truthful; a failed native save keeps the prior selection and offers a usable retry. Rapid activation cannot cause conflicting UI states. Current desktop skins remain readable under both modes.

### R3 — Sidebar configuration in one place

Sidebar settings contains navigation mode, favorites editing and current width presets. Changing mode preserves favorites, page state, drafts and width. Favorites can be edited while Full is active, with an explanation that they appear in Simple; editing must not silently change mode. Compact layouts omit desktop-width controls. Keep existing preference ownership and permission/capability rules.

### R4 — Personal settings available independently of workspaces

Profile, Preferences and Shortcuts open the requested section in one shared personal-settings side panel over the current page. The panel works in workspace and account contexts, including zero workspaces or a pending/failed directory, and does not switch workspace or create a new tab.

Reuse existing Profile, personal General preferences and Shortcuts behavior. General preferences includes theme, language, timezone and the existing sticky-comment preference. Desktop offers its existing Appearance section with skins; Web does not show desktop controls. Workspace creation-field options, workspace administration and chat configuration remain on their existing settings page.

Closing the panel or switching its section must not silently discard a pending Profile edit: finish saving the latest valid draft before leaving, including reverting to the original value while another save is pending; on validation failure/save failure retain the draft and show correction/retry plus an explicit discard option. No-change close is immediate only when no write or queued/debounced edit remains. If saving takes over 10 seconds, offer continued waiting or explicit close with “save result unconfirmed”; do not claim the sent request was cancelled. Account/server/session replacement closes the old surface immediately and prevents late results, queued writes, success messages or language-reload timers from acting on the new session. This is bounded to reused personal flows. Unrelated route navigation retains current route-lifetime draft semantics; this task does not introduce a global unsaved-navigation blocker.

### R5 — Consistent help and factual versions

Both the existing question mark and the avatar Help entry expose the same admitted documentation, feedback, changelog and version content. Sidebar width moves into Sidebar settings. Preserve deployment-local links and real version values. Documentation/changelog require a real route workspace and remain omitted in account-only context; feedback and factual versions remain usable. Do not silently select a remembered workspace to satisfy a link. Existing desktop version-to-updates behavior remains conditional on its current supported context.

### R6 — Session and logout integrity

Reuse the existing logout action. Separate it visually from common settings without making it the dominant action. Menus and personal panels close on route, session or identity changes. Neither old drafts nor asynchronous callbacks may overwrite the newly signed-in viewer's state. Keep persistent sidebar and appearance preferences under their existing owners.

### R7 — Accessible, responsive interaction

Provide readable labels in English and Simplified Chinese, keyboard menu/submenu selection, visible selected/focus states and complete long-name accessibility. Escape closes the current submenu before its parent; recording a shortcut consumes Escape to cancel recording. Opening another surface closes outgoing menu/compact-sidebar focus traps first. Dismissal returns focus to the visible avatar or a visible sidebar toggle if the avatar was unmounted. At compact sizes and coarse pointers targets are at least 44px; content remains reachable at low heights and 200% zoom.

### R8 — Bounded integration and regression protection

Reuse existing settings, theme, preference, width, help and logout implementations without parallel sources of truth. Shared behavior works on Web/Desktop; desktop capability is injected by the platform. Keep existing settings URLs and shortcuts, source-owned drafts, current workspace authority, and unrelated footer/navigation functions intact.

## Out of scope

- Backend/API/database changes, new dependencies, billing, promotion, Discord or desktop-download entries.
- Whole sidebar, main-page or settings-information-architecture redesign; the mockup's background is not a requirement.
- New persistent account-settings routes/tabs, global Cmd/Ctrl+, behavior changes, or broad session-security refactoring.
- Mobile-native implementation, cross-device synchronization, new preference keys, or a new theme/skin engine.
- Workspace management, members/permissions, project controls, independent About/update systems, or globally persisted form drafts.

## Acceptance criteria

| ID | Observable outcome | Requirements |
| --- | --- | --- |
| AC1 | Avatar opens identity header + six specified rows in the specified order, with no duplicate Profile action, advertisements or workspace-management entries. | R1 |
| AC2 | Each theme option applies while menu stays open; System stays selected after OS resolution changes; deferred/failing native save is honest, selection persists after native restart, no orphan popup remains. | R2 |
| AC3 | Sidebar submenu switches Simple/Full without changing page, width or unsent draft node; favorites persist and can be edited without changing Full; width uses existing limits and is absent in compact navigation. | R3 |
| AC4 | Profile/Preferences/Shortcuts open the correct panel section in Web and actual Electron; no-workspace/pending/failed-directory cases work without a workspace header or request caused by personal content; desktop Appearance is available only on Desktop. Closing before profile debounce/in-flight settlement saves the latest revision (including a pending revert), failure retains it, discard is explicit, and an indefinitely pending request offers a clearly labelled leave path after 10 seconds. | R4 |
| AC5 | Both Help triggers show consistent actions/version information; account context has no fabricated docs/changelog links; feedback opens once and versions cannot crash from missing menu-group context. | R5 |
| AC6 | Logout still completes through its existing flow; session replacement closes transient UI and ignores stale profile/avatar/timezone/language completions and timers, including same-user relogin. | R6 |
| AC7 | Keyboard open/select/submenu/Escape/focus restoration works after real transitions; long identity fits; zh-Hans/en light/dark screenshots pass at expanded/icon/390px/low-height layouts and 200% native zoom with no clipped actions or duplicate active focus traps. | R7 |
| AC8 | Existing workspace settings tabs, desktop appearance, sidebar favorites and source-owned drafts retain behavior; relevant package lint/typecheck/tests and static analysis are reviewed, production Web and real Electron evidence is collected. | R8 |

## Decisions and remaining approval

The user has selected the C first-level design. Planning recommends the transient personal side panel and save-before-close behavior described in R4 as the smallest reliable way to make those entries usable without a workspace. These are explicitly included in the final summary for user approval; there are no unresolved research questions blocking that review.

PRD convergence pass completed on 2026-12-06: initial notes consolidated, evidence retained, requirements mapped to acceptance, and scope boundaries stated. Implementation was explicitly approved on 2026-12-06; final execution evidence is in acceptance.md.
