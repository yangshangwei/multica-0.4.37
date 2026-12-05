# Lost-response source-comment opener diagnosis

Production browser run01 failed the new blanket recovery-focus assertion on both Web and Electron, at the first formal submit prepared from a comment. The failure snapshot retained an enabled Comment actions trigger and one visible original-result recovery control. The snapshot alone does not identify activeElement.

Source trace: Workflow comment preparation captures the actual persistent comment-menu opener in `trigger.current`. `finalActionFocus` intentionally returns a connected, enabled, visible opener inside the active owner before the recovery control. The submitted result changes handler/current facts and disables ordinary workflow actions, but the original comment menu remains valid. Therefore requiring recovery focus for every lost response contradicts the approved opener-first contract for this preparation path. Acceptance whose trigger disappears or disables still requires recovery focus.

Added one regression in the existing Workflow suite using actual CollaborationCommentList, actual Base UI menu/dialog, Query/mutation and storage. It opens the real menu, selects Use in result, submits with a lost POST response, updates the current delivery/handler as realtime does, and presses Escape. The test simulates popup exit animation plus focusout when a focused node is removed (the existing Chromium timing convention).

Observed assertions: the original Comment actions DOM node remains enabled and **owns focus**, one original-result recovery control is visible, and the POST count is exactly one. The regression passes without any production code change.

Validation: `pnpm --filter @multica/views exec vitest run collaboration/workflow.test.tsx collaboration/source-bridge.test.tsx --maxWorkers=1`: 57 tests passed across two files, zero skipped. Changed test ESLint passed; `git diff --check` passed. Logs: `w5-comment-opener-regression.log`, `w5-comment-opener-lint.log`.

This is component-level evidence, not a substitute for the main session's real browser activeElement diagnostic and subsequent Web/Electron runs. No production files were edited during this diagnosis; the runtime candidate remains frozen.
