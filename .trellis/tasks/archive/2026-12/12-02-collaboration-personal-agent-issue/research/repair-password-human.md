# Password human collaboration and recovery acceptance

## Scope

Own the 20 password-human, 22 PAY241 recovery, 4 retained four-role, 4 personal-work and 6 inbox-snooze original skipped cases. These require actual password APIs, controlled owned data and matching production Web / actual Electron. All assertions remain business assertions; no retry increments, skipped protections, or timeout extensions.

Parent prepared API 19364, Web 14364, renderer 15364, database `multica_personal_work_repair_20261202_password`. Ownership is recorded in private `repair/password-runtime/processes.json`. This lane alone owns the password API during runs; other lanes use separate databases/ports. Private `repair/password-human/run.py` checks the exact recorded API command/listener before stop, starts a fresh process per bounded batch to isolate the legitimate registration limiter, validates health/auth/listener identity, refreshes provenance, and retains a JSON report + runtime/summary per attempt. No default/shared developer processes are stopped.

## Baseline and first correction

Parent's first password-human Web attempt had 2 passes / 6 failures; five failures were setup registration 429 from reusing one limiter across too many test-created accounts. Its next S2 directed attempt reached information return but sought old `Return information`; current product text and actual failed DOM both expose `Submit information`. Updated exact helper label; existing request identity, observations, selected status, original request and receipt assertions remain.

Further execution evidence will be added as each bounded complete suite runs. Original failures remain in private repair logs.

## Progress ledger

Private `password-human/*-summary.json` captures each actual attempt; `*-runtime.json` binds the exact API PID/binary digest/database/client origins. Repository `password-human-run-ledger.json` collects every test identity, original pass/fail status and report. Current confirmed complete Web files: business scenarios 3/3; handoff/leave/reopen/history 5/5; offline/notification/creation-file selection 3/3; PAY creation/history 2/2; information recovery 1/1 with all A/B/C/E/F/G subcases; core recovery 3/3; extras 3/3; ordinary UI/subscription 2/2; four-role 3/3. Platform counterparts remain pending until native execution.

Information-recovery initially failed its required-field guard because it searched a removed generic `Confirm` button. Current controls are `Send information request` and `Submit information`; adjusted only these labels and retained all disabled controls, fields, exact-request recovery and historical ACL assertions. Corrected Web run passed all six subcases.

Native progression: human drawer/handoff/offline/notifications/history batch 5/5 passed; full retained attachments/selection/source batch 4/5 passed, with source-surface initially missing explicit CLI binding. After binding the current built CLI, source Web half passed and native status drag exposed an actual geometry/target discrepancy (expected In progress; dialog selected Backlog). Parent delegated that exact remaining case to the collaboration-failures lane; no assertion was weakened. PAY native creation/history 2/2, information 1/1 (all six internal cases), core recovery 3/3 passed. Each platform's original top remains individually mapped.

## Handoff at user-requested chat move (2026-12-03)

No new batches or edits will start after the main session instruction. Last bounded run `snooze-web` finished: **4 passed / 1 failed / 0 skipped**, 45.5 seconds. No browser test remains running in this lane. Current 56-case ledger: {"passed": 46, "not_run_this_session": 9, "failed": 1} (source-surface geometry-only rerun passed once; separate reviewer must determine whether timing masked its original drag defect before final closure).

Remaining original IDs:

- `S007` not_run_this_session — `e2e/collaboration-four-role-desktop.spec.ts` — four retained role accounts deliver in Electron, download evidence, restart and isolate account switches
- `S020` not_run_this_session — `e2e/collaboration-recovery-extras.spec.ts` — Desktop recovery extras preserve human mentions and original notification events
- `S021` not_run_this_session — `e2e/collaboration-recovery-extras.spec.ts` — Desktop recovery extras preserve three original multipart intents through GET, matching retry and changed reselection
- `S022` not_run_this_session — `e2e/collaboration-recovery-extras.spec.ts` — Desktop recovery extras preserve offline and delayed protected reads across participant and source membership loss
- `S024` not_run_this_session — `e2e/collaboration-recovery-ordinary-ui.spec.ts` — Desktop ordinary child priority and assignee UI retain observed numeric revisions with a separate versionlessAPI control
- `S026` not_run_this_session — `e2e/collaboration-recovery-subscriptions.spec.ts` — Desktop ordinary subscription preserves exact comment delivery through reconnect, reload and unsubscribe
- `S117` failed — `e2e/inbox-snooze.spec.ts` — Inbox snooze on owned production clients › Web ordinary and group mentions stay snoozed; personal mentions and assignment wake across devices while another workspace is active
- `S120` not_run_this_session — `e2e/inbox-snooze.spec.ts` — Inbox snooze on owned production clients › Native Electron uses the shared snooze journey and keeps main, Snoozed and Archived tabs independent
- `S122` not_run_this_session — `e2e/collaboration-personal-work-compat.spec.ts` — Electron: same-space backlog, self completion, compatibility and final handler acceptance
- `S124` not_run_this_session — `e2e/collaboration-personal-work.spec.ts` — Electron: personal Agent creation recovery, reviewed delivery, returned draft and chained handlers

S117 failed before business wakeup assertions: `inbox-snooze.spec.ts:45` searches a button whose accessible name is the workspace name; current navigation exposes the workspace switch button under `Switch workspace`. Verify actual failed DOM and current sidebar contract, change only the stale identity assertion while preserving selected-workspace proof, then rerun the directed case and complete six-case suite. No fix made after stop instruction.

Live password runtime: API port19364, process90290 (`repair/api-r2`); Web port14364 launcher17358; renderer port15364 process17359. Exact ownership at `/Users/artisan/.multica/personal-work-20261202/repair/password-runtime/processes.json`; private environment `repair/password.json`; database `multica_personal_work_repair_20261202_password`. These services remain running for parent handoff. Never call `drive.py start-api password` (it points at the legacy runtime record). Use `password-human/run.py` which verifies the dedicated password record before bounded restart, or `PASSWORD_HUMAN_KEEP_API=1` only after verifying same environment/limiter budget. Refresh provenance after any API/build changes.

Next runnable batches, after coordinating native/API slot and verifying retained artifacts:

```text
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py recovery-extras-native e2e/collaboration-recovery-extras.spec.ts --grep "Desktop recovery extras"
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py ordinary-native e2e/collaboration-recovery-ordinary-ui.spec.ts e2e/collaboration-recovery-subscriptions.spec.ts --grep "Desktop ordinary"
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py four-role-native e2e/collaboration-four-role-desktop.spec.ts
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py personal-native e2e/collaboration-personal-work.spec.ts e2e/collaboration-personal-work-compat.spec.ts --grep "Electron:"
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py snooze-full-after-fix e2e/inbox-snooze.spec.ts
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/ledger.py
```

Four-role native must reuse the retained accounts prepared by passing four-role Web3; current `FOUR_ROLE_CONTEXT_DIR` points at `repair/password-runtime/four-role`. Snooze allocation/config files already prepared under password-human and bind actual DB/client ports plus verified browser cache. Per-batch output paths must be new to retain failures. Original 30 registrations/5min limiter remains unchanged; split batches before reaching budget. No real providers needed.
