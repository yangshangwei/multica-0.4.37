# Final delivery evidence check

Date: 2026-12-05 (Asia/Shanghai). Independent read-only review of the final test source, evidence JSON, run logs and updated Views/Core contracts. No product, test or spec files changed by this pass.

**Verdict: PASS for the approved Web/macOS Electron scope; no new product blocker found.** Previous four assertion findings are resolved: rendered focus-border color/width/style is asserted, invitation POST count is exactly one, SourceAction success requires HTTP 200 `participant_removed` plus authoritative roster absence, and row-menu/confirmation keyboard paths use actual Enter/Escape.

## Verified run results

| Evidence | Result | Interpretation |
| --- | --- | --- |
| `artifacts/qa/participants-a-20261205/web-delivery.log` | PASS 3/3 | Final production Web visual matrix and both business/lifecycle journeys |
| `web-delivery/.../web-visual-evidence.json` | PASS 12/12 cells | 1360/390/320 × en/zh-Hans × light/dark; actual geometry, coarse touch actions, contrast and focus |
| `native-participants-confirmed.log` and its evidence JSON | PASS 1/1 | Real Electron renderer/preload, Paper locale/theme matrix, 200% zoom, reduced-motion content, keyboard and issue isolation |
| `legacy-desktop.log` | PASS 2/2 | Existing account/tab/popout/viewer/server regressions extended with open-roster preconditions |
| `legacy-web.log` | PASS 2/2 | Existing workbench/handoff/revocation and stale lifecycle regression |
| `s3.log`, `drawer.log` | PASS 1/1 each | External removal/governance and actual Electron drawer/roster dismissal |
| `final-core-tests.log` | PASS 64/64 | Canonical current authority, original-key recovery, receipt validation and access fences |
| `final-views-tests.log` | PASS 219/219 across 8 files | Workflow, detail/source composition, locale and existing popup lifecycle regressions |
| `native-os-pointer-evidence.json` | PASS, observed native actions | Root CUA screenshot-coordinate clicks on uniquely identified task-only macOS app; entry, close and row menu observations |
| `native-os-pointer-isolated` hold coordination | FAIL (840-second release wait) | Coordination timeout; separate CUA observations remain valid. No post-release automated final screenshot exists for this run. Do not relabel this harness run as passing. |

Earlier failing geometry/motion/harness runs remain recorded and are superseded by specific final candidate results, not erased. Final focus evidence uses the actual border (minimum contrast 3.829); the lower-opacity outer ring is recorded separately.

## AC coverage map

PASS below means supported by the listed combined canonical/component/real-app evidence. It does not mean every subcondition was rerun independently on every platform.

| AC | Status | Principal evidence / boundary |
| --- | --- | --- |
| 01 | PASS | Detail composition assertion and final Web/Electron captures: one entry after handler, no old workflow roster block, wrapping preserved |
| 02 | PASS | Final expanded12-cell matrix directly measures requirements and formal-result document coordinates atomically before opening, after opening and after closing: every displacement is0px. Normal desktop popup does not overlap the primary button. |
| 03 | PASS | 12-cell real 20-person matrix: viewport/document/popup bounds, internal scroll and reachable close/add; no horizontal overflow |
| 04 | PASS | Real roster verifies creator/handler one row, two same-name IDs, external and unavailable facts; source review verifies display-only labels |
| 05 | PASS | Bilingual real Workflow source-member summary tests; actual post-removal source-member read/comment journey; no duplicate role summary in implementation |
| 06 | PASS | Real cold reads/count20 assertions; Query-backed component state table covers no fabricated count, refresh/error/mismatch suppression and actual empty |
| 07 | PASS | Header→existing invite form, exact one POST and real receipt; form survives breakpoint; component cancel/declined-handoff focus and current authority gates |
| 08 | PASS | Canonical Core removal authority matrix, old-server/read-only component gates and real legal removal; unavailable row retains same guarded menu |
| 09 | PASS | Bilingual truthful confirmation tests, real stale-revision refusal preserving captured observation, source-membership continuation and handler return |
| 10 | PASS | Query-backed Workflow initial loading/error/retry/empty/refresh/stale cases plus actual refresh in matrix |
| 11 | PASS | Actual committed POST response-loss → same-key GET, one POST, confirmation retained and normal resend disabled; Core absent/malformed receipt regressions |
| 12 | PASS | Core authority/late-response fences; existing real external removal/revocation journey; actual source-member independent read/comment remains |
| 13 | PASS | Real Web/Electron Enter row-menu→confirm→Escape→stable trigger; successful removal target disappearance returns to entry; real SourceAction cancellation leaves outer dialog |
| 14 | PASS within tested scope | Coarse emulated target measurements/actions, long bilingual names, actual Electron 200% zoom and reduced-motion task content. Shared backdrops retain documented brief opacity fades. Physical-device/swipe proof not claimed. |
| 15 | PASS | Real breakpoints preserve invitation and dispatched removal; component cancels pending/hidden surfaces; real Electron issue/viewer/server/retained-tab boundaries and no revival |
| 16 | PASS | 12 Web cells + four Paper Electron cells; separately observed macOS CUA native entry/close/menu clicks. Windows/Linux and installed production Main are not claimed. |
| 17 | PASS | Actual source Table Priority→real SourceAction preserves original nodes/input, blocks pending Escape, closes only on200 removal and leaves unsent title untouched; existing Workflow/detail/run-navigation and legacy account history/scroll tests protect adjacent behavior |

## Remaining limitations, not hidden failures

- Native acceptance is macOS controlled Main with real renderer/preload/appearance/routing, not packaged installer/updater, provider agents or other operating systems.
- Narrow interactions are Chromium touch emulation; scrolling is programmatic reachability, not physical swipe/device testing.
- The strict GET-only removal policy intentionally retains a pending request if its original receipt never exists. No new resend/discard flow was added. This accepted design consequence is documented in Core spec.
- Shared primitive backdrop fades remain short opacity transitions; task popup/menu/confirmation animation and Sheet movement are disabled under reduced motion. Do not claim every shared primitive animation is globally disabled.
- Root's CUA Escape attempt had no confirmed native AX transition and is not counted. Automated real-browser keyboard coverage independently passed.
- The isolated native hold timed out before release; initial ready capture exists, final post-release capture does not. The standalone automated native matrix passed, and the root's direct OS click observations satisfy the entry/close requirement independently, so rerunning the hold solely to change its label is unnecessary.

## Record synchronization

Updated Views/Core specs match the delivered participant ownership, snapshot, responsive, focus and remove-only recovery contracts. Parent `implement.md` contained stale final prose saying all tasks remained planning at review time; parent was notified to update lifecycle/checklists during closeout. Parent owns final commits, archival, environment cleanup and user-facing evidence links.
