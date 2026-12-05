# T2 implementation evidence

Date: 2026-12-05 (Asia/Shanghai). Implements the already approved parent design after T1 independent check. Product candidate frozen for parent-owned Web/Desktop builds; independent review and real-app T3 acceptance remain separate gates.

## Implemented ownership and behavior

- `CollaborationWorkflow.renderHeader` composes its single participant node into Detail immediately after current handler. Detail remains layout owner. Embedded SourceAction keeps a compact in-flow disclosure using the same roster implementation, and does not gain a new invite entry.
- Participants owns one protected lazy Query and no mutation. Desktop uses anchored ~400px Popover; narrow windows use bottom Sheet with localized close, no maximize, bounded scrolling and coarse-pointer targets. Shared semantic tokens, avatars, named row menus, self/role/external/unavailable facts, folded principal permissions and `data-participant-id` identity are used.
- Count/avatars are derived from the last successful matching-revision response only, hidden during fetch/error/mismatch, explicitly described as last-confirmed snapshot. Unavailable accounts remain in its count. Initial unknown and actual empty remain different. Refresh invalidates the issue subtree.
- Menu and roster close-complete events hand off to existing invitation or Workflow-owned sibling removal confirmation. Pending intentions cancel on hidden surface, lost read permission or breakpoint transition. Final-focus suppression persists through both closing shells; ordinary closing returns to a stable trigger.
- Workflow owns temporary removal selection independently of original form selection. It freezes the existing draft, blocks ordinary confirmation after first dispatch, keeps failure/refusal/unknown feedback in the confirmation, and closes on confirmed participant_removed only. Original-key recovery shares the existing mutation/pending records. No new request protocol or mutation was added.
- Real SourceAction/Workflow cancellation leaves the exact original form and input nodes mounted. Removal sending locks outer dismissal; successful removal keeps existing onApplied/dismiss behavior. Full-detail forms prevent another roster action.
- T1 `participants.keyPermissions` remains roster-specific; comment-author `permissionContext` stays unchanged.

## Files owned by this implementer

Product: `packages/views/collaboration/participants.tsx`, `workflow.tsx`, `collaboration-detail.tsx`, `packages/views/locales/{en,zh-Hans}/collaboration.json`.

Tests: `packages/views/collaboration/workflow.test.tsx`, `collaboration-detail.test.tsx`, `run-navigation.test.tsx` (the second consumer mock also needs to execute the new header slot). Existing source-bridge test was run unchanged; the real source-dialog regression is in workflow.test.tsx.

No Core, Server, shared UI primitives, dependencies, E2E fixtures, branch/task state or commits changed by this implementer. Unrelated concurrent edits outside this ownership were preserved.

## Verification

| Status | Evidence |
| --- | --- |
| Expected RED | New lost-removal-response regression on the original product: fails because `.finally()` removed the alertdialog after unknown POST. One selected case failed, 32 filtered/skipped. |
| PASS | New real SourceCollaborationActionDialog + Workflow regression: exact form/title node and unsent text survive remove→cancel; initial Cancel focus; return to participant trigger; Escape cannot dismiss during POST; successful receipt closes outer source dialog exactly once. |
| PASS | Header invitation uses existing form and picker; popup closes, cancellation returns focus to surviving header trigger. |
| PASS | Query integration covers initial no GET/count; success including unavailable participant; retained snapshot; refetch and error suppress count/manage; actual empty; revision mismatch. |
| PASS | Hidden retained popup closes and does not revive. Breakpoint changes close roster/return focus, next open uses bottom Sheet, an existing invitation/form keeps node identity across the next breakpoint. |
| PASS | `pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/collaboration-detail.test.tsx collaboration/source-bridge.test.tsx collaboration/run-navigation.test.tsx locales/parity.test.ts` — 5 files, 145 tests. |
| PASS | `pnpm --filter @multica/views typecheck` — exit 0. |
| PASS | Scoped ESLint of 6 changed TSX/test files — exit 0, zero errors/warnings. |
| PASS | Scoped `git diff --check` — exit 0. |

All commands showed only the existing root pnpm configuration advisory about ignored old pnpm fields; dependencies/configuration were not changed. Final added detail composition assertion has its separate result below.

## Remaining proof boundaries

jsdom cannot prove physical layout, real Chromium close-animation focus ordering, touch hit sizes, actual Electron OS-pointer delivery, theme contrast or 20-person scrolling. Parent T3 owns those real production Web/Electron checks and screenshots, and Web/Desktop consumer builds/typechecks. No such runtime acceptance is claimed here. Permission/recovery protocol matrices remain canonical Core/Server tests already run by the parent; these Views tests prove the new wiring and lifecycle.

Final detail composition assertion: PASS (`pnpm --filter @multica/views exec vitest run collaboration/collaboration-detail.test.tsx -t 'composes one participant'`), one selected case passed / 25 filtered. It proves one participant button immediately follows the Handler metadata group and is outside Workflow content. First attempt used the wrong expected English label ('Current handler' instead of the existing detail's 'Handler'); only the test expectation was corrected.

Reviewer follow-up disclosed before final: the independent checker is inspecting declined-handoff final-focus behavior (permission/lock can change during close animation while return-focus suppression is set). No edit made during parent build freeze; checker/root owns resolution. This candidate is implementation-ready, not yet an independent-check approval.
