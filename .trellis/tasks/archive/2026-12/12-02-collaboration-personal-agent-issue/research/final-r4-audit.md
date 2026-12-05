# Independent final-r4 audit — 2026-12-03

## Verdict

Final-r4 completed all six stages and failed on one browser focus assertion:
**374 browser passes, 124 skips, 1 failure**. Make exited 2 after the check
script exited 1. Static checks, TypeScript, script regressions, Go race tests,
Go vet, API startup and both production builds completed successfully.
All before/after tracked source hashes matched for this run.

This audit read recorded evidence and wrote this report plus a new private
backend reconciliation. It started no tests, browsers, builds or services and
did not modify application source or repository ledgers. The user subsequently
requested a new-chat handoff; no further investigation is claimed here.

## Run and source identity

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/`.

- Command: `make check ENV_FILE=<private root>/final-check.env`, using the
  task-owned isolated Go package wrapper.
- Started **2026-12-03 13:11:57 Asia/Shanghai**; finished **14:21:55**.
- Initial/final HEAD: `315ac130d965221adc2a64fb0f50533ce59e642a`.
- Receipt: `continuation-20261203/final-r4/final-run.json`; state complete,
  exit code 2, `changed_tracked_sources: []`.
- Log: `make-check-final-r4.log`; independently verified SHA256
  `6bff7ec994f1ce13c1b708840db3900d9dbfb1e9f1bf5a313d732023d5e7d2e0`.
- Both source snapshots contain **33,561 identical tracked-path hashes**;
  both snapshot files have SHA256
  `7502dbab9769112ba817ce9385f29b01a4960fed1ceb57cac555ca177ca52a37`.

These facts apply to the frozen r4 interval only. Later diagnostic, test or
source changes must be recorded separately and are not automatically validated
by r4. The next session must inspect the current working tree and newer owning
reports before reusing any result.

## Stage results

| Stage | Actual result |
| --- | --- |
| 1. Static | 15/15 lint/type tasks succeeded; UI wildcard export check passed. |
| 2. TypeScript | **1,133 files / 14,475 tests passed**. Core 4,846; Views 7,920; Docs 64; Web 324; Desktop 1,321. |
| 3. Script regressions | `test-go.test.sh`, `dev-env.test.sh`, `check.test.sh` passed, including the renderer-helper checks. |
| 3. Go race | All 86 package commands exited 0; exact named inventory below. |
| 3. Go vet | Passed: the sequential fail-fast script proceeded to stage 4 after `go vet -p 2 ./...`. |
| 4. API | Isolated API started and health reported the expected HEAD. |
| 5. Production builds | Desktop bundle/Main/preload/renderer and production Web completed; both built clients were served. |
| 6. Browser | 499 cases, workers 1, retries 0: 374 passed, 124 skipped, 1 failed. |

No stage was omitted in r4. Its single failure still means the complete gate
did not pass; successful earlier stages must not be presented as a green gate.

## Exact Go inventory

Selected the 86 unique `PACKAGE` records from r4's own log, then inspected each
completed allocation and referenced JSON stream. All **132,414 lines** parsed
as JSON with recognized actions; named tests had unique terminal results and
no unfinished run identities.

| Scope | Pass | Fail | Skip |
| --- | ---: | ---: | ---: |
| Non-Agent named tests plus subtests | 23,135 | 0 | 10 |
| Agent named tests plus subtests | 1,997 | 0 | 4 |
| **All named tests plus subtests** | **25,132** | **0** | **14** |
| Non-Agent top-level test names | 9,967 | 0 | 10 |
| Agent top-level test names | 1,232 | 0 | 3 |
| **All top-level test names** | **11,199** | **0** | **13** |

All 86 package commands exited 0. Go package terminal events are 77 pass and
9 skip; those nine explicitly have no test files and are separate from the
14 named test skips. Every package allocation records HEAD `315ac130d` and
server diff SHA256
`7fbc7b778f79b9cd24be07e890d0d4611852fd665389d5231016f133cc095652`.

`TestQoderBackendIgnoresLateReaderOutputAfterGrace` passed in 0.66 seconds at
line 5545 of `go/runs/20261203135100_772fa8/pkg-agent.jsonl`.
The actual HTTP deployment lifecycle
`TestMcpMarketDeploymentLifecycleAndLegacySummaries` passed at line 17252 of
`go/runs/20261203133003_a20550/internal-handler.jsonl`. This is distinct from
the public-HTTP-recipe catalog skip.

### Named skip map

Paths below are relative to private `repair/go/runs/`.

| Test | Raw log and line | Disposition outside this default run |
| --- | --- | --- |
| `TestCommentContentBigramRequirementMatchesRealPGBigm` | `20261203132303_83f190/cmd-migrate.jsonl:1570` | Actual dedicated pg_bigm pass retained. |
| `TestCollaborationSquadCLIAndDaemonCapacityOneRoutesLinux` | `20261203132336_be29e4/cmd-server.jsonl:804` | Retired shared-execution contract; current refusal coverage is separate. |
| `TestDeliveryCompletionM1BrowserFixture` | `20261203132336_be29e4/cmd-server.jsonl:12528` | Actual dedicated fixture pass retained. |
| `TestIsDriveRoot` | `20261203132634_d32e59/internal-daemon.jsonl:4024` | Windows platform blocker. |
| `TestIterationI1P95` | `20261203133003_a20550/internal-handler.jsonl:16493` | Actual exclusive performance pass retained. |
| `TestIterationI1DisableP95` | `20261203133003_a20550/internal-handler.jsonl:16498` | Actual dedicated performance pass retained. |
| `TestFetchFromSkillsSh_AnthropicPptxIntegration` | `20261203133003_a20550/internal-handler.jsonl:21403` | Actual dedicated live-provider pass retained with original failure. |
| `TestTriageQueueScaleBaseline` | `20261203133003_a20550/internal-handler.jsonl:23003` | Actual dedicated scale pass retained. |
| `TestTriageWireFixtures` | `20261203133003_a20550/internal-handler.jsonl:23084` | Actual dedicated wire-export pass retained. |
| `TestMcpMarketPublicHTTPRecipeLifecycle` | `20261203133003_a20550/internal-handler.jsonl:23905` | Catalog has no public HTTP recipe; not counted as passed. |
| `TestACPManagedTerminalPreservesWindowsUnicodeShellOutput` | `20261203135100_772fa8/pkg-agent.jsonl:130` | Windows platform blocker. |
| `TestCodexExecuteRetriesAfterSignaledProcessIsReaped` | `20261203135100_772fa8/pkg-agent.jsonl:1605` | Actual Linux pass retained. |
| `TestPiExecuteAttachesStdinPipe` | `20261203135100_772fa8/pkg-agent.jsonl:8076` | Actual Linux pass retained. |
| `TestClaudeRootSudoPreflight/root_bypass_without_sandbox_errors` | `20261203135100_772fa8/pkg-agent.jsonl:14013` | Actual Linux/root pass retained. |

Ran the existing reconciliation parser without executing tests, writing only
the new file `continuation-20261203/final-r4/backend-resolution-review.json`.
SHA256: `1ca73c0f6a277a86b6e540fa76d89e6c5a8b07f461626ff06f3ad2466a61b75f`.
The original 104 non-Agent skips resolve to 101 actual passes, 1 retired
contract, 1 catalog inapplicability and 1 Windows blocker. The four additional
historical Agent skips resolve to 3 actual Linux passes and 1 Windows blocker.
Later default skips do not erase their prior actual executions, and those
supplemental dispositions do not alter r4's own raw skip count.

## Browser inventory and retained failure

Independently parsed all 499 numbered browser result lines: each ordinal is
unique, with exactly 374 pass, 124 skip and 1 failure. All **nine original
baseline failures passed in this complete run**. The 124 skipped file/title
identities exactly match the original baseline skip set; no test was newly
skipped to admit this run. Their previously recorded supplemental actual passes
remain a separate environment inventory, with S040's causal qualification.

The sole failure is case 435:

`e2e/quick-create-blocked-feedback.spec.ts:266` —
`portal search and refinement answer inputs keep modifier Enter to themselves`.

At line 288, the refinement answer textarea was inactive after filling its
answer and pressing ControlOrMeta+Enter; the existing 5-second focus assertion
failed. This audit does not infer its cause or call a later directed pass a
repair. The owning lane is diagnosing that exact focus transition.

Raw browser artifacts were copied under
`continuation-20261203/final-r4/test-results/`. The failed case directory is
`quick-create-blocked-feedb-d7728-odifier-Enter-to-themselves-chromium/`:

- `error-context.md`: SHA256
  `01257b3f96d6235d39fe4b9a410a5a5a62796655b46216b1f5dc517d3f3ec1c1`.
- `test-failed-1.png`: SHA256
  `27d9999272e0c9b9de7197131fc6deca189861a145cd5b4949d9ec7ed4c90929`.
- `trace.zip`: SHA256
  `b2b29a0f61d943642d562766f95072c3c4fb5386941966e3e82adedf4a4c65a3`.

Copied `.last-run.json` records failure and exactly one failed test ID.

## Runtime provenance and cleanup limits

Allocation `check-20261203051157-75601` records API 18575, production Web 13495,
renderer 5669 and database `multica_check_20261203051157_75601_api`.
The run's explicit readiness log confirms API listener PID 271, production Web
listener PID 1345/build `Mz-PsLM3frHw-8bxDnlhz`, and built renderer PID 766.
These are historical identities, not permission to reuse or stop those PIDs.

**Preserved provenance discrepancy:** `verification.running.json` records the
generic `components.desktop` state as `mismatch`, with detail
`renderer/backend identity does not match`. The separate check-specific
renderer readiness succeeded and actual native tests executed, but the generic
Desktop status was not healthy. It may reflect different expectations for the
registry's full desktop component versus the static renderer fixture; this
audit has not established that explanation. Do not claim full packaged Main,
daemon or generic Desktop health from this run. Retain both the mismatch and
the explicit renderer/test evidence until the status discrepancy is explained.

The check's final log records its owned renderer PID 766, Web launcher PID 1320
and API launcher PID 218 stopped, then drops isolated Go database
`multica_check_20261203051157_75601_go`. No cleanup error appears. This review
did not perform fresh process/network/database probes, so these are the run's
recorded cleanup outcomes, not an independent live-resource audit. API data and
all historical failure artifacts remain retained under the allocation.

## Handoff requirements

Resolve and verify the quick-create focus finding, review any later source
changes separately, and run a new complete gate against stable current bytes.
Do not rewrite r4 as passing. Keep S040's original native wrong-target cause,
the two Windows-only verifications and the generic Desktop provenance mismatch
explicitly qualified. Task archival or an all-green claim remains unjustified.
