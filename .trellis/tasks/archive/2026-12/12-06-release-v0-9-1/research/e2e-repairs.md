# E2E test-contract repairs

## Boundary and rationale

This lane changes test code only. Two Agent component assertions expected an obsolete one-argument API call; they now verify both workspace scoping and an AbortSignal. The avatar journey requires password authentication and now declares the same mode opt-in as surrounding password suites, retaining all four cases and strict prerequisites. Latest commit 1aa38db removed the standalone workspace Help entry; the journey now asserts its absence and tests Docs/Changelog/Feedback through the avatar submenu.

The conversion fixture previously bound writes to a literal historical database and Server-switch actors to port 18381. The new admission helper requires explicit matching task and URL database identities, dedicated dispatch/personal-work name prefixes, password opt-in, loopback PostgreSQL and no connection override query. It checks the actual connected database before actor creation or writes, closing the connection on mismatch. Server-switch tests require a distinct explicit second loopback API; aliases of the same port are refused. No existing deployment is inferred or adopted.

Conversion journeys now use the actual custom Priority Select, disclose dates and verify edited values persist when collapsed, and disclose historical comments/files before viewing them. The first Web/native conversion journey checks the real dialog's wide two-column and narrow stacked geometry, viewport bounds and fixed footer reachability while scrolling. Preparation must leave final dispatch disabled until explicit consent; actual commit/replay/identity/iteration/delivery assertions remain intact. These browser assertions have been added but await parent-owned production runtime execution.

## Files

- `packages/views/agents/components/agent-category-input.test.tsx`
- `packages/views/agents/create/template-create-agent-page.test.tsx`
- `e2e/avatar-menu-c.spec.ts`
- `e2e/collaboration-conversion.spec.ts`
- `e2e/fixtures/collaboration-conversion.ts`
- `e2e/fixtures/collaboration-conversion-allocation.ts` (new)
- `e2e/fixtures/collaboration-conversion-allocation.node-test.mjs` (new)

## Fresh checks

- Initial two Views suites: **2 failed / 26 passed**, reproduced exact obsolete call shapes. Log `e2e-repairs-initial-vitest.log`.
- Repaired two Views suites plus final conversion-form suite: **48 passed / 0 failed**, log `e2e-repairs-final-vitest.log`.
- Allocation/side-effect ordering/Server origin tests: **35 passed / 0 failed / 0 skipped**, log `e2e-repairs-allocation-tests.log`.
- Views `tsc --noEmit`: passed, log `e2e-repairs-typecheck.log`.
- Focused ESLint for modified Views tests: passed, log `e2e-repairs-lint.log`.
- E2E fixture/spec typecheck: passed using `e2e-repairs-tsconfig.json`, log `e2e-repairs-e2e-typecheck-final.log`. The initial wrapper inherited declaration generation from Web and reported existing TS4058 unexported TestWorkspace declaration errors in six fixtures; the final no-emit E2E config disables declaration/declarationMap. No product type contract was changed.
- Playwright discovery: **13 tests** (four avatar, nine conversion), log `e2e-repairs-inventory.log`. Discovery is not browser execution.
- `git diff --check` on modified files: passed.

## Runtime handoff

Parent owns build/service/actual E2E execution. For conversion set `E2E_PASSWORD_AUTH=1`, `DISPATCH_E2E_DATABASE` and `TASK_DATABASE_NAME` to the same dedicated `multica_dispatch_*` or `multica_personal_work_*` name, with `DATABASE_URL` naming exactly that database on loopback and no query/fragment. Keep matching owned API/Web/renderer/source/preload fields. Actual `SELECT current_database()` must agree before fixtures mutate anything.

The native converted-history/lost-commit test additionally requires `DISPATCH_E2E_OTHER_API_URL` pointing to a second independently owned password API with the current schema, CORS allowing the native renderer and its own database/storage. The same retained desktop profile is moved to that API and back to prove pending-request isolation. Neither the primary API nor an old hardcoded listener is an acceptable substitute.

Run all four avatar cases in the actual password lane. A legacy-lane skip is expected and must not be called passed. The conversion suite still exercises true backend prepare/commit/read and native Electron; only explicitly documented lost-response transport injection is controlled. Packaged Windows/real-model acceptance remains separate.
