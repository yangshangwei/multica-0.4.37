# Independent continuation review — 2026-12-03

## Scope and verdict

Reviewed the complete tracked repair diff against HEAD `2665904ba`, the task
requirements/design/implementation plan, and every `check.jsonl` specification.
This reviewer authored none of the implementation or fixture changes. No
actionable production-code defect was found in the inspected repair diff.
Acceptance remains open: **S040's original native wrong-target failure is not
root-cause closed**, and the parent still owns actual remaining-case execution
and the new complete `make check`. A passing diagnostic replay is not a repair
claim.

Only this review record was written. No application, fixture, configuration,
process, database or shared build artifact was changed by this review.

## Confirmed boundaries

- Reverse lookup requires a human principal and checks current target membership
  and issue existence inside its repeatable-read snapshot before returning an
  authorized empty result. The lookup remains actor-specific; a foreign mapping
  and no mapping both yield JSON null to an authorized target-only member.
  Existing own mappings still require current source handling authority and a
  readable target. Nonmembers/missing issues retain 404, and the handler keeps
  `Cache-Control: no-store`. No shared response/event gains private identifiers.
- Core accepts JSON null explicitly while malformed populated responses remain
  schema-rejected. The exported populated `PersonalWorkSource` type is
  nonnullable; the existing rendering guard narrows the query before mounting
  the populated component. Its transfer action rechecks the source query.
- CLI unknown backend entries are retained as raw JSON. Known OpenClaw fields
  are decoded by the ordinary typed decoder and removed case-insensitively from
  the retained map. Marshaling copies that map and applies the current known
  value; editing/clearing OpenClaw cannot resurrect stale input or mutate the
  saved unknown-map state. Preservation is intentionally limited to unknown
  backend entries, matching the original regression's stated contract.
- The webhook regression now injects the existing query fault, asserts it ran,
  observes the actual generic 500, then verifies 404 for the same missing token
  against the live test pool. The first failure occurs before body consumption.
  The controlled-artifact Agent name includes its newly created owner UUID,
  avoiding two fixtures colliding without changing runtime assertions.
- Collaboration mention/action/recipient selectors follow the current human
  contract. Recipient checks additionally pin the exact Account ID. Navigation,
  original request identities, permission refusals and no-execution assertions
  remain. Native relations use supported keyboard submenu opening and assert
  expansion; this proves keyboard behavior, not OS hover behavior.
- Detail captures split title/responsibility and workflow anchors without
  relaxing visibility requirements. Native refresh still fences the new
  renderer's successful GET, then reads through that renderer's authenticated
  API identity when CDP navigation response bodies may be retired.
- Inbox bulk actions retain exact counts and now require the archive undo
  token. Knowledge creation asserts the current human-delivery marker and
  explicit legacy exclusion; self-completion follows the one-note contract and
  checks persisted accepted delivery. Settings checks the current visible
  welcome action. No skips, retries, arbitrary timeouts or business assertions
  were removed or weakened in these repairs.

## Environment and S117 follow-up

The actual inherited-environment red result selected
`new|18572|13901|multica_checkout_901`, establishing that the new name was
selected while its port/database expectation was contaminated. The established
`local-env.sh` precedence gives inherited BACKEND_PORT/API_PORT/SERVER_PORT
priority over the fixture's PORT. Clearing those aliases inside the probe is
the correct fixture boundary; production alias behavior remains unchanged.
The new-name case explicitly injects conflicting aliases, and a private copy
without the isolation fails even outside the full-check environment.

Independently verified all source-configuration/log/source hashes in
`repair/environment-r2/summary.json`, inspected the exact replay script, and
checked the complete inherited and standalone green evidence. The earlier
production selector changes still enforce exact names, foreign-checkout
refusal and ambiguity refusal under the allocator lock before configuration
mutation. `init-worktree-env.sh` does not reacquire that lock. The generated
check copy synchronizes `TASK_DATABASE_NAME` with its allocated database while
preserving the source file.

S117 now locates `Switch workspace`, whose accessible description contains the
active workspace name in `AppSidebar`. It asserts both source and destination
descriptions and retains the destination inbox href/URL and subsequent
cross-device wakeup and permission assertions. This matches existing component
tests. The parent's actual directed result (`snooze-directed-r2-summary.json`)
is 1 passed and the complete suite (`snooze-full-r2-summary.json`) is 6 passed,
both with zero failures/skips. These reports were inspected independently;
source review and test collection are not counted as execution.

The added prevention notes in `e2e-run-environment.md` accurately describe these
two confirmed contracts without changing product behavior.

## S040 unresolved acceptance finding

The current fixture distinguishes status-column targets from sortable-card
targets, aims at visible empty column space, resamples after layout and asserts
the actual hit column. It preserves original card-target offsets for transfer
and reorder and every exact business assertion. The full corrected combined
Web/Electron/CLI case passed in `source-column-target-r2.json`.

However, `source-pointer-r2` and `source-pointer-original-timing-r2` both show
the older native pointer hitting an ordinary card **in the intended In
Progress column**, followed by the correct dialog. They do not reproduce the
historical Backlog result. `makeKanbanCollision` legitimately prefers a hit
card; `handleDragEnd` resolves it through `columnsRef.current`, and the
collaboration `handleDragOver` branch does not optimistically move the card.
Dropping onto a populated card is a valid user path, not proof of invalid input.

Consequently the empty-area correction removes ambiguity from a column-intent
fixture but cannot establish the cause of the original mismatch. Keep S040 as
an unresolved historical failure qualification even if the execution ledger's
latest actual status is passed. A discriminating reproduction requires the
failing pointerup/hit stack, DnD over identity and current column mapping.
No production DnD change is justified by the evidence presently available.
The owning report `repair-source-surface-r2.md` states this limit accurately.

A useful further experiment would record the same drag's complete handoff:
`over.id` and `columnsRef` at `handleDragEnd`, the generated
`SourceCollaborationAction.status`, and the mounted workflow's initial/chosen
status before and after status-options arrival. This separates wrong collision
selection from dialog initialization. Use an isolated instrumented artifact
after shared native runs finish; retain the original card-target path and one
controlled delayed-options case. Repeating the unchanged full journey until it
passes provides no missing evidence and is not recommended.

## Verification and remaining gates

- Independent `git diff --check`: passed after the final drag delta.
- Independent Bash syntax checks for both dev-env/check script pairs: passed.
- Independent gofmt check of every changed Go file: clean.
- Environment evidence hashes: all verified, including original source/private
  check configurations and the exact repaired fixture source.
- Lint/typecheck: no duplicate package runs during coordinated native testing.
  The parent explicitly owns these checks in the required new full gate. The
  prior final-r1 static 15/15 and TypeScript 14,462 passes remain historical
  evidence; this report does not relabel them as the new final run.
- Database tests, browsers and production builds: not rerun by this reviewer.
  Owning-lane results and the parent gate must retain their environment/log
  mappings and exact pass/fail/skip/not-executed counts.

The two native Windows-only cases remain platform-blocked until actually run
on Windows. The retired shared-execution case and absent public HTTP recipe
retain their explicit non-pass dispositions. Remaining applicable failures,
unexecuted cases, S040 uncertainty or external verification blockers preclude
an all-green claim or task archival.

## Follow-up audit during final-r2 (source frozen)

The parent started `make-check-final-r2.log` and requested read-only review of
the delayed-options regression plus browser reconciliation. No tests, builds or
source edits were made during this follow-up.

The added `workflow.test.tsx` case renders the real Workflow and Base UI Select
with `initialStatus=in_progress`. It holds the status-options response, asserts
the selected status stays visible while both picker and confirmation are
disabled, then supplies a catalog whose first/default status is Backlog.
It asserts the selection stays In Progress, confirms no PATCH occurred
automatically, and checks exactly one explicit PATCH with `status=in_progress`
and the returned catalog version. This is a useful asynchronous boundary test,
not an assertion that a native board drag occurred in jsdom. Source inspection
also confirms the bridge passes the status through and keys the mounted action
by that status; workflow initialization prefers the explicit value.

Inspected owning-lane logs: `source-status-options-r2.log` has 1 pass and 28
title-filtered cases; `source-workflow-full-r2.log` has 42 passes in 2 files with
zero failures/skips; the edited-test ESLint log records no error. These are
owning-lane execution evidence, not tests rerun by this reviewer. The experiment
excludes a delayed-options reset under those controlled component conditions.
It does not explain the original native Backlog result; remaining discriminating
evidence is the failing collision/column-map/action-status transition. S040's
unresolved acceptance finding above remains in force.

Independent browser audit verified:

- The baseline and resolution have exactly the same 133 unique original
  ID/file/title/status tuples: 9 original failures and 124 original skips.
- All 133 latest executed statuses are passed, and each resolves to exactly one
  actual retry-0 result with matching project/time in its referenced report.
  Fifty distinct reports supply those latest results. There are no missing
  originals, duplicate identities or ambiguous suffix-title matches.
- The raw baseline log still has SHA256
  `f2bef44cdf33ffdc75537462220027d97d475ae893a10b3bfa03876dd9f04c4f`.
- Original failed S040 `source-cli.json` and S117 `snooze-web.json` attempts
  remain present in their `all_evidence` arrays. Later passes did not erase them.

Thus the extra-environment execution inventory now reads **9/9 former failures
and 124/124 former skips with actual passes; zero missing original executions**.
Those counts are not a final full-gate verdict and do not close S040's causal
uncertainty. Preserve its explicit acceptance qualification beside execution
counts, and assess final-r2 only after the complete command finishes.
