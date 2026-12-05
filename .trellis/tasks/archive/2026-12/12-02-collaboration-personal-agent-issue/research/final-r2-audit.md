# Independent final-r2 audit — 2026-12-03

## Verdict

The complete command terminated unsuccessfully: **Make exit 2**, caused by the
check script's exit 1 after one Agent test failure. A separate source-integrity
failure also prevents acceptance: 62 tracked paths changed between the initial
and final snapshots while HEAD remained `2665904ba4816c7f48392dbf29c797d016ea4a6f`.
The run did not reach final API startup, production builds or default browser
execution. Fixing the Agent case requires a **new complete gate against the
current, stable source**, not adoption of this run's earlier frontend results.

This was a read-only audit of recorded artifacts. No test, build, service or
database operation was started, and no external source changes were modified.
Only this report and the requested new private backend reconciliation were
written. The repository backend ledger was not overwritten.

## Run identity and completed stages

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/`.

- Command: `make check ENV_FILE=<private root>/final-check.env`, using the
  task's isolated per-package Go wrapper.
- Started **2026-12-03 11:13:12 Asia/Shanghai**; finished **12:06:59**.
- Environment: `check-20261203031313-10572`; its record is under
  `final-check-registry/envs/check-20261203031313-10572/`.
- Log: `make-check-final-r2.log`; SHA256 verified against `final-run.json`:
  `cf5d8f7204dedca0bee27ff4d475be0b2a7f5ac82aed9563153ca991b30fde78`.
- Completion/exit receipt: `continuation-20261203/final-run.json`.

| Stage | Actual result |
| --- | --- |
| 1. Static checks | 15/15 Turbo lint/type tasks succeeded, zero cached; UI wildcard export check passed. |
| 2. TypeScript | 1,132 files / 14,463 tests passed; 5/5 package tasks succeeded. Core 4,846, Views 7,908, Docs 64, Desktop 1,321, Web 324. |
| 3. Script regressions | `test-go.test.sh`, `dev-env.test.sh`, and `check.test.sh` passed. Check orchestration includes 3 renderer-helper tests with zero failures/skips. |
| 3. Go race suites | 85 non-Agent package commands exited 0; the separately guarded Agent package exited 1. Exact named counts below. |
| 3. `go vet` | Not executed: the preceding `test-go.sh --race` failure terminated the stage. |
| 4. Isolated API | Not executed. |
| 5. Production Web/Desktop build and startup | Not executed. |
| 6. Default Playwright | Not executed. Earlier supplemental browser results are separate evidence. |

Cleanup recorded dropping the run's isolated Go database
`multica_check_20261203031313_10572_go`. This audit does not independently connect
to the database or infer cleanup of any other resource from that line.

## Exact Go inventory

The audit selected the **86 PACKAGE records in this run's own log**, then read
each referenced package JSON stream and its completed `allocation.json`.
All 132,320 lines parse as JSON; no unknown action or unfinished named test was
found. Each named test/subtest has one terminal result in its package stream.
This inventory does not combine earlier directed runs or later replays.

| Scope | Pass | Fail | Skip |
| --- | ---: | ---: | ---: |
| Non-Agent named tests plus subtests | 23,135 | 0 | 10 |
| Agent named tests plus subtests | 1,996 | 1 | 4 |
| **All named tests plus subtests** | **25,131** | **1** | **14** |
| Non-Agent top-level test names only | 9,967 | 0 | 10 |
| Agent top-level test names only | 1,231 | 1 | 3 |
| **All top-level test names only** | **11,198** | **1** | **13** |

The 86 unique package commands produced 85 exit-0 and 1 exit-1 receipts.
Their Go package terminal events are **76 pass, 1 fail, 9 skip**. Those nine
package skips explicitly say `[no test files]`; they are distinct from the
14 named test skips and must not be added to the named-test denominator.

The 85 non-Agent commands use `test -timeout=40m -race -p 1 -parallel 2 -json`;
the Agent command uses `-p 2` with the same other test flags. Every allocation
records the same source HEAD and server diff digest:
`e89baf9438b5d57bab4a0be1cb5a65c10ba2b508fb0efff65d1cf7c17304e999`.

The only failing named test is
`pkg/agent.TestQoderBackendIgnoresLateReaderOutputAfterGrace`:
`qoder_test.go:690: qoder result blocked waiting for reader shutdown`, elapsed
3.00 seconds. Its terminal failure is line 5544 of
`go/runs/20261203120054_cb1490/pkg-agent.jsonl`. The complete Agent package still
ran to its terminal failure, elapsed 354.665 seconds. Diagnosis/fix belongs to
the environment Agent lane; this audit does not infer the cause from timing.

Named skips in this run:

| Package | Test |
| --- | --- |
| cmd/migrate | `TestCommentContentBigramRequirementMatchesRealPGBigm` |
| cmd/server | `TestCollaborationSquadCLIAndDaemonCapacityOneRoutesLinux` |
| cmd/server | `TestDeliveryCompletionM1BrowserFixture` |
| internal/daemon | `TestIsDriveRoot` |
| internal/handler | `TestIterationI1P95` |
| internal/handler | `TestIterationI1DisableP95` |
| internal/handler | `TestFetchFromSkillsSh_AnthropicPptxIntegration` |
| internal/handler | `TestTriageQueueScaleBaseline` |
| internal/handler | `TestTriageWireFixtures` |
| internal/handler | `TestMcpMarketPublicHTTPRecipeLifecycle` |
| pkg/agent | `TestACPManagedTerminalPreservesWindowsUnicodeShellOutput` |
| pkg/agent | `TestCodexExecuteRetriesAfterSignaledProcessIsReaped` |
| pkg/agent | `TestPiExecuteAttachesStdinPipe` |
| pkg/agent | `TestClaudeRootSudoPreflight/root_bypass_without_sandbox_errors` |

The real HTTP deployment lifecycle case
`TestMcpMarketDeploymentLifecycleAndLegacySummaries` passed in this run, at line
17252 of `go/runs/20261203113254_ec27a2/internal-handler.jsonl`. This is separate
from the public HTTP recipe case's catalog-driven skip.

## Backend supplemental reconciliation

Ran the existing **record parser only**, after the full run completed:

```text
python3 repair/go/reconcile-r2.py --output repair/continuation-20261203/backend-resolution-after-final-r2-review.json
```

The output is a new private file. Its SHA256 is
`c403b142ea74137649c0d21173a401096d6c730072ad0d91203e05b2576d1267`.
It retains prior raw evidence and applies latest actual pass/fail precedence;
a later opt-in/platform skip does not erase a real earlier execution.

- Original 104 non-Agent skips: **101 actual passes, 1 retired contract,
  1 unavailable public-HTTP catalog condition, 1 Windows platform blocker**.
- Four additional historical Agent skips: **3 actual Linux passes,
  1 Windows platform blocker**.

These are dispositions of the historical skip inventory, not this run's pass
counts. The new Qoder failure is outside that historical skip set and remains
a full-gate failure even though the skip-resolution counts are unchanged.

## Source-integrity boundary

`final-source-before.json` and `final-source-after.json` each contain 33,553
tracked-path hashes. Their key sets are identical. Exactly **62 paths differ**,
matching `final-run.json.changed_tracked_sources` exactly: **53 Views, 6 UI,
2 Desktop, and 1 UI specification**. Thus the precise description is 61 frontend
source/test/resource files plus one specification, not 62 frontend code files.
No server, Core, E2E or script path changed between those snapshots.

The frontend drift includes shared dialog/sheet/command components and styles;
collaboration workflow/source bridge/creation/attachments/private-work forms;
their tests; issue, project, agent, skill and settings surfaces; locale data;
and two Desktop daemon components. It therefore overlaps user journeys and
shared UI already tested earlier in this run. The unchanged HEAD cannot prove
that the frontend checks validated the final dirty working tree. Snapshots do
not establish the exact edit time or author for each path; the main session
identified these as external concurrent edits. They were preserved untouched.

The complete exact path list is retained in `final-run.json`; both raw snapshots
remain alongside it. Verified snapshot hashes:

- Before: `13efce7a0bc05d7d0024d7b0ac9726c702cb300cd3a85a5e971770976b19b6a9`.
- After: `4c9328ccf7851814dd3b11e881cb75fbc849ab6a8b2857f299d2943ba7049800`.

The server boundary remained stable by both before/after tracked hashes and all
86 per-package server diff digests. That preserves the bounded Go execution
evidence; it does not rescue the failed command or certify changed frontend
source. Any subsequent Agent fix also needs fresh source-bound verification.

## Required continuation

Repair and verify the Qoder failure in its owning lane, establish a stable
current source snapshot including the preserved external changes, then run a
new complete `make check`. Retain final-r2 as failed with its exact inventory.
S040's historical wrong-target root cause and the two Windows-only verifications
remain explicitly unresolved; neither can be converted to a pass by this audit.
No all-green claim or archival is justified.
