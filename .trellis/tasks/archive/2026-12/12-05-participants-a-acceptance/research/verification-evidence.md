# T3 running verification evidence

Date: 2026-12-05 Asia/Shanghai. Implementation and review complete in T1/T2; this file records actual real-app checks, not planned claims.

## Candidate and ownership

Password task allocation: `check-20261205102800-81691`; API 18572, production Web 13492, built Desktop renderer 5666. Root owns build/source provenance and native OS pointer input. Existing user previews are untouched.

T3 writes only `e2e/fixtures/collaboration-business-scenarios.ts` (shared removal selector), `e2e/collaboration-drawer-pointer.spec.ts` (explicit participant close/focus), and new focused `e2e/fixtures/collaboration-participants.ts`, `e2e/collaboration-participants.spec.ts`, `e2e/collaboration-participants-native.spec.ts`. Other concurrent test/Core/server changes are not this agent's work.

Twenty real synthetic password accounts are retained in the task-private 0600 fixture under ignored `.multica/participants-a-registry/participants-context`. Each participant is invited via the actual API with fresh revisions. Source membership uses the actual share-link join. One exact task-created account is disabled through the checked isolated database to exercise unavailable rendering. No personal accounts/provider sessions are used.

## Actual runs so far

| Run | Result | Meaning |
| --- | --- | --- |
| Playwright list | PASS, 4 cases collected | Parsing/discovery only; not runtime acceptance. |
| `web-participants-01` | FAIL, 3 cases | One genuine layout defect (first roster success increases trigger36→38 and shifts requirements2px); two harness expectations corrected (raw omitted write_context, nested alert hides outer dialog from role queries). |
| `web-participants-02` | 2 PASS, 1 FAIL | Real invitation/source permission/refusal/recovery journey and real source quick-edit lifecycle passed. Matrix still fails strict no-shift assertion; no tolerance weakening. |
| `geometry-diagnostic` | PASS, diagnostic only | At1360, popup843→1243 overlaps primary1097→1303. End anchor predicts638→1038 and avoids it; root owns corrective product patch. |

The two passing real Chromium journeys prove:

- Header Add hands off to the existing form; selected recipient/form node survive crossing768; server returns participant_added and handler is unchanged.
- Actual source member loses participation while read/comment survive; a real discussion comment succeeds afterward.
- A removal selected before another invitation preserves the original revision and receives409; confirmation stays, ordinary confirm is disabled.
- Actual removal POST is forwarded and committed, response deliberately lost, confirmation remains with one recovery; crossing breakpoint preserves it; GET of the exact original key returns the same receipt; only one POST; handler returns to initiator.
- Actual source workspace Table Priority edit opens SourceCollaborationActionDialog. Original outer/form/input handles and typed text survive removal cancellation. Pending removal disables Cancel and Escape does not dismiss the original outer DOM; successful receipt closes it. Unsent edit title was never submitted.

## Remaining

Rebuild corrected candidate, run12 Web locale/theme/size cells, actual Electron Paper locale/theme/200%/reduced-motion/isolation checks, and root-driven native pointer handoff. Parent owns existing S3/drawer and legacy account/tab regression evidence. No screenshots or no-shift/native/contrast claims are marked passing until these runs succeed.

## Corrected candidate: real Web matrix

`web-matrix-final`: PASS, 12/12 cells (1360/390/320 × en/zh-Hans × light/dark), one Playwright case in39.6s. Each cell proves lazy initial read, real20 snapshot including unavailable account, unique IDs with duplicate names, unchanged requirements document coordinates, viewport/no horizontal overflow, bounded internal scroll, reachable footer, refresh and close, and long-name removal cancellation/focus. Narrow cells use actual Chromium touch taps for entry, refresh, close, row menu, removal choice and cancel; they are emulated touch, not physical-device proof. Desktop cells open via keyboard and operate row menu/confirmation via Enter/Escape. List scrolling uses programmatic scrollIntoView and proves layout/reachability only, not a physical swipe.

Rendered normal/muted/destructive text ratios and actual focused border colors are computed after painting, including oklch conversion/alpha composition. Minimum across cells: normal15.93, muted5.91, destructive5.55, focus border3.83. Border width/style and :focus-visible are asserted; the half-opacity outer ring is separately recorded, not mislabelled as the tested>=3 border.

`web-participants-final`: stronger real business cases PASS2/2; header invitation asserts exactly one POST; source removal waits for200 participant_removed and verifies authoritative roster absence. Its matrix failure preceded the final narrow header fix and is superseded by the successful final matrix, not erased.

## Native candidate observations

`native-participants-01` and `native-participants-02` each rendered and captured the four actual Electron Paper locale/theme cells plus true200% webContents zoom. Those checks passed before reduced-motion assertion. The complete native cases are FAIL until the remaining reduced-motion defect is fixed: media matches reduce=true but popup animation remains enter/0.1s and transition0.1s. Evidence under native-participants-02/.../reduced-motion.json. Root owns corrective product classes and rebuild; do not label the overall native suite passing yet.

Fixture login correction: early diagnostic03 hit the existing10/account/5-minute login limiter after repeated per-cell logins. Visual contexts now reuse storageState from one genuine password login stored in the private0600 fixture; no limiter bypass or server setting change. Missing raw write_context is accepted as no context; nesting hides outer dialog from accessibility roles, so busy retention uses actual captured DOM handles. A43.999969px transform rounding artifact is rounded to3 decimals after settle, preserving the44px requirement.

## Final delivery candidate

- `web-delivery`: PASS3/3 in56.0s against the final production Web. Includes all12 matrix cells and both real business/lifecycle cases after final motion-class changes. This supersedes earlier runtime failures with explicit corrective evidence, without deleting failed runs.
- `native-participants-confirmed`: PASS1/1 in21.7s. Four locale/theme Paper captures, actual200% zoom, task popup/menu/confirmation reduced animations (`none`), Sheet `transition-property:none`, keyboard row-menu→confirmation→Escape→stable trigger, exact no-drag boundary, issue-switch no revival, zero page errors/daemon starts.
- Shared AlertDialog backdrop retains its existing100ms fade and Sheet backdrop its150ms opacity transition. Recorded raw properties separately; task content has no motion under reduced preference. No assertion pretends a dormant transition duration alone is active motion.
- Original native hold could not be uniquely targeted by root CUA because the bundle identifier matched the user's existing preview. Root released it without clicking the wrong window. A task-private copied Electron app with a unique bundle identity launched successfully using a new explicit optional test-helper `executablePath`; actual renderer/preload/source remain unchanged. Root owns OS pointer result, separately from the held-run fixture.

The shared helper extension is test-only: `openDesktop(profile, { executablePath? })` defaults to the unchanged repository-installed Electron. No product dependency or installed user app modification.

## E2E static validation

- PASS: direct strict `pnpm exec tsc --noEmit --strict --skipLibCheck --moduleResolution bundler --module esnext --target esnext --jsx react-jsx --esModuleInterop --allowImportingTsExtensions` over the three new E2E files. Imported helpers are checked. Initial native browser-global type assertion errors were corrected; final log `e2e-typecheck-final.log` is exit0.
- PASS: ESLint using the repository base rules through a temporary root config over the three new files and changed native helper, exit0 with no findings. Only the production dependency-boundary rule was disabled in that temporary E2E-only config because fixtures consume root dev dependencies; the temporary file was removed. An earlier package-cwd attempt ignored outside paths and is explicitly not counted as lint proof.
- PASS: focused Playwright discovery and task-owned tracked whitespace check. Runtime results remain separate from these static checks.

## Native OS pointer result and hold timeout

Root completed actual macOS CUA screenshot-coordinate clicks against the uniquely identified copied app (`ai.multica.participants-acceptance`, title `Participants A native pointer 09505002`). PASS evidence is `artifacts/qa/participants-a-20261205/native-os-pointer-evidence.json`: entry opened the real three-person popup; close removed popup and focused the trigger; row more opened its named menu; close removed menu+popup and returned focus. No destructive submission and no clicks in the existing user preview occurred. CUA Escape produced no confirmed change and is not claimed; real automated Chromium/Electron keyboard checks passed independently.

The optional `native-os-pointer-isolated` **hold coordination test FAILED** its840-second release-file wait immediately before root released it. Its finally closed the owned app/profile. This does not negate separately observed OS click assertions, and it is not reported as a product failure or a passing harness run. Initial native-ready compositor screenshot exists; the post-release automated final screenshot was not captured. The ordinary automated native acceptance case remains PASS. Preserve this distinction in final delivery.

All T3 test/helper writes are released. No services stopped or rebuilt by this agent; parent owns environment lifecycle, specs, final review/commits/task closure. No physical phone, Windows/Linux, installed production Main/updater or provider-agent execution acceptance is claimed.

## Final AC-02 completeness check

The reviewer requested explicit formal-result geometry, not only requirements. The existing12-cell test now atomically samples both `#description` and `#delivery` document-space y at baseline, roster open, and roster closed. Three consecutive stable layout samples precede opening; all four per-cell deltas must remain<=1px. This avoids mixing an early requirements sample with a later result sample while unrelated initial reads settle. Menu input also waits for enabled state and completed popup painting; no forced click or relaxed layout tolerance.

| Run | Result | Evidence |
| --- | --- | --- |
| `web-layout-complete` | FAIL | Formal-result open/close deltas were0 across12 cells; the first requirements baseline raced initial layout and one touch menu timed out. Preserved as failed diagnostic, not acceptance. |
| `web-layout-complete-final` | PASS,12/12 cells,1.4m | Atomic stable baseline; requirements and formal-result open/close maximum shift all0px. Same size/locale/theme/contrast/touch assertions retained. |

`web-matrix-summary.json` now includes `documentShiftBySectionAndPhase.description.{open,closed}` and `.delivery.{open,closed}`, each0, and points to the complete layout run. Prior `web-delivery` full3 business pass remains separately retained and valid. No product code or new test case added for this completeness increment.

## Affected shared-helper consumer regression

PASS2/2 in2.7m: existing `collaboration-four-role-acceptance.spec.ts` cases selected by `four real roles complete|retains seven additional`, using the same isolated password environment, explicit `E2E_FOUR_ROLE_ACCEPTANCE=1`, and fresh task-private `four-role-context`. The first preparation-owning case passed the complete handoff/information/revision/exact-V1-return/V2-acceptance chain; the second retained seven lifecycle/permission samples and exercised the changed shared participant-removal helper. Four additional synthetic accounts and their retained fixtures remain only in the task database/private directory. No credentials are in report artifacts.

Log/output: `artifacts/qa/participants-a-20261205/four-role-helper-regression.log` and `four-role-helper-regression/`. No cases skipped. The unrelated concurrent-actor third case was not requested or run. Final incremental strict TypeScript check after AC02 test change passed (`e2e-layout-typecheck-final.log`, exit0).

T3 writes fully released after these checks; no live test processes or native windows remain owned by this agent. Parent may proceed with final records/commit/archive and task-only service cleanup.
