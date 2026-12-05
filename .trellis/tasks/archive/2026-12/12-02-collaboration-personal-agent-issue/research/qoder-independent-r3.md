# Independent Qoder fixture review — 2026-12-03

## Verdict and scope

No actionable defect found in the narrow fixture change. Replacing external
`sed` with shell parameter expansion is appropriate for these two controlled
ACP request streams and removes an unnecessary process dependency from their
bounded timing budget. It does not change production Qoder behavior or prove
which OS event delayed the historical final-r2 run.

Reviewed `server/pkg/agent/qoder_test.go`, its saved pre-edit bytes, the real
transport in `hermes.go`, production `qoder.go`, and recorded red/green package
streams under private `repair/qoder-r3/`. No tests, builds, services or source
edits were performed by this reviewer. Only this report was written.
Current HEAD is `315ac130d965221adc2a64fb0f50533ce59e642a`; the external UI commit
was left untouched.

## Protocol and assertion preservation

`hermesClient.request` owns an integer `nextID`, initially zero, increments it
under its mutex, and emits the request with `json.Marshal` plus a newline.
These fixtures receive the local compact request representation, with numeric
IDs 0/1/2 for initialize, session/new and session/prompt. They are not parsing
an arbitrary external peer's JSON. The top-level `id` is emitted before the
method/params keys, so selecting the first `"id":` token identifies the request
ID rather than a nested parameter.

The two expansions remove the prefix through `"id":`, then remove the suffix
starting at the first nondigit. They preserve zero and multidigit IDs as strings
for the response's numeric JSON field. The private parser receipt covers
0, 1, 2, 10, 104 and 2147483647, plus syntax checks of both complete shell
fixtures. Arbitrary whitespace, signed/string IDs and general JSON parsing are
not promised by this fixture-only implementation; none is emitted by the
controlled request path being tested.

The saved pre-edit/current comparison contains exactly the two parser changes
and their explanatory comments: eight added lines, two removed lines. Both
fixtures still return the same session ID, `ok` text, terminal response and
usage; one retains a child holding stdout open, and the other retains the
delayed `late` notification. The original 25 ms reader grace, 3-second result
guard, 5-second context, 30-second execution option, 150 ms late-output
observation and exact completed/output assertions remain unchanged. No skip,
retry, timeout extension or exception suppression was introduced.

The recorded test-source hash matches current `qoder_test.go`:
`6ec448857451c857650f38682f425fcaf2e164fe7b191b89de5335f82d9a7b48`.
The production `qoder.go` hash also matches the receipt:
`6feb9f820e333c57d9e223afd68973d77952e14894a1abdf7154cd935d00f50d`.

## Red/green evidence and causal limit

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/`.

| Evidence | Independently inspected result |
| --- | --- |
| `qoder-r3/baseline.log`, package run `20261203124216_f4ca36` | Both unchanged targeted tests passed; this is baseline evidence only. |
| `qoder-r3/blocked-sed-red.log`, package run `20261203124433_2d5420` | Original late-reader case failed at 3.01 s with the original assertion at line 690. |
| `qoder-r3/blocked-sed-red.marker` and `probe-bin/sed` | The controlled replacement recorded receiving compact ACP initialize with ID 0, then deliberately blocked. No session-created/finished log appeared. |
| `qoder-r3/blocked-sed-green.log`, package run `20261203124554_783548` | Both changed fixture cases passed, at 1.98 s and 0.68 s; receipt records no invocation of the blocked sed. The late-reader log reached session creation and completed prompt. |

Allocation records bind each attempt's exact command, HEAD, server diff digest
and terminal exit. The red run retained the original server diff digest despite
the intervening frontend commit. The green digest changed with the test fixture
edit. The controlled red therefore demonstrates that external parser blockage
can produce this assertion **before** reader-drain logic is reached, and the
green demonstrates removal of that dependency while retaining the original
test expectations.

Final-r2's original failure similarly had no session-created or finished log,
so the generic assertion did not establish a reader-shutdown defect. However,
the historical log lacks a trace of its original `sed` process or scheduling
events. The controlled experiment proves a possible, reproducible dependency
failure, not that `sed` was conclusively the historical cause. The owning
`repair-qoder-r3.md` explicitly preserves this distinction; its conclusion
scope is honest. No production timing or shutdown change is justified by this
evidence.

## Outstanding execution

At review time, full Agent race run `20261203124637_1d37ed` is still marked
`running`; no full-package pass is claimed. Its recorded command includes the
private wrapper's `-timeout=5m` followed by the explicitly supplied
`-timeout=40m`, leaving the intended original 40-minute package ceiling, with
`-race -p 2 -parallel 2 -count=1`. This package ceiling is separate from the
unchanged short per-test assertions.

The parent must inspect that run's terminal result, then execute the new
complete final-r3 gate against stable current source. Targeted green runs do
not replace either gate or native Windows coverage. Preserve final-r2's failure
and the S040 unresolved native-drag finding independently.
