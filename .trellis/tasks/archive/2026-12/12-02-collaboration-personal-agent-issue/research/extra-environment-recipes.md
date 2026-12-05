# Supplemental environment recipes inspected

These are historical recipe sources, not authorization/state to replay. None was executed in the inventory lane. Copy the required logic into current-task private configuration after verifying actual listeners, databases, source, build IDs and current contracts. Do not import their old task identity, database allocation, frozen source hashes, approval files, or process handles.

## Detail and inbox snooze

`.omx/private/qa-work/main-post-merge-e2e-20261124-080504/runtime-supplement/family_options.py`, `write_family_provenance` (line 140):

- Snooze allocation: `private_root`, `private_environment_file`, `runtime_ports` (`api`, `web`, `renderer`), `databases.api`, `source_root`, `run_id`. The private environment supplies `urls.api` as the database connection, `api_env.NEXT_PUBLIC_API_URL`/`FRONTEND_ORIGIN`, and `e2e_env.COLLABORATION_ELECTRON_RENDERER_URL`.
- Detail allocation: current task path, source root, three origins and database. Permit binds SHA-256 of allocation, listener PID/commit/source ID/command, production Web BUILD_ID, current product source hashes, and renderer/preload hashes. Current fixture validates listener ownership and actual health/config responses, not just service reachability.
- Detail test uses legacy auth. P6 calls the same provenance fixture in password/managed mode.

## P6 automatic knowledge

`.omx/private/qa-work/main-post-merge-e2e-20261124-080504/knowledge-acceptance/run_knowledge.py`, `environment` and `write_detail_provenance` (lines 120–170):

- Database prefix `mca_knowledge_browser_`; `P6_DATABASE` and actual `DATABASE_URL` must agree.
- Password mode, signup, managed installation support, unique deployment ID, `MULTICA_KNOWLEDGE_CONTEXT_ENABLED=true`, manual human creation gate only.
- `e2e/fixtures/project-knowledge-model.mjs` supplies deterministic extraction model via `MULTICA_LLM_BASE_URL=<model>/v1`. `KNOWLEDGE_MODEL_PORT` and `KNOWLEDGE_MODEL_LOG` bind its server/evidence.
- `e2e/fixtures/project-knowledge-provider.py` is the controlled ordinary Agent executable. Explicit `MULTICA_CLAUDE_PATH` points to an owned executable copy; all other provider executable overrides point to missing owned paths. Bind `P6_PROVIDER_CAPTURE`, `P6_MODEL_URL`, `P6_BINARY`, `P6_RUN_DIRECTORY` and isolated runtime home/temp.
- Current `seedAutomationJourney` still uses retired `ai_policy: assisted`. Repair the fixture against human-delivery knowledge semantics before treating these two tests as current coverage. Keep no-project/manual exclusion, automatic extraction/reacceptance and actual ordinary daemon delivery assertions.

## M1 evidence completion

`.omx/private/qa-work/main-post-merge-e2e-20261124-080504/stage-acceptance/m1-producer.mjs`:

- Explicitly set `M1_API_BASE`, `M1_DATABASE_URL`, `M1_STAGING_ROOT`, `M1_OUTPUT_ROOT`, `M1_FIXTURE_FILE`, and the API's dev verification code. Never use its historical localhost/temporary-path defaults.
- Initial invocation creates two ordinary issues, an enforcing delivery policy, controlled staging manifests, a synthetic running task and PR evidence. Then its `package` invocation requests artifact approvals and actual local packaging, recording exact spec/artifact/receipt digests; only then `artifactPackaging` becomes `local_synthetic_success` as required by the browser spec.
- The API must use the same controlled artifact staging/output roots, current packaging policy, and database. Verify the producer's raw SQL against the current schema before reuse.
- `server/cmd/server/TestDeliveryCompletionM1BrowserFixture` is a separate opt-in fixture/export test. It outputs `{api_url, scenarios, expires_at}` with an `httptest` router and waits for an owned `.stop` file. It does **not** output the current browser spec's `{apiBase, fixtures, artifactPackaging, ...}` shape and must not be passed as an M1 browser fixture without a proper adapter.

## Provider and feed helpers

- AI description assistance: `e2e/support/README.md`; run `e2e/support/assist-provider.mjs` on an owned port; API `MULTICA_LLM_BASE_URL=<local>/v1`, `MULTICA_LLM_API_KEY=e2e-local-provider`; test `E2E_ASSIST_PROVIDER_URL=<local>`.
- Actor recommendation: `e2e/fixtures/creator-recommendation-provider.mjs`; `ACTOR_RECOMMENDATION_PORT`, test `ACTOR_RECOMMENDATION_PROVIDER_URL`, actual API provider binding required. Keep separate from description-assist provider responses.
- Live changelog: feed path must be inside `.omx/state/desktop-changelog/live/`, test/API must share that owned file. Test restores prior bytes.
- MCP catalog: `E2E_MCP_TEMPLATE_DIR` and API `MULTICA_MCP_TEMPLATE_DIR` must address the same task-owned directory.

## Original Go skips

`backend-skip-inventory.json` records all 104 final non-Agent skip events. 92 are Redis-dependent: set **both** `REDIS_TEST_URL` and `MULTICA_TEST_REDIS_URL` to an isolated Redis. `REDIS_URL` alone did not enable them. Other groups are two iteration P95 tests (`MULTICA_RUN_I1_P95=1`, exclusive DB), triage performance (`MULTICA_TRIAGE_PERF=1`), triage wire export, M1 fixture export, live skills.sh/GitHub opt-in, native Windows behavior, Linux namespace integration, pg_bigm, no built-in HTTP MCP recipes, and two unconditional TODO tests.

Earlier guarded Agent JSON has four separately recorded skips: Windows ACP Unicode shell, Linux signal/reap, Linux `/proc` stdin inspection, root-only preflight. The final make-check summary does not preserve individual Agent test events, so those four are explicitly labeled earlier evidence and excluded from the 104 denominator.
