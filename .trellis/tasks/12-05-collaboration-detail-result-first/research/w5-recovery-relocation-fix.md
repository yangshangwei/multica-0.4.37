# Recovery focus after realtime completion

## Observed failure

Production run03 reached exact acceptance on Web (Electron stopped earlier in its controlled metadata-read scenario), committed the completion POST, lost its response, and retained one visible original-result recovery control. The diagnostic showed BODY focused, an initially disabled acceptance opener, and no acceptance opener after completed state arrived. Unlike source-comment preparation, no valid original opener remained.

## Reproduction and cause

Added paired regressions using the real Workflow dialog, actual Query/mutation and durable pending request, with Chromium-style popup exit animation and focusout on removing focused DOM. First Escape returns focus correctly to recovery in the current-delivery footer. The subsequent realtime completed projection relocates the exterior feedback to the top Workflow region, detaching that focused button. The stable controller survives, but DOM focus falls to BODY.

Before fix: focus-stayed case failed; user-moved-to-another-control case passed (`w5-recovery-relocation-red.log`). This isolates relocation after modal return rather than initial Base UI close behavior.

## Minimal repair

Only Workflow's existing explicit recovery ref changed to a stable callback ref. When the exact currently focused recovery button detaches, reuse the existing `recoverFocus` helper to resolve its replacement after commit. Require the same full owner identity, visible owner, connected/enabled replacement outside hidden/inert ancestors. The helper refuses to steal focus from a live control. Ordinary opener-first return, Base UI's close lifecycle, discussion navigation, mutation/drafts, permissions and requests are unchanged.

## Verification

- Workflow and SourceBridge with one worker: **59 tests passed, zero skipped**. Includes paired relocation/no-steal, original comment opener through popup exit, exact acceptance, unknown original GET recovery, and prior footer-loss tests (`w5-recovery-relocation-green.log`).
- Changed Workflow production/test ESLint: passed.
- Views typecheck: passed, exit 0.
- `git diff --check`: passed.
- Real production Web/Electron verification still requires rebuilt candidate and new run. Run03 remains failed evidence; this document does not relabel it.
