# Source-surface S040 diagnosis and handoff

## Current state

S040 was enabled and initially failed on native status dragging. The subsequent
diagnostic run **passed the complete combined Web + actual Electron test**, with
all original status, no-write, layout-order, terminal refusal and CLI assertions
intact. This is actual passing evidence, but the intermittent original native
wrong-target failure has **not** received a confirmed root-cause fix. Do not
claim that the extra diagnostic attachment repairs it.

- Original failure: private `repair/password-human/source-cli.{log,json}`.
  Web path passed; Electron drag toward In Progress opened a workflow selecting
  Backlog. Exact `In progress` assertion failed and remains unchanged.
- Diagnostic pass: `repair/password-human/source-geometry.{log,json}`, 1 passed,
  0 failed/skipped/retries, 31.3 seconds total; test body 29.5 seconds.
- Runtime proof: adjacent `source-geometry-runtime.json`, owned password API
  19364, separate production Web/renderer allocation, current `api-r2`.
- New test evidence attachments: `web-shared-status-drag-over` and
  `electron-shared-status-drag-over` in the JSON report.

All private paths above are under
`/Users/artisan/.multica/personal-work-20261202/`.

## Observations and leading hypothesis

`dragBoard` in `e2e/fixtures/collaboration-source-surface.ts:192` moves to a
column's top +35 px, waits for layout, then releases at top +60 px. It already
resamples boxes and waits for sorting animations. The unchanged Web journey
moves the ordinary control from Backlog into In Progress before opening native
Electron on the same fixture. Consequently the later native In Progress column
contains that ordinary sortable card; the earlier Web target was empty.

The diagnostic evidence confirms this distinction:

- Web target bounds x864/y156/w264/h540; dnd-kit live region reports
  `droppable area status:in_progress`.
- Electron target bounds x866/y196/w264/h729; live region reports an ordinary
  issue UUID (the target card), rather than the column ID. The final workflow
  nevertheless correctly selected In progress in this run.

`makeKanbanCollision` deliberately prefers pointer-hit item IDs over column IDs,
then falls back to closest-center. `handleDragEnd` resolves the item's current
column. This gives a plausible fixture hazard: dropping onto the target's moving
sortable card can observe a different cached collision/column than dropping into
the intended column's empty space. This is a hypothesis, not proven product
fault. Original failure did not record the drag-over target or geometry, so the
diagnostic pass alone cannot identify exactly which transition was stale.

## Current diff

Only `e2e/collaboration-source-surface.spec.ts` changed in this lane: one JSON
attachment records source/destination boxes, all column boxes and the dnd-kit
live announcement immediately before the same shared-status drop. No assertion,
timeout, retry, mouse motion or product code changed. The fixture file itself is
unmodified. `git diff --check` passed for the changed spec.

## Next bounded work

Coordinate the password API and native slot with the main session before any
run; `password-human/run.py` restarts the shared owned password API and must not
run concurrently with another test using it. A coordinated reproduction command
with a fresh unused evidence label is:

```sh
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py source-geometry-next e2e/collaboration-source-surface.spec.ts
```

The useful next probe is to record the final pointer hit element/card column,
alongside the existing dnd announcement, on a failing run. If this confirms the
fixture hit a moving card, change only column-target dragging to aim inside the
visible empty area below its cards, preserving card-target reordering and every
exact business assertion. Do not retry until a pass, extend timeouts, change the
expected selected status, or modify production DnD without confirming evidence.

## Handoff lifecycle

The user requested a new-chat handoff after the diagnostic run. No source-surface
test remains active in this lane; native/API slot was released to `skip_inventory`,
which started Snooze Web without restarting the API. No further edit/test was
started. Main final `make check` and other agents' processes were left untouched.
The earlier legacy environment is stopped, with exact ownership cleanup proof
in `repair/legacy-cleanup.json`; password environment belongs to the other lane.
