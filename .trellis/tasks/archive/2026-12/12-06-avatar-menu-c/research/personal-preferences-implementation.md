# Personal preferences implementation

## Boundary and cleanup plan

- The existing General section is personal, but its containing PreferencesTab also mounts workspace navigation/creation/chat controls. Extract that General section into `PersonalPreferences` and compose it back into the full page; the personal panel uses the same content without workspace hooks or providers.
- Preserve current theme acknowledgment, locale persistence/reload, timezone serialization and global sticky-comment ownership. Reuse all existing translations and controls.
- Guard language/timezone callbacks and delayed reload using the shared personal-settings owner helper (API instance, session scope, user/status), including same-user relogin. Do not introduce an additional storage owner, route or API.
- Own `preferences-tab.tsx`, its tests, and `personal-preferences.tsx`/tests only. The panel implementer owns the shared settings-owner helper. Menu integration owns locale edits (none expected here).
- Existing tests characterize theme, locale, timezone, sticky behavior and retained full-page workspace sections. Add stale-session regressions before implementation; then move personal behavior tests to the extracted component's canonical suite and keep a full-page composition assertion.

## Verification

- Before implementation: `preferences-tab.test.tsx` had 19 existing passes and the three newly added stale-session regressions failed as intended (language response publication, scheduled reload after API replacement, timezone auth publication).
- After extraction and ownership guards: 27 tests pass across `personal-preferences.test.tsx` and `preferences-tab.test.tsx`; including the unchanged settings-page suite yields **3 files / 51 tests passed / 0 skipped**.
- Final focused command: `./node_modules/.bin/vitest run settings/components/preferences-tab.test.tsx settings/components/personal-preferences.test.tsx settings/components/settings-page.test.tsx --maxWorkers=1` from `packages/views`.
- Owned-file ESLint and `git diff --check` pass.
- Whole views `tsc --noEmit` was run during parallel integration. It reported only the not-yet-created personal panel import and two unused AppSidebar radio imports; this is **not a passing typecheck**. The integration owner must rerun after all lanes land.
- Initial pnpm launcher hit restricted registry/signature retrieval. Retrying the same command with the required escalation ran the tests. Later checks used the already installed package-local tools without changing dependency configuration.

## Delivered behavior

- `PersonalPreferences` renders exactly the existing General section (theme, language, timezone, sticky comment bar), without workspace reads or a QueryClient/workspace provider. The full PreferencesTab composes it alongside unchanged navigation, create-field and chat sections.
- Shared `personal-settings-owner.ts` is owned by the panel lane. Preferences use that owner to bind before-write and after-await checks, capture the actual ApiClient, reject same-user replacement sessions, and prevent stale reload timers from refreshing a new session.
- A current owner's scheduled language reload deliberately survives closing its personal surface, preserving the existing locale application behavior. Replaced owner/API timers do nothing.
- Local pending locks prevent duplicate theme/language/timezone acceptance. Native theme false remains failure; the prior committed choice and provider-owned error remain authoritative.
- Personal behavior tests moved to their canonical extracted suite; the full-page suite retains a composition check and workspace controls, avoiding duplicated behavior matrices.

## Remaining verification boundary

No production browser or native acceptance was run by this lane. Root owns integrated build, package checks, real Web/Electron evidence and review.
