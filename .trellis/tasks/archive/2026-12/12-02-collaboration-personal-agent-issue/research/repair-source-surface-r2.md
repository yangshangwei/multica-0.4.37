# S040 pointer diagnosis and bounded fixture correction

## Result and limit

The complete combined production Web / actual Electron source-surface journey
passed after a deterministic column-target correction: **1 passed, 0 failed,
0 skipped, 0 retries** in 28.3 seconds. This establishes the corrected fixture's
behavior, **not root-cause closure of the historical native Backlog mismatch**.
S040 retains that unresolved qualification. No production DnD code changed.

All private evidence below lives under
`/Users/artisan/.multica/personal-work-20261202/repair/password-human/`.
The original `source-cli` failure and `source-geometry` diagnostic pass remain
untouched.

## Bounded diagnostic experiments

1. `source-pointer-r2.{json,log}`: added document pointermove/pointerup recording
   of actual renderer coordinates, element hit stack, containing board column,
   card text and DnD live announcement. Kept the previous pre-drop geometry
   collector. Complete journey passed, 28.0 seconds.
2. `source-pointer-original-timing-r2.{json,log}`: removed the added pre-drop
   geometry round trips while retaining the original no-write/column checks.
   Pointer evidence was attached **after** release, testing the concrete concern
   that the earlier diagnostic attachment itself masked a race. Complete
   journey passed, 27.7 seconds. This was a changed timing experiment, not retry
   until pass; neither run reproduced the earlier failure.
3. `source-column-target-r2.{json,log}`: complete journey after the fixture
   correction, 28.3 seconds. No retry, timeout or assertion weakening.

Each run has its own `-runtime.json`, `-summary.json`, API log and output
directory. The runner verified the exact recorded owned API process/listener
before restarting, then authenticated health and password mode. Before reuse,
the inherited API90290, Web17358 and renderer17359 commands were verified
against `password-runtime/processes.json`; health reported HEAD2665904ba.
A direct `SELECT current_database()` confirmed
`multica_personal_work_repair_20261202_password`. Services remain available for
the parent's next batch; no unrelated process was stopped.

## Confirmed fixture distinction

The old helper treated a column root as though it were a sortable card: it
released at root top+60px. Web's target column was empty, but the later native
target contained the ordinary control moved there by Web. The actual native
pointerup was x998/y256, hit that ordinary card inside `board:status:in_progress`,
and the live region named its issue UUID. Web instead hit the empty column.

The fixed helper distinguishes column roots from card targets. Column targets
use visible empty space below their cards, resampled after the existing layout
settling; absent visible room fails explicitly. It checks the hit column before
release. Card-to-card transfer/reordering retains the original offsets. The
fixed native pointerup x998/y370.25 hit empty `board:status:in_progress`, and the
live announcement named `status:in_progress`. Exact dialog `In progress`,
ordinary control movement, no shared optimistic write, persistent order,
terminal refusal, scoped identity, CLI reorder and all other business checks
passed unchanged.

## Source-level assessment and missing discriminating evidence

`makeKanbanCollision` prefers pointer-hit item IDs over containing group IDs.
`handleDragOver` immediately returns for collaboration issues, so it does not
optimistically move the dragged shared issue or the ordinary target card.
`handleDragEnd` resolves the over-item through `columnsRef.current`, then uses
that group's status. A real user may legitimately drop onto a card; populated
targets are not inherently invalid and should resolve to their current column.
The two diagnostic runs show this working for the ordinary control in
In Progress. They do not demonstrate a stale collision or stale column map.

The historical failure contains the Backlog dialog assertion, but no matching
pointerup hit stack, DnD over ID or `columnsRef` snapshot. Consequently it cannot
distinguish unexpected native pointer movement, stale target geometry, stale
collision data or a stale target-column mapping. Empty-column targeting removes
the fixture ambiguity; it does not prove the cause or repair the unobserved
card-target failure. A future reproduction needs those facts captured on the
**failing** transition before any production change is justified. These are
actual Electron renderer pointer events driven by Playwright, not a claim of
macOS hardware-pointer injection coverage.

## Files and checks

- `e2e/fixtures/collaboration-source-surface.ts`: explicit empty column targeting
  and exact hit-column guard; existing card-target semantics retained.
- `e2e/collaboration-source-surface.spec.ts`: pointer evidence collected through
  release and attached after it, replacing the less discriminating pre-drop
  geometry attachment. Historical reports retain the original geometry.
- Scoped `git diff --check` passed. Real Playwright execution transpiled both
  edited files and completed the entire Web/Electron/CLI scenario. There is no
  standalone root E2E lint/typecheck project; repository lint/typecheck/full
  gate remain the parent's final checks.

Native/API exclusive slot released to the parent after the final complete run.

## Follow-up: asynchronous status-options hypothesis

The parent/reviewer requested one additional source/unit discrimination before
the final gate. `sourceCollaborationAction` copies the requested status into its
action; `SourceAction` keys the workflow by issue/action/status and passes that
same status as `initialStatus`. `WorkflowForm` initializes local status from it,
and `chosenStatus` prefers that nonempty local value over the server default.
There is no status-options-arrival effect that resets this state. Its only
`setStatus` call is the Select value-change handler.

A new regression in `packages/views/collaboration/workflow.test.tsx` uses the
real Workflow and Base UI Select, delaying the status-options HTTP response.
It asserts initial In Progress remains visible while confirmation is disabled,
then resolves a catalog whose first/default choice is Backlog. The selection
must remain In Progress, no write occurs automatically, and explicit confirmation
must submit `status=in_progress` with the returned options version. This passed
without a production change. Thus the tested asynchronous-options path does not
reproduce the historical Backlog mismatch; native-only event behavior remains
outside this jsdom proof.

- Directed hypothesis check: `repair/source-status-options-r2.log`, 1 passed,
  28 filtered out by the test-name selection.
- Complete Workflow + source-bridge files: `repair/source-workflow-full-r2.log`,
  **42 passed in 2 files, zero skipped/failed**.
- Edited test ESLint: `repair/source-workflow-lint-r2.log`, exit0.
- Scoped diff check passed. Parent owns final repository typecheck/full gate.

The parent subsequently stopped password services with its own verified
cleanup record; the prior runtime files are historical evidence, not current
permission to reuse those PIDs. No browser or build was started by this follow-up.
