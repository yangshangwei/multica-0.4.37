# R7 identity acceptance

## Implemented test

Added `e2e/sidebar-navigation-identity.spec.ts` only; no production implementation changes.

Both production Web and real Electron journeys provision synthetic actors A/B through TestApiClient, initially authenticate A, choose Simple, remove Projects and add MCP through the actual editor, then use the real account menu logout and actual sign-in form for B and A. They assert:

- Logout clears the actual session token while preserving the non-sensitive sidebar preference map.
- B starts Full and sees the recommended favorites after selecting Simple; A's custom menu is not inherited.
- B can choose Full without overwriting A.
- A's later login and document reload restore Simple and its exact custom favorites.
- The persisted owner map has distinct real user UUIDs; no preference-store writes or fake menu data establish these results.

Native adds configured-server identity: after real logout, close the harness, reopen the same actual Electron profile against the alternate loopback hostname for the same owned API and same user UUID. The shared renderer storage origin stays the same. This server owner gets defaults, stores its own choices, and switching back by configured cold launch restores the original custom menu. No new backend or API mock is introduced.

This proves server-address scoping across configured native launches; it does **not** exercise the packaged production Change server UI/IPC or assert that localhost and127.0.0.1 are independent backend deployments. Both are deliberately the same test backend so the user UUID cannot explain the isolation.

## Executed evidence

- First run: `/Users/artisan/.multica/simple-navigation-20261203/identity-r1.log`: 2 passed, 0 failed, 0 skipped, retries0 (13.6s).
- Final run after adding persistent JSON receipts: `/Users/artisan/.multica/simple-navigation-20261203/identity-final.log`: 2 passed, 0 failed, 0 skipped, retries0 (13.1s).
- Final artifacts: `/Users/artisan/.multica/simple-navigation-20261203/identity-final/`, containing `account-identity.json` for each platform and native `server-identity.json`. These contain synthetic IDs, owner keys and static preferences, never credentials.
- ESLint: `pnpm exec eslint --config packages/core/eslint.config.mjs e2e/sidebar-navigation-identity.spec.ts`: exit0. Root default ESLint has no config; the first unconfigured invocation failed before checking files and was corrected to the existing Core TypeScript rules.
- `git diff --check -- e2e/sidebar-navigation-identity.spec.ts`: exit0.

The fixture honors the existing per-email rate limit before asking for another code; it only reads owned actors' verification codes. No limit is disabled or authentication bypass substituted for relogin. The allocation is `check-20261203070155-20853`, owned API18616 / production Web13536 / built renderer5710. Authentication mode and platform are included in the JSON receipts.

## Limits

Installed application Main lifecycle, installer/update, distinct physical servers, mobile and cross-device sync remain outside this navigation acceptance. The original two feature journeys and existing navigation suites remain separate required evidence; these two tests only close the identity transition gap.
