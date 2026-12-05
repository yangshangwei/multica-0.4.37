# T3 acceptance code review

Date: 2026-12-05 (Asia/Shanghai). Read-only review of `e2e/collaboration-participants.spec.ts`, `collaboration-participants-native.spec.ts`, `fixtures/collaboration-participants.ts`, and the shared removal-helper/drawer-selector changes. Product/test/spec files were not modified while the parent built. Runtime execution remains parent/T3-owned.

## Verified by source inspection

- Password fixtures require explicit loopback API/database configuration and assert the selected task database name again through SQL before updating the one synthetic unavailable account.
- Twenty accounts are reused from an API/database-bound retained file, written with mode 0600 under the task-private context directory. Shared evidence excludes passwords and tokens. The directory path must remain ignored/private in the actual invocation.
- Invitations capture fresh server observations sequentially. Same-name accounts are independently identified by actual user ID; unavailable accounts remain in the authoritative 20-person roster.
- Layout assertions use real rendered geometry and description coordinates with scroll offset; popup/document overflow and bounded internal scrolling are checked. Coarse-pointer variants prove the coarse media query and actual dimensions; the entry uses a real Playwright tap.
- Lost-response recovery forwards a real POST, verifies committed removal, drops its response, then correlates the original-key GET receipt and asserts one POST. It is not an API mock of success.
- SourceAction enters through the workspace table Priority bridge, retains real outer/form/input handles, and verifies the original input node and unsent text survive cancellation.
- Electron uses actual renderer/preload/appearance/zoom APIs. The optional hold mode explicitly attributes OS-pointer evidence to the parent; merely releasing the hold is not claimed to prove native clicking. No daemon/provider execution is introduced.
- The shared removal helper now uses exact participant user ID and its row menu, without `.first()` ambiguity. Drawer close uses the actual roster close control and asserts return focus.

## Evidence gaps reported to parent (not edited during build)

1. `participantContrast` returns raw `--ring` token contrast; the actual Button focus ring uses alpha (`ring-ring/50`) and a separate border. The assertion cannot alone prove painted focus-indicator contrast. Measure/assert the computed rendered border or composited shadow and its nonzero width, or report this strictly as token contrast.
2. The SourceAction held-send case releases transport and observes outer closure, but never checks the successful removal response or authoritative participant absence before recording `successClosedOuter: true`. Add the real `participant_removed` response/status and backend roster assertion.
3. The invitation case records “one participant_added” after a single `waitForResponse`; that only establishes at least one response. Count the exact invite POSTs when claiming one dispatch.
4. The native `keyboardMenuCancelFocus` evidence uses pointer clicks for row menu/item and Cancel; only roster Escape is a keyboard action. Add one real keyboard row-menu → confirm → Escape sequence for AC-13, or narrow the evidence label and obtain that proof elsewhere. No duplicated full matrix is needed.
5. Touch evidence accurately describes an emulated coarse pointer and entry tap. List scrolling is `scrollIntoViewIfNeeded`, and other controls use `.click()`; do not claim touch-scroll gesture or physical-device coverage from those steps.

No fixture-isolation or secret-disclosure blocker was found in the reviewed implementation. The gaps above concern what the tests can prove, not an assertion that the current product is broken. Parent retains actual OS-pointer and legacy account/tab regression ownership; this review does not request duplicate tests for those lanes.

## Verification boundary

This pass executed no runtime tests and performed no code changes. Earlier T2 lint/typecheck/Core/Views gates remain separately recorded. Final PASS/FAIL/SKIP/NOT-RUN evidence must come from the rebuilt candidate and updated T3 results.
