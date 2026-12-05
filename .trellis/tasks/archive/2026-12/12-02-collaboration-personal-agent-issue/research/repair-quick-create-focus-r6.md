# Quick-create focus causal repair — r6

## Boundary before implementation

The real editor regression proves a queued Tiptap focus callback steals focus
from the newly displayed clarification answer. The existing assistant checks
focus only before invoking ContentEditor.focus, while Tiptap focuses in a later
animation frame. Rechecking before merely calling Tiptap.focus again would leave
the same race one frame later.

The smallest change is an optional `ifFocusUnchanged` focus request implemented
by ContentEditor at the actual animation-frame focus boundary. Only description
assistance opts in. Its frame compares the original active element before
calling ProseMirror's synchronous view.focus and scrolling. Existing no-argument
focus, position-based focus, and editor initialization retain their contracts.
No shortcut, submission, timeout, retry or assertion changes are intended.

Owned files: ContentEditor (conditioned imperative focus), IssueDescriptionAssist
(opt-in call), real-editor tests (held-frame negative/control cases), and the
quick-create E2E file (remove saved temporary tracing only). No service, build,
or browser process is started by this implementation lane.

## Retained red evidence

Private root `/Users/artisan/.multica/personal-work-20261202/repair/quick-focus-r6/`.
`before-diagnostic.diff` preserves the temporary E2E focus tracing;
`before-owned.diff` records the initial owned production/test diff.
`real-editor-red.log`: 1 failed / 2 passed. After the held frame runs, the answer
has its typed text but ProseMirror has focus. The unchanged-focus control and
original protected-content/undo test pass. This is a deterministic failing
ordering, not a repeated probabilistic browser run.

## Implemented behavior and verification

`ContentEditorRef.focus({ ifFocusUnchanged: true })` captures the current active
control and checks it inside the actual focus frame. If unchanged, synchronous
ProseMirror `view.focus()` restores its current selection and the existing
scroll command reveals it. If the user moved to a different control, the frame
returns without focusing or scrolling. `IssueDescriptionAssist.writeDraft`
opts into this condition; ordinary imperative focus remains unchanged.

The real-editor host is shared without replacing its editor, parser, node views
or mutation. Held-frame cases cover the answer textarea, title input, and the
unchanged assistant button. After releasing the held callbacks, the test crosses the next real animation
frame, so a nested deferred focus cannot hide outside its assertions. This is
a frame-order barrier in a controlled unit regression; browser timings and
assertion timeouts are unchanged. Existing
protected file/mention/code, undo, and pre-completion title-focus checks remain.

The E2E file is back to its original HEAD bytes. Temporary focus interception
and attachment code were removed only after saving their full diff; its focus,
visible-dialog and zero-submit assertions are unchanged.

All commands ran from the repository; the logs above are in the private r6
folder, with fresh filenames and no overwritten older evidence:

- `pnpm --filter @multica/views exec vitest run modals/issue-description-assist-editor.test.tsx`
  produced `real-editor-green.log`: **3 passed**, including the originally red
  answer case and the unchanged-focus control.
- After adding the title case, an attempted transitive manual frame drain
  produced `real-editor-nested-green.log`: **3 passed / 1 failed**. This is a
  retained harness failure: floating layout schedules recurring frames, so
  attempting to exhaust the entire queue reaches the loop bound. The filename
  was chosen before execution and does not indicate its result.
- The corrected frame barrier restores native scheduling before releasing held
  callbacks and crosses the next real frame. `real-editor-final-green.log`:
  **4 passed / 0 failed**.
- `pnpm --filter @multica/views exec vitest run modals/issue-description-assist-editor.test.tsx modals/issue-description-assist.test.tsx modals/quick-create-issue.test.tsx modals/quick-create-scenario.test.ts modals/quick-create-actor-picker.test.tsx modals/quick-create-actor-picker-model.test.ts modals/create-issue.test.tsx modals/create-issue-dialog.test.tsx collaboration/creation-description-assist.test.tsx editor/content-editor.test.tsx editor/content-editor-accessibility.test.tsx editor/content-editor-current-issue.test.tsx`
  produced `affected-suites.log`: **12 files / 309 tests passed**. This run
  includes the title case. The final frame-barrier version is reverified below.
- `pnpm --filter @multica/views lint`: exit **0**, zero errors, 27 existing
  package warnings (`views-lint.log`).
- `pnpm --filter @multica/views typecheck`: exit **0** (`views-typecheck.log`).
- Scoped `git diff --check`: exit **0**.

`implementation-source.json` fingerprints the four owned source/test paths;
`implementation.diff` preserves the final production and regression changes.
The package emits its existing pnpm-field warning; jsdom's existing navigation
warning appeared in the related suite. Neither produced a failing check.

## Remaining verification

The parent owns rebuilding, actual browser/native checks, full `make check`,
source consistency audit and acceptance inventory reconciliation. This lane
started none of those processes and makes no claim that they passed. Safari /
mobile native keyboard behavior is outside these jsdom tests. The optional mode
is used only for asynchronous assist restoration; explicit undo and ordinary
focus APIs retain existing behavior. S040 and Windows blockers are unchanged.

Final candidate checks (after the frame-harness correction):
`affected-final.log` is **12 files / 309 tests passed**;
`changed-lint.log` is exit **0** with no changed-file lint warnings;
`views-typecheck-final.log` is package typecheck exit **0**.
`final-source.json` and `final.diff` supersede the earlier implementation
snapshot for exact final test bytes, without deleting that earlier snapshot.

## Independent-review follow-up: deferred reveal

The reviewer identified the adjacent scroll race: both ordinary creation
panels queued a reveal unconditionally, even when the guarded focus request
correctly yielded to the answer. The parent confirmed the finding and extended
this lane's scope to the two panel callbacks and their tests.

The fix checks actual focus inside the description content when each reveal
frame executes, matching the collaboration textarea's existing ownership rule.
The manual start/end and agent content-offset calculations are unchanged.
Two real panel/assistant wiring tests per mode hold the reveal frame and assert
its observable container scrollTop for answer focus vs restored editor focus.
These tests use their suites' existing lightweight textarea editor; the real
ContentEditor frame/selection behavior remains covered by the separate real
editor integration suite rather than duplicated through two large modal hosts.

`reveal-red.log` retains the first attempted test run: the manual red case was
correct, but the agent test initially selected the prompt wrapper rather than
the actual outer scroller, so its control failed and its answer case falsely
passed. After correcting the target to the actual overflow container,
`reveal-red-r2.log` proves **2 failed answer cases / 2 passed editor controls**.
128 tests were filtered by `-t`, not skipped in product acceptance. The observed
wrong scroll writes were manual 80→0 and agent 80→340 while the answer retained
focus. No production changes preceded that corrected red run.

Final reveal follow-up verification:

- `reveal-green.log`: **4 passed**, with 128 other tests filtered by `-t`.
- Repeated the complete 12-file command above without a name filter:
  `affected-reveal-final.log` **12 files / 313 tests passed, zero skips**.
- `pnpm --filter @multica/views lint`: `views-lint-reveal-final.log`, exit **0**,
  **0 errors / 27 existing warnings**.
- `pnpm --filter @multica/views typecheck`: `views-typecheck-reveal-final.log`,
  exit **0**.
- Scoped `git diff --check`: exit **0**.

`final-reveal-source.json` fingerprints all eight owned source/test paths;
`final-reveal.diff` records the final patch including the two one-line reveal
guards and their regressions. These are the newest receipts for this lane.
All work remained in the original repository; the parent owns copying frozen
sources to its isolated acceptance worktree. No build, browser, service,
shared-artifact mutation, commit, or archive was performed by this lane.
