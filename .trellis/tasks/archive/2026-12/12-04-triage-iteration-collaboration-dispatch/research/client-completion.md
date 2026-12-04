# Client completion pass

Continuation date: 2026-12-04. Work is confined to the approved isolated worktree. This report covers the client layer, not backend authorization or complete product acceptance.

## Change boundary and fixes

The first-pass implementation had durable operation storage but lost the only recovery entry after a committed conversion reclassified the source task and the application shell reloaded. It also cleared edited recipient/acceptance state on any options error, including a temporary 503.

- `packages/core/collaboration/conversion.ts`: distinguish confirmed source-content denial from temporary unavailability using the existing per-QueryClient access epoch owner. Only a successful current Options read restores denied authority. Preserve original content-free requests. Discover unresolved records strictly within current server/account identity for shell recovery. Reject cursor loops in material and preparation file page chains.
- `packages/views/collaboration/conversion-overlay-host.tsx`: a fresh shell restores the current identity's oldest unresolved conversion. Closing retains a visible recovery control; it does not automatically reopen or send. A source view already reclassified as collaboration no longer hides the original request.
- `packages/views/modals/registry.tsx`: account shells mount that same recovery owner, including when source-workspace access has disappeared. The mounted source-loss account regression verifies no old materials, a disabled content-navigation control and successful content-free receipt recovery.
- `packages/views/collaboration/conversion-form.tsx`: retain user selections on temporary Options failure while disabling writes; hide/clear them on confirmed authority loss. Explain actual eligibility blockers and display localized field attribution for durable server refusals.
- Canonical regressions live in `packages/core/collaboration/conversion.test.ts` and `packages/views/collaboration/conversion-form.test.tsx`. No new dependencies, API fields, database changes, alternate conversion flow or ordinary-write fallback.
- First complete Views run exposed missing existing-test boundaries: `issue-detail.test.tsx` now gives its ApiClient double the real `getSessionScope()` method; registry business suites isolate `CollaborationConversionOverlayHost`, whose real owner/recovery remains exercised by the mounted conversion tests.
- The platform screenshot identified the closed-recovery button overlapping the chat launcher. The container now uses the established `above-chat-launcher` clearance utility; the platform lane owns wide/narrow Web/Electron re-verification after rebuild. See `.omx/state/dispatch-completion/ralph-progress.json` for the preserved revise verdict.
- Platform historical-content acceptance then found an inherited information-discussion bug: when no information request existed, `undefined === undefined` selected an ordinary other-author comment as an information reply. The coordinator approved a one-expression guard requiring an actual `requestId`. `information-discussion.test.tsx` now covers absent/null associations; all existing genuine thread tests remain. Backend identities were correct and unchanged.

The original transient-error, missing-recovery, cursor-loop and invisible-field-refusal failures are retained under `.artifacts/dispatch-completion/client/`. The missing-access-query function failure belongs to the new supporting unit contract; the mounted regression independently demonstrated the pre-fix product behavior.

## Coverage map

| Requirement | Client evidence | Boundary |
| --- | --- | --- |
| V01 / AC6 original-key close/reopen/reload | Core durable operation tests; mounted unknown-close/Escape test; new full-shell reload after source reclassification test recovers same key with one POST | Platform lane must run actual lost HTTP response/reload |
| V02 / AC6 late success | Mounted pending-close and late-success test, global shell reclassification test | No forced navigation or auto-reopen |
| V03 / AC5/6 cancel | Core advance/cancel identity recovery and unknown-commit blocking; UI only exposes cancel with no pending operation | Transaction races belong to backend |
| V04–V06 / AC1/2/4/8 | Self-dispatch happy path, four truthful iteration preservation/join branches; existing account picker/schema guards | Distinct recipient formal acceptance and real counts belong to platform/backend |
| V09 / AC1 | Complete shared acceptance controls and schema/date/iteration validation; named durable field refusal now visible | Server reference/permission validity remains authoritative |
| V10–V11 / AC5 | Schema totals and 32+3 readiness; complete page chain checks; new cursor-cycle refusal; mounted material-conflict review | Full file bytes/ACL and content-change matrix belong to backend/platform |
| V12–V14 / AC5/6 | Canonical absent/incomplete/rejected/exact-target tests; transient error classification; confirmed-denial content cleanup; late credential fence | Strict actual transport is tested with real ApiClient/fake fetch; database receipts separate |
| V15 / AC7/8 | Missing capability disables controls; existing-collaboration source action tests; new visible active-execution blocker | Pinned old-server/client product acceptance separate |
| V16–V17 / AC3 | Existing creation-form new-draft prefill / explicit no-iteration preservation / explicit apply-this-period regression; full original creator fields and retained upload/request tests; iteration-page wiring tests | Real iteration creation and formal delivery belong to platform |
| V20 / AC6/8 | Core A→B→A server/account/session checks, late-response fence, no-send storage failure and final-checkpoint failure; scope discovery cannot see B/another server's record | Real account/server switch browser/native verification separate |
| V21 / AC6/8 | Strict Go/TS fixture parsing, exact transport target/header, unsafe version/missing capability/identity failures | Same shared fixture must also pass backend integration |

## Verification in this continuation

All commands below ran from the implementation worktree. Reports are relative to that root.

| Command | Result | Evidence |
| --- | --- | --- |
| `pnpm --filter @multica/core typecheck` | pass | `.artifacts/dispatch-completion/client/core-typecheck-r01.log` |
| `pnpm --filter @multica/core lint` | pass | `core-lint-r01.log` in same directory |
| `pnpm --filter @multica/views typecheck` | pass | `views-typecheck-r01.log` |
| `pnpm --filter @multica/views lint` | pass, 0 errors / 28 existing warnings | `views-lint-r01.log`; warning count matches prior baseline |
| Core full Vitest JSON report | 360 files, 4,994 passed; 0 failed/skipped | `core-full-r01.json` and `.log` |
| Views conversion/creation/iteration/triage/issue-action suites | 6 files, 176 passed | `views-targeted-r01.log` |
| Views full suite r01 | 7,924 passed / 106 failed | `views-full-r01.json`; diagnosed missing API mock session method and registry test host boundary, plus independent failures |
| Views full suite r02, `--maxWorkers=4` | 7,996 passed / 34 failed | `views-full-r02.json`; all missing-session/provider failures resolved, remaining mostly five-second timeouts under concurrent machine load plus existing MCP exact-class mismatch |
| Source-loss account shell and registry regression | 3 files, 19 passed | `account-shell-r01.log` |
| Desktop typecheck after explicit nullable return | pass, both node and web TS projects | `desktop-typecheck-r01.log` |
| MCP full suite after baseline fixture correction | 1 file, 61 passed | `mcp-corrected-r01.log` |
| Information-discussion full suite after platform reproduction | 1 file, 10 passed | `information-label-r01.log`; original red preserved separately |

pnpm emits the existing warning that the package.json `pnpm` field is no longer read by the installed version. No dependency/toolchain configuration was changed in this pass.

The MCP mismatch was reproduced separately on the fixed baseline checkout, where both `mcp-tab.tsx` and its test match the pre-task bytes. `mcp-baseline-red-r01.log` preserves the failure. The current dialog already uses `max-h-[calc(100dvh-2rem)]`; only the old test's `max-h-[88vh]` assertion was updated in `packages/views/settings/components/mcp-tab.test.tsx`. Its flex/scroll/footer and external form-submit binding assertions remain intact. This is a fixture correction, not a product layout change.

Views full r02 retains 34 failures, mostly existing tests exceeding their original5-second limits under concurrent verification load. This is not recorded as a pass. The affected targeted suite's earlier176 passes likewise do not replace a final full run. Coordinator requested a serial full run after builds complete; no timeout threshold has been relaxed.

Serial full r03 started after the r02 build CPU was released. While it was in flight, the separately reproduced information-discussion defect required the above guard fix; the complete ten-test affected suite was rerun after that fix. Do not describe r03 alone as a frozen final-source run. Its eventual inventory plus the bounded changed-component rerun must remain explicit.

### Coordinator handoff while serial full run remains active

At the coordinator's request this lane is releasing its agent slot for independent review; the Views process is **not stopped** and its result is not assumed.

- Native exec session: `63313` (this child owns the tool handle; parent can inspect files/process).
- Vitest PID observed: `68609`, parent `68590`; exact command below. Verify current identity before any process action.
- Working directory: `/Users/artisan/.codex/worktrees/triage-collaboration-dispatch/multica-0.4.37`.
- Command: `pnpm --filter @multica/views test --maxWorkers=1 --reporter=json --outputFile=../../.artifacts/dispatch-completion/client/views-full-r03.json > .artifacts/dispatch-completion/client/views-full-r03.log 2>&1`.
- Terminal report expected at `.artifacts/dispatch-completion/client/views-full-r03.json`; raw log in matching `.log`. Neither path existed with a terminal result at handoff. Do not confuse prior r01/r02 failures with this pending run.
- Coordinator owns terminal JSON reconciliation, any additional failed-case diagnosis and final compatibility replay on rebuilt r03 clients. Earlier r02-build compatibility passes remain historical evidence.

Final unresolved client acceptance boundaries: full Views terminal result; live platform no-request historical-comment label regression after rebuild; wide/narrow recovery-button clearance after rebuild; final compatibility replay if r03 client source differs. Actual permissions, race matrices, native downloaded bytes, notice/count uniqueness and complete human delivery stay with backend/platform owners. Client source changes are stable at handoff.

## Integration handoff

Product edits were reported to the coordinator and platform lane before final builds. The platform lane owns actual production Web/native Electron lost-response recovery, three-entry journeys, historical file download/revocation and formal delivery. The coordinator owns final source fingerprints, compatibility, independent review and documentation/spec updates. This report does not count prototype assertions or mocked UI assertions as final product acceptance.

## Pinned compatibility lane

The coordinator expanded this lane to own `e2e/collaboration-conversion-compatibility.spec.ts` after the client implementation. It uses actual production Web and APIs, distinct synthetic password actors, and `TestApiClient` with import-time API origin selected per direction. Each fixture checks both configured and actual database identity before writes. No browser response mocks are used.

- Pinned baseline commit: `1896a718123926034c34ca1e1c38fff012854227` in `/Users/artisan/.codex/worktrees/dispatch-compat-baseline/multica-0.4.37`.
- Old API `18381`, database `multica_dispatch_compat_old_20261204_r01`; new client `18384` points at it. Old client `18382` points at new API `18371`, whose database is `multica_dispatch_20261204_web_r01`.
- Runtime/build identity: `.artifacts/dispatch-completion/compatibility-{baseline,processes,health-r01}.json` and coordinator's `runtime-proof-r01.json`. Old writers never use the converted candidate database.
- `python3 .artifacts/dispatch-completion/run-compat.py new-client-old-server --output=.artifacts/dispatch-completion/compat-new-old-r01`: **1 passed**. Actual ordinary title editing, unavailable conversion controls, plain triage acceptance and zero execution.
- `python3 .artifacts/dispatch-completion/run-compat.py old-client-new-server --output=.artifacts/dispatch-completion/compat-old-new-r02`: **1 passed**. Actual old-client original-link bridge/reload, ordinary PUT refusal with 409 `unsupported_collaboration_action`, exact conversion receipt read, and unchanged legacy creation contract/receipt replay/read. The first driver used PATCH, which is not the ordinary update method, and received405 before exercising the fence; that failed r01 is preserved.
- Receipt limit: the legacy-format creation receipt in this compatibility test was created on the candidate using the unchanged old protocol. Pre-upgrade historical byte preservation is proved by migration tests, not by this browser test.

Both directions were rerun after the coordinator's final r02 rebuild and runtime proof: **new-client-old-server r02: 1 passed; old-client-new-server r03: 1 passed**, zero skips. Logs: `.artifacts/dispatch-completion/compat-new-old-r02.log`, `compat-old-new-r03.log`; screenshots reside in the correspondingly named output directories. These final runs include the account-shell recovery/launcher-clearance code and explicit nullable return annotation. `runtime-proof-r02.json` binds the candidate build and APIs; the pinned old artifact is unchanged.

The type annotation explicitly preserves `ConversionOperationRecord | null` across consuming app TypeScript configurations; Core's unchecked-index setting had inferred a different return type from Desktop's. No behavior was loosened to accommodate app compilation.
