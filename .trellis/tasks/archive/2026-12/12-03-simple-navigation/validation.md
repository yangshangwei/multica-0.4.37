# Validation — simple navigation

## Result and limits

W0–W7 feature implementation, documentation and validation are complete. The planned eight navigation journeys plus two identity journeys passed (10/10, zero skips). Full repository verification is **not green**: static, TypeScript and script stages passed; Go artifact fixture admission failed in four packages. This feature changes no Go code. Do not call those failures pre-existing without a same-baseline reproduction. Detailed classification: `research/full-check-failures.md`.

Production Web is a real `next build --webpack` + `next start` candidate. A separate copied `apps/web` directory preserves the other running service's `.next`; shared packages/dependencies resolve to this checkout. Actual Electron loads built renderer/preload through the existing test Main harness. This does not prove packaged Main, installer/updater, or physical touch hardware.

## Executed evidence

| Gate | Result | Evidence |
| --- | --- | --- |
| W0 Core | 2 files, 11 passed | research/w0-core.log |
| W0 Views | 8 files, 145 passed | research/w0-views.log |
| W1 Core/session + hook | 26 + 5 passed | research/w1.md |
| W4/settings/locales | 4 suites, 89 passed | research/w4-w5.md |
| Final sidebar/model follow-up | 2 suites, 104 passed | research/w2-w3.md |
| Final independent review | 7 suites, 120 passed; no unresolved feature finding | research/final-review.md |
| Web/Desktop shell baseline | 15 + 33 passed | research/platform-web.log, platform-desktop.log |
| Full static | 15/15 tasks passed | private make-check-r1.log |
| Full TypeScript | 1,139 files / 14,512 tests passed | private make-check-r1.log |
| Final relevant lint/typecheck | 11/11 tasks passed | research/final-static.log |
| UI export check | passed in full static phase | private make-check-r1.log |
| Script regressions | passed | private make-check-r1.log |
| Full Go race stage | failed, four packages / 225 top-level tests | research/full-check-failures.md |
| Production Web + Desktop builds | passed | private web-build-r2.log, desktop-build-final.log |
| Target product E2E | 8 passed, 0 failed, 0 skipped (5 Web, 3 actual Electron) | research/production-e2e.log |
| Visual review | passed with screenshots and painted hit/size assertions | research/visual-verdict.json |

Private evidence root: `/Users/artisan/.multica/simple-navigation-20261203`. Raw failures remain retained. The first target Web attempt (`e2e-r2`) failed only the final English alias assertion against an earlier build; native passed. Rebuilding the final Web candidate and running all eight cases (`e2e-r3`) passed without retries. One earlier launcher (`e2e-r1`) failed before tests because Make selected a different environment registry; explicit manifest loading corrected it.

The full check exited at its Go phase: its Agent suite, Go vet, later builds and full browser stage were **not run**. Production builds and targeted eight browser cases were executed separately. Default Go output does not provide a trustworthy skip count; do not infer zero skips. Original runtime snapshot and renderer-startup hash predate readiness/final rebuild. `research/acceptance-live-proof.json` separately records actual API PID/commit, Web listener/build root, served renderer equality and preload hash.

## R1–R14 coverage

| Requirement | Canonical proof |
| --- | --- |
| R1 modes/shared state/default/reload | Core/hook/settings tests; both product journeys full→simple→full and reload |
| R2 uninterrupted work | AppSidebar retains creation key/draft; product journeys assert real Tiptap node identity, text and URL; original scope journeys cover scroll/history |
| R3 immediate favorites/order/required | Core normalizer, editor tests; product pin/unpin MCP/Projects and required My Issues |
| R4 reset favorites only | Core/editor tests; product resets favorites while simple and old groups remain |
| R5 searchable discovery | Actual Base UI panel tests; both products search/empty/selected links; Chinese English aliases |
| R6 unpinned current location | Pure route model; products unpin current MCP, preserve URL and select More/actual link |
| R7 owner isolation | Core owner and hook auth/server tests; actual workspace/reload persistence; separate identity acceptance recorded below |
| R8 capabilities | Model/editor unavailable/unknown cases and stored choices; existing product rail gates disabled iterations/triage |
| R9 independent unread | AppSidebar tests include unpinned chat More messages; original native/Web rail verifies positive collaboration unread; no counts summed |
| R10 account boundaries | New simple zero/preview tests assert disabled workspace reads and unchanged mirror; original actual account journeys |
| R11 entity pins | Original pin interaction/recovery unit suites retained; rail native/Web keeps actual pinned destinations/retry/width behavior |
| R12 input/focus | Actual Base UI keyboard/editor tests; both products compact one-dialog transfer/visible focus, 44px hit geometry; native 200% 450×500 CSS pixels |
| R13 platform/localization | Production Web and actual Electron, EN/light and ZH/dark, rail/window-control geometry |
| R14 storage/compatibility | Core bad values/JSON/blocked storage; hook hydration; product legacy groups preserved |

## Reproducibility and concurrent work

`research/acceptance-receipt.json` records changed navigation file hashes and candidate build identifiers. Unrelated editor/modal changes occurred after the accepted build and remain outside this task. The acceptance result certifies these recorded navigation artifacts, not later edits made by other sessions. `research/baseline-status.txt` and baseline staged diff preserve the original worktree inventory; only explicit task-owned paths are eligible for this task's commits.

## Final supplementary evidence

- R7 real authentication: two more product journeys passed, Web and actual Electron, A→B→A through account-menu logout and actual sign-in forms. A restores custom favorites after B starts with defaults; reload preserves both. Native additionally restarts the same profile against a different configured loopback endpoint with the same user UUID, then returns to the original endpoint and restores its preferences. See `research/identity-acceptance.md`, `identity-e2e.log` and saved JSON receipts. This does not claim production Change-server Main IPC coverage.
- Combined product acceptance: **10 executed / 10 passed / 0 failed / 0 skipped**, 6 Web and 4 actual Electron. These are two bounded invocations, not one combined invocation.
- Correcting only artifact test TMPDIR/GOTMPDIR yielded **15 top-level tests passed**, 78 pass events including subtests, zero skip/fail. This confirms that package's original environment admission issue; the full Go race pipeline remains failed and the three remaining packages were not repeated.
- Final source whitespace checks passed. Static checks after review fixes passed 11/11 relevant tasks. Independent review found no unresolved navigation defect.
- No backend/mobile/sync/drag-sort feature was added. No dependencies, push, deployment or release tag.

The feature task closes with the broader repository Go gate explicitly failed due to fixture environment admission. That limitation remains visible in the task archive and commit trailers; it is not silently waived into an all-green claim.

## Local delivery

Feature commit: `132f09e63`. Owned acceptance API/Web/renderer processes stopped; ports18616/13536/5710 verified closed. Test databases, private source copies, logs and screenshots retained. Precommit/postcommit hashes of 454 unrelated dirty files matched (exact count in preservation-check.json); no pre-existing staging was present and none was altered.
