# T1 implementation evidence

Date: 2026-12-05 (Asia/Shanghai). Parent implementation authorization is recorded in task metadata. This is the semantic slice only, ready for the independent Trellis check before T2 takes file ownership.

## Implemented

- English and Chinese removal confirmations describe revocation of the participation relation and explicitly preserve the possibility of independent source-workspace read/discussion access. Retired resource authorization, waiting-command cancellation and stop-running-work promises are removed.
- The existing conditional handler explanation is retained: removing the current handler returns responsibility to the initiator (the existing API/UI `creator` projection).
- The incomplete capability list is labelled `My key permissions` / `我的主要权限` through the roster-specific `participants.keyPermissions`. The pre-existing `participants.permissionContext` label remains unchanged for comment-author authority menus (see independent check below).
- An account without participant write context is no longer assigned a synthetic Reader/查看者 role. Its factual read/discuss permissions remain visible. The now-unreferenced reader translation keys were deleted after repository reference search.
- Real Workflow tests now cover English and Chinese source-member discussion access, lazy keyboard roster opening, truthful removal confirmation and the existing captured-revision refusal behavior. No mocked Workflow was introduced.

## Source basis

- `server/internal/service/collaboration_workflow.go`, `depart`: revoke participant; return current handling to `InitiatorUserID`; retain human-only behavior.
- `server/internal/collaboration/access.go`, `CapabilitiesFor`: source membership alone can retain read/comment/resolve/react without participant write context.
- `.trellis/spec/server/collaboration-human-delivery.md`: retired shared execution is independent of human workflow.

## Verification

| Result | Command / evidence |
| --- | --- |
| Expected red | `pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx -t 'opens Participants lazily|explains removal truthfully'`: 4 failed, 28 intentionally filtered/skipped; failures identify old permission label and incorrect removal effects in both languages. |
| Pass | `pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx locales/parity.test.ts`: 2 files, 98 tests passed. |
| Pass | `pnpm --filter @multica/views typecheck`: exit 0. |
| Pass with existing warnings | `pnpm --filter @multica/views lint`: exit 0; 0 errors, 28 warnings in untouched files, none in T1 changes. |
| Pass | `git diff --check`: exit 0. |

The pnpm commands reported the existing root configuration advisory about ignored `pnpm.onlyBuiltDependencies` and `pnpm.overrides`. No dependency/config edits were made.

## Files and handoff

Product/test changes: `packages/views/collaboration/participants.tsx`, `packages/views/collaboration/workflow.test.tsx`, and `packages/views/locales/{en,zh-Hans}/collaboration.json`.

The request owner, mutation, frozen revision, authorization gates and list location are unchanged. T2 owns subsequent layout, permission folding, removal-confirmation lifecycle, recovery and interaction changes in these shared files. In particular, the old unconditional confirmation `.finally()` closure remains intentionally for T2 to fix as a coherent ownership/lifecycle change. T1 does not establish complete AC-05/09/16 UI acceptance; it establishes their semantic subset. Real Chromium/Electron, theme, responsive, focus and native-pointer acceptance are not run in this semantic slice and remain T3.

No commits, archive, branch/task switches, backend/Core/primitive edits or unrelated file modifications were made by this implementer.

## Independent Trellis check

Reviewer: `/root/t1_check`, 2026-12-05.

One local regression was found and fixed: `participants.permissionContext` is also consumed by `comment-list.tsx` for another comment author's authority. Changing it to first-person "My key permissions" would misattribute that author's role to the viewer and invalidate existing bilingual comment-menu assertions. The checker restored that shared key and introduced `participants.keyPermissions` for the roster only, changing no comment component or authorization behavior. Parent approved this local correction.

Verification after correction:

- PASS: `pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/comment-list.test.tsx locales/parity.test.ts` — 3 files, 138 tests passed. Existing bilingual comment-author authority assertions now protect the shared-key boundary together with T1's new roster assertions.
- PASS: `pnpm --filter @multica/views exec eslint collaboration/participants.tsx collaboration/workflow.test.tsx` — exit 0, no warnings/errors.
- PASS: `pnpm --filter @multica/views typecheck` — exit 0.
- PASS: `git diff --check`.

No other T1 blockers found. The known removal `.finally()` closure, repeated role display, presentation changes, and full browser/native proof remain explicitly assigned to T2/T3, not claimed complete here. Parent owns the final spec synchronization and task-state updates.
