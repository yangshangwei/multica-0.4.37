# Desktop appearance

Desktop owns a device-local preset (`graphite`, `paper`, `grove`, `nord`, `glass`)
and independent `light | dark | system` mode. Web keeps next-themes and its
existing CSS. Never import desktop-skins.css into Web or add skin browser
storage to core.

## Authority and lifetime

`shared/appearance.ts` defines bounded patches, snapshots and native opaque
canvas values. `main/appearance-preferences.ts` serializes patches against the
latest committed snapshot and uses atomic temporary-file rename in
`userData/appearance-preferences.json`; a failed save never publishes selection.
The initial migration imports valid old renderer `theme` only once. Invalid
saved data defaults to Graphite/system. Unrelated account/workspace changes do
not reset this device preference.

`main/appearance.ts` validates main-frame IPC against attached windows. Attach
main and dedicated windows before load; set native background before show.
System changes publish resolved snapshots without changing the saved mode.
Preload synchronous initialize/get give head bootstrap and reloads the latest
native snapshot. Renderer listens before its catch-up read; revisions reject
late replies. Do not introduce a second browser storage authority or mirror
effects that feed native updates back as user writes.

The generic optional ThemeProvider adapter keeps shared useTheme consumers
(settings, command palette, Sonner) on one path; absent adapter retains Web
behavior. Native setTheme resolves true after persistence and false after a
localized error. Shared save confirmations must await it. Skin updates suppress
color transitions until the new palette has been flushed.

## Presentation

`packages/ui/styles/tokens.css` remains the default semantic contract.
`desktop-skins.css` is imported only by desktop globals and maps the existing
roles under `html[data-desktop-skin]`. Previews explicitly opt in with
`data-skin-preview` and their own `.dark` class. Keep neutral, selected, brand,
input-boundary/fill and status roles separate. Status meaning stays stable;
chart hues derive from each skin. Native canvas literals must match CSS tests.

Paper applies serif only to existing headings. Grove keeps selected navigation
identifiable while hovered. Glass uses static in-app tint and blur only on
shell titlebar/sidebar, opaque content and overlays, with support/reduced
transparency fallbacks. It does not expose the desktop wallpaper. Reference
Paper accent was darkened slightly and light Glass opacity raised to 72% for
readability. Preserve actual product geometry and business content.

## Verification

Canonical tests: appearance-preferences.test.ts (disk/races/failures),
appearance.test.ts (IPC/window/native), desktop-appearance-provider.test.tsx
(event/reply/UI projection), desktop-skins.test.ts (all ten contrast pairs and
native canvas agreement), appearance-settings-tab.test.tsx (radio keyboard and
save state). Shared PreferencesTab covers durable confirmation. Native
`e2e/desktop-appearance.spec.ts` runs built renderer/preload and production
appearance controller with test-owned profile/backend account. Native fixtures
must register appearance channels before loading renderer; otherwise its head
bootstrap cannot complete. Fixture services isolate daemon/updater execution.
Keep backend, OS and first-paint verification limits explicit in task evidence.

Desktop Select popups restrict transitions to opacity/transform: changing palette
while a transition-all popup exits can interrupt Base UI animation completion
and leave closed content mounted visibly. Native acceptance must assert the
mode option is hidden after selection. Desktop lowlight uses semantic ink;
Shiki mixes its per-token ink toward black/white to retain readable contrast.
