# Independent check — triage quick confirmation

Date: 2026-12-06. Reviewer: native `trellis-check` subagent, separate from the implementation lanes.

## Result

**Source review approved after two concrete recovery fixes.** No unresolved product defects were found in the reviewed feature scope. This approval is conditional on the coordinator completing production Web/native Electron and final integrated verification; it does not certify tests that this reviewer did not run. Reviewed source digests are in `independent-check-source.json`.

## Findings resolved during review

1. **Conflict refresh could erase a newer uncertain intention.** In `triage-action-dialog.tsx`, the revision-conflict refetch originally did not participate in the shared synchronous lock. A user could start refresh, submit another acceptance, lose its response, then have the earlier refresh clear `intention.current`; original-request recovery would become a no-op. The integration owner now holds `inFlight` and visible submitting state around refresh and fences completion by session generation. It also requires a successful, non-placeholder, non-paused current result; a failed refresh with retained Query data does not update revision or clear the conflict. Regression evidence: `d5-refresh-race-red.log`, action-dialog tests for lock and stale retained data. Reviewer inspected the correction and ran the affected dialog suite.
2. **Persisted context-change failures lost their formal-task exit on remount.** `triage-history.tsx` initially recognized only the current retry mutation's 409, although the backend persists the same conflict in `execution_error`. Reopening the history therefore offered another retry without the required formal-task link. The integration owner now recognizes the bounded known conflict in both the persisted event and current 409. A remount regression confirms the task remains accepted and has a formal-task exit without another retry. Evidence: `d5-persisted-context-red.log` and execution-status tests.

The reviewer reported these issues to the coordinator/integrator instead of editing frozen product files concurrently. The final code was re-read after the fixes.

## Contracts examined

- R1/R2/R9: dedicated real PropertyPicker executor control, project-first groups, typed-ID deduplication, search/pinyin, disabled invalid rows, selectable offline/unbound rows, keyboard/Escape/focus and portal closure. No global AssigneePicker behavior change.
- R3/R4: one canonical identity pair and source reducer; explicit user choice/clear wins, initial AI stays, first configured default is prechecked independently, project transitions restore only derived defaults, and already-applied defaults do not change on reorder. Human reassignment and explicit restore/clear retain separate reviewer/project-lead semantics.
- R5/R6: full membership Query status and workspace identity checks, separate assignment/project validity from runtime/resources, hidden-runtime online path, leader-only squad eligibility, protected project queries and redacted revoked data. Existing endpoint scoped options preserve old callers while preventing ambient-header scope in this feature.
- R7: all scheduling fields retained under disclosure, real control focus on priority/date errors, iteration capability preserved, locked field controls and two-row audit note; planning dates are not execution scheduling.
- R8: synchronous shared acceptance lock, full immutable intent and request-ID replay, no opposite action during uncertainty, recognized accepted/pending/queued/failed receipts, no second acceptance after accepted refresh, session cleanup on task/workspace replacement, original-action execution retry and persistent context-change exit.
- AC18: new defaults apply only within the quick-confirm branch. Ordinary accept/batch/intake backend behavior remains unchanged. The Go change is test-only and adds first successful recovery followed by identity-preserving replay.

## Coverage improvements requested

The initial pure A→B→A matrix did not alone establish dialog-effect integration. The integration owner added `triage-quick-confirm-races.test.tsx`, retaining real Query observers, real ProjectPicker and ExecutorPicker. It verifies delayed default completion after manual selection/clear, actual A→B→A project interaction and manual preservation. The dialog suite also now verifies stale same-task/different-workspace callbacks.

## Verification performed by this reviewer

| Check | Result | Evidence |
| --- | --- | --- |
| `pnpm --filter @multica/core typecheck` | pass | `check-core-typecheck.log` |
| `pnpm --filter @multica/views typecheck` | pass | `check-views-typecheck.log` |
| `pnpm --filter @multica/core lint` | pass | `check-core-lint.log` |
| Changed views product eslint | pass, no findings | `check-views-lint.log` |
| Final action-dialog/history/race-test eslint | pass, no findings | `check-final-lint.log` |
| Three regression suites (dialog, execution status, Query/picker races) | 21 passed, one 5-second test timeout under concurrent load | `check-regressions.log` |
| Exact Query/picker race suite with `--maxWorkers=1` | 3/3 passed; test time 2.99 s | `check-races-serial.log` |

The timed-out A→B→A run reported no assertion failure and succeeded with bounded concurrency. Retain that first failure as evidence; the serial pass does not mean the initial run passed. No product change or test assertion weakening was made for it. The coordinator should keep the final broad run bounded.

## Remaining verification boundaries

- Browser layout at 320px, native Electron at 680px, both locales, real API dispatch counts and lost-response replay are coordinator-owned acceptance runs. New E2E test discovery/static checking are not substitutes for these runs.
- This reviewer did not run Go or the repository-wide test/lint/knip pipeline. Their actual outcomes and any unrelated baseline failures belong in the final task report.
- Existing agent/squad parser fallbacks may normalize malformed wire responses to empty lists. This task deliberately does not rewrite those global parsing contracts; current scoped derivation fails closed on known query/state/scope failures.
- Native tests use the real renderer/preload/router with a guarded fixture Main that forbids daemon startup. They are not installer/updater or production Main lifecycle certification.
- No product files were changed by the reviewer, and no real Agent CLI, model invocation, commit, deployment or publication was performed.
