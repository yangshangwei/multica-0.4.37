# Batched visual assessment 01

Date: 2026-12-06. Reviewer: `/root/independent_check`. Scope: Scheme A visual hierarchy against actual run03 production-client screenshots. No source edits, extra detector or tests performed.

## Verdict

92/100, visual pass at threshold90 for the inspected regions. No blocking layout defect or cosmetic change is requested. JSON: `visual-verdict-01.json`.

## Observations

- Current result, judgment basis and actual evidence files share one main surface; the existing action footer stays adjacent and precedes the complete requirements. Discussion retains its separate advisory explanation.
- The primary acceptance action is visually distinct; secondary actions wrap rather than truncate. Native390 uses two rows for the Chinese control group; English uses a stacked right-side group at some split widths. Both remain readable and reachable in the captures.
- Neutral Web and native blue themes follow existing product tokens. Dark screenshots preserve clear foreground/action contrast visually; this review did not perform numeric contrast measurement.
- Actual200% captures show reflowed readable controls, without visible clipping. This screenshot check does not independently establish keyboard correctness.
- Partial-file and503 states expose explicit unavailable/retry copy while preserving the delivery/action reading area. The Web legacy capture keeps unavailable result and basis factual and shows a separate history entry. No fictitious acceptance/empty count is visible.

## Evidence and limits

Reference images: `references/scheme-a-desktop.png`, `references/scheme-a-mobile.png`. They are design direction, not product acceptance evidence.

Viewed actual files (relative to `research/browser-run-03/`):
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-pending-zh-Hans-light-wide-result.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-pending-zh-Hans-light-wide-actions.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-pending-zh-Hans-light-narrow-actions.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-pending-en-dark-actions.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-pending-en-200-percent-actions.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-controlled-evidence-partial-zh-Hans.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-controlled-evidence-read-503-en.png`
- `collaboration-detail-journ-33847-ission-and-exact-acceptance-chromium/web-simulated-legacy-evidence-zh-Hans.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-pending-zh-Hans-light-wide-result.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-pending-zh-Hans-light-wide-actions.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-pending-zh-Hans-light-narrow-actions.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-pending-en-dark-actions.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-pending-en-200-percent-actions.png`
- `collaboration-detail-journ-9500c-ission-and-exact-acceptance-chromium/desktop-controlled-evidence-read-503-en.png`

The captures are intentionally scrolled to results/actions. The current-card title/metadata at its top and completed history-summary/empty states are not established by this batch. Desktop partial-file/legacy images were absent in run03 and are not claimed as inspected. The full run03 journey failed; no functional pass is inferred.

## Independent focus-fix source review

Read `workflow.tsx` callback-ref correction after the original owner implemented it. It records focus only if the exact outgoing recovery control is active; deferred recovery uses the existing lost-focus-only helper and requires the same identity, visible owner, connected replacement and no hidden/inert/disabled state. A live unrelated focus prevents restoration. No new mutation or feedback copy is introduced. The paired focused/already-moved regressions match this boundary. No source blocker found; actual rebuilt Web/Electron proof of the reported BODY focus regression remains mandatory.

Only task research was written. Main owns the `.omx/state/.../ralph-progress.json` projection because this review was restricted to task research.
