# Backend completion verification

Continuation started 2026-12-04; runs continue into 2026-12-05 Asia/Shanghai. Worktree is the approved isolated `codex/triage-collaboration-dispatch` checkout. This report does not claim W4 acceptance.

## Change boundary and actual correction

Existing conversion, preparation, independent initiator and ordinary writer boundaries are retained. Added canonical service tests for missing transaction orders and recovery evidence. Final full-package checks also exposed a comment-query ordering regression and missing migration/deletion registrations. No schema change or new dependency was needed.

`CreateConversionPreparation` used REPEATABLE READ. The authentication read established its snapshot before waiting for the actor row lock. A concurrent request could commit while the second request waited; the second snapshot then missed the original operation and its INSERT raised PostgreSQL23505 instead of replaying the result or returning the cross-kind identity conflict.

The two deterministic tests pause the first real transaction at commit, observe PostgreSQL's blocked follower, then release it. Both failed with `collaboration_conversion_operation_identity`23505 in `backend-preparation-race-r02.jsonl`. The correction retries only that exact **precommit** identity collision once, after the failed transaction has rolled back, preserving the original actor/source/issue/key/input and repeatable-read material snapshot. It never retries an uncertain commit or unrelated uniqueness error. Same-kind now returns the original receipt; cross-kind returns `idempotency_conflict`.

The original handler `TestCommentMutationsFollowIssueTeardownLockOrder` caught UpdateComment/DeleteComment returning early because PostgreSQL could evaluate the new NOWAIT conversion predicate before the materialized issue-lock dependency. Both guards now use a CASE referencing `issue_fence.locked_count`, so the original issue lock is acquired before fresh classification. The ordinary teardown regression and both conversion commit orders pass with unchanged mutation/revision expectations. `comment.sql` was regenerated with pinned sqlc1.31.1.

The full migration package required the seven new concurrent index builds (898–903,905) in `concurrentIndexCleanups`; registered their exact existing names so interrupted builds use the production repair hook. The workspace deletion registry required the four conversion tables' retention classification. A real handler regression now creates and advances a private file, deletes its source workspace, recovers the byte-identical original receipt, denies preparation/content reads, then expires and cleans the actual private object. This verifies retained rows do not strand cleanup ownership or grant content access.

Independent review found two additional durable recovery gaps, both reproduced before correction. A deleted source workspace returned raw `pgx.ErrNoRows` during claimed-batch authority recovery; now only that definite missing-workspace result becomes `authorization_changed`, allowing the original rejection to persist and the active key to clear. Other database errors remain unknown. Separately, a suspended uploader could recreate an abandoned current-generation object after cleanup because the orphan sweep considered only superseded targets. The sweep now also revisits a permanently cleaned, inactive, unconsumed current target; all delivered attachments remain excluded. It retains the existing ten-minute retry tombstone and orders by never-cleaned/oldest-cleaned attempt first so a backlog cannot starve new cleanup. Tests cover durable claim and uploaded/unmapped deletion, expiry and source revocation before lease takeover, late bytes after initial cleanup, consumed ciphertext preservation, and two-record cleanup fairness.

Files authored in this continuation:

- `server/internal/service/collaboration_conversion_preparation.go`: exact original-request recovery after the confirmed snapshot race.
- `server/internal/service/collaboration_conversion_import.go`, `collaboration_conversion_recovery.go` and `collaboration_conversion_recovery_test.go`: definite deleted-source settlement and repeatable fair cleanup of late abandoned uploads.
- `server/internal/service/collaboration_conversion_operation_test.go`: same-create and create-after-cancel ordering.
- `server/internal/service/collaboration_conversion_race_test.go`: real ordinary comment create/update/delete, attachment create/delete, queued/deferred execution against conversion in both commit orders; source-member and recipient-disable orders.
- `server/internal/service/collaboration_conversion_delivery_test.go`: committed-response loss, exact recovery/replay, failed source relay then retry, stable event identity, single external assignment/no self notification and no fabricated source membership.
- `server/internal/service/collaboration_conversion_eligibility_test.go`: queued/dispatched/running/waiting_local_directory/deferred refusal, completed/failed/cancelled history preserved with retry refused, captured-source execution and private-work association refusal without identity disclosure.
- `server/pkg/db/queries/comment.sql` and regenerated `server/pkg/db/generated/comment.sql.go`: preserve issue-lock-before-classification for ordinary update/delete.
- `server/internal/handler/workspace_delete_manifest_test.go` and `collaboration_conversion_journey_test.go`: retained conversion ownership, real deletion/receipt/bytes cleanup regression.
- `server/cmd/migrate/main.go`: seven exact concurrent-index cleanup hook registrations.

The independent review also identified Core rejecting legitimate plugin comment authors. The reviewer owns its schema correction. Backend `TestConversionHistoricalPluginCommentRetainsItsOrigin` creates a real plugin comment, verifies preview type/ID/content, converts, and reads unchanged history as the external handler without inventing human authorship/edit/information-request powers. Backend projection already preserved the plugin identity and needed no product change.

## Current run evidence

All paths below are under `.artifacts/dispatch-completion/`. Development package permits came from coordinator-created/migrated isolated databases; no database was created, migrated or dropped by this lane. No real Agent executable was invoked deliberately.

| Run | Result | Scope |
| --- | --- | --- |
| `backend-writer-orders-r01.jsonl` | pass,1 top-level/15 named | Seven ordinary writer kinds, both real transaction orders |
| `backend-authority-orders-r01.jsonl` | pass,1 top-level/5 named | Source membership and recipient account revocation, both orders |
| `backend-conversion-combined-r02.jsonl` | pass,30 top-level/77 named | Existing conversion/preparation/crash/initiator/fence plus new writer/authority/outbox tests; before later eligibility and preparation-race additions |
| `backend-eligibility-r02.jsonl` | pass,2 top-level/12 named | Active execution/private-work/captured-source refusal and retained terminal history |
| `backend-handler-r01.jsonl` | pass,3 top-level/5 named | Strict request boundary, external recipient protected history, initiator projection |
| `backend-preparation-race-r03.jsonl` | pass,4 top-level/10 named | Corrected concurrent preparation plus existing preparation/crash regressions |
| `backend-build-r01.log` | pass | `go -C server build ./...`, before the preparation-race correction; final API build is coordinator-owned |
| `backend-vet-r01.log` | pass | `go -C server vet ./...`, before the preparation-race correction |
| `backend-vet-r02.log` | pass | `go -C server vet ./...`, after the preparation-race correction |
| `backend-full-service-r01.jsonl` | interrupted, not pass |70 named passes then coordinator-owned process stopped when missing CLI guard was discovered; unfinished `TestAdminCollaborationReopenRetainsHealthyHandlerAndDoesNotGrantOrdinaryRights`. Its database and evidence remain intact. No named product failure preceded the interruption. |
| `backend-full-service-r02.jsonl` | fail;3,638 named passes,35 failed top-level tests,18 skips | Complete guarded run on fresh r02. One builtin skill exceeds500 lines (coordinator corrected).34 test families fail during artifact fixture construction; inherited TMPDIR has unsafe group-writable ancestor.18 cache tests need task-owned Redis. No conversion test failed. |
| `backend-artifact-root-diagnostic-r01.jsonl` | pass,1 top-level/2 named | Same previously failed managed-submission fixture, unchanged code, safe task-private TMPDIR only |
| `backend-full-service-r03.jsonl` | pass,1,542 top-level/3,752 named,0 fail/skip | Fresh service r03;361.067s; final backend correction and new tests, safe TMPDIR, task-owned Redis and CLI guard |
| `backend-full-handler-r01.jsonl` | fail;6,135 named passes,2 failed top-level tests,7 skips | Original comment lock-order regression and missing workspace retention classification |
| `backend-handler-corrections-r01.jsonl` | pass,3 top-level/5 named | Corrected original comment ordering, schema manifest and real deleted-source private file cleanup |
| `backend-full-handler-r02.jsonl` | pass,3,119 top-level/6,140 named,0 fail,7 skips | Fresh handler r02;170.557s; complete final handler package |
| `backend-final-affected-r01.jsonl` | pass,2 top-level/16 named | Service writer ordering after final SQL generation and actual plugin history |
| `backend-full-migration-r01.jsonl` | fail;175 named passes,1 failed top-level,1 skip | Missing seven concurrent-index cleanup registrations |
| `backend-full-migration-r02.jsonl` | pass,78 top-level/176 named,0 fail,1 skip | Fresh migration r02, complete registered hook and interruption/recovery suite |
| `backend-full-router-r01.jsonl` | pass,505 top-level/2,269 named,0 fail,2 skips | Complete real router package before final storage recovery corrections |
| `backend-deleted-claim-r01.jsonl` | fail,2 boundary cases | Definite missing workspace left original claimed batch incomplete |
| `backend-deleted-claim-r02.jsonl` | pass,4 top-level/13 named,0 fail/skip | Corrected missing workspace plus crash/revocation/lease regressions |
| `backend-late-current-object-r01.jsonl` | fail,2 boundary cases | Expiry/source revocation left late current-generation bytes beyond cleanup |
| `backend-late-current-object-r03.jsonl` | pass,5 top-level/9 named,0 fail/skip | Final cleanup predicate/order, late uploader, deleted-source, consumed bytes and fairness |
| `backend-race-service-r01.jsonl` | pass,35 top-level/96 named,0 fail/skip | Before final late-current cleanup fix; retained separately |
| `backend-race-service-r02.jsonl` | pass,38 top-level/101 named,0 fail/skip | Fresh race database; final conversion/initiator/ordinary fences, all continuation corrections and cleanup cases |
| `backend-vet-r04.log` | pass | Final `go -C server vet ./...` after every product correction |

The fresh full-service r02 and subsequent full/race gates use the corrected launcher through `scripts/go-test-with-agent-cli-guard.sh`. Do not add counts across overlapping targeted runs or represent a previous-source pass as final-source proof.

Original failed development evidence remains: combined r01 was a new-test `int`/`int64` compile error; eligibility r01 used a nonexistent waiting-state string and omitted a required active runtime. Those fixture errors were corrected to existing contracts without weakening product assertions. Preparation race r01/r02 were the actual product defect, not fixture failures.

The full-service artifact failure is grounded in `stageArtifactReadFixture`: its `t.TempDir()` inherited `/Volumes/artisan/dev-cache/tmp`; `artifact.openSecureRoot` correctly refuses the ancestor `/Volumes/artisan` (owner501, mode0775). The task-private path under `/Users/artisan/.codex/private/dispatch-20261204/completion` has no symlink or nonroot group-writable ancestor. Correct the launcher's TMPDIR, not the production artifact safety check. Cache tests use `REDIS_TEST_URL` and flush their selected logical database; they require an exclusively allocated task Redis, never a shared default.

## Requirement map and remaining gates

| Contract | Canonical backend evidence |
| --- | --- |
| AC1/2, V05/09 | Commit identity, stale/invalid acceptance atomic refusal, exact triage history, one iteration join, preexisting commitment/rollover preservation and field-error tests |
| AC4, V22 | Independent initiator service/migration/handler tests; original member/Agent attribution, disabled original author, formal dispatcher/self acceptance and admin authority |
| AC5, V10/19 |0/1/32/33/35 preparation matrix;35-file all-or-none binding; reserved draft bypass refusal; controlled bytes and external HTTP history/revocation journey |
| AC6, V07/08 | Cross-kind uniqueness, newly proven concurrent preparation identity, concurrent commit replay/two dispatchers, original result after source loss; Core owns malformed response rejection |
| AC5/6, V11/13/18 | Source snapshot drift, four crash stages, expired generation worker isolation, source revocation during/after preparation and original batch recovery |
| AC6/7, V15/23 | Actual ordinary writer and queued/deferred execution commit orders; terminal history retry refusal; active state/captured-source/private-work blockers; lost commit reply/outbox retry dedup and self branch |
| AC8, V24 | Backend refuses converted ordinary writes in real handler journey; fixed old-product compatibility and native platform acceptance belong to coordinator/platform lane |

Backend lane checks are complete. Full package gates were run once per fresh database; after later narrow corrections, owning affected regressions and the complete conversion/initiator/fence race set were rerun on final source. `backend-run-inventory.json` binds each retained raw stream to its hash, named/top-level counts, build failures and unfinished names; `backend-authored-hashes.json` identifies final authored source. Final `git diff --check -- server` and conversion-file gofmt checks are clean.

Handler's seven skips are preexisting explicit opt-ins: live PostgreSQL error injection, two I1 performance gates, skills.sh integration, triage scale/wire fixtures and public MCP HTTP lifecycle. Migration skips only the real pg_bigm extension requirement. Router skips the Linux squad CLI/native daemon case on macOS and an explicitly opted-in M1 browser fixture. These are not counted as conversion acceptance. Full triage/create/delivery UI flows, real native downloads/identity switching, browser notification/count observations and old/new artifact compatibility remain W4 work outside this lane. No commit, deployment, shared database mutation or real Agent execution was performed by this lane.
