# Research: S040 historical Electron status-drop causality

- Query: Can retained evidence establish why an Electron drop intended for In Progress opened a workflow displaying Backlog? What exact next experiment can discriminate the remaining causes?
- Scope: internal; read-only source and recorded evidence audit. No tests, browser, Electron, builds, services, databases or Git operations were run or changed.
- Date: 2026-12-03 (Asia/Shanghai)

## Findings

**S040 remains causally unresolved.** The original failing attempt contains no Electron trace of the failing drop. Later actual passes establish that those executions worked, including the legitimate populated-card target; they cannot reconstruct or repair the original transition. No concrete production defect is proved by this audit, so it recommends no speculative production DnD change.

### Original failure evidence, independently inspected

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/password-human/`.

`source-cli.json` records one failed test, zero passes/skips/flaky outcomes, starting 2026-12-03 10:41:09 Asia/Shanghai, duration 31.585 seconds. Its original assertion requires the Issue actions dialog Status select value to equal `In progress`; nine observations instead returned `Backlog` over the unchanged five-second timeout. Original report SHA256: `24e73d0e5db181b40e626b98013c626223464cef8893c8931ea3d8a53284ec0d`. Original log SHA256: `416b7f912d0ac58c2facde3ef0048ab81802184b49729de2f76319220aaf75bd`.

The attachment inventory is exactly six JSON bodies plus `error-context`:

1. `web-shared-reorder-drag-over`
2. `web-board-layout-request`
3. `web-ordinary-drag-over`
4. `electron-source-entry`
5. `electron-shared-reorder-drag-over`
6. `electron-board-layout-request`
7. `error-context`

There is no failing status-drop pointer, collision, action-status or workflow-state attachment. The directory `source-cli/collaboration-source-surfa-1d694-ity-and-scoped-layout-order-chromium/` contains only `web-source-external-comment.png` and `error-context.md`; its parent additionally contains `.last-run.json`. No `trace.zip` exists there. This matches `e2e/collaboration-source-surface.spec.ts:8`: this password spec explicitly disables tracing and automatic screenshots to keep cookies/CLI credentials out of traces. The native page is separately launched by `openDesktop`, not the test's `page` fixture. The retained error-context shows the Web source-detail page (including the earlier comment); it does not show the failing Electron board/dialog. Treating this context as the failing Electron state would be incorrect.

`source-cli-runtime.json` identifies historical API binary SHA256 `3dcf5d985b9be29814ed596107ff26853bbdbaea13d7bad2366c9c22097cedae`, commit `2665904ba`, password database `multica_personal_work_repair_20261202_password`, API 19364, Web 14364 and renderer 15364. It is historical provenance, not current process ownership. It does not fingerprint the exact renderer JavaScript bytes that executed the failing transition; today's source inspection cannot repair that provenance gap.

### Existing diagnostic passes inspected

| Report | Actual result | Native release observation |
| --- | --- | --- |
| `source-geometry.json` | 1 pass, 0 fail/skip | Earlier geometry experiment; no failing release reproduced. |
| `source-pointer-r2.json` | 1 pass, 0 fail/skip | Pointerup x998/y256 hit ordinary control card inside `board:status:in_progress`; live region named the target card UUID. |
| `source-pointer-original-timing-r2.json` | 1 pass, 0 fail/skip | Same populated-card target and coordinates, with pre-release diagnostic round trips removed. |
| `source-column-target-r2.json` | 1 pass, 0 fail/skip | Pointerup x998/y370.25 hit empty `board:status:in_progress`; live region named `status:in_progress`. |

The two populated-card passes are especially important: hitting the control card is valid and resolved correctly in those attempts. The corrected column fixture removes ambiguity about its intended target, but a hit on a populated card is not itself proof of erroneous fixture input or production behavior.

Report SHA256 values, in table order: `77ecfbbd72536b1ce7d47e6515b018f054607ecdddf6ab8cccf743ecc58d58ed`, `44de686ec8bc0302358dea7b4e33ff26955281bfcb2ed3262aa7777dcc0f59cc`, `1dd5e550f24f71edd48de8b41730ba6f0a9323eff3fc17891d40236996e75b25`, `0f0edd6ee874b26344bfe3ee2b3cade35ac8d7cec7fd96bd3fcdec099ceb21fb`.

### Current code path and invariants

| File/location | Role and observation |
| --- | --- |
| `e2e/fixtures/collaboration-source-surface.ts:192` (`dragBoard`) | Current fixture distinguishes column roots from cards, targets empty column space, resamples after existing layout settling, and verifies the hit column before release. Historical helper used a fixed offset that landed on a native ordinary card. |
| `e2e/collaboration-source-surface.spec.ts:117` | Current pointer recorder captures DOM hit stacks and DnD live text through pointerup. It still does not expose dnd-kit's exact drop `over.id` or React column/action state. |
| `packages/views/issues/components/board-column.tsx:133` | Column root registers its group ID with `useDroppable`; the scroll root is the droppable boundary. |
| `packages/views/issues/utils/drag-utils.ts:24` | `makeKanbanCollision` uses pointer hits, preferring card IDs over containing group IDs; only no pointer hit falls back to `closestCenter`. |
| `packages/views/issues/components/board-view.tsx:533` | `handleDragOver` returns for collaboration cards before mutating columns. The shared card therefore does not optimistically relocate itself or the ordinary target card. |
| `packages/views/issues/components/board-view.tsx:562` | `handleDragEnd` takes `over.id`, resolves active/target columns via `columnsRef.current`, obtains the target group and produces `getMoveUpdates`. Cross-column collaboration moves reset columns and enter the shared action path. |
| `packages/views/issues/components/use-drag-settle.ts:68` | The column ref reflects the last rendered local column map. Board resync is frozen while dragging/settling. A stale-map theory needs the actual failing map, not just the possibility of asynchronous state. |
| `packages/views/issues/utils/drag-utils.ts:172` | A status-group move uses the group's status category unless preserving an already-equivalent custom status. Shared Todo to In Progress should produce `status=in_progress`. |
| `packages/views/issues/surface/use-issue-surface-actions.ts:137` | Shared `moveIssue` goes through `updateIssue`; line 78 builds the action and line 80 installs it. It does not perform an ordinary status mutation. |
| `packages/core/issues/source-collaboration.ts:9` | A changed nonterminal status is copied into the `change_status` action. No default-to-Backlog substitution occurs here. |
| `packages/views/collaboration/source-bridge.tsx:62` | Action component key contains issue/action/status; line 78 passes `action.status` as `initialStatus` after authoritative issue loading. |
| `packages/views/collaboration/workflow.tsx:193` | Passes initial status into the change-status form. Line 306 initializes local status; line 393 prefers its nonempty value to the server default. Line 561 is the direct Select `onValueChange` writer. No options-arrival effect resets it. |

The existing delayed-options regression proves that an explicit initial `in_progress` survives a delayed Backlog-first/default catalog under the tested real Workflow/Base UI Select component conditions. It excludes that specific reset hypothesis, not all native event sequences.

## Minimal next discriminating experiment

This is a proposed bounded implementation/verification assignment, not executed work. Use a separate instrumented renderer artifact; never replace shared artifacts while another browser/native lane consumes them. Keep real Electron runs serial and use verified task-owned password services. Preserve the original and corrected assertions, zero-write checks and no retries.

1. Add temporary content-free synchronous event collection to the relevant renderer boundaries, gated to the owned diagnostic build. Each event includes monotonic time and a per-drag ID; write only IDs/status keys/geometry, never credentials or request headers. Avoid per-event awaited browser round trips.
2. At collision evaluation, record pointer coordinates, `pointerWithin` candidates, selected collision IDs, whether fallback was used, and measured rectangles for relevant candidates. At drop, record `active.id`, `over.id`, current column membership for both, target group status, and the exact generated move updates. Record DOM pointerup hit column as complementary evidence; live-region text alone is not the authoritative drop identity.
3. Record the generated source action, mounted `initialStatus`, rendered local/chosen status, options default and every Select value-change callback (including event type/reason if the installed API provides it). A native pointer event arriving after dialog mount is a hypothesis to observe, not an established explanation.
4. Execute two deliberate target variants once each against fresh owned fixtures: the original populated-control-card path, and explicit empty-column path. Both must keep the existing `In progress`/no-write assertions. Use a controlled delayed-options variant only if records identify the form boundary as the divergence. Do not cycle unchanged runs until success.
5. Attach the in-memory timeline in `finally`, so the failure that matters cannot skip the attachment. The current attachment follows `dragBoard` and is bypassed if the helper throws. Capture native failure DOM/screenshot with no credential material. Leave full password-network tracing disabled unless the owning test establishes a safe redaction strategy.
6. Classify the first divergence: wrong physical hit/geometry; correct hit but wrong collision candidate; correct candidate but wrong column map; correct group but wrong move/action; or correct initial status followed by a Select/form change. A production fix requires a failing transition or deterministic regression for that specific boundary. If both runs pass without divergence, retain S040 unresolved and report the added evidence without claiming causal closure.

## Related specs and references

- `.trellis/spec/server/collaboration-source-editing.md`: shared cross-status drops enter the versioned collaboration workflow; only explicit human confirmation writes status, ordinary controls retain their original mutation path.
- `.trellis/spec/views/frontend/collaboration-detail.md`: status selection and loading/unavailable/recovery semantics must survive.
- `.trellis/spec/web/frontend/e2e-run-environment.md`: production artifacts, exact environment ownership, evidence limits and native serial coordination.
- Task research: `repair-source-surface-r2.md`, `repair-independent-r2.md`, `handoff-20261203-r5.md`, `final-r4-audit.md`.
- External references: none needed; this audit examines installed repository code and local historical evidence only.

## Caveats / Not Found

- No original failing Electron trace, pointerup hit stack, collision result, column map, action status, form state timeline or renderer source fingerprint was found in the original attempt.
- No new execution result is claimed. The only file written by this research lane is this report.
- No actionable production defect is established. The actionable gap is diagnostic capture at the failing transition, including failure-safe attachment persistence.
- A later passing default/full/supplemental suite does not close S040. Keep this acceptance finding separate from the ledger's latest actual execution result. The two native Windows blockers remain outside this research slice.
