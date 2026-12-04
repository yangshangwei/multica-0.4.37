# Implementation plan

- [x] User selected the rendered timeline design and authorized task creation and execution.
- [x] Read existing activity, date grouping, i18n and protected history contracts; capture dirty-file baselines.
- [x] Record baseline regression results before edits: 4 files / 85 tests passed.
- [x] Implement loaded selection/date grouping with canonical pure tests, then update shared activity presentation and bilingual labels.
- [x] Extend component regression coverage for meaningful behavior; retain existing link/history recovery tests.
- [x] Run focused collaboration regressions, locale parity, lint and Views typecheck. Independent review: 6 suites / 111 tests passed; no unresolved code findings.
- [x] Inspect actual compiled activity in shared Dialog fixture: Chromium light/paper/dark/390px long content and real Electron dark/narrow compositor. All geometry/interactions passed; synthetic transport scope, not full production app.
- [x] Update the activity presentation spec and record verification evidence. Task-owned code committed as `b4cf6cc74`; archive/session record follows.

## Planned commands
`pnpm --filter @multica/views exec vitest run collaboration/activity.test.tsx collaboration/information-history.test.tsx collaboration/detail-auxiliary.test.tsx locales/parity.test.ts`
`pnpm --filter @multica/views typecheck`
`pnpm --filter @multica/views exec eslint <changed TS/TSX files>`
Focused Playwright harness command will be recorded after existing environment discovery. Do not use the human-owned mismatched main-preview environment.

## Change boundary
Expected product files: `packages/views/collaboration/activity.tsx`, focused `activity-*.ts(x)` helper/row files if needed, associated tests, and only `activity` additions in `packages/views/locales/{en,zh-Hans}/collaboration.json`. Keep existing unrelated edits intact. Independent reviewer owns only task-scoped fixes and must not widen scope.

## Narrow integration adjustment
The existing `account-workbench-page.test.tsx` checked the former verbose visible timestamp. Update only that assertion to the approved compact display plus exact dateTime/full accessible timestamp contract; the independent review agent owns this adjustment. No workbench product behavior changes.
