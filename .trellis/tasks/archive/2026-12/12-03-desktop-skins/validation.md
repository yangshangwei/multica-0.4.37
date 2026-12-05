# Validation — desktop skins

## Passed
- Desktop Vitest: 109 files / 1,355 tests.
- Whole repository TypeScript: 9 successful tasks (3 cached).
- Shared preferences + locale parity: 85 tests; Web existing contrast + compiled brand cascade: 43 tests.
- Final focused palette/provider/settings tests: 22 tests after syntax fixes.
- Desktop production Electron-Vite build; desktop/UI/scoped views ESLint (zero errors). Existing unrelated warnings: tab-content.tsx (1), stepper.tsx (3).
- Mechanical visual detector: no findings; git diff whitespace check clean.
- Real Electron E2E on macOS, built production renderer/preload and production appearance controller/store, local password-auth backend with isolated test account/workspace and temporary userData: PASS (10.7s).

Native acceptance covers all ten list palettes, existing/fresh detail window and reverse sync, appearance radios/arrow keys, light selector dismissing cleanly, command palette theme command, system light/dark events, reload first requestAnimationFrame with Nord/dark/rgb(38,54,74), persisted file, full process restart and native background matching. Reduced-transparency emulation verifies Glass blur removed. Settings 900/1380 CSS px overflow, Chinese long detail and code, menus, real create dialog captured. Test workspace/account/profile are deleted after each completed run.

## Evidence
`artifacts/qa/desktop-skins/review/index.html` is the local screenshot gallery; adjacent PNG files cover presets and product surfaces. Logs live in artifacts/qa/desktop-skins. The canonical regression is e2e/desktop-appearance.spec.ts. Run with a local password-auth environment via scripts/dev-env.sh exec and NEXT_PUBLIC_API_URL, after pnpm -C apps/desktop exec electron-vite build.

## Limits / differences
Native services unrelated to appearance (daemon/updater) are fixture-isolated; no real Agent invocation or paid model run. Actual task detail/code is verified; live Agent transcript streaming and populated usage chart series were not executed (statistics empty state captured, chart tokens adapted). System events were simulated through Electron nativeTheme and transparency via Chromium media emulation, without changing macOS settings. The first renderer frame on reload and matching native cold-start background were checked; no high-speed cold OS compositor recording, installed-package signing or Windows/Linux hardware checks. Existing narrow titlebar geometry can overlap while its sidebar collapses; skins do not change this layout.

Glass is internally tinted material, not OS wallpaper vibrancy, and falls back to opaque chrome. Light opacity increased to 72%; Paper accent darkened; code syntax foregrounds adjusted for contrast. Web does not load skin CSS and its default tokens were not modified. No dependencies were added.
