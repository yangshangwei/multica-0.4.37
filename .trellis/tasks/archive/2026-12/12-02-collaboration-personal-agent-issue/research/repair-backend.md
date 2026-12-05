# Supplemental backend verification

## Allocation and execution

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/go/`. Historical `check-bin`, `check-home`, databases and logs are preserved. New `bin/go` delegates build/list/vet to the actual Go tool and allocates a fresh unique database and private HOME/TMP for every top-level test package. Each run records `allocation.json`, exact command and raw Go JSON under `runs/<timestamp_nonce>/`; `inventory.jsonl` is append-only. Parent `make check` can prepend this `bin/` to PATH. Test pool overrides, publication config and task profile roots are removed only at the test-child boundary. The wrapper retains negative process exits as failures.

Fresh template `pwrepair_template_20261202235509` was cloned from the task's retained template, migrated with the current source, and independently verified with `current_database()`. Package clones use prefix `pwrepair_`; no API uses them. Native toolchain is Go 1.27.0 darwin/arm64. Signing key and connection URLs stay in mode0600 `environment.json`.

Redis container `personal-work-tests-20261202` was verified by label `multica.task=collaboration-personal-agent-issue`, restarted, and probed PONG. It binds only loopback port 65325. `REDIS_TEST_URL` uses DB1 and `MULTICA_TEST_REDIS_URL` DB2; tests run sequentially across packages because some flush their Redis fixture.

## Original skip resolution

The per-test machine-readable ledger is [backend-skip-resolution.json](./backend-skip-resolution.json), derived from actual Go JSON names, never from package exit alone.

- **92 Redis-gated tests actually passed** with `-race -count=1`: cmd/server 1, auth 14, handler 46, wecom 3, middleware 10, service 18. Their selected package runs had zero skips/failures.
- **Real pg_bigm test passed**, `-race`, against separate task-owned `personal-work-repair-bigm-20261203` Docker PostgreSQL17.12 on loopback52021, database `personal_work_bigm`, compiled pg_bigm1.2. Host PostgreSQL remains unchanged. Evidence: `bigm-build.log`, `bigm-test.jsonl`; dependencies were installed inside the owned container only.
- **M1 browser fixture test now passed** after enabling its absolute private output. Actual enablement exposed duplicate constant Agent names across its two retained scenarios. The shared test factory now includes the scenario's unique user ID in its Agent name. Both exported scenario completion-preview requests returned200, a nonnil authorization binding and verdict `pass`; the coordinator then created the stop file. Evidence: original failure `m1-fixture.log` and run `20261203000507_2439fa`, corrected `m1-fixture-r2.log` and `m1-fixture-probes.json`. These are API/fixture checks, not a claim of browser rendering.
- **Two TODO skips became executable coverage.** `CLIConfig_UnknownFieldsArePreserved` reproduced loss of a future backend entry before the fix. Backend override encoding retains unknown backend entries and still applies edits/removal to known OpenClaw settings. All13 config tests passed; full CLI package passed71 top-level /276 test+subtest events, zero skips/failures. Webhook token DB lookup now uses the existing query-fault helper to assert500 with generic error and404 for the same unknown token once the DB is reachable; two directed cases passed without changing production handler code.
- **Iteration disable P95, triage scale, and triage wire export passed** with actual fixtures. `triage-wire.json` contains the exported server responses.
- **Shared collaboration Linux launch test is retired.** Its old positive path expects squad registration, three dispatched runs and shared reservations, prohibited by `collaboration-human-delivery.md`. Current production-route refusal, daemon non-dispatch/capacity preservation and CLI credential refusal tests all executed and passed in `retained-contracts.log` and its package JSON. Original historical test is retained, not deleted or enabled against an invalid product contract.
- **Public HTTP MCP recipe case is currently inapplicable** because the embedded catalog contains no HTTP recipes. Its conditional guard remains. Actual catalog metadata and development/builtin stdio template lifecycle tests passed; adding public HTTP recipes will reactivate the original protection. HTTP deployment lifecycle is separately covered by `TestMcpMarketDeploymentLifecycleAndLegacySummaries`; its current full-package result must be cited after final verification, not inferred from the stdio selection.
- **Windows drive-root test remains blocked**: host macOS and available Docker Linux do not provide native Windows semantics. No substitute run is claimed.

## Additional Agent package historical skips

Historical `logs/agent-suite.jsonl` contains four additional skipped events outside the104 non-Agent ledger. An owned Linux arm64 Go1.26.11 container ran real tests with the agent-CLI guard: signal/reap, `/proc/self/fd/0` stdin, and root-only Claude preflight all passed. Evidence `linux-agent-supplements-r2.jsonl`: three top-level tests, six events including subtests, zero skipped/failed. Initial Docker mount refusal is retained in `linux-agent-supplements.jsonl`; the corrected container downloaded dependencies into its own filesystem instead of mounting an unavailable host module cache. Windows cmd.exe Unicode terminal remains blocked along with drive-root: no Windows runtime is available.

## Resolved supplemental failures and current limits

- `TestIterationI1P95`: preserve race-instrumented closure P95=3720.752ms and loaded uninstrumented2141.140ms failed runs. The coordinated exclusive interval paused all browser/build lanes, used a fresh database, ran the same35 real1000-item cycles without race instrumentation, and passed unchanged frozen2000ms targets: detail P95=85.422ms, preview118.331ms, closure1317.347ms. Evidence `i1-exclusive.log`, run `20261203003845_af74b5/internal-handler.jsonl`. No threshold, retry or performance production code changes were made.
- `TestFetchFromSkillsSh_AnthropicPptxIntegration`: preserve original public GitHub403 quota-exhaustion failure. After the advertised reset, a read-only header probe returned200 with remaining24; a separately recorded fresh-database rerun passed. Evidence `skills-after-reset.log` and its package JSON. No external logged-in account was used.
- Non-Agent baseline104 now resolves to **101 actual passes, 1 retired shared-launch contract, 1 no-public-HTTP-recipe catalog condition, 1 Windows-only test not executed**. Additional historical Agent skips resolve to3 actual Linux-condition passes and1 Windows-only test not executed. Windows remains a real platform blocker; no all-green claim is made for cross-platform coverage.

## Independent reverse-lookup review

Read-only review of the main session's authorized-empty reverse lookup found the security boundary intact: only a human principal proceeds; the same repeatable-read transaction checks current target membership and the ordinary issue before returning JSON null. The mapping query remains actor-specific; an existing mapping still requires current source authority and target availability. Nonmembers/missing issues retain404, target-only members receive the same null as an unlinked issue, and the response remains no-store. Core schema accepts null explicitly while malformed references still fail validation.

One integration issue was reported to the parent: the nullable schema's inferred exported `PersonalWorkSource` type reaches the populated-content component, whose prop dereferences it. Keep the populated object type non-null (or narrow that prop) and confirm Views typecheck. This review made no edits to the reverse-lookup implementation.

## Files changed and verification limits

`server/internal/cli/config.go`, `config_test.go`, `server/internal/handler/autopilot_webhook_handler_test.go`, and `server/cmd/server/agent_artifact_integration_test.go` comprise this lane's changes. gofmt and scoped diff check passed. Complete handler/router and all-server verification belongs to the final main-session `make check` using the new wrapper. Current supplemental passes do not replace that gate. Owned Redis and bigm containers remain available for final verification; coordinate stopping only these labelled resources after evidence is complete.

## Handoff: final gate failed before Go (2026-12-03 10:50 Asia/Shanghai)

The parent-owned `make check` finished naturally with exit1 at stage3; no process was stopped by this lane. Current authoritative log: `/Users/artisan/.multica/personal-work-20261202/repair/make-check-final-r1.log`.

- Stage1 static checks:15/15 successful.
- Stage2 TypeScript:14462 tests passed in1132 files (Core4846, Views7907, Docs64, Desktop1321, Web324); five package tasks successful, no cached results.
- Stage3 `test-go.test.sh`: PASS. Then `scripts/dev-env.test.sh` failed: **`FAIL: a new explicit name reused an existing allocation`**. This is the newly added selector fixture, which passed standalone earlier but failed with the final gate's inherited environment.
- Consequently final Go, production builds and default browser suite **did not execute**. Supplemental earlier evidence is retained; it must not be relabelled as the final gate.

First next-session action: reproduce `bash scripts/dev-env.test.sh` inside the final check's same private environment, retaining a new log; inspect the selector probe's actual `selected` value, inherited `MULTICA_DEV_HOME`/`ENV_FILE`/`PORT`/`FRONTEND_PORT`/`POSTGRES_DB`/`DATABASE_URL`, and `scripts/local-env.sh` precedence. Likely fixture environment contamination, not established as production selector regression. Do not print connection credentials. Keep the original standalone green and final failure. Fix only the confirmed fixture/selection responsibility, rerun script regressions, then start a fresh complete `make check` with a new log/config allocation. User requested handoff, so this failure was recorded without an additional edit or test.

Wrapper remains at `repair/go/bin/go`; prepend its directory to PATH for fresh package DB isolation. It records unique package runs and source HEAD/server-diff fingerprints; it requires invocation from the server module for `go test`. It automatically enables both Redis flags from private `repair/go/environment.json`; all packages must run serially because Redis fixtures can flush their database. It does not turn supplemental performance/provider/Windows guards on globally. Run performance checks exclusively and without race instrumentation, never loosen the frozen target. Owned Redis and pg_bigm container identities remain listed above; leave unrelated services untouched. No new final-check Go run entries were created by this failed gate.
