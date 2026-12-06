# Research: personal settings entrypoints and account-safe reuse

- Query: How can avatar-menu option C open profile, preferences, desktop appearance and shortcuts on Web/Desktop, including account scope without an available workspace?
- Scope: internal; source inspection only, no implementation or runtime test execution
- Date: 2026-12-06

## Findings

### Current routes and platform boundaries

| File / anchor | Finding |
| --- | --- |
| `apps/web/app/[workspaceSlug]/(dashboard)/settings/page.tsx:1` | Web mounts `SettingsPage` under the workspace route. No standalone personal-settings route was found. |
| `apps/desktop/src/renderer/src/routes.tsx:115` | Desktop defines `/account` independently, then all ordinary pages under `:workspaceSlug` and `WorkspaceRouteLayout`. |
| `packages/views/settings/components/settings-page.tsx:59` | `?tab=profile` is default; preferences and shortcuts are valid existing tabs. |
| `packages/views/settings/components/settings-page.tsx:131` | Settings tab changes use the shared navigation adapter's `replace` and preserve unrelated URL context. |
| `packages/views/settings/components/settings-page.tsx:244` | Existing content components are `AccountTab`, `PreferencesTab`, `KeyboardShortcutsTab`. Whole page also exposes workspace administration. |
| `packages/views/settings/components/settings-nav.ts:83` | Existing settings grouping deliberately includes personal controls followed by workspace, model, integrations and desktop groups. Keep historical `?tab=` routes intact. |
| `apps/desktop/src/renderer/src/components/desktop-settings-route.tsx:15` | Desktop injects appearance, daemon, server, updates and OS-specific behavior tabs with `ExtraSettingsTab`. Appearance is supplied at line 23. |
| `packages/views/navigation/types.ts:1` | Shared NavigationAdapter has general navigation APIs, no existing personal-settings operation. Views must not import platform routers. |
| `apps/desktop/src/renderer/src/hooks/use-open-settings-shortcut.ts:18` | Current Cmd/Ctrl+, opens the active workspace Settings tab, and intentionally no-ops without active workspace or during window overlays. Changing this global shortcut is not required by the avatar-menu request. |
| `packages/core/paths/account.ts:38` | Account route parser strictly accepts a fixed query grammar and exact `/account`. Adding `?tab=profile` or `/account/settings` would require broad route/tab/native changes. Do not improvise these paths. |
| `packages/views/settings/index.ts:1` | Public settings exports currently expose `SettingsPage` and layout pieces, not individual tab content. Shared menu host can import internally; platform slot exports should remain narrow. |

### Account scope and membership constraints

`apps/web/platform/account-route.tsx:9` admits authenticated users independently of workspace discovery and clears the workspace mirror. Setup/password guards still apply. `apps/web/platform/account-shell.tsx:10` mounts AppSidebar plus **only** FeedbackModalHost, not the workspace ModalRegistry.

`apps/web/platform/scope-shell.tsx:37` loads the directory; lines 40–45 choose a navigation preview only from actual directory entries. It never fabricates workspace authority from a remembered slug. Unknown/loading membership must not turn a remembered path into trusted personal-settings context.

Desktop parallels these contracts: `apps/desktop/src/renderer/src/platform/account-workbench-route.tsx:9` clears the mirror and renders authenticated account content. `apps/desktop/src/renderer/src/components/desktop-layout.tsx:329` uses a nullable WorkspaceSlugProvider; lines 350–365 render the shared sidebar, and line 382 chooses ModalRegistry only with an active workspace, otherwise FeedbackModalHost.

Therefore zero workspaces, pending directory, failed directory, or an old inaccessible workspace are valid account-menu states. Personal controls must not wait for or install a workspace identity. A simple link to the last workspace Settings page would leave these cases broken or redirect users away from account content.

### Which content is independently reusable?

**Profile:** `packages/views/settings/components/account-tab.tsx:35` needs authenticated user state, existing `/api/me` writes, i18n, toast and layout components. It does not call workspace hooks. Avatar upload remains the user variant (`:120`); the uploader uses the shared API and file-upload hook, whose no-workspace avatar URL behavior is documented in `packages/core/hooks/use-file-upload.ts:19` and `:74`. Profile is reusable in an account-safe host.

**Shortcuts:** `packages/views/settings/components/keyboard-shortcuts-tab.tsx:51` depends on i18n and the existing shortcut store, plus transient capture/search state. It does not require workspace context. Preserve its search, recording, conflict checks and reset confirmation.

**Preferences:** do not mount the complete `PreferencesTab` in account scope. Some children are personal; others change workspace-persisted settings.

Recommended extraction boundary for a shared general-preferences section:

- `packages/views/settings/components/preferences-tab.tsx:48–106`: theme adapter, locale adapter, language choices and locale save/reload behavior.
- `:110–181`: existing general settings section. Theme row is `:112–145`; language row `:147–175`; timezone `:177`; sticky comment bar `:179`.
- `:221–243`: StickyCommentBarRow is personal. `packages/core/issues/stores/comment-composer-store.ts:5–11` explicitly declares global personal storage rather than workspace storage.
- `:342` onward: browser-timezone sentinel and TimezoneRow. This edits user timezone through `/api/me` at `:370`, with no workspace dependency.

Use that extracted general section both in the existing full PreferencesTab and in the personal Sheet, preserving current labels, errors and delayed language reload. The full page remains the owner of the other sections:

- `:190–219` NavigationPreferencesSection: uses the existing server/user-owned sidebar preference hook and cache-only capability observers. It can inform the separate sidebar-settings flow, but should not be duplicated into the personal preference section.
- `:253–305` IssueCreateFieldsSections: explicitly workspace-scoped; `packages/core/issues/stores/issue-create-settings-store.ts:43–48` and `:77` confirm workspace-aware persistence. Keep it out of account-scope personal settings.
- `:314–339` FloatingChatSection: keep in existing full preferences for this bounded extraction; adding further personal controls is unnecessary to deliver C.

`packages/core/paths/hooks.tsx:56` shows useCurrentWorkspace is nullable but still subscribes to the workspace list. Null safety alone is not proof that a whole settings composition is correctly scoped.

**Desktop appearance:** `apps/desktop/src/renderer/src/components/appearance-settings-tab.tsx:60` only requires the existing desktop appearance provider, shared theme adapter and translations. It can be supplied as a platform-owned content slot. Keep it out of Web. Native setTheme/skin must remain persistence-first; `.trellis/spec/desktop/frontend/appearance.md` forbids an additional browser-storage authority or core import of desktop skin CSS.

### Recommended host and behavior

The parent identified a narrow **transient shared personal-settings Sheet**, mounted outside the responsive Sidebar subtree, as the proposed design for final approval:

- Identity header opens Profile; Preferences row opens the general personal section; Shortcuts row opens the existing shortcut editor.
- A platform-supplied appearance section exposes Desktop skins without importing Electron APIs into shared views.
- The selected section is transient view state; no settings URL, account grammar, backend, migration, persisted tab or global shortcut redesign is required.
- Opening closes the avatar menu and, on compact viewports, its sidebar sheet before activating the personal Sheet focus trap. One modal owner at a time.
- Use existing Dialog/Sheet primitives, localized title and close control, bounded scrolling, and the actual visible avatar/sidebar trigger as the return-focus target.
- Keep original workspace SettingsPage routes functional; both hosts reuse the same content instead of copying save logic.
- Do not put the new host inside workspace-only ModalRegistry; account mode does not mount it.

The Sheet must receive existing auth/API/Core, i18n/LocaleAdapter, ThemeProvider, QueryClient (for descendants that need it), and desktop appearance context where applicable. SidebarProvider remains available for focus/control coordination. Do not manufacture a WorkspaceIdProvider or WorkspaceSlugProvider from a preview workspace.

### Identity and close rules needing explicit implementation coverage

- Opening is allowed only for an authenticated viewer who passes existing account-setup/password guards.
- Capture transient owner from current server/API session and user. Close and discard local Sheet state on logout, unauthenticated transition, server/viewer replacement, or superseding route/scope navigation. A different user's profile draft must never be retained in a reused Sheet.
- Current navigation-preference precedent is `packages/views/layout/use-sidebar-navigation-preferences.ts:14–25` (server/user owner) and `:37–40` (stale write rejection). Transient async admission should additionally capture the API session from `getSessionScope()`; unlike stored sidebar preferences, transient work must not survive a new session with the same user.
- **Closing alone is insufficient to guard writes.** AccountTab profile save (`account-tab.tsx:69–75`), avatar callback (`:125–129`), and timezone save (`preferences-tab.tsx:364–372`) call setUser after an awaited request. Guard the callbacks touched by this reuse against server/session/viewer replacement before publishing auth state or success feedback. A language reload timer at `preferences-tab.tsx:98` or `:105` must not fire after the initiating owner has changed. Keep fixes bounded to the reused personal flows; do not promise a global settings-session refactor.
- **Do not lose the last typed profile change on Sheet close.** `use-auto-save.ts:130–151` schedules debounce, and `:159–162` cancels it on unmount; cleanup does not flush it. Retain existing blur behavior but make the personal Sheet's dismissal/section-change decision explicit: await a valid pending save and retain the editor with its failure feedback, or explicitly preserve the draft. Test close before the debounce fires and close during an in-flight failure. Parent should specify chosen UX in the final design.
- Existing account changes also reset global client state (`packages/core/platform/session-cleanup.ts:35`), but adding a transient host does not automatically register its asynchronous callbacks there.

## Existing tests to reuse and extend

| Test owner | Existing proof / needed extension |
| --- | --- |
| `packages/views/settings/components/account-tab.test.tsx` | Required-name validation, description retention, avatar persistence failure. Add new-host dismissal/save and stale-owner cases at canonical boundary rather than duplicating whole form tests. |
| `packages/views/settings/components/preferences-tab.test.tsx` | Theme persistence waits/failure, Chinese/English options, locale sync/reload, timezone serialized save, global sticky bar, workspace create-field controls, sidebar mode/favorites. Preserve these through extraction. |
| `packages/views/settings/components/keyboard-shortcuts-tab.test.tsx` | Recording, conflicts, unsafe keys, disable/restore, reset confirmation. Sheet test needs host focus/escape wiring only. |
| `packages/views/settings/components/settings-page.test.tsx` | Settings shell/tab URL behavior; ensure full page still mounts extracted general section and existing routes remain stable. |
| `apps/web/platform/account-shell.test.tsx` | Account mirror clearing and content/recovery without workspace. Add personal slot/host wiring only if shell props change. |
| `apps/desktop/src/renderer/src/components/desktop-layout.workspace-gate.test.tsx` | Desktop workspace/account shell boundaries; no-workspace host remains available. |
| `apps/desktop/src/renderer/src/components/desktop-settings-route.test.tsx` | Desktop-only tab injection and OS differences. Reuse for appearance composition compatibility. |
| `apps/desktop/src/renderer/src/hooks/use-open-settings-shortcut.test.tsx` | Existing Cmd/Ctrl+, no-workspace no-op; keep unchanged unless separately approved. |
| `apps/desktop/src/renderer/src/components/appearance-settings-tab.test.tsx` | Native skin selection and save-state behavior; new menu host should not duplicate native preference implementation. |
| `e2e/sidebar-display-mode.spec.ts`, `e2e/global-scope-navigation.spec.ts`, `e2e/desktop-appearance.spec.ts` | Production Web/actual Electron scope, focus and persistence regressions. A new avatar-menu journey should cover account/no-workspace and desktop appearance access without claiming packaged Main coverage from renderer-only tests. |

## Related specs

- `.trellis/spec/desktop/frontend/account-navigation.md`: authenticated account independence, no synthetic workspace context, modal-host boundary.
- `.trellis/spec/core/frontend/global-scope-navigation.md`: authoritative directory, preview-only workspace, compact focus transfer, server/user-owned preferences.
- `.trellis/spec/views/frontend/settings-recovery.md`: honest awaited saves, retained errors/drafts and accessible control semantics.
- `.trellis/spec/desktop/frontend/appearance.md`: native persistence authority and shared theme adapter.
- Root `CLAUDE.md`: shared views routing boundaries, no duplicated business components, shared UI semantic tokens.

## External references

None required: existing project components and native appearance adapter provide the necessary APIs. No new dependency is proposed.

## Caveats / Not Found

- No account-safe personal-settings route/host or NavigationAdapter.openPersonalSettings operation exists today. The proposed Sheet is a new composition of existing content, not a discovered existing endpoint.
- No runtime tests were executed by this research pass. Line anchors are inspected source evidence.
- Selecting visual option C establishes the first-level menu, but does not itself establish whether profile/preferences open a Sheet or navigate away. The parent will explicitly include the shared Sheet approach in the final planning summary for approval; no additional preliminary question is necessary if the summary makes that behavior clear.
- Dismissal while profile changes are unsaved is a concrete UX contract to specify, not something existing cleanup makes safe automatically.
- Preserve existing locale reload behavior and native device-wide appearance persistence; do not claim they become account-synced or refresh-free through this change.
