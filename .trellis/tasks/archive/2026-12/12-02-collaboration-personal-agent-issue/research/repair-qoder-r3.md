# Qoder bounded-drain fixture diagnosis

## Failure location and controlled causality

The final gate `repair/make-check-final-r2.log` failed naturally in
`TestQoderBackendIgnoresLateReaderOutputAfterGrace`. Its raw package evidence is
`repair/go/runs/20261203120054_cb1490/pkg-agent.jsonl:5538–5544`.
The test launched its fake Qoder process, then hit its existing 3-second guard.
Crucially, it never logged `qoder session created` or `qoder finished`: the
failure occurred before the reader-drain phase, despite the assertion's generic
`qoder result blocked waiting for reader shutdown` message. The neighboring
leaked-stdout case spent 1.012 seconds completing its protocol before passing.

The first directed run reproduced the original generated check environment,
race instrumentation, two-worker setting and per-package private HOME/TMP.
Both unchanged cases passed. That run is retained as baseline evidence and is
not a repair claim.

Both bounded-drain fixtures parsed each ACP request ID by launching an external
`sed` pipeline. This adds unrelated child-process startup to the same 3-second
budget that is supposed to guard post-prompt shutdown. A controlled private
`sed` replacement recorded its PID, parent and exact synthetic input, then
blocked. With the original fixture, the original assertion failed at 3 seconds.
The marker proves the process was still handling ACP `initialize`, ID 0;
session creation, prompt response and bounded drain had not been reached.

This establishes a deterministic dependency-induced startup failure matching
the original failure phase. **The old log does not capture the exact OS event
that delayed its original process, so that historical attribution remains
unproven.** No assertion that host load, a specific macOS service or reader
shutdown caused the original event is made.

## Change boundary

Only `server/pkg/agent/qoder_test.go` changed. The two controlled bounded-drain
shell fixtures now extract their compact, nonnegative numeric ACP request IDs
with shell parameter expansion. Requests come from the existing Go JSON
encoder; this is not a general-purpose production JSON parser. Production
`qoder.go`, process ownership, ACP transport and result handling are unchanged.

The same controlled blocked `sed` experiment now passes both original tests,
and the `sed` invocation marker does not exist. This proves the unrelated
subprocess is no longer needed. The fixtures still emit the same prompt
response, `ok` output and delayed `late` notification, and keep their existing
child-process lifetime. The original 25 ms drain grace, 3-second assertion,
5-second context, 150 ms late-output observation and exact status/output
assertions remain unchanged. No retries, skips or timeout extensions were added.

## Evidence

All private paths below are under
`/Users/artisan/.multica/personal-work-20261202/repair/`.

| Attempt | Recorded command log / raw package | Result |
| --- | --- | --- |
| Unchanged isolated baseline | `qoder-r3/baseline.log`; `go/runs/20261203124216_f4ca36/pkg-agent.jsonl` | Both original targeted cases passed; not a fix |
| Controlled dependency block, unchanged source | `qoder-r3/blocked-sed-red.log`; `go/runs/20261203124433_2d5420/pkg-agent.jsonl`; `qoder-r3/blocked-sed-red.marker` | Original late-output test failed at 3 s, before initialize response |
| Same dependency block, two fixture parser changes | `qoder-r3/blocked-sed-green.log`; `go/runs/20261203124554_783548/pkg-agent.jsonl` | Both targeted cases passed; no sed invocation |
| Full Agent package, original race settings | `qoder-r3/agent-full-race.log`; `go/runs/20261203124637_1d37ed/pkg-agent.jsonl` | Exit 0; package pass at line 15060, 359.309 s; 1,997 named passes, 4 platform/root skips, zero failures |

`qoder-r3/run.sh` records the environment replay recipe. It loads the original
private source and generated `check-20261203031313-10572/check.env`, uses the
same package wrapper and real Agent CLI guard, and allocates a new HOME/TMP for
each recorded attempt. The complete package run retains the original 40-minute
package ceiling, `-race`, `-p 2`, `-parallel 2`, and forces uncached execution.
Every allocation records source HEAD, server diff digest, command and exit.
The actual full command contains the runner's default `-timeout=5m` followed
by the explicit original `-timeout=40m`; Go uses the last flag. Its observed
359.309-second completion also exceeds the former default without truncation.

The full-package run records HEAD
`315ac130d965221adc2a64fb0f50533ce59e642a` and server diff digest
`7fbc7b778f79b9cd24be07e890d0d4611852fd665389d5231016f133cc095652`.
This differs from the earlier final gate's HEAD; the main session is handling
the concurrent source change. The evidence belongs to these recorded bytes,
not a claim that the old full gate passed retroactively.

The full run has 1,232 top-level passes and 3 top-level skips; the fourth named
skip is the root-only Claude child case. The four skipped identities are the
Windows Unicode-shell case, Linux signal/reap, Linux stdin-fd, and root-only
preflight. Existing Linux supplement evidence remains separate; Windows is
still unverified. The two repaired cases passed within the full package in
0.40 s and 0.57 s. `qoder-r3/full-agent-summary.json` binds these counts and
terminal line numbers to raw SHA256
`025f86e4842c944b416a8d3432df4193633218cbf79a6abc073e5bc688248e3c`.

`qoder-r3/qoder_test-before.go` preserves pre-edit bytes.
`qoder-r3/fixture-parser-verification.json` records two shell syntax checks,
compact numeric ID checks for 0, 1, 2, 10, 104 and 2147483647, the source hashes,
and absent green sed marker. Formatting and scoped whitespace checks passed.

The historical root-cause limit above remains explicit even if the complete
package passes. A new complete repository check is still required; none of
these directed runs establishes overall task completion or Windows coverage.
