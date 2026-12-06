# Legacy Help E2E contract alignment

## Changes
The standalone sidebar Help button was removed by the current application contract. Existing `openAccountMenu` now accepts optional keyboard/timeout options and returns its real avatar trigger. New `openHelpMenu` in the same helper opens the existing account Help and feedback submenu, identifying it through Feedback, which exists in both account and workspace scope. No new abstraction layer or product code was added.

Updated changelog Web/native, global-scope Feedback, keyboard Desktop settings, retained-language and Desktop appearance callers. Keyboard coverage opens the account trigger with ArrowDown and the Help submenu with ArrowRight, then retains the original Docs/Changelog/Feedback/version focus sequence and selected Updates route. The closed-state assertion now targets the persistent avatar trigger because the submenu trigger is unmounted after navigation. Appearance dismisses both nested menus before navigating settings.

Both changelog capture paths create `.omx/state/desktop-changelog` before writing screenshots, including failures. All remaining literal standalone Help button lookups across E2E are the intentional avatar-menu absence assertion.

## Frozen seed and live-feed setup
The checked-in embedded changelog remains exactly two attributed entries: Unreleased (内网协作、团队模板与中文体验) and upstream v0.4.37 (任务列表更快，长时间执行更稳定). The current reader assertions are therefore still correct for the declared seed fixture; they were retained. This is not a claim that the fork lacks published releases.

For the parent-owned legacy API, create an absolute path under the CLEAN checkout `.omx/state/desktop-changelog/live/`, copy `server/internal/changelog/content/changelog.json` there, and bind BOTH server `CHANGELOG_FILE` and test `CHANGELOG_E2E_FEED` to that exact file before API startup. Set matching `CHANGELOG_E2E_API_URL` and `CHANGELOG_ELECTRON_RENDERER_URL`. Run the seed-reader case before the live publication case. The latter creates its own Git history, atomically installs generated published feeds, proves unchanged server PID/start and browser timeOrigin, exercises stale/error recovery, then restores original bytes. Do not initialize this fixture with the cumulative v0.9.0 release feed because that is a different content contract. Real release-feed bytes remain a separate package gate.

## Verification
- Focused TypeScript check of all seven modified files passed.
- Scoped ESLint with actual root/Views/Desktop dependency scopes and Playwright empty fixture-parameter allowance passed. The first unadapted lint invocation reported only the three existing `async ({}, info)` fixture parameters; its log is retained, no source suppression added.
- Scoped `git diff --check` passed.
- Confirmed the immutable embedded-seed entry identities/titles/statuses against source.
- No browser, database, build or publication was run in this lane. Full Web/native pointer/keyboard Help journeys remain parent-owned runtime acceptance.

## Modified files
- e2e/fixtures/sidebar-navigation.ts
- e2e/changelog.spec.ts
- e2e/changelog-desktop.spec.ts
- e2e/global-scope-navigation.spec.ts
- e2e/desktop-settings.spec.ts
- e2e/retained-languages-desktop.spec.ts
- e2e/desktop-appearance.spec.ts
