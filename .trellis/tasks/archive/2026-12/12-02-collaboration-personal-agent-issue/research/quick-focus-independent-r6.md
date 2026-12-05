# Independent quick-create focus review — r6

## Scope

Reviewed the actual original checkout at
`/Volumes/artisan/code/2026/multica-0.4.37`, not a later isolated build copy.
No source, configuration, service, test or existing evidence was changed by
this reviewer. The parent reserves builds/browser/Electron and new execution;
verification below independently inspects the implementation lane's raw logs.
Only this review and `acceptance-ledger-audit-r6.md` are reviewer-owned writes.

## Confirmed causal repair

The original `writeDraft` checked assistant focus before invoking
`ContentEditor.focus`, which delegated to Tiptap. The installed Tiptap source
`@tiptap/core/src/commands/focus.ts` queues its actual `view.focus()` in
`requestAnimationFrame`; no later active-element ownership check exists.
A check before another Tiptap focus call would simply enqueue another race.

The optional `ifFocusUnchanged` mode captures the editor document's current
active element and compares it inside the actual frame, before synchronous
ProseMirror focus and its scroll command. A changed active element returns
without either operation. `editor.isDestroyed` guards the deferred view access.
Only the assistant opts into this behavior. The ordinary no-argument call,
position/coordinate focus and ready-latch implementation remain unchanged.

The held-frame regression uses the real ContentEditor, Markdown conversion,
node views, mutation and assistant. The API alone is mocked. It types into the
new answer before releasing the held frame and observes actual focus; it also
covers title movement and the control where focus stays on the assistant.
Crossing the next real animation frame catches the obvious nested-Tiptap-frame
workaround. The existing protected file-card/mention/code and undo regression
remains intact. The original failing E2E focus, visible-dialog and zero-submit
assertions are byte-for-byte restored to HEAD after saving tracing evidence.

## Finding returned to the implementer

**Deferred layout reveal still needed ownership protection.** The initial
repair guarded ContentEditor's focus/scroll but `writeDraft` still invoked
`onRevealEditor`, and both `create-issue.tsx` and `quick-create-issue.tsx`
queued unconditional `scrollTop` assignments. A user who moved into the answer
could keep focus while the second callback scrolled that answer out of view.
The existing spec promises both focus and reveal ownership. The collaboration
textarea adapter already checks actual editor focus inside its reveal frame.

Reported to parent before acceptance. Parent confirmed the gap and assigned
both real panel callbacks plus named control regressions to the implementer.
The final callbacks now read `content.ownerDocument.activeElement` inside the
layout frame and require containment in the editor content before scrolling.
The original manual start/end and agent offset/end calculations remain intact.
This closes the reported ownership gap without adding delays or moving focus.

The panel tests invoke the actual reveal callbacks, hold their RAF, type into
an answer and require unchanged scroll position with no scroll write; control
cases focus the editor and require the original exact scroll target and one
write. Real-editor tests separately own the actual focus transfer; these panel
suites explicitly use their existing lightweight editor adapter. Both also
retain zero-create assertions. `reveal-red-r2.log` proves two answer cases fail
before the guard while both editor controls pass. The earlier `reveal-red.log`
also preserves a test-host ancestor-selection error; it is not counted as
product causality. `reveal-green.log` has four selected passes (128 unrelated
cases filtered by name, not newly skipped in source). The final complete suite
has no skips. No actionable defect remains in the inspected narrow repair.

## Evidence inspected so far

Private paths are under `repair/quick-focus-r6/`.

| Evidence | Observed result |
| --- | --- |
| `real-editor-red.log` | One deterministic answer-focus failure, two passes; actual received focused element is ProseMirror |
| `real-editor-green.log` | Three passes after causal focus change |
| `real-editor-nested-green.log` | Retained failed manual queue-drain experiment; filename is not a result claim |
| `real-editor-final-green.log` | Four passes with title/control and actual next-frame barrier |
| `affected-final.log` | Twelve complete related files, 309 tests passed |
| `views-lint.log` / `changed-lint.log` | Implementation lane reports exit 0; package has 27 pre-existing warnings, changed-file log no error |
| `views-typecheck-final.log` | Implementation lane package typecheck reported exit 0 |

The first rows precede the guarded-reveal follow-up. The final follow-up logs
were then independently inspected:

- `affected-reveal-final.log`: **12 files / 313 tests passed**, zero failure/skip.
- `views-lint-reveal-final.log`: implementer terminal exit **0**, zero errors,
  27 pre-existing package warnings.
- `views-typecheck-reveal-final.log`: implementer terminal exit **0**.
- Scoped `git diff --check`: implementer terminal exit **0**.

Independently recomputed every SHA256 in `final-reveal-source.json`; all eight
source/test paths match the original checkout. `final-reveal.diff` preserves
those reviewed changes. The updated `issue-description-assist.md` specification
now describes actual-frame focus and layout ownership and retained controls.
The reviewer launched no duplicate test process.

## Limits

This asynchronous mode bypasses Tiptap's eager iOS/Android/Safari-specific focus
branches and uses the already-mounted ProseMirror view at the queued boundary.
Current evidence is real-editor jsdom plus the parent's eventual Chromium and
Electron runs; it does not certify native mobile keyboard or Safari behavior.
The optional mode is currently used only after a mounted editor has adopted
content; its no-editor ready fallback retains old behavior and is not a newly
verified guarded pre-mount focus API.

Fresh production browser execution, final `make check`, source consistency
and supplementary environments
remain parent gates. S040 causal qualification and Windows blockers are separate
and unchanged. No overall completion or archival claim is made here.

## Parent production browser receipt

Independently read the parent's fresh isolated-candidate
`continuation-20261203-r6/affected-browser.json`: **17 passed, zero failed,
one skipped**, no retries. The original portal/refinement answer focus case
passed with original focus/dialog/no-submit assertions. The skip is existing
S103 recommendation adoption, requiring a deterministic provider; it is not a
pass and retains its separate supplemental requirement. This establishes the
reported full-file result in that production Web environment, not all-browser
or native Windows acceptance. Exact report hash and runtime scope are recorded
in the independent `recorder-review-r6.json` receipt.

## Additional native refresh fixture review

The new `personal-snooze-r1.log` records nine passing cases and one native
compatibility failure: the renderer's post-reload issue GET succeeds with 200,
then `refreshDirectedIssue` repeats that GET using `page.request` and receives
401. In the current compatibility environment the actual API is on 127.0.0.1
and the native proxy URL is localhost; Web login cookies and the native
renderer Bearer identity therefore do not share the same host scope.

Reviewed only the new helper delta: it keeps the reload/navigation request fence
and exact first 200, then performs the duplicate read inside the same renderer
using `credentials: include` and its current localStorage token, matching the
existing detail-journey fixture approach. It returns status/body, retains the
second exact 200, issue identity, visible heading and handler assertions, and
removes both listeners in the existing finally. It creates no credential, writes
no product state and cannot convert a failing fetch into successful fixture data.
The adjacent existing human-action label changes predate this increment and
remain untouched.

Independently checked original and isolated-candidate helper SHA256 against
`browser-supplements-r6/handoff-chain-source.json`:
`24689ea9823b001de6c61125d71545d60bb951cc21b9e168c768587bb07d9bf5`.
No actionable defect found in this narrow source change. The native compatibility
rerun was still active at review; no pass is inferred before its terminal report.
No test/browser/build was started by this reviewer.

## Information-recovery response-body follow-up

Raw `pay241-r1.json` contains missing-CDP-response-body failures in both Web and
Desktop at `collaboration-information-recovery.ts:176`. A later isolated Web
pass did not repair that race. Independently compared the new original/candidate
helper with private `information-recovery-before.ts`: only the post-navigation
body read changed. It retains the successful new-renderer issue-GET fence,
then uses the renderer's current cookie/Bearer identity for a second GET and
requires HTTP 200 before the same schema validation, issue ID, checkpoint and
visible title assertions. Listeners still clean up in finally. No timeout,
retry, skip or write assertion changed.

Both copies match SHA256
`f5c49d1aa89a243ca0fd2bfc0fb6e89745fc48c95627fb3404bffa8e34d2e941`
in `information-recovery-source.json`. No actionable source finding remains;
complete Web/Desktop execution remains separate. A no-tests-found title-filter
attempt is retained as a runner error, not a test pass. Parent stopped full r6
before making this change and prepared a fresh r7 recorder; r6's valid stable
source interval remains interrupted rather than relabeled as the new candidate.
