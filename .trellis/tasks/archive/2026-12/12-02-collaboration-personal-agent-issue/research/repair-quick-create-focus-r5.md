# Quick-create refinement focus — r5 handoff, unresolved

## Current result and ownership

User requested handoff after one diagnostic run. No browser/test/build process
is still running in this lane: tool session `19252` exited naturally with code
0. No production fix has been made. A diagnostic pass is not repair closure.
Leave the parent-owned API/Web running; this lane did not stop or rebuild them.

Parent verified the retained final-r4 allocation before granting the browser
slot: API `18575`, listener PID `10553` (launcher `10516`); production Web
`13495`, listener PID `10681`; database
`multica_check_20261203051157_75601_api`; build ID
`Mz-PsLM3frHw-8bxDnlhz`. Those PIDs are a snapshot: recheck identity before reuse.
Parent runtime evidence: private `repair/quick-focus-r5/start-r2.log`.

Private root throughout:
`/Users/artisan/.multica/personal-work-20261202/`.

## Original failure and exclusions

Final-r4 failed only
`e2e/quick-create-blocked-feedback.spec.ts` →
`portal search and refinement answer inputs keep modifier Enter to themselves`.
The exact textarea-focus assertion failed after `ControlOrMeta+Enter`.
Original trace/screenshot/error files were copied to:

`repair/continuation-20261203/final-r4/test-results/quick-create-blocked-feedb-d7728-odifier-Enter-to-themselves-chromium/`.

The error-context markdown captured after workspace cleanup shows onboarding;
that is not the failure-time page. Trace snapshots before/after `call@6298`
remain on `/blocked-feedback-327e014d/issues` with Quick create issue open and
the populated answer textarea mounted. The trace has one successful `/api/me`
read and no setup redirect before the failing assertion. A retained actual
pre-teardown screencast frame was extracted, without modifying the archive, to
`repair/continuation-20261203/final-r4/focus-failure-before-teardown.jpeg`.

Original trace timing: deterministic optimization response at approximately
`1148801ms`; answer fill at `1148812ms`; answer key press at `1148820ms`; focus
assertion starts `1148825ms` and remains inactive until its unchanged timeout.

## Diagnostic run and observed focus transfer

One fresh run against the same unchanged production artifacts passed the
original case: **1 passed, 0 failed, 0 skipped, no retries**, approximately
4.4 seconds including startup. Evidence:

- `repair/quick-focus-r5/diagnostic-r1.log`
- `repair/quick-focus-r5/diagnostic-r1.json`
- `repair/quick-focus-r5/diagnostic-r1-results/`
- JSON report attachment `quick-create-focus-events` (base64 body in report)

The diagnostic did expose a real focus transfer despite its final passing
assertion:

1. Answer textarea received focus at page time about `2255.4ms`.
2. At `2257.5ms`, a programmatic `HTMLElement.focus` call targeted the Tiptap
   ProseMirror description editor while the answer textarea was active.
3. At `2258.5ms`, focus entered the description editor.
4. At `2266.3ms`, Playwright's following locator key operation refocused the
   answer textarea; Meta and Enter events at `2266.8/2267.1ms` targeted it.
5. That ordering passed. It does not establish that the delayed focus cannot
   land after the key operation, as the original failing run suggests.

The captured focus call stack ends in the production Tiptap command callback:
`6e1efafa-609340e689a7e9a1.js:1:88362`,
`tW.focus (...:1:88477)`,
`fe99c25f-8a4bce4aa9ce10ac.js:1:8334`.
Source inspection confirms `IssueDescriptionAssist.writeDraft` calls
`ContentEditor.focus()` after adoption when focus is inside assistant controls.
That method invokes `editor.commands.focus()`; installed Tiptap implements its
actual `view.focus()` inside `requestAnimationFrame` without rechecking whether
focus moved to another control before the frame. The quick-create dialog's
native key listener already excludes editable targets. No shortcut change is
justified by the evidence so far.

## Temporary uncommitted diagnostic code

Only `e2e/quick-create-blocked-feedback.spec.ts` was modified in this lane.
Its original case now takes `info`, and before refinement installs:

- A delegating `HTMLElement.prototype.focus` wrapper recording target, current
  active element and stack; it still calls the original function unchanged.
- Capturing `focusin`, `focusout` and `keydown` observers.
- A `finally` attachment exporting those events.

The original fill, key press, focused-answer, visible-dialog and zero-submit
assertions are intact. The temporary try body has not received final formatting
or lint. Do not mistake this instrumentation for a product fix or commit it as
the final solution. It is retained at the user's handoff request; no post-stop
code cleanup was performed.

## Exact diagnostic command and next discriminating step

Executed from the repository using Bash:

```sh
source scripts/check.sh
load_env_file /Users/artisan/.multica/personal-work-20261202/repair/final-check-registry/envs/check-20261203051157-75601/check.env
set -o noclobber
PLAYWRIGHT_JSON_OUTPUT_NAME=/Users/artisan/.multica/personal-work-20261202/repair/quick-focus-r5/diagnostic-r1.json pnpm exec playwright test e2e/quick-create-blocked-feedback.spec.ts --grep 'portal search and refinement answer' --workers=1 --retries=0 --reporter=list,json --output=/Users/artisan/.multica/personal-work-20261202/repair/quick-focus-r5/diagnostic-r1-results > /Users/artisan/.multica/personal-work-20261202/repair/quick-focus-r5/diagnostic-r1.log 2>&1
```

Next, make the ordering deterministic with the existing real-editor regression
host (`issue-description-assist-editor.test.tsx`): hold the scheduled focus
frame, complete refinement, focus/type into the newly visible answer, then
release that frame and assert the answer retains focus. Compare the control
case where focus stays on the assistant, which must still return to the editor.
This discriminates the queued-focus race without repeated runs or arbitrary
delays. Confirm the correct ownership boundary before editing production code:
the existing contract says asynchronous assistance must not interrupt another
field's editing, but a generic editor focus change could affect many callers.
Request precise additional file ownership from the parent before widening the
implementation beyond the assigned spec.

After a proven fix, remove temporary focus interception, run the real-editor,
assistant and quick-create unit suites plus lint/typecheck, rebuild only through
the parent's coordinated artifact window, rerun the directed case and complete
quick-create file, then rerun the full gate. Do not add waits to conceal focus
stealing, weaken focus/no-write assertions, or treat diagnostic-r1 as closure.
