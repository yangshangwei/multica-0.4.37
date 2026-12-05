# T2 independent check

Date: 2026-12-05 (Asia/Shanghai). Checked approved parent design, task manifests, actual Core request path, shared primitives and real Workflow/SourceAction tests. No further subagents were spawned. Initial review was read-only while the parent built; fixes began only after parent authorized the narrow Core exception and transferred ownership.

## Findings fixed

1. **Removal recovery could send another POST after GET 404.** `recoverCollaborationAction` replayed every ordinary action when its original receipt was absent. The approved removal contract explicitly permits GET recovery only. Added `remove` to the existing no-replay guard, preserving all other actions' recovery behavior. A canonical operation test proves unknown first POST → missing original GET keeps the exact draft → later GET receipt retires it, with one POST total.
2. **A non-removal or contradictory receipt could retire removal intent.** The generic operation path could accept `participant_added` or `participant_removed` with status 409 before Workflow rejected/kept the confirmation. Added remove-only final-success validation after recognized durable-refusal handling. Malformed/unrelated successes retain recovery and do not invalidate known issue data; recognized refusals continue using the existing path.
3. **Old-server roster exposed unsupported removal.** Workflow's removal callback did not require `human_delivery_version === 1`, while draft preparation did. Added the same existing write-version gate before exposing removal. The roster remains readable.
4. **Cancelled handoff could lose focus.** If invite permission disappeared during the roster's exit animation, `completeHandoff` discarded the pending action but left final-focus suppression active. It now clears suppression when no current handoff is permitted, allowing the shared primitive to restore the stable trigger. A held-animation regression reproduced focus ending on BODY before the fix and verifies restoration after it.

## Verification

- Expected RED: unresolved removal recovery test resolved after an unintended replay; two malformed receipt cases resolved/retired intent; old-server menu remained visible; held-close permission-loss test ended with BODY focused.
- PASS: Core `action`, `operation`, `participant`, `participant-schema`, `presentation`, `access` suites: **6 files / 64 tests**.
- PASS: Views `workflow`, `collaboration-detail`, `source-bridge`, `run-navigation`, locale parity: **5 files / 148 tests**.
- PASS: scoped ESLint for modified Core action/operation/tests and Views participants/workflow/detail/tests: zero errors/warnings.
- PASS: `pnpm --filter @multica/core typecheck` and `pnpm --filter @multica/views typecheck`.
- PASS: scoped `git diff --check`.
- Existing pnpm legacy-field configuration warnings remain outside this task.

## Files changed by checker

- `packages/core/collaboration/action.ts`
- `packages/core/collaboration/operation.ts`
- `packages/core/collaboration/operation.test.ts`
- `packages/views/collaboration/participants.tsx`
- `packages/views/collaboration/workflow.tsx`
- `packages/views/collaboration/workflow.test.tsx`

Core workbench spec is present in both task context manifests. No concurrent comment/invalidation, E2E, Server, shared primitive or dependency files changed by this checker. No commits, archives or task switches.

## Remaining evidence boundaries / parent handoff

No remaining T2 code-review blocker. Product and tests are frozen and ownership released for T3. Real Chromium/Electron animation ordering, physical geometry, themes, touch, 20-person scroll, native OS pointer and platform navigation remain the explicit T3 acceptance gate; jsdom results do not prove them.

The GET-only removal policy deliberately keeps an unresolved intent when the original operation remains absent. No resend/discard UI has been added; this is the approved design consequence, acknowledged by the parent. Only an original valid receipt or authoritative access-loss cleanup can settle that pending record under the current flow.

Parent must synchronize the Views detail spec (replace old inline role-summary contract) and Core workbench spec (remove-only GET/no-replay and confirmed-receipt requirement) before final delivery. The parent owns that final spec update and acceptance status.
