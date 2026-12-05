# Delivery: result-first collaboration detail

Date: 2026-12-06 (Asia/Shanghai). Original task: `12-05-collaboration-detail-result-first`.

## Result and boundary

Implemented Scheme A in the shared Web/Electron detail. A fresh readable pending-acceptance visit leads with the exact current result, judgment basis and existing review controls, followed by full requirements, earlier results and comments. Other stages remain requirements-first. Visit order stays stable while facts and permissions refresh. Current/latest/history labels preserve real submission and decision identities.

Workflow remains the one action/mutation/form/draft/dialog owner; DeliveryPanel remains the one lazy protected history-query and scoped submission-anchor owner. Rendered slots replace no business controller. Historical rows expand complete originals; empty history requires an actual successful same-observation exhausted read. Focus is preserved both when an empty-history trigger disappears and when realtime completion relocates the focused original-request recovery button.

No Core production, Server, database schema, permissions, dependency, route or Expo changes. Independent review found and corrected one obsolete notification-test mock; the production focus fix was driven by a reproduced real Web failure and paired focus/no-steal regression.

## Changed files

- Shared detail composition: `packages/views/collaboration/collaboration-detail.tsx`.
- Action placement and guarded recovery focus: `packages/views/collaboration/workflow.tsx`.
- Exact record presentation and lazy history: `packages/views/collaboration/delivery-panel.tsx`.
- Regression suites beside those files, plus `run-navigation.test.tsx`.
- English and Chinese `packages/views/locales/*/collaboration.json`.
- Existing detail journey spec/fixture; the global-navigation spec remains unchanged.
- `.trellis/spec/views/frontend/collaboration-detail.md` and this task's requirements/progress/evidence.

## Verification

- Final focused Views: 6 files, **177 passed, zero skipped** (`final-focused-tests.log`).
- Full applicable lint/typecheck pipeline: **15 tasks successful** (`quality-static.log`); existing warnings retained, changed files clean.
- Broad Core **5,001**, Docs **64**, Web **324**, Desktop **1,355** tests passed. Views broad first run had 8,068 passes and 12 failures under concurrent load; the obsolete notification mock was fixed, and all 11 failed files passed isolated reruns (232 + 44 tests). A further final focused run includes the later focus repair. Original failed logs remain available.
- UI export check passed. Mechanical design detector returned zero findings.
- Production detail journeys: **Web and actual Electron both passed**, zero skipped, 56 captures per client (`browser-run-07.log`). Real formal file uploads, exact accept/return/resubmit, response loss then same-key GET/one POST, source identity, self-completion/reopen, current/latest labels, repeated precise history/comment links, both locales/themes, 1440/900/390 and actual 200% zoom were exercised.
- Rebuilt production global navigation: **2 passed**, zero skipped (`browser-navigation-final.log`), preserving 620px/800px restoration contracts.
- Production Web build: `tCo2BX5o0cmN7teuCnPvt`; exact product/test source and native artifacts are recorded in `runtime-permit.json` and `browser-final-summary.json`.
- Each AC1–AC10 has a scoped evidence entry in `acceptance-status.json`. See `quality-summary.json` and independent-review receipts for full status, including prior failures.

## Evidence limits and remaining risk

- Full `pnpm knip` remains red on 10 existing unused files and 737 existing unlisted dependencies, dominated by archived source/build snapshots and unrelated imports. Independent review found no touched-path/new-helper finding. No unrelated cleanup was made; a clean-baseline full knip rerun was not claimed.
- Metadata503/partial and legacy/no-decision scenarios are explicitly controlled client-read projections. They demonstrate rendering/recovery without claiming actual backend legacy/admin transitions. Native controlled reads use a task-owned loopback HTTP responder because Electron's existing request-header hook turns CDP synthetic `fulfill` responses into status0; the production hook is retained.
- Native evidence uses actual Electron, current production renderer/preload and selected production routing/IPC in an isolated fixture. It does not claim installed packaged Main, live Agent execution, or OS screen-pointer hit-testing.
- Generated screenshots, detailed logs and probe scripts are retained locally and excluded from Git by the task's `.gitignore`. Compact reports and source/runtime identity summaries are versioned. Design reference images remain references only.
- Implementation was isolated from 17,555 unrelated historical-archive deletions in the original checkout; those changes were preserved.

## Review and delivery

Final independent review and visual confirmation are recorded alongside this report. Work is delivered on `codex/collaboration-detail-result-first` in the attached worktree. No remote push, merge or release is part of this task.

Implementation commit: `1095dc7ff678dd16694b3271e415bfc1518168dd`. All six work packages complete; archive and journal commits follow separately.
