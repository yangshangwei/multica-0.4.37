# Independent completion review

Reviewer: native `trellis-check`, 2026-12-05. Worktree `/Users/artisan/.codex/worktrees/triage-collaboration-dispatch/multica-0.4.37`.

## Scope and baseline

Reviewed approved PRD AC1–AC8, design, implementation plan V01–V24, wire/API contracts, server/Core/Views specs and lane reports. Source comparison uses HEAD `1896a7181` plus exact inherited69-file dependency tree `0561e1cc282d7a58e648f656c52a9305c25cde96`; untracked conversion implementation/migrations/tests are also included. A plain git diff against the synthetic tree can show inherited untracked files as deletions, so actual filesystem bytes were read instead of treating those as real deletes.

Full-scope audit covers independent initiator authority/backfill and DTO compatibility, same-Issue atomic conversion/triage/iteration, actor/source/request cross-kind receipt identity, strict parsing, complete snapshot/materials, private import reservations and lease generations, ordinary writer reclassification, persistent scoped recovery, three shared entry points/draft precedence, actual native/browser evidence, docs/builtin skill synchronization. No database tests were run by this reviewer; backend retains exclusive exact database permits. No source checkout or other owner's product files were modified.

## Findings fixed or delegated

### P1: legal plugin-authored history rejected by conversion decoder — fixed

`plugin_action.go` creates lawful historical comments with `author_type=plugin` and the installation UUID; migration362 and the existing Plugin Action test prove that producer. The conversion snapshot preserved that type, but `ConversionMaterialsPageSchema` only accepted member/agent/system. One such comment prevented all-material review and conversion.

Changed only the comment author's allowed origin type in `packages/core/collaboration/conversion-schema.ts`. Original issue creators remain member/agent and attachment uploader contracts remain unchanged (ordinary attachments do not admit plugin uploaders). Added a schema regression preserving exact plugin ID/content/null display name and proving plugin cannot become the original issue creator. Updated task `api-wire-contract.md`. Existing MaterialSection renders origin name or ID without an enum switch; existing collaboration comment DTO retains author_type as a string and does not confer member edit/information rights. Backend added the real database snapshot/commit/external-history regression separately.

Red: `review-plugin-origin-red.log` 1failed/5passed, exact author.type enum error. Green: `review-core-green.log` 4files/34passed, zero failed/skipped.

### P1: claimed batch after entire source deletion never settles — backend fixed

`conversionImportAuthority` returned raw pgx.ErrNoRows when the workspace key-share lookup found no source. The batch processor only converted domain authorization/not-found refusals into a durable original rejection; recovery therefore retried forever while `active_request_id` excluded expiry cleanup.

Reported before edit; backend maps only missing workspace to `authorization_changed` and retains unknown database failures. Deterministic after-claim/after-upload deletion tests fail before and pass after, preserving original receipt identity, clearing active ownership and deleting expired private bytes. Evidence `backend-deleted-claim-r01/r02.jsonl`. Reviewer did not modify backend owner files.

### P1: late uploader can recreate abandoned current key — fixed

When a lease expires/revocation ends a batch before a new generation rotates its object, cleanup can mark its current file `cleaned`. A suspended old uploader can subsequently recreate that same key; the prior orphan predicate only selected superseded targets and the preparation selector permanently excluded cleaned files. Backend reproduced both expiry and revoked-source cases in `backend-late-current-object-r01.jsonl`; r02 passes those plus existing takeover/deleted-source and delivered-ciphertext controls. Reviewed exact new predicate: shared retry timing AND (superseded target OR cleaned file with nonconsumed/inactive preparation) AND no delivered attachment. Current abandoned attempts retain retryable tombstones; active current mappings and delivered objects remain excluded. Final query orders never-cleaned first, then oldest cleanup time and stable identity before LIMIT1, avoiding recurring tombstones starving new work. Independently inspected predicate and order test; `backend-late-current-object-r03.jsonl` package pass with9named/0fail. Delivered ciphertext remains unchanged in the negative control.

### Test fixture: feedback host lacked independent recovery owner boundary — fixed

Root full Views r04 had8032passed/1failed (no skips), the sole failure being the feedback-only host test now mounting the real global recovery owner without QueryClient. This test tests feedback routing, not conversion recovery. Added the same conversion-host boundary mock already used by registry tests; actual owner/reload/source-loss tests remain real in conversion-form.test.tsx.

`review-views-green.log`: feedback, registry-project, registry-workspace and real conversion form suites, 4files/20passed. No product behavior or test thresholds changed.

## Positive code-review conclusions

- Initiator is stored separately and all reviewed workflow/knowledge/admin/detail/source readers use it; historical Issue/comment authors and receipts remain unchanged. Migration refuses invalid legacy identities and downgrade, with concurrent indexes in separate files and cleanup registration owned by backend.
- Commit uses one transaction, locks current authority and source/iteration/issue/preparation facts, preserves original identity and whole-file binding, and records one event/recipient notification. Self path omits other-recipient notification. Durable rejections and uncertain transport remain distinct.
- Four operation kinds share actor/source/issue/request uniqueness; exact target/payload changes conflict. Recovery is read-only and source-independent for the original actor, while materials/bytes retain current source authorization.
- Imports use configured storage exact URL round trips, private encrypted objects, bounded batches and generation-specific object publication. Ordinary draft/list/download/bind paths reject reserved objects. Final commit requires all bindings; no dropped-file fallback or arbitrary URL fetch found.
- Core validates full receipt identity/kind/mode/preparation, preserves canonical int64 strings, persists before send and keeps unknown original keys across scope return. Global recovery survives source reclassification/account shell; closure does not cancel/repost. Transient options failures retain editable fields.
- Three entries reuse shared conversion/creation owners. Iteration creation preserves old fields/attachments and requires explicit period application. Existing collaboration uses its own action path; no new dependency/platform API/store boundary violation found.
- Existing restricted RichContent continues withholding raw inline links/images; imported files are available via authenticated attachment controls. Exact Markdown mapping does not widen ordinary URL authority; no claim that old public URLs or downloaded bytes can be revoked.

## Verification performed by reviewer

- Core conversion schema/operation/overlay/API transport: 34passed.
- Views feedback/registry/real recovery owner: 20passed.
- Core typecheck: pass (`review-core-typecheck.log`).
- Views typecheck: pass (`review-views-typecheck.log`).
- Desktop complete node/web typecheck: pass (`review-desktop-typecheck.log`).
- Core full lint and edited feedback test ESLint: pass (`review-core-lint.log`, `review-feedback-lint.log`, combined command exit0).
- Existing whole repository static r02, affected full package suites and platform reports reviewed as historical evidence; not presented as reviewer reruns.

## Final execution acceptance

All required task gates reviewed below have terminal evidence. This is scoped dispatch acceptance, not a claim that every unrelated repository E2E or optional external integration ran.

- Final fresh backend race r02:38top/101named pass,0fail/skip. Deterministic cleanup safety/fairness and both other review corrections are included.
- Final Views r05:639files/8033tests pass,0fail/skip; final repository static r03:15/15pass. Earlier r03 child process had no terminal report and remains incomplete, never passed.
- `.artifacts/dispatch-completion/platform/final-r01.json`:9expected,0skipped/unexpected/flaky,errors empty. It runs three entry contexts and complete human flows on production Web/real native Electron, exact identity/counts, full creation fields/file, original author/dispatcher distinction, one POST under lost response, account return, historical downloads and live revocation.
- Actual native selected-server A→B→A uses app restarts with the same native user-data profile and exact runtimeConfig; it is not claimed as clicking a server picker. Both its dedicated run and full final suite pass. Native evidence retains the original pending-record SHA across B and A, observes9 requests to B with no A issue/key access, and recovers A with no second POST.
- Both final compatibility logs show1pass each (`platform/compat-new-client-final.log`, `compat-old-client-final.log`). Fixed old artifact and separate databases are real; legacy receipt replay is old-protocol compatibility, while byte-preserving upgrade behavior belongs to migration tests.
- Final Web/native history receipts each show posts1, exact downloaded byte count/SHA and revoked capability404. Participant/source exclusions and no ordinary execution are asserted at their canonical backend and platform layers.
- Visual verdict94/pass, no suggested changes, in `.omx/state/dispatch-completion/ralph-progress.json`. Reviewer independently viewed Web430px and native wide captures and confirms readable, focused recovery above the chat launcher. This is bounded task visual QA, not an all-theme audit.
- `runtime-proof-final.json` reports `build_source_changes: []` and binds final API, built production Web, renderer/preload and origins. Coordinator owns final preservation/commit bookkeeping.
- Explicit unrelated opt-in skips remain in owning suites (perf/network/platform fixture/pg_bigm). Default `make check` and all-repository E2E are not claimed; actual per-package fresh DB and dedicated password/native/compatibility component evidence is recorded.

## Evidence reconciliation at review checkpoint

Read raw Go JSON streams independently: service r03 package pass3752named/0fail/0skip; handler r02 package pass6140named/0fail/7skip; migration r02 package pass176named/0fail/1skip; router r01 package pass2269named/0fail/2skip. These precede the last bounded review fixes and must be paired with their exact targeted/race replays. Whole working-tree `git diff --check` passes.

## Historical pre-final checkpoint

Coordinator reports final Views r05:639files/8033passed/0fail/0skip and full repository static r03:15/15pass. Latest final API/client runtime proof has zero source drift and includes all three independent review fixes. Cleanup code-review finding is cleared; no known unresolved code defect remains in this review. Final race, native server A→B→A, complete platform9, visual and rebuilt compatibility2 are still execution gates, not additional code findings. Final report will link their terminal evidence when available.

## Code review verdict

**Pass for the reviewed final code.** All three concrete independent product findings and the feedback fixture defect are resolved with named red/green evidence; exact cleanup query and safety/fairness controls were inspected. Final fresh backend race r02 independently reconciles38top/101named passes,0fail/skip; final Go vet is recorded passed. There are no remaining code changes requested by this reviewer.

**Pass for task execution acceptance** after independently reconciling the final platform JSON, native server-return proof, both compatibility logs, visual verdict and final source/runtime binding above. No remaining mandatory task gap or unresolved code finding is identified by this review. Coordinator may proceed with final evidence/checklist updates and separate dependency/task commits. No full `make check` or unrelated opt-in tests are claimed.
