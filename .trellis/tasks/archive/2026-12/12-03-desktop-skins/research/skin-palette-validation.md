# Desktop palette implementation evidence

## Files
- `packages/ui/styles/desktop-skins.css`: ten opt-in palettes, semantic aliases, status/chart colors, Paper title font, Grove active sidebar, Glass chrome and accessibility fallback.
- `packages/ui/package.json`: export the new stylesheet, no dependencies.
- `apps/desktop/src/renderer/src/globals.css`: desktop-only import; shared root tokens remain untouched.
- `apps/desktop/src/renderer/src/components/desktop-layout.tsx`: two material hooks only; no geometry changes.
- `apps/desktop/src/renderer/src/desktop-skins.test.ts`: palette contrast and platform import regression matrix.

## Reference differences
- Paper light accent darkens from #98553c to #96523a to clear 4.5:1 on its warmer shell.
- Glass light shell uses #f4f6fbb8 instead of #f4f6fb65: 72% rather than 40% opacity preserves small-text contrast against the strongest blue/pink tint.
- Semantic warning/error/success/info retain their meanings; dark destructive foreground is brightened to #ffd1d4 so the existing 30% destructive-hover fill passes text contrast in Grove/Nord/Glass.
- Status colors are semantic and independent of skin accents. Fixed source-status colors from business data are not remapped.
- Glass is application-contained material, not native desktop vibrancy; only titlebar/sidebar blur, content/menus/dialogs remain opaque. Reduced transparency and unsupported blur retain opaque shell colors.

## Verification
`pnpm --filter @multica/desktop exec vitest run src/renderer/src/desktop-skins.test.ts src/renderer/src/components/desktop-layout.test.tsx src/renderer/src/components/tab-bar.test.tsx`: 3 files, 44 tests passed.

`pnpm --filter @multica/desktop exec eslint src/renderer/src/desktop-skins.test.ts src/renderer/src/components/desktop-layout.tsx`: passed.

Contrast matrix computes WCAG luminance from actual stylesheet values: all ten combinations body/muted/brand/status >=4.5:1 on shell/canvas/panel/hover/selection, boundaries and focus >=3:1, filled brand normal/hover/active and destructive button hover >=4.5:1. Glass readable over its strongest blue/pink/base composites. This is token-level evidence; real rendered captures remain the main session acceptance responsibility.

Desktop web typecheck attempted during parallel implementation; found only in-progress App.tsx unknown type and shared preferences-tab.tsx void/boolean mismatch, reported to parent for integration fix.
