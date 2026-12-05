# Technical design

## Ownership and flow
Existing shared semantic tokens are the rendering contract; add opt-in skin palettes scoped by data-desktop-skin so Web root defaults remain untouched. Preserve the normal .dark mode axis. CSS themes set all neutral/brand/sidebar/chart roles, radius and heading treatment without changing layout geometry. Glass uses application-contained static tint behind two blurred shell surfaces only, opaque body/overlays and media/support fallback.

Desktop main owns durable appearance via the existing userData preference conventions, preload exposes validated bounded IPC, renderer initializes before React paint and synchronizes all windows. Reuse next-themes for shared useTheme consumers and system resolution; ensure preferences and command palette flow converge without feedback loops. Preserve existing stored light/dark/system choice on first adoption. Default skin Graphite.

Desktop-only appearance tab uses SettingsPage extraDesktopTabs and existing SettingsTab/Section controls. Previews use palette variables, never sample business UI. Native window background matches selected canvas before showing main/detail windows. Skin and mode update independently with patch semantics so two windows cannot overwrite unrelated fields.

## Files / boundaries
Desktop shared appearance contract, main preference/IPC/window wiring, preload API, renderer bootstrap/provider/settings/globals. Shared tokens/theme provider only if required; no core browser storage and no platform imports in shared views. Locale resources carry settings labels. Tests live beside owners. New global state is not a Zustand store.

## Risks / rollback
Write failure must remain truthful; synchronize latest durable preference without stale initial fetch races. System events must not become explicit mode writes. Confine native effects and CSS selectors; removing desktop opt-in returns legacy shared appearance. No database or external service changes.
