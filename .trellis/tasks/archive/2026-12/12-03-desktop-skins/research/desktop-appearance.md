# Research: Desktop appearance persistence and window startup

- Query: Map preference persistence, main/detail windows, preload, existing theme controls; recommend a minimal desktop-only skin and color-mode implementation.
- Scope: internal (installed Electron and next-themes typings/source inspected)
- Date: 2026-12-03

## Findings

### Existing paths

| File | Responsibility |
|---|---|
| `packages/ui/components/common/theme-provider.tsx` | Thin next-themes Provider; exports useTheme unchanged; system default, class attribute, transition suppression. |
| `packages/views/settings/components/preferences-tab.tsx:48` | Shared light/dark/system control; calls useTheme().setTheme at line 121. |
| `packages/views/search/search-command.tsx:364` | Command palette also owns light/dark/system actions at lines 525/536/547. Must remain a working write path. |
| `packages/ui/components/ui/sonner.tsx:3` | Sole UI consumer importing useTheme directly from next-themes; forwards resolvedTheme to toast. A controlled adapter should align this import with the shared hook. |
| `apps/desktop/src/renderer/src/App.tsx:503` | One ThemeProvider wraps both normal and dedicated issue window content; suitable desktop provider insertion point. |
| `apps/desktop/src/renderer/src/main.tsx:41` | First React render after fonts/globals imports; early appearance setup belongs before this call. |
| `apps/desktop/src/renderer/index.html:2` | Initially html has only h-full, no skin or dark class; no startup style/script currently. |
| `apps/desktop/src/main/index.ts:341` | Main BrowserWindow creation; show:false; no backgroundColor; shows on ready-to-show at line 440. |
| `apps/desktop/src/main/index.ts:536` | Dedicated issue BrowserWindow creation; same omissions; shows at line 568. |
| `apps/desktop/src/main/index.ts:286` | Shared loadRenderer and security installation, common to main/detail windows. |
| `apps/desktop/src/main/renderer-web-preferences.ts:16` | Shared sandboxed preload options and optional additionalArguments; do not weaken security flags. |
| `apps/desktop/src/preload/index.ts:43` | Already uses synchronous cached main IPC for initial metadata/runtime configuration. Main must register channels before creating windows. |
| `apps/desktop/src/main/close-behavior.ts:43` | Established userData preference loader, fallback, atomic tmp+rename; serialized store at line 74 only updates committed cache after successful writes. |
| `apps/desktop/src/main/index.ts:1047` | Preference loading and IPC registered before first createWindow. |
| `apps/desktop/src/renderer/src/components/desktop-settings-route.tsx:19` | Desktop settings injection slot; an appearance tab can be added without exposing controls on Web. |
| `packages/views/settings/components/settings-page.tsx:56` | Generic extraDesktopTabs slot; no shared feature API change needed to add desktop appearance. |
| `apps/desktop/src/renderer/src/globals.css` | Desktop-only imports and typography. System CJK sans fallback; Source Serif 4 installed already. |

### Recommended implementation boundary

1. Native `shared/appearance.ts`: five skin IDs, light/dark/system mode, runtime guards/defaults, snapshot/result/channel contract and deterministic opaque window background lookup. Keep skins independent of color mode. No new dependencies.
2. Native `main/appearance.ts`: userData `appearance-preferences.json`; load before all windows; serialize partial patches against the latest committed state to prevent one window overwriting another field; atomic writes; publish only successful values. On failure retain prior committed preference. Main updates nativeTheme.themeSource, all live BrowserWindow background colors, and emits snapshot change. Guard IPC payload and sender main frame.
3. Preload exposes `window.appearanceAPI` with boot snapshot, current getter, partial setter and onChanged/unsubscribe. Synchronous boot read follows existing runtime-config precedent and avoids stale `additionalArguments` after renderer reload. Register IPC before window load.
4. Desktop `platform/desktop-appearance.tsx`: sole native snapshot projection, context `useDesktopAppearance(): { skin, setSkin }`, optionally saving/error for controls. Color mode writes MUST also cover command-palette and existing shared PreferencesTab.
5. Prefer a tiny generic optional controlled theme adapter on shared ThemeProvider/useTheme over an effect observer that mirrors next-themes back into native preferences. Adapter contains `{theme, resolvedTheme, systemTheme, setTheme}` and is absent on Web; Web still gets existing next-themes behavior. Desktop retains NextThemes Provider as class/color-scheme renderer using `forcedTheme=resolvedTheme` and exposes native mode through shared `useTheme`; switch sonner to shared hook. This prevents IPC echoes and stale effect writes. Any callback accepting React SetStateAction must resolve function updates against current mode.
6. Run synchronous DOM initialization from preload boot state before first React render; set `data-skin`, dark/light class, color-scheme and root/body background. Main BrowserWindow backgroundColor must use same palette before load. Existing show:false remains. Check renderer reload as well as cold launch; boot snapshot must be fresh.
7. Desktop appearance tab reuses SettingsTab/Select, previews and radio semantics; share existing mode selector semantics. Labels belong existing `desktop` locale namespace with parity coverage.

### Startup, races, and compatibility

- next-themes installed version is 0.4.6 (`packages/ui/package.json`); source in `packages/ui/node_modules/next-themes/dist/index.mjs` reads localStorage `theme` during state initialization and its injected script, listens to storage events, and writes mode on setTheme. `forcedTheme` controls DOM but does not replace its context `theme` or resolvedTheme. Therefore a generic controlled adapter must also override shared hook values and use shared hook for Sonner.
- If migrating mode authority to native preferences, preserve valid pre-existing desktop localStorage theme once when native appearance file is absent. Do not blindly let legacy localStorage overwrite an existing native preference on every boot.
- Existing independent windows share renderer file/origin and session; browser storage events alone do not update main native background before first paint, and do not provide explicit file-write failure handling.
- Main nativeTheme.themeSource should track saved light/dark/system. NativeTheme `updated` events can refresh all window backgrounds and resolved snapshots without rewriting saved mode. Use shouldUseDarkColors for resolved color; Electron installed typings document the nativeTheme contract at lines 9780–9872 and BrowserWindow background default white at line 3700.
- Changing only skin must not modify saved mode. Color mode commands must not modify skin. Concurrent updates must merge at serialized execution time.
- A default Graphite skin is a desktop-only behavior change allowed by the five preset scope; Web must have no data-skin root attribute and unchanged CSS base defaults.

### Visual shell anchors

- `desktop-layout.tsx:331` root uses bg-app-shell; line 345 SidebarProvider overrides wrapper fill with app-shell; content inset at line 203 already uses page-canvas, rounded-xl and surface-border. Preserve existing geometry.
- `desktop-layout.tsx:92` exposes data-slot=window-toolbar; `tab-bar.tsx:355` exposes data-tab-frame; active tab fills page-canvas. Add explicit desktop shell markers if Glass styling needs targeting, rather than global descendant hacks.
- `issue-window.tsx:94` exposes data-dedicated-issue-window and opaque page-canvas fill; its header must receive matching shell material if needed.
- AppSidebar already distinguishes selected foreground/weight under hover. Grove accent must preserve those semantics; setting every sidebar-accent to solid green also changes hover so use a selected-only rule where necessary.
- Glass can use CSS layered shell tint plus backdrop blur on title/sidebar only; keep content/menus/dialogs opaque. No native transparent BrowserWindow is required, avoiding cross-platform native transparency behavior. Explain that this is internal frosted material, not desktop wallpaper vibrancy.

## Verification entry points

- Canonical native store tests next to main/appearance: corrupt/missing JSON fallback, valid modes/skins, concurrent independent patches, failed write recovery, successful disk round-trip.
- Shared adapter hook/Provider wiring tests: default Web behavior unchanged; desktop commands and PreferencesTab write native setter; resolved toast mode matches.
- Desktop provider tests: incoming native event updates skin/mode without IPC echo, unsubscribes, system mode updates while fixed mode stays fixed; rejected writes retain selection/report error.
- `apps/desktop/src/main/renderer-web-preferences.test.ts` pins sandbox/context isolation/plugins and additional arguments if changed.
- `desktop-settings-route.test.tsx` pins complete injected tab lists for all OSes; update expected lists for appearance.
- `packages/views/locales/parity.test.ts` enforces locale parity.
- Existing `e2e/desktop-settings.spec.ts` launches real Electron preload/renderer via `e2e/fixtures/changelog-electron.cjs`, requires `CHANGELOG_ELECTRON_RENDERER_URL` and `CHANGELOG_E2E_API_URL`, and uses TestApiClient with isolated userData. This proves real UI but fixture main does NOT prove production preference persistence/window config; use a dedicated harness importing production appearance module or a safe production-main launch for those claims.
- Native tests need all 10 skin/mode combos, system-to-fixed transitions, open existing and fresh detail windows, persisted restart, first-paint/class/native background, menu/dialog/editor/chart surfaces and page errors. Preserve isolated profiles and disable daemon/real CLI effects.

## Related specs

- `.trellis/spec/desktop/frontend/close-behavior.md`: independent preference lifetimes, serialized durable commit.
- `.trellis/spec/desktop/frontend/renderer-file-access.md`: maintain shared loader and sandboxed preload boundaries.
- `.trellis/spec/desktop/frontend/account-navigation.md`: main/detail windows and identity ownership.
- `.trellis/spec/views/frontend/settings-recovery.md`: named controls, stable focus, localized status, native checks.
- `.trellis/spec/ui/frontend/input-styles.md`: input boundary and text contrast requirements.

## Caveats / Not Found

- No existing appearance preference API or nativeTheme synchronization found.
- No current native backgroundColor configured for main or detail windows, so white fallback remains before renderer paints.
- Existing desktop settings harness has fake native services; report its scope honestly if used.
- This research does not execute UI or performance checks and changes no product code.
- External network documentation was not needed: recommendations above use installed Electron types and next-themes source, plus repository patterns. Confirm any additional native API against installed types before implementing.
