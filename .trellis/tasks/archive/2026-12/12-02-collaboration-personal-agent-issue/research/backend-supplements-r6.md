# Backend supplementary executions — r6

## Outcome

Executed the current-source special-environment checks that lacked pinned
historical provenance. Seven command groups passed; the live skills provider
group failed. Across these eight groups there are **12 named test/subtest passes,
one failure and zero skips**; at the top level this is **nine passes and one
failure**. Named child events are not additional independent tests.

**G066 is now an actual latest failure:**
`TestFetchFromSkillsSh_AnthropicPptxIntegration` received GitHub HTTP 403 with the
production classification `primary rate limit exceeded`. Preserve its earlier
historical pass, but do not select that older pass over this new failure. No
unchanged retry, personal token borrowing, timeout change or assertion weakening
was attempted. This lane did not change any production or test source.

The two native Windows cases remain blocked. S040 and the complete repository
check belong to the parent; none of these results establishes their completion.

Private evidence root throughout:
`/Users/artisan/.multica/personal-work-20261202/repair/backend-supplements-r6/`.

## Exact executions

`summary.json` binds every raw stream by SHA256 and package terminal.
`supplemental-events.json` contains each exact package/test/action/time/log-line,
source identity, package exit and receipt digest for deliberate reconciliation.
All selected tests reached unique terminal events; no unfinished named tests or
new skips were found.

| Group / original identity | Raw evidence | Result |
| --- | --- | --- |
| G028 I1 P95 | `i1-p95-receipt.json` → `../go/runs/20261203155956_75b589/internal-handler.jsonl:429` | Named and package pass; exit 0 |
| G029 I1 disable P95 | `i1-disable-p95-receipt.json` → its recorded fresh handler stream, line 45 | Named and package pass; exit 0 |
| G067 triage scale | `triage-scale-receipt.json` → its recorded fresh handler stream, line 60 | Named and package pass; exit 0 |
| G066 live skills provider | `live-skills-receipt.json` → `../go/runs/20261203160714_df8103/internal-handler.jsonl:9` | Named and package fail; exit 1 |
| G068 triage wire export | `triage-wire-receipt.json` → its recorded fresh handler stream, line 7 | Named and package pass; actual `triage-wire.json` produced |
| G001 real pg_bigm | `pg-bigm.jsonl:5`; `pg-bigm-receipt.json` | Named and package pass; race enabled |
| G004 M1 fixture | `m1-fixture-receipt.json`; `../go/runs/20261203161109_15b0c4/cmd-server.jsonl:82` | Named and package pass; two actual authenticated HTTP probes pass |
| Linux signal/reap | `linux-agent.jsonl:29`; `linux-receipt.json` | Actual Linux named pass |
| Linux stdin pipe | `linux-agent.jsonl:54` | Actual Linux named pass |
| Root preflight | `linux-agent.jsonl:58` | Actual root-only child pass; its two companion children and parent also pass |

The Linux command contains three top-level tests and six named events, with
package pass. It is not Windows Unicode-shell or drive-root evidence.

## Source and environment identity

The executions used the original checkout explicitly:
`/Volumes/artisan/code/2026/multica-0.4.37`.
At each start/end, the receipts bind HEAD
`315ac130d965221adc2a64fb0f50533ce59e642a` and server tracked-diff SHA256
`7fbc7b778f79b9cd24be07e890d0d4611852fd665389d5231016f133cc095652`.
The full relevant path snapshots include **5,251 tracked and untracked server
and guard files**, their content hashes and modes, excluding generated
`server/.artifacts/` evidence. Every before/after snapshot matched. This refreshes
backend source evidence only; it does not bind the parent's later frontend build.

The existing per-package wrapper was inspected before reuse. Its hardcoded
original source root is intentional in this lane. Handler/M1 runs use newly
allocated databases cloned from the task template, private HOME/TMP, the actual
agent-CLI guard and fresh output files. The wrapper records each command,
database, HEAD, server diff and terminal status in a fresh allocation. Existing
logs were not overwritten. All selected tests use explicit opt-in flags and
`-count=1`; performance commands omit race instrumentation, other handler/M1
commands enable it. Host compiler is recorded honestly as **Go 1.27.0 darwin/arm64**.

Redis and pg_bigm were inspected before reuse. Both have the existing
`multica.task=collaboration-personal-agent-issue` label and the IDs/loopback ports
recorded in the handoff. Their inspection receipts retain IDs, images, labels,
ports and running state. These scoped checks do not flush shared Redis. Fresh
PostgreSQL clones keep independent test data.

The real pg_bigm check used container
`f323802988ab6c6e0297a56ce876b8a242bcdca517de6315f05f94f12b8f3504`,
image `sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce`,
loopback 52021. It allocated a new database in that owned container, verified
`current_database()`, PostgreSQL version and real pg_bigm 1.2 availability, then
ran the original opclass test with the guard and `-race`. It did not change the
host PostgreSQL installation. The connection secret is not printed; its digest
and nonsecret runtime identity are in the private receipt.

## Performance results

The parent granted an exclusive performance slot. I1 P95, I1 disable and triage
scale ran sequentially with `-parallel 1`, each in a separate fresh clone and
without race overhead. The slot was released only after all three terminated.
The parent did not run its full Go gate concurrently. Other unrelated machine
activity is not controlled; these remain local measurements, not universal
latency guarantees. Original sample counts, warmups and frozen limits are intact.

- I1 detail P95 **100.991 ms**, preview **165.379 ms**, closure **1,576.451 ms**.
- I1 disable preview P95 **556.013 ms**, apply **1,870.416 ms**.
- Both I1 suites satisfy their unchanged **2,000 ms** P95 targets. Raw samples,
  first-access values and wait observations remain in their Go streams.
- Triage's original 10,000 formal / 2,000 pending baseline completed and passed.

These fresh individual/package passes replace the old evidence limitation where
I1 disable/triage named passes came from a combined package that exited 1. The
old failed combined run remains unchanged.

## Live-provider failure classification

The real integration test reached `fetchFromSkillsSh`, then failed reading the
`anthropics/skills` repository tree. Its raw stream records the original warning,
assertion and both failure terminals. Current `skill.go:1876` emits the exact
`primary rate limit exceeded` label only for HTTP 403 with the allowlisted
`X-RateLimit-Remaining` header equal to `0`. A generic 403 gets a different,
unconfirmed-reason label. Thus this new observation supports exhausted quota;
it does not retroactively explain any old 403 without that evidence.

The response headers themselves are not emitted by this existing test, so this
report relies on that source-bound classifier and does not invent a reset time.
No new network probe was used as a substitute for the failed request. Credentials,
response bodies and personal account tokens were not copied into the report.
The passing local error-classification tests from other runs are separate from
this failed external integration.

## M1 fixture and Linux details

M1's opt-in Go fixture starts its own `httptest` router and exports the two
synthetic scenarios. This lane called each scenario's actual completion-preview
endpoint with its scoped fixture identity and observed HTTP 200, a populated
authorization binding and verdict `pass`. It then wrote the owned `.stop` file,
allowing the fixture and package to exit successfully. `m1-probes.json` records
those results without tokens. This fixture's `{api_url, scenarios, expires_at}`
shape is **not** the production-browser `{apiBase, fixtures, artifactPackaging}`
producer contract; it cannot replace the parent's M1 browser execution.

The first Linux attempt failed at Docker container creation: the daemon could
not bind the host private source path. No test started. The original script,
`linux-mount-refusal.json` and tool-session failure remain. The corrected script
used a new owned container and `docker cp` of the already frozen source, with no
host credentials or ambient CLIs mounted. Source files were made nonwritable
with `chmod a-w`, and all 5,251 content hashes were checked **inside the container
before and after** execution. Root could technically override those permissions;
the actual post-run hash check proves these source bytes remained unchanged.
The original checkout still matched the frozen content snapshot after execution.

Pinned image:
`sha256:ea47ee45f1284d60f9cc09cb2c3bb4f508c256b640bd8bb30342ff13d1adcb52`.
Actual compiler: **Go 1.26.11 linux/arm64**; actual UID: **0**. The real agent-CLI
guard wraps the test command; each executable used by the selected tests is its
owned fake fixture. No real model account or installed Agent CLI was used.
`linux-running.json`, `linux-image.json`, `linux-source.json` and
`linux-receipt.json` retain the exact image/container/tool/source/command identity.

## Cleanup and handoff

`cleanup.json` independently confirms the owned Linux container is stopped and
the M1 API listener is gone. The Docker holder (`sleep infinity`, PID 1) records
exit 137 after `docker stop`; the selected Go command had already exited 0 and
its source audit had completed before that cleanup. Do not confuse the stopped
holder exit with the completed test-command exit. Fresh databases and the stopped container are
retained for evidence. Existing task Redis/pg_bigm containers remain available;
no unrelated process/service was stopped. This lane created no Web, Electron or
shared build process and changed no application/test source. Lint/typecheck were
not rerun for this evidence-only lane; the parent owns final repository checks.

For reconciliation, merge `supplemental-events.json` by exact package/test and
actual event time. Include the new direct pg_bigm/Linux streams explicitly:
they are outside the old `go/inventory.jsonl` wrapper index. Preserve every
historical terminal and receipt; the new live-provider failure must supersede
the old pass, while later default opt-in skips must not erase actual executions.
Windows remains two external validation blockers. Do not report full acceptance
or archive based on this bounded backend work.

## Authorized extension: current M1 browser producer

After the bounded backend executions, the parent authorized private M1 browser
fixture preparation for the serial browser lane. The sibling delegated allocation
and startup of one dedicated legacy API; this lane still starts no Web, renderer,
Electron or build. Evidence is under private `backend-supplements-r6/browser-m1/`.

The new database is `multica_personal_work_r6_m1_162842`, API loopback port 60756.
It was freshly migrated through 894. The API uses the sibling's frozen-candidate
binary from `browser-supplements-r6/api`; health commit, binary digest, actual
listener, command, database, config digest and allocation are recorded in
`m1/api-provenance.json`. The flat private environment is
`m1/config.private.json`. Web 60757 and renderer 60758 are reserved for the sibling.
The artifact roots are private `browser-m1/staging` and `browser-m1/output`, with
explicit config ID `personal-work-browser-m1-r6`.

The historical producer was copied into this evidence directory, required to
receive all configuration explicitly, bound to `pg` physically inside the
candidate workspace, and changed to refuse an existing initial fixture file.
The source recipe and modified script hashes are in `preparation.json`.
It created two ordinary issues, explicit delivery policy, synthetic owned
runtime/tasks and staged local artifacts. It does not call a real provider.

Two preparation defects were preserved and resolved at their actual boundaries:

1. The first API was constructed while the staging root was mode 0700. The
   producer later seals it to 0500, but `artifact.New` checks the exact mode at
   router construction and had already disabled the packager. The first package
   POST returned 503 `artifact_execution_unavailable`; no approval was produced
   by that rejected request. After verifying ownership, only this API was
   restarted with the same already-sealed roots. The package flow then succeeded.
   Original log, staged fixture, runtime proof and `producer-receipt.json` remain;
   `package-sealed-receipt.json` records the corrected environment attempt.
2. The old producer read a nonexistent top-level `output_digest`, so its first
   packaged fixture omitted `artifactDigest`. The actual `artifactResponse`
   carries `receipt.output_digest`. A readiness assertion caught the missing
   field before browser admission. Read-only GETs of both artifact-package
   receipts verified `status=succeeded`, `result_code=packaged`, exact existing
   execution/spec/receipt identities and the 64-character output digest. The
   fixture was filled from those original receipts without replaying execution.
   `fixture-packaged.json` retains the deficient version;
   `fixture-corrected.json`, `readback-{web,desktop}.json` and
   `fixture-correction-receipt.json` retain the correction. The separate
   `producer-corrected.mjs` uses the proper receipt field and checks actual success.

Final fixture `fixture.json` SHA256:
`a683ee12b1f6eea18d901c813524da0373df610ea38d88d7570f0afc7f4f3449`.
`ready.json` verifies both issues still `in_review`, both exact successful
artifact receipts, `local_synthetic_success`, zero provider calls, and unchanged
candidate server source bytes. This is preparation evidence, not a browser pass.
The sibling owns the two actual Web/Electron tests and their outcomes.

At this handoff the owned API PID is **91206** and remains running solely for
those tests. Recheck its current listener/command before any stop; the PID is a
snapshot. This lane will stop its API after the sibling releases its clients,
leaving database, artifacts and all failed/successful evidence intact.
