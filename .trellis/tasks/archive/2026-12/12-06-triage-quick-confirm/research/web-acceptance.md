# Production Web acceptance — 2026-12-06

## Result

**22/22 tests passed in 51.2 seconds, zero skips and zero retries.** This run used the isolated feature worktree at `9392af1bef` plus the reviewed quick-confirm changes and its actual production Next build. The build process exited 0 before the coordinator started `next start` on port 13494. API port 18574 and the fixture database belong to the task allocation; no user Agent CLI or real model process was started.

## Executed checks

- `pnpm exec playwright test e2e/triage-quick-confirm.spec.ts e2e/triage.spec.ts e2e/triage-branches.spec.ts e2e/triage-layout.spec.ts --workers=1 --retries=0`: pass, 22 tests across 4 files.
- Focused TypeScript check of those four specs and transitive fixtures: pass, process exit 0. `web-acceptance-types.log` contains only the pre-existing pnpm configuration warning.
- `--list`: 22 tests discovered; retained as setup evidence only, not product validation.
- No product or test source changed in this acceptance lane; no additional lint run was necessary. The coordinator owns final repository lint/typecheck reporting.

## Real behavior verified

- English and Chinese quick confirmation at 1280px and 320px: real executor trigger, project default from original human candidate, visible reassignment, keyboard search/selection, Escape and trigger focus restoration.
- Opening/search/selecting did not produce triage/executor/project writes or queue rows. The existing pending item had no review event before confirmation.
- A valid offline agent was selected and accepted with its identity, future start/due dates and audit note preserved. Admission became accepted, action was plain `accept`/`not_requested`, and the actual execution count stayed zero.
- When the default runtime was made offline, the next item did not auto-select the second configured squad. Explicitly selecting that second squad enabled execution.
- Pending submit disabled both acceptance controls and the executor trigger. Repeated/cross clicks retained one command. The real queue held exactly one task addressed to the selected squad's leader; original action retry returned the same task ID and queue count remained one.
- A real execute request reached the API but its response was deliberately lost. Recovery submitted the identical frozen payload/request ID, retained exactly one review action and one queue row, and returned the accepted result.
- Ordinary accept, intake creation, CSV import, snooze/reject/reopen, responsibility, required-priority validation, version conflict/refetch, layout/focus and server admission fences continued to pass in existing suites.

## Evidence

- `isolated-web-build-final.json` / `.log`: successful production build receipt.
- `isolated-web-e2e.json` / `.log`: command, start/end time and exit 0, plus all 22 named results.
- `web-acceptance-source.json`: worktree HEAD, build ID and tested source digests.
- `playwright-web-isolated/`: screenshot captures and attached durable acceptance/replay receipts.
- Visual inspection performed on `quick-confirm-web-zh-Hans-320-default.png` and `quick-confirm-web-en-1280-default.png`: first-screen executor affordance is visible, long labels wrap, scheduling is collapsed, and fixed footer controls remain accessible. Browser assertions also checked page/dialog horizontal overflow and footer viewport placement.

## Limitations

This lane verifies production Web against a controlled queue-only runtime fixture. It does not prove execution by a real model or packaged Desktop Main/installer behavior. Original-action first successful enqueue after an actual start failure is covered by the separate Go regression, not synthesized in this Web run. Native Desktop evidence is separately recorded in `e2e-native-pass2.log`.
