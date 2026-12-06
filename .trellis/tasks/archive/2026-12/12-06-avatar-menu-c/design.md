# Option C avatar menu implementation design

Status: final plan approved by the user on 2026-12-06; implementation active.

## 1. Boundaries

The selected surface is the shared bottom-left avatar menu in `AppSidebar`. Keep sidebar geometry, workspace settings, route/tab semantics and business content intact. Option C is captured at `design/option-c.jpg`. Its illustrative background and avatar are not implementation requirements.

Use existing Base UI menu and Sheet primitives, semantic design tokens, theme adapter, sidebar preference hook, settings components and help actions. No dependencies, server endpoints, database migrations or account-route grammar changes.

Shared UI and behavior belong in `packages/views/`; generic width composition remains in `packages/ui/`. Desktop injects appearance content through a typed prop/slot from its renderer; shared code must not reference Electron or platform routers. No new durable store is required.

## 2. Root menu and destinations

| Entry | Presentation | Action |
| --- | --- | --- |
| Identity | Existing avatar/name/email with one chevron and an accessible edit-profile name | Close menu and open personal settings at Profile |
| Theme | Label plus Light / Dark / System as horizontal menu radio items | Apply through shared useTheme; keep menu open |
| Sidebar settings | Current simple/full value + submenu affordance | Open mode/favorites/width submenu |
| Preferences | Secondary hint Language · Appearance | Open personal settings at Preferences |
| Keyboard shortcuts | One action row | Open personal settings at Shortcuts |
| Help and feedback | Submenu affordance | Open common help contents |
| Logout | Quiet destructive text after separated main actions | Existing useLogout flow |

Avoid duplicating profile as another row. Do not invent keyboard chords. Use the existing product translations for Light, Dark, System, Simple and Full. English and zh-Hans copy ship together.

Target menu width: 320 CSS px, constrained by available viewport width with 16px gutters. Fine pointer rows approximately 36–40px; coarse-pointer and compact targets at least 44px. Header is taller to fit identity. Use max-height/overflow and Base UI collision handling, not a fixed image-sized surface. Ellipsize long identity strings with accessible full text. Selected theme must remain visible while hovered.

## 3. Theme state

`useTheme()` already bridges Web next-themes and Desktop's native appearance authority. Render selection from `theme`, never `resolvedTheme`: System must remain selected when OS darkness changes.

Handle `void | Promise<boolean>` correctly: await `setTheme(value)`; false is failed native persistence and must not produce success feedback. Keep native failure reporting with the provider, and avoid double errors. Guard overlapping menu activations while a save is pending; do not duplicate durable selection in local state. Preserve active keyboard focus during asynchronous state changes. Web retains its current persistence semantics.

Test a deferred setter, a false result, successful void, actual committed provider update and System selection. Real desktop acceptance verifies selection persists after restart and a theme-changing menu leaves no visible orphan portal.

## 4. Sidebar submenu

Reuse `useSidebarNavigationPreferences` and its `ready` guard. Mode selection keeps the menu open, changes no route/width and does not remount business pages. Display one concise localized explanation of the current mode.

Offer the existing favorites editor in both modes; in Full explain that these choices affect Simple, and never silently change mode. Existing Preferences already permits editing independently of mode. The editor remains the current Sheet, not a new implementation.

Width presets use current Sidebar resize context and bounds. Extract a small `SidebarWidthOptions` composition in the UI module if necessary, and let the existing width submenu delegate to it. Render those options directly in Sidebar settings to avoid a third menu level. Hide width controls in compact Sheets, as today. Width selection retains the existing expand-on-commit behavior, including focus handoff when the collapsed avatar trigger is replaced.

Existing width persistence, favorite ordering, hidden module eligibility and Server/viewer ownership do not change. No capability requests are started from an account preview.

## 5. Personal settings panel

Existing SettingsPage URLs are workspace-scoped. Reusing that whole page or navigating to an arbitrary remembered workspace makes a personal action depend on unrelated access. Instead, introduce one transient shared personal-settings Sheet with Profile, Preferences and Shortcuts sections, opening the requested section directly. It is an overlay over the current page, not a new route/tab. Closing returns to the initiating context.

Render the panel outside the responsive Sidebar subtree, analogous to NavigationSurfaces. Its local state is a nullable section discriminant; it is not persisted. Mount content on demand. Use a named accessible section selector, responsive full-width panel on narrow windows, a scrollable content region and visible close control. Reuse existing SettingsTab/Row/Card styles rather than restyling forms.

- Profile: reuse AccountTab, retaining avatar upload and awaited save/error behavior.
- Preferences: extract the account-safe General controls from PreferencesTab into one shared component. Keep theme, language, timezone and sticky-comment preference behavior; remove no existing settings controls. Existing full PreferencesTab composes the extracted content together with its existing workspace sections. Do not mount workspace-scoped issue creation preferences or floating-chat controls in this personal panel.
- Desktop appearance: inject the existing AppearanceSettingsTab as a separately labelled Appearance section reachable within the same personal panel. It remains desktop-only. Existing workspace settings keeps its appearance tab.
- Shortcuts: reuse KeyboardShortcutsTab, including search, conflict validation and reset confirmation. Escape during recording must cancel recording before dismissing the whole panel.

The panel requires the normal authenticated shell providers, not a WorkspaceSlugProvider or fake workspace API header. It closes when the full route changes or Server/viewer identity changes. Logout/session teardown unmounts it. Use an owner-keyed host so an old user's form never appears for a new one. Preserve existing route-lifetime draft contracts; this task does not add a global navigation blocker or cross-route draft persistence.

### Pending edits and asynchronous ownership

`useAutoSave` cancels debounce on unmount; a Sheet close cannot rely on cleanup to save the last keystroke. Add a narrow optional leave-guard registration to the reused AccountTab so the new host can await `autoSave.saveNow(latestDraft)` before user-initiated close or section change. Existing full-page callers need not use it. Return true immediately only when the draft is unchanged AND there is no debounce, queued write or in-flight write. Comparing draft with current auth state alone is unsafe: A → pending B → revert A still needs a serialized write of A. Use existing validation rules, reject double-dismiss attempts synchronously while settling, and keep focus/status understandable. Lock editing during an explicit close-save transaction or recheck the draft revision after settlement; never close on an older saved revision or a superseded false result.

If validation fails or save fails, keep the editor and its draft. Offer correction/retry and an explicit discard-unsaved-changes decision. Discard abandons only pending local changes, does not claim to undo an already accepted write, and is unavailable while a write is settling. Add a bounded escape for a request that never settles: after 10 seconds of an explicit close-save transaction, show localized “Still saving” with Continue waiting and Close (save result unconfirmed). Choosing the latter cancels only unissued debounce/queue work and closes; it does not abort or roll back the server's accepted request, report success, or call the result “discarded.” Late results may publish only to their unchanged authenticated owner and must not reopen the panel. Reopening reconciles via the existing account profile read/refresh path before asserting saved state; do not add a new endpoint. Test this using a controlled unresolved promise and fake time. No global API timeout policy changes are needed. For avatar crop/upload, keep existing child-dialog confirmation/pending rules rather than bypassing them from the host. Shortcut reset/capture overlays keep their own Escape ownership.

Session replacement takes precedence over this guard: immediately close/unmount old personal content. Before starting a save (including a queued autosave), capture and verify API instance, `getSessionScope()` and authenticated user ID. Check the same owner before auth `setUser`, success/error messages, retries or delayed language reload. Reject stale operations without publishing into the new viewer; do not allow a queued old draft to write using the replacement session. Bound these protections to the reused profile/avatar, timezone and language callbacks. Reuse established session identity helpers when available; do not add a generic global save framework. Component tests must include same-user logout/login, not just different IDs.

A refresh after explicit close-with-unconfirmed-result does not prove the old write failed. Keep the pending operation token in the existing panel host's transient owner state until it settles; reopening must disclose it and avoid issuing an overlapping profile save. Late same-owner completion must not replace a newer unsaved form draft. Once the old operation settles, reconcile authoritative account state before submitting another profile revision. Do not persist request tokens or imply a backend cancellation guarantee.

This panel is the key additional UX detail proposed by planning. It supports the user-selected personal shortcuts without changing workspaces and must be included in the final implementation approval summary.

## 6. Help reuse and availability

Extract shared help content from HelpLauncher. Reuse it in the question-mark menu and avatar Help submenu. Keep local deployment docs, changelog, feedback and platform/server versions, including GroupLabel ancestry. Relocate width to Sidebar settings; help is for assistance and build information.

Use the actual route workspace to admit docs/changelog. On /account with no route workspace, continue omitting those two links; Feedback and factual version information remain available. Do not install the displayed sidebar workspace, make new requests to infer one, use a stale slug or fall back to public websites.

Pass the existing version slot through both surfaces. Only mount the active menu's interactive content as supported by the primitive, and avoid duplicate hidden focus stops. Desktop version opens its existing Updates destination when the current route workspace supports it; otherwise version remains noninteractive as today. Do not add a separate Check updates action.

Feedback handoff closes all outgoing menu/compact navigation focus traps before the existing FeedbackModalHost or ModalRegistry opens. Only one host should be active for the current scope.

## 7. Focus and lifecycle

| Transition | Expected ownership |
| --- | --- |
| Open avatar | Base UI focuses first reachable menu action |
| Theme change | Menu stays open; selection/focus remains intelligible |
| Open submenu | Base UI arrow/Enter semantics; Escape closes submenu first |
| Menu → personal settings/editor/feedback | Close outgoing menu and compact navigation, suppress their finalFocus, then focus new surface |
| Close secondary surface | Return to visible avatar; if unmounted, visible platform sidebar trigger |
| Close/switch personal section with profile edits | Await current valid save; on failure retain editor and allow explicit discard after settlement |
| Resize while open | Popup remains bounded; when trigger disappears, close or transfer using visible fallback, never focus hidden DOM |
| Route/identity change | Close transient surfaces and discard old local section state |
| Theme save fails | Keep previous committed state, error feedback, reachable retry |
| Width expands icon rail | Restore focus to the replacement visible avatar or platform toggle, not detached trigger |

Reuse existing visibleFocusTarget and popup visibility mechanisms. Avoid timeout-based focus repair. Verify after actual exit animation, including compact Sheets and 200% native zoom.

## 8. Files and integration

Expected shared files: app-sidebar.tsx; new bounded sidebar-account-menu.tsx if extraction makes ownership clearer; help-launcher.tsx plus a shared help-content module; personal-settings-panel.tsx; preferences-tab.tsx and extracted personal-preferences content; views locale JSON; focused component tests. A shared index export is only needed for actual consumers.

Generic UI change: optional reusable width option composition in sidebar.tsx and its primitive tests, without core imports.

Desktop wiring: desktop-layout.tsx injects AppearanceSettingsTab into AppSidebar/panel. Existing desktop-settings-route.tsx stays authoritative for full settings tabs. Web uses the shared implementation with no desktop slot; keep both workspace and account shells working.

E2E: update the existing sidebar-display-mode journeys for the new submenu, retain current data/draft/focus checks, add avatar personal-settings flow in Web and real Electron. Do not duplicate core normalization matrices through UI.

## 9. Risks and rollback

Main risks are menu-to-Sheet focus transfer, unintended workspace access from extracted settings, theme persistence acknowledgment and duplicate help/version content. Independent review checks these before completion.

The current global-scope-navigation specification explicitly places mode radios at the first level. Update only that deliberate contract and relevant tests when implementation lands. Do not modify the durable ownership rules.

Rollback is a source revert of this task's UI, tests and spec edits; no data/schema migration or preference-key change exists. Preserve unrelated workspace edits and coordinate with any ongoing sidebar work before implementation. Planning does not create/switch branches or start the task.
