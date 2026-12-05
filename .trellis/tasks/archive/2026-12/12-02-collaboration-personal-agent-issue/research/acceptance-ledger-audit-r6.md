# Independent acceptance-ledger audit — r6

## Scope and verdict

This review reads the existing raw browser/Go evidence and source recorders.
It starts no tests, browsers, builds, services or database connections and changes
no runtime, source or existing ledger. Historical actual passes are substantiated;
they are not a claim that the current, changing candidate has passed acceptance.
S040 remains causally unresolved and two Windows-only executions remain blocked.
The parent owns the new complete gate and current supplemental runs.

Private paths below are relative to
`/Users/artisan/.multica/personal-work-20261202/repair/`.

## Browser evidence

Independently traversed every result referenced by
`research/browser-repair-resolution.json`, matching exact file, leaf title,
project, status, retry and start time in the raw Playwright JSON. All **188
recorded attempts across 71 reports** match exactly once. All 133 case IDs and
file/title identities agree with `browser-baseline-inventory.json`:
**9 original failures and 124 original skips have an actual latest pass**.
The 133 selected passes come from **50 reports**, each configured with one
worker; every selected result has retry 0. No missing or mismatched referenced
result was found. Failed attempts, including S040's Backlog mismatch, remain in
`all_evidence`; subsequent passes do not delete them.

This is an audit of referenced outcomes, not a claim that all 71 reports passed
as complete runs. Likewise, a passed test within a mixed report is an individual
execution fact. The default r4 run remains 374 pass / 124 skip / 1 failure and
its diagnostic-only focus pass remains distinct.

The selected browser reports carry normal Playwright config/suites/stats, not
an embedded final source/build fingerprint. Sidecars add useful runtime facts:
for example `password-human/personal-native-r2-runtime.json` and
`snooze-full-r2-runtime.json` record API commit `2665904ba`, task database,
URLs, owned process and binary SHA256. They do not bind the current frontend
source or new Web/renderer build. Subsequent `315ac130d` UI changes, uncommitted
sidebar/preferences/popover work and this focus repair therefore require new
current-candidate execution rather than relabeling these historical passes.

The 124 original skip identities remain organized into these original batches:

| Batch | Original identities |
| --- | ---: |
| pay241 | 22 |
| password-human | 20 |
| password-auth | 16 |
| admin | 9 |
| legacy-assist | 8 |
| legacy-native / legacy-cli / inbox-snooze | 6 each |
| four-role / legacy-recommend / personal-work | 4 each |
| admin-resource / legacy-mentions / password-migration | 3 each |
| detail-provenance / p6-knowledge / m1-completion | 2 each |
| device / legacy-changelog-live / mcp-catalog / admin-init | 1 each |

Use those exact IDs and current final build/environment receipts when updating
supplemental acceptance. A default skip cannot refresh a supplemental pass.
New unrelated tests added since the 499-case baseline need a separate inventory,
not silently appended baseline IDs. Keep S040 as `unresolved_root_cause` even
if its current run passes again.

## Backend evidence

Read the newer independent r4 reconciliation at
`continuation-20261203/final-r4/backend-resolution-review.json`, rather than
assuming the older repository ledger already includes it. Independently checked
all **104 non-Agent plus four Agent baseline skip terminals**, then matched all
**349 recorded evidence terminals across 43 raw streams** by package/test/action
and recorded line. No missing or mismatched terminal was found.

The valid disposition remains **101 actual original passes, one retired
contract, one catalog inapplicability, one Windows blocker**, plus **three
additional Linux passes and one additional Windows blocker**. Replacement
retirement/catalog assertions do not turn their original tests into passes.
Later default opt-in skips do not erase the earlier executions; later actual
failures must still supersede earlier passes.

Of the 110 selected evidence references (including six replacement-contract
references and three Agent passes), **101 carry source HEAD plus server-diff
fingerprints; nine do not**:

| Unpinned selected evidence | Current evidence limitation |
| --- | --- |
| G001 real pg_bigm | `go/bigm-test.jsonl`; named test passed, but no embedded per-run source/allocation identity |
| G004 M1 fixture | `go/runs/20261203000724_401fb3/cmd-server.jsonl`; package passed, source fingerprint absent |
| G029 I1 disable P95 | `go/runs/20261203000025_00f7fd/internal-handler.jsonl`; named pass in a package that exited 1 |
| G066 live skills GitHub | `go/runs/20261203002546_f8b525/internal-handler.jsonl`; later individual/package pass, historical quota failure retained |
| G067 triage scale and G068 wire | Same `20261203000025_00f7fd` stream; named passes in package exit 1 |
| Linux signal/reap, stdin-fd, root preflight | `go/linux-agent-supplements-r2.jsonl`; actual guarded named passes, without embedded compiler/image/source fingerprint |

G028 I1 P95 has a source fingerprint, but its selected isolated pass records
HEAD `2665904ba` and server diff `e89baf94...`, preceding the Qoder fixture change.
It is not a final-r4/current whole-server source binding. At this review the
current tracked server diff is
`7fbc7b778f79b9cd24be07e890d0d4611852fd665389d5231016f133cc095652`,
matching r4's server fingerprint. This equality does not backfill missing
historical hashes or prove any unrecorded source path.

For current supplemental acceptance, refresh these special-environment cases
with actual environment and source receipts: real pg_bigm, M1 fixture, both I1
performance cases, live skills provider, triage scale/wire and the three Linux
Agent identities. The full final gate with isolated Redis should refresh the
92 Redis identities plus ordinary TODO/replacement contracts. Verify actual
named terminal and package status after completion rather than relying on the
wrapper exit alone. This is the execution needed for current-source claims;
existing historical evidence remains valid as historical evidence.

Windows `TestIsDriveRoot` and
`TestACPManagedTerminalPreservesWindowsUnicodeShellOutput` still require native
Windows execution. Linux/container passes, compilation or skips cannot stand in.
The retired positive collaboration squad contract and absent-public-HTTP-recipe
case stay separately disposed; neither is counted as passing.

## Final source-audit requirement

The r4 recorder in `continuation-20261203/run-final-r4.py` hashes only
`git ls-files`. Its recorded zero drift correctly means **tracked sources only**.
The current workspace contains untracked production and test modules for the
other session's sidebar work, such as `sidebar-navigation-panel.tsx` and
`use-sidebar-navigation-preferences.ts`. These files are build/test inputs.
A new acceptance recorder must include relevant untracked source paths, additions,
removals and content/mode fingerprints as well as tracked paths and final HEAD.
Otherwise it could report zero drift while real build inputs changed. Preserve
r4's original receipt; do not retroactively reinterpret its scope.

The final gate and all supplemental environment records need explicit source,
binary/build, actual listener/database and final outcome bindings. The generic
r4 Desktop `mismatch` status remains distinct from check-specific static renderer
readiness and successful actual Electron fixture results; it does not establish
packaged production Main health.

## Pending outcome

Repository backend reconciliation and validation/progress/implement records
still need an intentional update after the new gate finishes. Existing older
sections are historical; do not present their pending wording as the current
status or their earlier passes as the final candidate. No all-green or archive
claim is justified by this evidence audit.

## Isolated candidate preparation review

Parent prepared the isolated checkout at
`/Users/artisan/.codex/worktrees/personal-agent-acceptance-r6/multica-0.4.37`.
Independently resolved all **24** entries in
`continuation-20261203-r6/workspace-bindings.json`; every actual `@multica`
workspace link resolves to its recorded path inside that candidate. The
candidate snapshot has 44,226 tracked/untracked entries and includes the new
untracked sidebar module example above. The private r6 Go wrapper uses the
candidate root and records `source_root`; the old original-root wrapper remains
unchanged. These are preparation facts, not test outcomes.

Reviewed `continuation-20261203-r6/run-final.py` read-only before launch. It now
captures initial/final tracked and untracked path hashes/modes/links for both
candidate and original, refuses initial product drift and records final drift.
It creates fresh evidence names and copies browser artifacts to its own final
folder. `run-affected.sh` uses the isolated candidate's allocation helpers and
flags only its owned API/Web for cleanup; one worker, zero retries, full original
quick-create file, original assertions retained.

Returned one remaining runner finding to parent: final source inspection must
also recheck wrapper/config/recorder hashes and workspace link bindings, not
only record their initial values. A Make exit0 is the command result; acceptance
must additionally require stable candidate product bytes, matching original
product bytes/HEAD and stable tools/config/links. The initially inspected runner
only reports drift and exits the Make result, so it must not be consumed as an
implicit source-acceptance verdict. Awaiting final recorder revision or an
explicit separate required final audit before any acceptance claim.

The revised recorder now records and compares `inputs_before/after` and
`bindings_before/after`, includes native Go/Node/pnpm executable hashes,
computes separate `source_acceptance` and `gate_acceptance`, and exits 3 for a
successful Make whose source acceptance failed. This closes the initial
report-only drift gap. Python parsing succeeded; no execution was launched by
this reviewer. One additional input was reported for inclusion: the private
Go wrapper reads `repair/go/environment.json` for every package, so that file's
hash must join the input set (without printing its secret contents).

Final recorder review: the private Go environment JSON hash is now included.
`continuation-20261203-r6/recorder-review-r6.json` binds the exact reviewed
recorder/wrapper/config hashes and all 24 actual workspace edges. No actionable
recorder finding remains in that inspected version. This is source review, not
an executed full check; terminal/source-acceptance fields and actual inventories
must still be verified after execution. The recorder deliberately distinguishes
recorded documentation drift from product/build/test inputs.

Independently counted `affected-browser.json`: **17 passed / 0 failed / 1 skipped**,
all retry 0. The original portal/refinement focus case actually passed. The
skipped case is original **S103**, recommendation adoption, whose existing guard
requires `ACTOR_RECOMMENDATION_PROVIDER_URL`; it needs the separate deterministic
provider environment and is not counted as passing. `affected-runtime.json`
records candidate production Web build `euwD1RMBfhLVYdAtH0ZwK`, API 19048,
Web 13968 and database `multica_check_20261203080050_82474_api`. This audit reads
those runtime receipts and does not infer that historical PIDs remain alive.
