# Resumed final scope review

Reviewer: `final_scope_check` (`trellis-check`), 2026-12-01 Asia/Shanghai.

## Result

No new concrete product blocker was found in this review. The approved human-delivery and permanent shared-execution retirement boundaries remain represented across server/service/SQL, daemon/CLI, Core/Views, CI and delivery documentation. This is a scope review and independent static-check result, not a declaration that the final repository gate or deployment has passed. Root owns the remaining gate, evidence consolidation and task completion.

The existing `make-check-03.json` is terminal, **exit 2**, ending at `2026-11-30T18:44:22.363Z`. It must not remain described as running or be counted as a completed gate. Root has inspected its failure inventory and is coordinating the corrected environment and retained E2E repairs; this review did not modify those tests or private environment files.

## Review coverage

Loaded the native Trellis check context and its saved hook output, task PRD/design/implementation plan, all three implementation reports, final acceptance audit and regression evidence. Loaded affected server, Core, Views, Desktop, Web and Docs spec indexes and followed the relevant human-delivery, identity, docs-bundle and cross-layer contracts. The changed tracked scope at review start was 760 files, predominantly retired implementation/test deletion; pre-existing untracked artifact snapshots were not treated as task changes.

Reviewed the critical retained and retired paths rather than treating a search hit as proof of a reachable capability:

- **Shared producers:** no non-test service call to `CreateCollaborationCommand`, `CreateCollaborationExecutionGroup`, `CreateCollaborationRun`, `CreateCollaborationAttempt` or `CreateCollaborationBusinessCapability` remains. Similarly named HTTP methods for old output/handoff routes are authenticated retirement or immutable receipt boundaries; they are not those SQL producers.
- **Launch authority and recovery:** Claim/Permit validate managed identity then refuse with the permanent retirement code. The daemon dispatch method returns false; `Runner.Run` requires an original retained ledger and only converges nonlaunch/proof states. Host recovery sends original launch termination, sealed proof and immutable recording recovery; no current claim/permit/launch is issued. Unknown records retain reservations.
- **Migration 890:** new task policy has no default, execution/host flags are permanently constrained false, waiting work is cancelled, and only affirmative zero-permit/prelaunch facts settle a never-launched run. Reservation/group settlement uses the canonical termination predicate. Historical business tables and event-sequence ownership are retained; downgrade explicitly fails.
- **Human authority and lifecycle:** access depends on authenticated human/current source or participation facts, with creator/handler limits. Legacy AI capabilities remain false. Human workflow/delivery/lifecycle no longer consult shared execution state for completion. Current source members may discuss without inventing participant epochs. Ordinary child/project admission and content-source checks remain separate.
- **Client contracts and drafts:** collaboration writes require the identity-scoped v1 probe. Generic completion-authorization create/revoke for collaboration targets share that probe while ordinary targets keep their existing path. Detail schema makes absent-marker writes unavailable. Retired pending records do not block human actions or auto-replay. Immutable unknown requests preserve their original payload/key.
- **Human comments and retained content:** structured nonempty execution intent is refused in the original transaction before comment creation. The legacy preview returns human recipients and no AI targets. Historical Agent attribution, recorded sources and old run links remain without restoring an execution UI.
- **Independent knowledge and ordinary AI:** automation uses accepted delivery/lifecycle facts and stored historical manual exclusion. The explicit `legacy_knowledge_excluded` DTO avoids conflating the inert old-client policy projection with actual exclusion. Ordinary source/claim checks continue to deny collaboration input while leaving ordinary Agent/Squad execution intact.
- **CI/Desktop/docs:** native recovery gate still requires named unskipped cases; ordinary provider/process/Windows acceptance paths remain. Removed shared-host provisioning is not silently skipped as a successful feature test. Product and offline-upgrade guidance documents permanent retirement, preserved history, old-writer shutdown and unconfirmed termination.

## Mechanical fixes

Only comments and directly related spec descriptions changed during this review; no runtime expression, API contract, test assertion or build configuration changed.

- `server/internal/service/admin_collaboration_gate.go`: replaced obsolete comments describing a future execution reopen/freeze workflow with the actual permanent refusal and legacy request-shape contract.
- `packages/core/collaboration/schema.ts`: corrected the execution-projection comment to match deliberate `transform(() => null)` behavior; the independent human v1 write barrier remains explicit.
- `.trellis/spec/server/collaboration-foundation.md`: added a direct supersession notice for historic queue/resource/gate instructions, including current authorized `410` behavior.
- `.trellis/spec/server/collaboration-preview-wakeup.md`: marked AI grouping/queue sections historical while preserving human preview compatibility and ordinary-parent wakeup.
- `.trellis/spec/server/collaboration-records.md`: distinguished retained child/source/receipt facts from retired run UI and positive dispatch/recording instructions.
- `.trellis/spec/core/frontend/collaboration-workbench.md`: changed obsolete “manual policy” wording to historical knowledge exclusion.
- `.trellis/spec/docs/frontend/docs-bundle.md`: replaced references to deleted resource/execution panels with actual human workflow and retirement owners.
- Server/Core/Views spec indexes: updated the affected delivery, host, knowledge-launch, preview and workbench descriptions so current guidance does not present retired execution as gated-but-available.

Root was notified that these two product-source files were stable at **2026-11-30T21:11:14Z** (2026-12-01 05:11:14 Asia/Shanghai). All subsequent reviewer writes are this report only. A comment-only source timestamp change should not be represented as a new behavioral regression fix.

## Independent verification

Receipts and logs are under `.context/collaboration-human-delivery/`.

| Command / evidence | Observed result |
| --- | --- |
| `pnpm typecheck` — `resume-review-typecheck.{json,log}` | PASS, exit 0; 9/9 tasks (3 cached), 1m40.877s |
| `pnpm lint` — `resume-review-lint.{json,log}` | PASS, exit 0; 6/6 tasks (3 cached), 27 existing Views warnings, zero errors |
| `pnpm --filter @multica/core exec eslint collaboration/schema.ts` — `resume-review-final-comments-lint.{json,log}` | PASS, exit 0, after the comment correction |
| `gofmt -l server/internal/service/admin_collaboration_gate.go` | No files emitted after the comment correction |
| `git diff --check` | PASS after reviewer edits |

The full independent lint/typecheck preceded the two comment-only edits; the final changed-file lint and gofmt/diff checks followed them. No database suite, real agent CLI, commercial model or browser was started by this reviewer. Existing business evidence was checked through the prior reports/receipts; expensive suites remain root-owned and were not redundantly re-executed here.

## Findings not fixed / remaining limits

- The failed final `make-check-03` gate remains a completion blocker until root records the corrected final result. This is not a newly found product defect from this review.
- Repo-wide `knip` was already recorded as failed with artifact snapshot and unrelated unused-file noise. It was not rerun or broadened into unrelated cleanup, and must not be reported as passing.
- Installed full production Main/installers, real released old binaries, Linux/Windows native execution and production inventory are outside the locally established evidence. This review does not convert contract tests or controlled macOS Electron evidence into those claims.
- Older detailed execution specifications retain historical text under explicit supersession notices. Their presence does not authorize reimplementation or reopening; the current human-delivery contract is authoritative.

No unaddressed in-scope product finding remains from this reviewer.

## Final narrow follow-up: gate repairs and source boundary

Root requested a read-only follow-up while `make-check-04` was in the service race phase. No source, configuration or test edits were made and no test, database or browser command was run for this follow-up. The only write is this appended review note.

**Four E2E repairs preserve their business assertions.** Compared the exact diffs with `research/resume-gate-e2e-repair.md` and their current source contracts:

- G6 selects the mention candidate's actual exact-name `option`. Editor focus, saved mention identity, exact task/comment dispatch target and `/note` non-dispatch checks remain.
- Diagnostician expects the current built-in `Version: 2`. Workspace skill/agent customization, concurrency, autonomy and second-copy assertions remain.
- Workspace rename selects the stable `Switch workspace` button and now checks its visible text and accessible description before reload and after cleanup. The PATCH result and reloaded persisted textbox checks remain.
- Compact inbox navigation uses the actual `Application navigation` sheet title. Both viewport widths, single toggle, detail/back behavior and screenshot capture remain.

These diffs contain no skip, permission, retry-budget or timeout relaxation. Source checks confirmed the mention `role="option"`, template version 2, workspace name `aria-description` and localized sheet title. Their execution result remains owned by the final gate; collection is not counted as a pass.

**The private lane configuration matches the allocated deployment.** Read only the relevant entries of `make-check-resume.env`, without printing credentials. `E2E_PASSWORD_AUTH`, `E2E_PLATFORM_ADMIN` and all three configured S3 acceptance flags are explicitly zero; administrator username/password and `TASK_DATABASE_NAME` are explicitly blank. All eight checks passed. `scripts/check.sh:prepare_check_environment()` explicitly selects legacy auth and disables platform administration for its new allocation, so these overrides remove the inherited mismatch. The new opt-in explanation in `.trellis/spec/web/frontend/e2e-run-environment.md` correctly requires separate actual evidence for password/admin/recovery lanes and preserves the original failure status; it does not present those cases as passed by this run.

**The 45 formatting reversions are clean and outside the task allowlist.** Every current file matches both its recorded `after_sha256` and `git show HEAD:<path>` byte-for-byte, and none appears in the 745-file task manifest. The receipt records the earlier comparison proving import-layout-only changes for 44 files and identical gofmt output for the cache file. This follow-up verifies the current/receipt/HEAD equality; it does not claim to reconstruct the unavailable pre-restoration bytes from hashes. The receipt's `timing_correction` explicitly acknowledges that early Go packages had completed before restoration, so the whole run must not be described as having frozen source bytes from its initial start.

**The source manifest matches the precise inclusion boundary.** `.context/collaboration-human-delivery/resume-task-source-manifest.json` contains exactly the same 745 paths as `resume-change-inventory.json.commit_ready_allowlist`, with no missing or extra paths. Current file hashes and modes match the manifest with zero drift. Its intersection with the 8,571 excluded historical artifacts and the 28 separate task records is empty. No `.context`, QA/illustration artifact, `.impeccable`, `server/.artifacts`, Web `.next` or Desktop `out` path appears in it. Task-owned generated docs and sqlc files correctly remain in the product boundary. This is a current snapshot; root must compare again before staging if any later source changes occur.

No new blocker was found in this follow-up. The terminal `make-check-04` result and its actual pass/fail/skip inventory remain pending root consolidation.

## Narrow follow-up: global-scope navigation E2E

Compared `e2e/global-scope-navigation.spec.ts` directly with `.context/collaboration-human-delivery/resume-global-scope-before.ts`, then checked `packages/views/layout/app-sidebar.tsx` and `.trellis/spec/core/frontend/global-scope-navigation.md`. No product, test or database changes and no test execution were performed by this reviewer; only this note was appended.

No blocker or weakened business assertion was found. The changed expectations match the existing sidebar contract:

- Start work contains Search and New Issue; AI Chat is a separate native navigation link at the start of the scrolling directory. Finding Chat by its exact role/name within the navigation, rather than the Start work group, preserves its unique-count, workspace description, href, selection, actual navigation and keyboard-focus checks.
- Start collaboration is a separate plus button beside the Collaboration disclosure, later in the directory. The revised ordering still requires New Issue above Chat and now correctly requires collaboration creation below Chat. New Issue/Chat x/width alignment and the collaboration control's coarse-pointer 44px bounds remain.
- Compact geometry now resolves each of New Issue, AI Chat, Inbox and My Issues by exact accessible role/name. All four are still individually required to have painted targets, visible text, unclipped text ancestors, in-viewport bounds and coarse-pointer minimum height. This removes an obsolete DOM-order assumption without dropping a target or its geometry assertions; exact locator evaluation also rejects duplicate matches.
- The old heading-equals-entire-row width assertion conflicted with the required independent creation button. Its replacement checks positive sizes, heading alignment to the row's left edge, creation alignment to its right edge, and their measured CSS gap with no overlap. Disclosure keyboard activation, expanded state, page retention, Beta description and creation-dialog focus return remain independently asserted.
- Both Web/Desktop paths, English/Chinese, narrow viewport/native 200% zoom, compact dismissal, horizontal-overflow checks, actual creation/Chat navigation, full-path restoration, selected issue/filter/sort, retained scroll and interrupted-read recovery assertions remain unchanged. The diff contains no skip, timeout, retry or fixture relaxation.

This is a static contract review. Passing browser execution must still come from root's actual run; this note does not convert the repaired selectors or geometry into execution evidence.

## Narrow follow-up: PAY creation and native drawer

Reviewed the completed diffs in `e2e/fixtures/collaboration-pay-creation.ts` and `e2e/collaboration-drawer-pointer.spec.ts` against the current creation schema/form/request builder, server DTO/storage paths and migration 890. This follow-up was read-only outside this report; no test, browser or database command was run and no source, test or environment file was changed.

No blocker or weakened retained business assertion was found:

- PAY now requires the removed AI participation control to be absent, the creation catalog and issue detail to advertise human delivery version 1, and the actual UI POST to omit `ai_policy`. `CollaborationCreationInputSchema` is a strict object and explicitly retains the optional policy field, so parsing cannot silently strip a supplied policy before the absence assertion. An unrecognized legacy exclusion field would also fail this strict parse. New forms omit `legacyKnowledgeExcluded`; only recovered historical manual forms retain that knowledge exclusion.
- The SQL audit now directly requires `issue_collaboration.ai_policy` to be NULL. That matches the removed database default and the service's conditional historical-manual write. Returned `ai_policy: "manual"` remains the inert compatibility projection; `legacy_knowledge_excluded: false` independently verifies that a new task does not inherit the historical exclusion.
- `execution === null` correctly checks the Core projection contract. It is not treated as proof of absent database execution: the existing final SQL assertions still separately require zero commands, runs and dispatches, and no comments introduced by this positive creation scenario.
- PAY retains blank-title/no-reservation prevention, all entered requirement and initial-field assertions, one actual UI creation, the original operation/event identities and times, full DTO equality after original-key GET/result GET/same-key same-body replay, unchanged SQL rows after replay and viewing, three independent authorized sessions, original author/time in Activity, and no observer business writes. This case does not upload attachments or simulate UI acknowledgement loss; it must not be reported as fresh evidence for those separate recovery cases.
- The native drawer fixture now creates a new human task without a manual request policy, while preserving the server's manual response projection and checking v1 plus exclusion false. All pointer actionability, hit-target and coordinate checks remain, including titlebar close bounds, `no-drag`, retained editor identity/draft through Activity and every dismissal, overlay cleanup, focus return, underlying participant controls, no memory writes, unchanged server memory, zero native errors and zero daemon starts.

Neither diff adds skips, increases timeouts/retries, or relaxes fixture prerequisites. Their passing execution remains pending root's matching password/native lane and is not claimed by this static review.

## Narrow follow-up: compact scroll geometry and PAY diagnostics

Read the current compact-geometry loop and PAY observer changes, the actual failure in `password-supplement-01.log`, and the sidebar/spec scroll contract. No product or test code was changed and no verification suite was launched by this reviewer.

The Desktop failure has a concrete scroll explanation: at the 450×500 CSS viewport, My Issues had a 44px control at y=324..368 and text at y=336.25..355.5. Its `sidebar-content` ancestor occupied y=100..342, with client height 242, scroll height 876, scrollTop 0 and ordinary `overflow: auto`. The clipping ancestor reported no animations and fonts were loaded. The text extended below a functioning, deliberately scrollable viewport; the evidence does not indicate a font or transition race. Both `AppSidebar` and the navigation spec place the compact header/directory in that single scrollport, so requiring every named row to be visible simultaneously at its initial offset is not the current accessibility contract.

Sequentially calling `scrollIntoViewIfNeeded()` on each exact accessible target, then immediately measuring that same target, is appropriate here. The helper still requires all four named controls, painted width, all four window bounds, actual text rectangles, unclipped text through every clipping ancestor (including truncate spans), and 44px height for coarse pointers. Measurements remain associated with their own labels; there are no cross-row geometry comparisons that would incorrectly combine different scroll offsets. The change does not remove clipping ancestors, enlarge tolerances, force clicks, hide controls or alter product layout. Existing keyboard Tab/focus assertions, localized full labels, actual navigation, compact dismissal and retained scroll/history checks remain separate and intact. This verifies readability after scrolling; it does not claim all directory entries fit at once or add full keyboard traversal coverage.

PAY's observer change supplies the failing pathname and processing stage, sanitized error message, response completion result and request failure. It does not add raw authorization/cookie headers or response bodies to the new error facts. URL messages are reduced to their pathname, and explicit credential patterns are redacted. Existing request/response selection and schema parsing remain unchanged. Most importantly, `settle()` still waits for tracked reads and requires `errors` to equal an empty array: body-read, schema and request-observer failures are still failures, with no cancellation exception or error filter introduced.

No new blocker was found. Root's focused PAY/global run and the previously completed six supplementary cases remain root-owned execution evidence; this review did not rerun those cases or infer a passing result from the static corrections.

## Narrow follow-up: confirmed PAY catalog cancellations

Reviewed the subsequent observer correction in `e2e/fixtures/collaboration-pay-creation.ts` without running tests or accessing a database. This section supersedes the preceding diagnostic snapshot's statement that no cancellation exception exists: the current code has a deliberately narrow, recorded exception for confirmed catalog-body cancellation.

The actual `password-focused-02.log` ended with three passes and one Web PAY failure. Its failed read was `/api/collaboration/creation-options` at `response_body`, with Chromium `Network.getResponseBody: No data found for resource with given identifier`, actual request failure `net::ERR_ABORTED`, and `response_finished: "Test ended."` after the 360-second test deadline. The diagnostic await on `response.finished()` has now been removed, so collecting an error no longer waits on that completion promise.

The new classification is bounded and does not fabricate successful data:

- Only a GET to the exact creation-options pathname, still in the body-read stage, can enter the cancellation branch. The response observer already selects HTTP 200 reads. It additionally requires that the same Playwright `Request` report exactly `net::ERR_ABORTED`.
- If no request failure is available yet, the observer waits at most one second for `requestfailed` with object identity equal to that original request. A timeout, unrelated request event or other failure code does not establish cancellation and therefore remains an error.
- The stage changes before JSON/schema parsing, so malformed catalog data remains an error even if that request later aborts. Detail-body/schema errors and write-observer errors do not meet the catalog predicate. `settle()` still requires the remaining errors array to be empty.
- Confirmed cancellations are retained as `cancelled_reads` in the final evidence. They are never appended to the successful options array. The existing assertion still requires an actually parsed v1 catalog matching the selected source and project, enabled creation, known unmanaged stage policy and the selected status before the real UI creation.
- The product form uses source/project-dependent query keys and passes the query's AbortSignal through `getCollaborationCreationOptions` into the actual fetch signal. This makes cancellation of superseded catalog reads an expected supported behavior; the change is confined to observing that behavior and does not alter product requests or parsing.

No new blocker was found. Original creation/idempotency/SQL/session assertions remain unchanged. The two-platform `pay-creation-final-03` run is root-owned and was not counted as passing by this static review.

## Completion evidence audit

Reviewed the final `regression-results.md`, `regression.md`, `implement.md`, `prd.md`, `delivery.md` and task metadata against raw command receipts, plain Playwright output, JSON reporter case results and final PAY artifacts. This audit supersedes earlier entries that left the final browser and PAY results pending. No tests, database access, product edits or test edits were performed; the only reviewer write is this appended report.

The reported final run counts are accurate:

| Run | Raw exit | Passed | Failed | Skipped | Interpretation |
| --- | ---: | ---: | ---: | ---: | --- |
| `make-check-04` | 2 | 371 | 2 | 117 | Browser phase failed; preceding static, TS, Go race/vet and production-build phases succeeded |
| `browser-gate-01` | 1 | 372 | 1 | 117 | Remaining failure was the Desktop global-navigation case |
| `password-supplement-01` | 1 | 7 | 3 | 0 | Six previously uncovered collaboration cases and Web navigation passed; both PAY cases and Desktop navigation failed |
| `password-focused-02` | 1 | 3 | 1 | 0 | Both navigation cases and Desktop PAY passed; Web PAY timed out in the diagnostic completion wait |
| `pay-creation-final-03` | 0 | 2 | 0 | 0 | Both final PAY cases passed; JSON reporter also records zero flaky cases |

The complete-check log independently confirms 15/15 static tasks and 1,121 passing TS files containing 14,326 tests: Core 4,803, Views 7,820, Docs 64, Desktop 1,315 and Web 324. Recorded Go package times match the result report, including server 148.280s, handler 388.251s, service 663.725s and agent 288.894s. The final explanation correctly preserves the failed overall command; it does not claim a single successful `make check` or zero warnings/static-analysis findings.

Independently parsed 29 raw JSON reporter outputs and matched case file/title identities. All 49 collaboration cases skipped by the default browser lane now have independent passing results, with zero missing matches. The eight newly covered cases are drawer (1), ordinary UI (2), subscriptions (2), selection boundary (1) and PAY (2); child scenarios were not added to that total. The default browser's 372 passes plus the exact formerly failing Desktop navigation case passing in `password-focused-02` establish coverage of its 373 non-skipped cases. The original 117 skips remain skips in that run; the other 68 specialised cases remain explicitly unexecuted and are not inferred to pass from lower-layer coverage.

Both final PAY artifacts independently contain `status: PASSED`, three completed sessions, one actual UI creation, and zero new commands, runs and dispatches. Their restricted positive-creation scope is retained; they do not claim real payment processing, commercial-model execution, installed production Main, global mandatory-field policy or P1 mapping.

The delivery inventory contains exactly 748 product/test/spec paths, 30 separate task-record paths, 8,571 excluded historical artifacts and 45 restored formatting paths. The product allowlist has zero overlap with the other three sets and no ambiguous entries. Its declared serialized-manifest hash matches, and every current product file hash or deletion matches the final inventory with zero drift. Earlier browser/password source snapshots differ only in the subsequently reviewed navigation test, PAY observer fixture and the related E2E environment spec, as applicable. The tracked allowlist diff removes 90,268 lines, consistent with the approximate deletion-size statement. The evidence index contains the stated 170 command records. Older task service cleanup records report three owned PIDs stopped, and the dedicated Redis receipt verifies its owner/image and stopped state while retaining the container/data.

No missing mandatory in-scope behavior or material overclaim was found in the final R01–R20 mapping. Contract-based old-client checks are explicitly distinguished from untested released old binaries; production Main/installers, other operating systems, commercial-model quality and production inventory/deployment remain declared limits. Existing knip findings and four baseline-only extra fixture lint findings are not represented as passes. The consolidated evidence is sufficient for the documented implementation scope without requiring another duplicate full run.

One nonblocking documentation inconsistency was sent to root: the PRD introduction still described the initial planning-only request as “this round” despite its completed implementation status. Recommended clarifying that sentence as historical planning scope. Root owns that document correction, the exact product commit and task archival; `task.json` was correctly still `in_progress` pending those final lifecycle actions during this audit.
