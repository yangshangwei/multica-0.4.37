# Independent backend supplemental audit — r6

## Scope and verdict

Read-only audit of `backend-supplements-r6/summary.json`,
`supplemental-events.json`, raw JSONL logs, receipts, source manifests and
container records. No tests, builds, network requests, database operations or
services were started. All earlier failure evidence remains preserved.

The current candidate receipts bind the fresh successful supplemental runs to
HEAD `315ac130d` and server diff
`7fbc7b778f79b9cd24be07e890d0d4611852fd665389d5231016f133cc095652`. The live
skills test is a **current real failure**, caused by GitHub API HTTP 403 primary
rate limit exceeded; it must supersede earlier pass evidence for that test.
No all-green backend claim is justified.

## Receipt and terminal verification

Every one of the eight summary log paths exists and its SHA256 matches the
summary. Every event in the 13-event supplemental ledger points to the expected
raw log/action/test/line and its receipt hash matches the receipt file. The raw
terminal counts are:

| Lane | Result |
| --- | --- |
| I1 P95 | 1 pass |
| I1 disable P95 | 1 pass |
| Triage scale baseline | 1 pass |
| Live skills.sh Anthropic PPTX | **1 fail** |
| Triage wire fixtures | 1 pass |
| pg_bigm | 1 pass |
| M1 completion fixture | 1 pass |
| Linux Agent supplements | 6 named passes / 3 top-level passes |

The live-skills raw output explicitly records `GitHub API HTTP 403 Forbidden
(primary rate limit exceeded)` and `import source temporarily unavailable`.
This is an external provider limit in this execution, not a product success or
an unexplained test assertion. Do not retry it by borrowing credentials or
calling the quota endpoint merely to change the verdict; preserve this failed
receipt and the earlier pass separately.

## Environment and source binding

I1 P95/disable, triage scale/wire, live-skills and M1 receipts record the
candidate HEAD/server-diff, compiler `go1.27.0 darwin/arm64`, wrapper/guard/config
hashes, changed source list and exact package allocation. The selected package
terminals match each raw JSONL line and package exit.

pg_bigm ran against database `pwrepair_r6_bigm_20261203160713` in container
`f323802988ab6c6e0297a56ce876b8a242bcdca517de6315f05f94f12b8f3504`, image
`sha256:0a547a6067fdea4eec4cfb0887c4ddae2e91b1932cecc071541c14ee318312ce`,
PostgreSQL 17.12 with `pg_bigm 1.2`. Its exact named test passed; source changes
were empty and the raw log has one JSON terminal. The prior pg_bigm pass without
source binding is now superseded by this receipt.

M1 completion records fixture hash, API origin and Web/Desktop probes both
HTTP 200 with `authorization_binding=true`; the named test passed and source
changes were empty. This is fixture/API evidence, not installed Main or broad
browser acceptance.

Linux Agent supplements ran in an task-owned Docker container with frozen copied source with image
`golang@sha256:ea47ee45f1284d60f9cc09cb2c3bb4f508c256b640bd8bb30342ff13d1adcb52`,
`go1.26.11 linux/arm64`, root identity, frozen source manifest and per-file
hash verification before/after. The six named events (including three Claude
root preflight children) passed; the container stopped and source was unchanged.
The earlier mount-refusal record is preserved and is explicitly pre-execution,
not a test result.

## Disposition and limits

Fresh r6 outcomes update the historical supplemental ledger as follows:

- Current source-bound passes: I1 P95, I1 disable P95, triage scale, triage wire,
  pg_bigm, M1 fixture and six Linux Agent named events.
- Current source-bound failure: live-skills GitHub provider test (primary rate
  limit exceeded).
- Windows remains externally unverified for `TestIsDriveRoot` and
  `TestACPManagedTerminalPreservesWindowsUnicodeShellOutput`.
- This audit does not establish the complete `make check`, the 92 Redis
  supplemental identities, S040 native root cause, or final product/browser
  acceptance. The parent must preserve this failure when reconciling ledgers.

Receipt audit result: **13/13 supplemental event records matched; 0 integrity
findings**. The current live-skills failure and Windows gaps keep acceptance
open.

## Additional independent identity checks

All seven host-run before/after source manifests are identical, each with
5,251 entries. Independently recomputed current original-checkout SHA256 and
mode for every entry; all match. The Linux manifest hash matches its receipt;
all 5,251 copied source hashes match both the staged snapshot and the original
checkout. Wrapper-backed allocation JSON agrees with completed state, exact log,
database and exit status. All eight raw-log hashes and all 13 event receipt
hashes match independently.

Fresh read-only Docker inspection confirms the recorded Linux container/image,
task owner label, zero mounts and exited state, plus the pg_bigm container/image,
owner label and running state. No process inside either container was executed
by this review. Linux compiler/root identity and in-container source verification
are the runner's recorded observations: its script verifies per-file hashes
before and after with checked command exits, then emits the terminal receipt.
The image record independently matches Linux/arm64 and the exact image digest.

The production GitHub error classifier emits “primary rate limit exceeded” only
for HTTP 403 whose `X-RateLimit-Remaining` header trims to `0`
(`server/internal/handler/skill.go`). This narrows the new failure beyond a bare
403; the audit does not infer quota-reset time or attribute old unclassified
403 failures. No external request was retried.

The same 5,251 hash/mode entries also match the isolated acceptance checkout
`personal-agent-acceptance-r6/multica-0.4.37` at review time; this binds the
host supplemental source bytes to the candidate server/guard bytes. No source
was copied or changed by the reviewer.
