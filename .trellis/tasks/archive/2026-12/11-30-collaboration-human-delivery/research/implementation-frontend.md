# Frontend implementation and verification

Updated 2026-12-01 during the active implementation session. This is frontend-owned evidence; the root session owns live service provenance, backend/migration checks and the final R01–R20 matrix.

## Delivered behavior

- Removed collaboration AI mode selection, resource registration/offers/adoption/consent, configuration switch, instruction preview/submission, execution console/history UI, run handoff UI, managed-stage/report UI, and admin open-execution UI. Active producer APIs/hooks/actions and positive feature tests were deleted with these surfaces.
- Kept creation, description assistance, human mentions/`@all`, single-send discussion, files, participants, transfer, information round trip/repair, immutable deliveries and revisions, self acceptance and initiator acceptance, comments/history, shared document and independent project knowledge.
- Human write capabilities require `human_delivery_version: 1`. `ApiClient` gates collaboration and admin collaboration writes with a creation-options probe scoped to the current credential/endpoint epoch. Unknown or old servers fail closed before a POST; recipient lookup remains read-only.
- New drafts carry no AI policy. A migrated mutable manual draft stores its knowledge-exclusion intent and sends the inert legacy `ai_policy: manual` field for its first creation only. Body/files remain intact. Retired execution-control/switch/resource/mode pending intents are ignored without rewriting their stored bytes or locking human forms. Managed-stage intents retain privacy cleanup only and are never replayed.
- Unknown legacy comment requests use GET recovery first. A missing receipt does not trigger a new POST. Explicit retry sends the exact frozen original payload and key, including obsolete target versions/test subject. A 410 is definitive only after the durable original receipt is read. Refusal releases the immutable pending request while preserving mutable comment text/files.
- Old run links focus the task description; copied links use `#description`. Historical authorized source/run-record API parsing remains for recorded knowledge provenance. No new history management screen was introduced.

## Main code areas

- `packages/core/api/client.ts`: old-server write barrier and removal of active shared AI API methods.
- `packages/core/collaboration/schema.ts`, `content-schema.ts`, `comment.ts`, `pending.ts`, `creation.ts`, `delivery-draft.ts`, `stage-intent.ts`: compatibility, unknown-request recovery and human-only state.
- `packages/views/collaboration/{creation-form,comment-composer,collaboration-detail,workflow,completion-authorization,knowledge-source-picker}.tsx`: simplified human workflow and retained history semantics.
- `packages/core/admin/` and `packages/views/admin/`: creation gate only; human lifecycle actions cannot reopen execution.
- `packages/views/locales/{en,zh-Hans}/{collaboration,admin}.json`: obsolete AI/stage UI text removed.
- Shared AI modules and panels removed (resource, offer, consent, switch, control, command, execution, handoff, managed stage/report). `.trellis/tasks/11-30-collaboration-human-delivery/research/frontend-retired-tests.md` records initial pure AI E2E removals.
- E2E retained/mixed specs now exercise human delivery, files, offline mentions, lifecycle, participant ACLs and source provenance without provisioning shared runtimes. New `e2e/fixtures/collaboration-human-workflow.ts` centralizes retained UI helpers. Business fixture now contains human helpers only.

## Verification evidence

Durable logs: `.context/collaboration-human-delivery/frontend/`.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Core collaboration/admin/API regression, latest run | **PASS: 106 files, 1481 tests** | `core-tests-final2.log` |
| Views collaboration/admin regression | **PASS: 34 files, 381 tests** with 2 workers and 15-second per-test timeout | `frontend-views-all-final3.log` |
| Focused creation/admin/fields rerun | **PASS: 3 files, 61 tests** | `frontend-views-focused-final.log` |
| Full workspace TypeScript | **PASS: 9/9 Turbo tasks**, including Web and Desktop | `frontend-workspace-types-final.log` |
| Full workspace lint | **PASS: 6/6 Turbo tasks**, 27 preexisting views warnings | `frontend-workspace-lint-final.log` |
| Changed E2E eslint | **PASS**, existing repo rules with test devDependencies resolved against root/core/views manifests | `e2e-lint-final3.log` |
| Focused strict E2E TypeScript (nine migrated spec families) | **PASS**; declarations disabled for test-only compilation, noUnused checks not enabled | `e2e-types-focused-final.log` |
| Full Playwright collection | **PASS: 490 tests in 159 files**, after removing four obsolete mixed AI mention cases and retaining human offline scenarios | `e2e-collection-final2.log` |
| Scoped knip core/views | **FAIL: 5 preexisting unused files outside collaboration** | `frontend-knip-scoped.log` |
| Repo-wide knip | **FAIL: artifact snapshot noise (1371 unlisted dependencies, 10 unused files)** | `frontend-knip.log` |
| Ad hoc TypeScript over all changed E2E | **FAILED diagnostic**: preexisting unchecked array access in account fixture plus stale transitive fixtures; active migrated nine spec families subsequently pass | `frontend-e2e-types.log` |

Earlier views runs failed on 5-second test timeouts under concurrent Go/build load and a stale admin label expectation. The admin assertion was corrected; the focused and complete reruns above passed. Preserve the failed logs (`frontend-views-tests-final*.log`) as part of the evidence rather than classifying them as skips.

The root session reported live production detail journey **Web + Electron 2/2 PASS, zero skipped** in `e2e-detail-legacy-04`; this includes human creation/information/discussion/result return/resubmission/exact acceptance, locale/zoom, self completion, source/account scope restoration. It also reported **10/10 PASS** account Desktop/machine-boundary cases including real native download/restart/server switch. Earlier runs failed on stale queue and sidebar-disclosure test assumptions, repaired from the actual aria snapshots; product queues were not changed to satisfy those tests.

Password-service retained attachments/history, offline human handoff and admin suites ran under the root session. See its final matrix for exact scope. The frontend-owned `e2e-frontend-business-01` run passed S1 outsourcing+knowledge, S2 support files/reopen and participant leave; two fixture failures (initial route selection after creation and an incomplete retired-control request) were corrected. `e2e-frontend-business-02` passed both remaining governance/terminal-reopen cases: **combined 5/5 business cases passed, zero skipped**. Both original failure and final pass logs/JSON are preserved under `.context/collaboration-human-delivery/`.

Windows shared-AI opt-in workflow and installer hooks were removed along with the old Host runner/provisioning script. Generic service identity helpers moved to `apps/desktop/scripts/windows-service-ownership.ps1`; ordinary installer/business/updater gates and generic diagnostics remain. Installed Main test controller retains human comment/workflow, lifecycle/cleanup, machine identity and discovery isolation; AI control/history/run-console commands are gone. After removing exclusively retired helper/provider files, **42/42 native helper Node tests passed, zero skipped** (`frontend/native-helper-tests-final.log`). PowerShell is unavailable on this host, so the preserved parser tests and native Windows execution are **NOT RUN** locally.

## Remaining limits and handoff

- No production deployment/release, destructive history cleanup, real AI CLI or paid model was used.
- Root retains ownership of full backend/static/migration matrix and isolated database provenance. E2E DB writes must continue through its allocation-verified `run.mjs` runner.
- Business/leave/reopen password scenarios passed live. Additional legacy-auth boundaries/workbench/mentions conversions have collection/typecheck evidence but await live execution unless the root session records a later run.
- Retained historical API source projections remain intentionally separate from deleted execution UI. Legacy manual knowledge exclusion and immutable unknown-request recovery have dedicated core regression coverage.

Additional E2E source repair: information-recovery case C now expects permitted initial human blocked creation (201), checks the durable `created` receipt and original creation identity. Its information request/repair/history assertions remain unchanged; this responds to the removed collaboration-only stage creation gate.


## Cross-layer retirement review follow-ups

Static backend/daemon review found two compatibility gaps and one retired stage constraint; no new runtime admission bypass was found in claim/permit/registration, ordinary task SQL admission, original proof settlement or receipt paths.

- Human source-project movement still inherited the collaboration-only stage-policy exit gate. Reported to the backend owner, who removed that gate while retaining ordinary project/child rules and tested the change.
- The legacy DTO intentionally emits inert `ai_policy: manual` for old clients. That value must not be treated as historical knowledge exclusion by the new UI. The backend now emits `legacy_knowledge_excluded`; core parses it, missing values conservatively exclude automatic status, and the retained knowledge status/retry UI uses the explicit fact. Tests use `ai_policy: manual` plus exclusion=false to protect actual new-server behavior.
- Generic `/api/delivery-completion-authorizations` create/revoke previously bypassed the collaboration-path write barrier. Create now checks the parsed target; revoke receives the immutable draft target kind. Collaboration variants require the same credential/endpoint-scoped v1 marker. Ordinary completion remains independent. The revoke control also respects disabled state.

Evidence under `.context/collaboration-human-delivery/frontend/`: `compat-review-red.log` captured four expected regression failures before implementation; `compat-review-core-final2.log` passed 169 tests in six files; `compat-review-views.log` passed 11 tests in two files; `compat-review-types.log` passed core and views type checks; changed core/views lint logs passed. The first expanded regression run had one incorrect test expectation (`unknown` versus the intentional local `refused` result); its log remains preserved, and the corrected final run passed. These are focused evidence; root owns final full-suite and rebuilt-client validation.

`e2e-recovery-human-02` passed both production Web/real Desktop information-recovery tops (12 subcases) and all six recovery tops (10 subcases), with zero skipped. The source-surface top failed because the explicit task-owned source CLI environment was absent; no product failure was inferred. The task-owned CLI and single-case rerun are being prepared separately. This run used the prior production build, before the final knowledge-marker/authorization-barrier correction.

The isolated source rerun `e2e-source-human-03` passed **1/1, zero skipped** after compiling the repository CLI to `/private/tmp/multica-human-delivery-JLGMJG/multica-source-cli`; it covers production Web + actual Electron source list/board/timeline/comment identity and authorized ordinary CLI layout reorder. Combined with the eight successful information/recovery tops, all nine selected business tops now have passing evidence. The missing-environment failure remains recorded. Browser lane released to root for final build/runtime validation.

## Final admin lifecycle and deletion audit

- Removed admin parser assumptions that terminal human status requires a closed execution queue, or that reopen must produce paused execution. List/detail and durable receipts now accept retained active/paused/closed states. Actions and successor requirements derive from human status category, while creator-disabled, handler identity, operation/action/code and original-request correlation remain strict.
- Human admin confirmation snapshots now compare status category instead of queue state; unrelated legacy termination cannot invalidate typed human input. Seven human status categories across all three retained queues and each lifecycle receipt action are covered.
- Deleted the unused collaboration trigger-preview schema/parser/types and standalone positive grouping tests. Historical immutable comment receipts still validate exact command/batch/group identity and withheld target details; human mention catalogue and ordinary issue AI previews remain. Comment/realtime tests use real human issue observations directly.
- Fixed two stale retained E2E expectations: a new human comment notifies both the mentioned handler and the other participant (ordinary notification, not mention), while self/outsider receive none; workspace navigation uses the actual Switch workspace menu. Original-key replay, edit-only newly mentioned recipients and notification return-state checks remain intact.

Focused evidence under `frontend/`: `admin-queue-red.log` captured 11 failures before the admin fix; `admin-queue-core-green2.log` passed 267 tests in 30 files; `admin-queue-views-green.log` passed 23 tests in two files. The first green attempt had five incorrectly categorized test status options, corrected to valid done/cancelled destinations; the original failed log remains. `preview-removal-tests2.log` passed 55 content/realtime tests. Its first run exposed an incomplete fixture after removing the redundant preview; explicit existing human epochs restored the fixture. `admin-preview-final-types.log` passed Core and Views type checks; `admin-preview-final-lint.log` passed all changed Core files including the root-owned source-member comment fix; `admin-preview-e2e-lint.log` passed both changed E2E files (zero errors/warnings). `git diff --check` passed.

The root-owned production run `e2e-final-mentions-notifications-03` completed **5/5 PASS, zero failed/skipped/flaky**: Web and actual Desktop offline mentions, Web and actual Desktop full notifications/filter/history/scroll/navigation behavior, and exact original-key shared-document recovery after a lost committed save response. This used the prior production build; root is rebuilding the final admin/parser/source-member-comment changes for final business validation. The preceding navigation run's failures are retained as diagnostic evidence, not counted as passed.

## Retained knowledge and final comment menu cleanup

The final-build root run `e2e-final-human-journeys-04` passed 13 tops (three boundary cases, Web/Desktop complete human journeys, seven knowledge cases including source-access loss and target-only withdrawal, recipient picker), with one obsolete run-selector scenario failing and zero skips. The scenario attempted to use the deliberately removed new-run source picker. It now sets up a compatible human knowledge candidate using an exact authorized retained record/digest, then verifies current UI review, immutable source provenance, old run link fallback to description, human withdrawal, retained sources and zero dispatches. It does not restore execution/history UI.

`e2e-final-knowledge-05` reached the actual candidate and failed an incorrect href expectation: the original source link preserves `#run-ID`, while its navigation focus safely resolves to description. After correcting that assertion, allocation-verified `e2e-final-knowledge-06` passed **1/1, zero failed/skipped/flaky**, including the real withdrawal request and receipt. Combined with journeys04, all eight retained knowledge tops have passed. Browser lane was released to root immediately afterward.

Final UI audit found a comment menu line describing the author's retired AI instruction permission. Removed that line and both corresponding keys from each English/Chinese locale, preserving Current permissions, human role and historical Agent attribution. Added both-locale negative tests for the current false capability; existing tests now also assert no AI permission for an old true capability. `comment-authority-red.log` captured two expected failures before the deletion. `comment-authority-green2.log` passed **39/39** comment-list tests; the first green run's two obsolete positive text assertions were corrected and retained as failed evidence. `comment-authority-types.log` and `comment-authority-lint.log` passed.

Current boundary/memory/admin/knowledge E2E files (six entries including admin fixture) pass exact repo-rule lint with zero errors/warnings (`e2e-final-six-lint.log`) and strict TypeScript (`e2e-final-six-types.log`; noUnused disabled for the existing test graph, declarations disabled). Reproducible task-local configs are `frontend/e2e-final-lint.mjs` and `frontend/tsconfig.e2e-final.json`. Final production rebuild after the comment-menu-only removal remains root-owned.
