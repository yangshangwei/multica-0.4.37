# Research: baseline and controlled verification setup

- Query: Establish prechange triage tests and identify safe real-API / native Desktop verification surfaces.
- Scope: Internal repository and local environment inventory; no service changes.
- Date: 2026-12-06

## Executed baseline

| Command | Exit | Result | Evidence |
|---|---:|---|---|
| `pnpm --filter @multica/core test triage api/triage-client.test.ts projects/execution-squad.test.ts` | 0 | 6 files, 108 tests passed; 4.33 s process duration | `baseline-core.log`, `baseline-core.json` |
| `pnpm --filter @multica/views test triage` | 0 | 17 files, 198 tests passed; 12.83 s process duration | `baseline-views.log`, `baseline-views.json` |
| `make list` | 0 | `main-preview`: human-owned, mismatch; `sidebar-favorites`: agent-owned, stopped | Inventory below |

The tests ran before feature implementation. Both pnpm invocations emit the existing warning that `pnpm.onlyBuiltDependencies` and `pnpm.overrides` in package.json are ignored by the installed pnpm. No dependency change was attempted. These are component/unit baseline results, not browser or native acceptance.

Inventory: human `main-preview`, API port 18449, DB `multica_multica_0_4_37_369`; agent `sidebar-favorites`, API port 18572, DB `multica_multica_0_4_37_492`; both refer to this checkout. Do not adopt either for this task. No API/Web/Desktop environment has been started by this research agent.

## Files found and existing patterns

- `e2e/fixtures.ts:435` — `seedProjectRuntime()` inserts a fixture-only registered-looking online runtime, explicitly without a daemon process, credentials, or attached model. It uses the synthetic current user and workspace.
- `e2e/fixtures.ts:457` — `countIssueDispatches(issueId)` counts real `agent_task_queue` rows scoped by issue and agent workspace. Use this as the zero/one execution assertion; successful HTTP responses alone are insufficient.
- `e2e/fixtures.ts:473` — `deleteFeatureWorkspace()` refuses another workspace and cleans only the fixture workspace.
- `e2e/triage.spec.ts:297` — existing real-API accept-and-execute journey seeds the fake runtime, creates an agent/project/resource/intake, opens the real modal, asserts zero dispatches before click, exactly one afterward, reads the durable history action and retries its original ID, then asserts still one.
- `e2e/triage-branches.spec.ts:167` — actual priority picker interaction and retained draft coverage; `:207` — revision conflict + refresh recovery. Ordinary accept remains a valuable separate regression.
- `e2e/project-squad-workspace.spec.ts:42` — real API examples for squad templates / saved squad `leader_id` and ordered project `execution_squads` configuration. New quick-confirm scenarios can use the simpler saved squad POST with an already-created leader, without starting any daemon.
- `e2e/triage-desktop.spec.ts:9` — actual Electron window with current built renderer/preload, temporary profile, local static/proxy server and cleanup. It currently covers review/reject/history, not the new execute path. Extend or add a bounded shared journey.
- `e2e/fixtures/changelog-electron.cjs:5` — actual preload/router/shell with unrelated native services isolated; daemon start/restart/retry-install throw. `globalThis.changelogAcceptance.daemonStarts` permits an explicit zero-start assertion. Profile is mandatory; outbound network is loopback-only.
- `e2e/fixtures/core-journeys.ts:106` — optional `SimulatedDaemon` uses real register/heartbeat/claim/start/complete HTTP calls and never launches any agent CLI/model. Queue-only assertions do not need to claim/start work. Its registration/heartbeat may be preferable if fake online fixtures age during a long suite.
- `playwright.config.ts:6` — no automatic services, one worker, zero retries; base URL comes from PLAYWRIGHT_BASE_URL/FRONTEND_ORIGIN.
- `e2e/env.ts:5` — reads .env.worktree then .env with dotenv; exported task variables win. All test children must inherit the isolated allocation values.

## Safe environment recommendation

The documented full supported route is `bash scripts/check.sh <focused spec paths>` (same flow as make check). It runs static checks and bounded TS tests, creates isolated API and Go databases, runs guarded Go/race/vet, starts current API, builds production Web and Desktop, and runs the supplied Playwright specs. `scripts/check.sh:63` allocates a separate `check-*` record and copies source configuration to a private 0600 env; it forces legacy auth, disables device auth/managed installations/platform admin, binds all API/DB/Web/Desktop addresses, and records provenance. `:139` serves only the built renderer, not production Electron Main. Cleanup stops only owned processes. This is safe but broad; avoid repeating its earlier phases after equivalent verification without a reason.

For focused iteration use a new exact named allocation, e.g. `triage-quick-confirm-20261206`, via `make up C=api,web ARGS="--name triage-quick-confirm-20261206 --ephemeral --ttl 24 --web-mode production"`, with `ENV_FILE` explicitly set to a private COPY of source config. Do not point ENV_FILE at the shared .env: `scripts/dev-env.sh:1462` rewrites ports/database on fresh allocation. In that private copy set legacy auth and disable device auth/managed installation/platform admin if inherited; bind TASK_DATABASE_NAME to the allocated actual database as required by guarded fixtures. Read the resulting named manifest/status and prove `SELECT current_database()` against it before any DB fixture writes. Keep secrets outside committed task evidence.

Use `make status ARGS="triage-quick-confirm-20261206 --json"` and `make env-exec ARGS="triage-quick-confirm-20261206 -- pnpm exec playwright test ... --workers=1 --retries=0"`. The exact name is required because multiple allocations already share this checkout. `make up C=desktop` launches the normal desktop development path and is unnecessary here: build with `pnpm --filter @multica/desktop build`, then let the native E2E fixture launch its guarded Electron Main and temporary profile. Avoid selecting daemon or --all. Finish with named `make down` for the task allocation, retaining evidence/DB for inspection if useful; destroy only task-owned resources when final inspection is complete.

Candidate focused browser command after build: `pnpm exec playwright test e2e/triage.spec.ts e2e/triage-branches.spec.ts e2e/triage-layout.spec.ts e2e/triage-desktop.spec.ts <new-quick-confirm-spec> --workers=1 --retries=0`. Capture both locale screenshots, 320 px Web, 680 px actual Electron content size, viewport/overflow and focus assertions, not just screenshots.

## Reliable acceptance assertions

1. Create synthetic reviewer, workspace, project, leader agent, saved squad(s) and intake through TestApiClient. Use only the owned fake runtime. Seed no real CLI credentials.
2. Read admission/history/count before opening; open/search/select/clear/default should leave admission pending, history empty and dispatch count 0. Count write requests to catch accidental prepare/accept/execute calls.
3. For only-accept (including offline/unbound AI), assert action=`accept`, admission=`accepted`, selected assignee type+ID, all edited fields, execution_status=`not_requested`, and dispatch count 0.
4. For execute, assert action=`accept_and_execute`, admission=`accepted`, execution_status=`queued`, nonempty action.task_id; match it to the one actual queue row and, for squads, verify queue agent_id is the leader and squad_id is the chosen squad.
5. Retry the original action after queuing and after the task becomes terminal; task_id and queue count must remain identical (existing backend canonical test `server/internal/handler/triage_test.go:151`). Never infer uniqueness from one status toast.
6. Lost-response browser coverage can allow the original route request to reach the real API and abort only its response, then click the original-request recovery. Capture both request payloads and assert same request_id/action/fields, one durable acceptance action, one queue row. Do not fulfill a fake success response.
7. First-start failure with no task is a separate path: preserve an actually accepted action with its saved execution_context, then recover with its original ID and require the first queue row. Existing backend `TestTriageExecutionFailureKeepsAcceptanceAndContext` (`triage_test.go:173`) deterministically injects a post-acceptance runtime failure via TxStarter. It tests changed-context refusal but currently does not conclude with same-context successful first enqueue. This is a good narrowly scoped Go extension if browser fault injection cannot reliably create the phase boundary.
8. Do not use invalid Git URLs as proof of initial enqueue failure. Current `PrepareIssueTaskEnqueue` (`server/internal/service/issue_task_transaction.go:31`) prepares agent/attribution/MCP overlay, and enqueuing can succeed without fetching that repository. Do not use ordinary offline status either: backend explicitly permits waitable offline. A `not_executable` runtime failure after acceptance is deterministic in the existing Go injection seam.
9. Context-changed recovery uses the saved action; expect 409 and zero new queue rows, show accepted fact plus formal-task link, and ensure no second accept request. For browser UI wiring, use server-owned current data and retained action; distinguish UI coverage from injected backend phase coverage.

## Related specifications

- Root CLAUDE.md: one canonical layer per behavior, safe agent fixture policy, shared Web/Desktop and API compatibility boundaries.
- `.trellis/spec/server/triage.md`: accepted/queued/failed identity and original-authorizer recovery, plain-accept no execution/default inheritance.
- `.trellis/spec/server/project-execution-squad.md`: ordered default, single leader target, runtime visibility and snapshot rules.
- `.trellis/spec/web/frontend/e2e-run-environment.md`: production web, exact named allocation, DB identity and native renderer provenance.
- Task prd/design/implement R1–R9, AC01–AC19, D1–D6.

## External references

None required; all patterns are from current checkout. Baseline runner reports Vitest 4.1.0. Playwright is pinned in root package.json; no tool/package installation was performed.

## Caveats / Not Found

- No browser, native Electron, backend Go, typecheck, lint or knip verification was run by this research agent. No service or user data was modified.
- Existing views baseline tests mock some field components; 198 passing tests do not prove real executor selection. New coverage must mount the actual new picker and assert submission.
- Fake runtime liveness is timestamp based. Refresh only the fixture runtime heartbeat or use SimulatedDaemon; do not weaken production freshness checks.
- The existing native fixture verifies real preload/renderer/router/shell but intentionally isolates production Main daemon lifecycle; report this boundary accurately.
- A private named environment must not overwrite the checkout’s shared env or repurpose the two existing allocations. Baseline logs are kept in this task; operational env secrets must not be committed there.
