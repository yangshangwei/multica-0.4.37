# Backend supplemental evidence audit

Read-only audit of the existing `backend-skip-resolution.json` and its named
terminal records during the new final gate. No Go test, Docker operation,
database connection, service change or production-source edit was performed.
Only this report and the separately authorized new private reconciliation
utility were written. The repository ledger has not been regenerated.

## Verified outcomes

- All **104 distinct original package/test identities** match an actual `skip`
  event at the recorded baseline file and line. All 104 IDs are unique.
- All **101 reported passes** have an exact named `Action: pass` terminal in
  their cited raw Go JSON, with matching package. These are individual test or
  child-test events, not 101 necessarily independent top-level test functions.
- The other **6 named replacement-contract references** also have actual pass
  terminals: 3 retirement protections and 3 catalog/stdio lifecycle tests.
  They do not change the original disposition into a pass.
- All **16 referenced wrapper allocations** agree with the ledger's run,
  database, log and package exit status; each recorded state is `complete`.
  No missing or mismatched named terminal was found among the 107 references.

Private log paths below are relative to
`/Users/artisan/.multica/personal-work-20261202/repair/go/`.

| Group | Exact evidence | Audit result |
| --- | --- | --- |
| Redis, 92 original events | `runs/20261202235600_d32fa0/cmd-server.jsonl`; `runs/20261202235614_fc4a0d/internal-auth.jsonl`; `runs/20261202235617_a664f6/internal-handler.jsonl`; `runs/20261202235627_3c232b/internal-integrations-wecom.jsonl`; `runs/20261202235633_7ede00/internal-middleware.jsonl`; `runs/20261202235636_ec766e/internal-service.jsonl` | Respectively 1, 14, 46, 3, 10, 18 exact original passes. Every referenced package passed; commands explicitly contain `-race` and `-count=1`. |
| pg_bigm, G001 | `bigm-test.jsonl:5`, package terminal line 8 | `TestCommentContentBigramRequirementMatchesRealPGBigm` passed. Its source checks real extension availability, creates the extension and uses `gin_bigm_ops`; the pass is not a mocked opclass claim. |
| Retired shared execution, G002 | `runs/20261203000320_a4fde9/cmd-server.jsonl`; `runs/20261203000335_e39875/internal-daemon.jsonl`; `runs/20261203000346_3ef3ba/internal-cli.jsonl` | Production-route non-registration/non-dispatch, retired poller and no human-credential fallback each passed. Original positive squad/three-run contract remains retired, not passed. |
| M1 fixture, G004 | `runs/20261203000724_401fb3/cmd-server.jsonl`; `m1-fixture-probes.json` | Original fixture passed and package passed; retained Web/Desktop scenario probes each record HTTP 200, binding true, verdict pass. This is fixture/API evidence; rendering is separately verified. |
| Executable TODOs, G019/G021 | `runs/20261203000222_a9aa8b/internal-cli.jsonl`; `runs/20261203000000_546750/internal-handler.jsonl` | Exact config-preservation and webhook database-error tests passed; both packages passed. |
| I1 performance, G028 | `runs/20261203003845_af74b5/internal-handler.jsonl` | Exact test and package passed; command is deliberately uninstrumented and uses one test worker. |
| I1 disable/triage scale/wire, G029/G067/G068 | `runs/20261203000025_00f7fd/internal-handler.jsonl:472`, `:535`, `:539` | All three named tests passed, **but their combined package failed** at line 542. I1 P95 failed at line 430 and live GitHub failed at line 478; their later separate passes are recorded elsewhere. Do not describe this combined package as green. |
| Live GitHub, G066 | `runs/20261203002546_f8b525/internal-handler.jsonl` | Exact integration test and package passed after the retained quota failure. |
| No public HTTP recipe, G073 | `runs/20261203000348_c4a45c/internal-handler.jsonl` | Three catalog/stdio tests passed. Source catalog and appended intranet recipes currently have no HTTP-config recipe; original conditional skip remains applicable. Separate `TestMcpMarketDeploymentLifecycleAndLegacySummaries` must use final full-package evidence. |
| Windows drive root, G020 | Original `full-internal-daemon.jsonl:4024` | Actual Windows-only skip. No later execution evidence; still blocked. |

For the Redis allocations, the retained private environment binds DB1 and DB2
on `127.0.0.1:65325`; the wrapper forwards both Redis flags and creates fresh
PostgreSQL clones where the package is database-backed. The ledger's clone names
match allocation records. Auth/CLI allocations legitimately record no PostgreSQL
database. This audit reads those records and does not infer current listener
ownership from historical files.

## Separate historical Agent denominator

The four earlier Agent skip identities also match their baseline terminals at
lines 130, 1605, 6646 and 14090 of the retained `logs/agent-suite.jsonl`.
The corrected `linux-agent-supplements-r2.jsonl` contains dependency-download
text before its Go JSON; parsing only objects with the required event fields
avoids mistaking these lines for test results.

| Original identity | Corrected raw terminal |
| --- | --- |
| `TestCodexExecuteRetriesAfterSignaledProcessIsReaped` | line 29, pass |
| `TestPiExecuteAttachesStdinPipe` | line 54, pass |
| `TestClaudeRootSudoPreflight/root_bypass_without_sandbox_errors` | line 62, pass |
| `TestACPManagedTerminalPreservesWindowsUnicodeShellOutput` | No corrected Windows execution; original skip retained |

The Linux report has **3 top-level tests / 6 named pass events**, zero named
failures/skips, and package pass at line 71. The guards in the current source
require Linux for the first two tests and effective UID 0 for the named Claude
child case. They establish real guarded execution, not a Windows substitute.
The initial mount-refusal log is retained and does not count as a test attempt.

## Evidence limits and reconciliation hazard

1. **Historical source pinning is incomplete.** Only 1 of the 16 referenced
   wrapper allocations stores both source HEAD and server-diff hash (the final
   I1 run). Earlier records contain exact command/database/outcome but no such
   fingerprint. They support historical execution, not an independently pinned
   assertion that every supplement ran against the final candidate bytes.
2. **Special-environment provenance is less complete than wrapper runs.** The
   bigm log has no adjacent per-run allocation; the ledger's database/container
   mapping is supported by the retained report, extension build log and
   `bigm-container-id.txt`, not by a runtime identity embedded in that test log.
   The Linux log proves named guarded passes but does not embed the claimed
   Go 1.26.11 version, container/image digest or source fingerprint. Do not
   upgrade these documentary environment mappings into stronger raw proof.
3. **Two real platform gaps remain.** Neither Windows drive-root behavior nor
   cmd.exe Unicode output has a passing Windows execution. The count remains
   **101 pass / 1 retired / 1 catalog-inapplicable / 1 Windows blocked**, plus
   **3 additional Linux passes / 1 additional Windows blocked**.
4. **Old reconciliation loses execution history.** Private `reconcile.py`
   stores the last terminal per identity, so a later final-gate opt-in `skip`
   can overwrite an earlier actual pass. It also has no explicit additional
   Agent resolution fields. Preserve that script as historical evidence.

## Prepared reconciliation utility

With parent authorization, a new private `reconcile-r2.py` was prepared without
editing the original generator or repository ledger. It validates saved
allocation bindings, selects the latest actual named pass/fail over later
skips, preserves every terminal in `all_evidence`, retains failed package exits,
and resolves the separate historical Agent identities. A later actual failure
does supersede an earlier pass. Retirement/catalog replacement checks retain
their own status rather than inflating original passing counts.

The utility's `--self-test` passed using existing real pass/fail/skip records,
mixed download-text/Go JSON and allocation-object shapes, plus isolated merge
cases for later skip, later failure, deduplication and full history retention.
This was a parser/merge check only; **full reconciliation was not run while
the final gate was active**. Output creation uses exclusive mode and refuses
to overwrite an existing report.

After the parent confirms final-gate completion, the ready command is:

```sh
python3 /Users/artisan/.multica/personal-work-20261202/repair/go/reconcile-r2.py \
  --output /Users/artisan/.multica/personal-work-20261202/repair/go/backend-skip-resolution-final-r2.json
```

Inspect that new report and final package outcomes before explicitly updating
the repository ledger. The final gate is independent of these historical
supplemental passes; this audit does not claim its completion or task closure.
