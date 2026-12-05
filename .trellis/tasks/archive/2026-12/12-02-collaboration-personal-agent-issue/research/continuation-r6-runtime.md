# r6 continuation runtime and verification boundaries

The existing task was reactivated without creating a duplicate. Original checkout
is `/Volumes/artisan/code/2026/multica-0.4.37`; HEAD at intake was
`315ac130d965221adc2a64fb0f50533ce59e642a`, branch `codex/simple-navigation`.
All existing edits, other-session sidebar/preferences/popover work and raw
failure evidence remain in that checkout. No commit or archival has occurred.

Private evidence root: `/Users/artisan/.multica/personal-work-20261202/repair/`.
New intake/runtime/source receipts are in `continuation-20261203-r6/`.
The first urllib health probes returned502. Direct loopback requests with a
proxy-free opener returned200; health identified listener10553, commit315ac130d,
start06:39:50Z. The exact database connection returned
`multica_check_20261203051157_75601_api`. Web listener10681 served the retained
build `Mz-PsLM3frHw-8bxDnlhz`. Launcher/PGID10516 and10666 and listener ownership
were rechecked before stopping **only these two owned groups**. Full registry
state was copied first to `retained-r4-environment/`; cleanup log confirms all
components stopped. Database retained. Old password process records were not used.

The generic status mismatches are retained: the current source differs from
old runtime provenance; the exact API direct health/listener/database probes
are separate evidence. Do not reinterpret the generic mismatch as healthy.

## Isolated acceptance candidate

Another session ran `make check` against the same checkout and still serves
shared Web/renderer output. It was neither stopped nor edited by this task.
To avoid replacing those artifacts, a managed detached worktree was created at
`/Users/artisan/.codex/worktrees/personal-agent-acceptance-r6/multica-0.4.37`.
Current tracked worktree bytes and all nonignored untracked files were copied
there, preserving the original. The frozen manifest records44,226 paths,
including the untracked sidebar modules; modes/symlinks are retained. A fresh
`pnpm install --offline --frozen-lockfile` installed existing locked dependencies.
All24 checked workspace dependency realpaths point into the candidate itself.

The private Go wrapper copy hashes/scans the candidate and records its actual
source_root; it does not silently attribute original-source hashes to copied
execution. Original wrapper and all past receipts remain untouched. The new
full-check recorder hashes tracked+untracked path sets before/after, compares
candidate product bytes against the original, and rechecks tool/config/workspace
bindings. Make exit and source acceptance are separate fields.

## Actual current results

Focus/reveal implementation and independent review:
`repair-quick-create-focus-r6.md`, `quick-focus-independent-r6.md`.
Final bounded units:12files/313pass/0fail/0skip; Views typecheck and lint exit0
with27 pre-existing warnings. Deterministic red evidence and intermediate
harness failures remain retained.

Production Web and Electron builds completed in the isolated candidate.
`affected-browser.json`: complete quick-create file,17pass/1skip/0fail/0flaky,
workers1/retries0. The original portal/refinement-answer focus case passed with
unchanged focus/dialog-visible/zero-submit assertions. The one recommendation
case needs its deterministic provider; it is assigned to supplemental execution,
not counted as passed. The affected runner stopped its own API/Web afterward.
This result is not the complete repository gate.

Supplemental browser/native execution now owns the candidate's serial native
slot. Main will not replace its build artifacts until the slot is released.
Fresh backend supplements are independently assigned with current source and
runtime receipts; performance tests run exclusively. Full make-check is pending
until affected/supplemental execution has released shared artifacts.

S040 remains causally unresolved: original failing Electron trace was disabled,
and the retained failure lacks collision/action/form state needed to attribute
its Backlog mismatch. `s040-causal-audit-r6.md` documents this limitation and the
minimal next discriminating experiment. Two native Windows tests remain blocked.
No all-green or task-complete claim is justified.

## Fresh supplemental finding

Backend supplemental commands completed7pass/1fail, named events12pass/1fail,
zero skips. The live skills integration received GitHub403 (primary rate limit
exhausted); that latest failure supersedes its historical pass. No quota retry
or personal token substitution was used. pg_bigm, both I1 performance tests,
triage scale/wire, M1 fixture and Linux guarded tests now have current source
receipts. See `research/backend-supplements-r6.md` and private
`backend-supplements-r6/summary.json`.

First candidate password browser batch completed9pass/1fail/0skip. Native
personal-work compatibility reached a renderer GET200 after reload, then the
fixture's separate page.request GET returned401. This failure is preserved in
`browser-supplements-r6/personal-snooze-r1.json`; the shared refresh helper's
identity handling is under bounded diagnosis. It is not classified as passed.
Full make has not started while that source diagnosis remains open.

## Full gate running, 2026-12-03 16:38 Asia/Shanghai

Main recorder `/Users/artisan/.multica/personal-work-20261202/repair/continuation-20261203-r6/run-final.py`
started the fresh full `make check` in the isolated candidate, with exact
original/candidate product bytes matching at admission. Its receipt is
`continuation-20261203-r6/final/run.json`; log `make-check-final-r6.log` in that
same r6 root. Parent tool session36142 owns the recorder. Do not restart or
reinterpret a running check as complete.

The candidate's private pnpm wrapper forwards exact arguments to installed pnpm;
only build commands wait while `supplemental-artifact-lease` exists. **Remove
that lease only after focus_repair confirms all supplementary API/Web/renderer
and native processes stopped and artifacts released.** Static/TS/Go may overlap
supplements, builds/full browser may not. Recorder review is in
`recorder-review-r6-lease.json`; wrapper/env/tool/workspace hashes are rechecked
at completion. Main must independently reconcile all outcomes after actual exit.

Native refresh failure causal correction now passed full compatibility2/2 in
the same127.0.0.1API/localhost-proxy environment. Shared E2E helper reads through
renderer current identity, preserving both200 and exact-ID/heading/handler
assertions. Original/candidate helper SHA256 matches; snapshot in
`fixture-identity-fix-source.json`. No production rebuild required for this
fixture-only change. Subsequent long password batch hit in-memory login429;
private runner restores previous per-spec owned API restart isolation without
changing production limits/assertions. Those failures remain retained.

Active child responsibilities: focus_repair executes all original124 browser
supplements serially using current candidate, private `browser-supplements-r6/`;
backend_supplements completed backend results and is preparing current M1
browser fixture in a separate owned legacy API for the native lane;
independent_review audits receipts and eventual complete-run outcomes. Original
source edits remain in original repo, all acceptance builds occur in candidate.

Backend repository ledger has been updated to fresh actual state with backup:
100originalpass/1live-providerfail/1retired/1catalog-inapplicable/1Windowsblocked,
plus3Linuxpass/1Windowsblocked. Full reconciliation must merge
`backend-supplements-r6/supplemental-events.json` into the existing collector so
pg_bigm/Linux current receipts are retained. Never let later opt-in skips erase
the live-provider failure. Full gate still separate from supplement disposition.

## r6 interrupted; r7 active

Full r6 was deliberately terminated by verified owned process-group SIGTERM
when independent audit confirmed another known navigation-response lifetime
failure in `collaboration-information-recovery.ts`. Receipt records subprocess
exit-15/shell143, source_acceptance=true, gate_acceptance=false and zero candidate
path drift. Completed:static15/15, TS1139files/14522tests, test-go shell. Interrupted:
dev-env shell. Not executed:Go race/vet/final builds/default browser. Separate
`final/interruption-summary.json` and `research/final-r6-audit.md` preserve this.

The bounded information refresh fix now uses current renderer-authenticated
fetch after the same successful navigation response fence, preserving second200,
schema, exactID, heading and raw checkpoint assertions. Original and candidate
hashes match; independent review found no issue. The old CDP failure remains.

**Current full recorder:** `continuation-20261203-r6/run-final-r7.py`, tool
session9916; output `final-r7/run.json`, log `make-check-final-r7.log` in the same
r6 private root. It only changes output names from the reviewed recorder and
retains the build lease. Do not reuse r6 session36142 (completed). r7 must run
to terminal, then exact inventories/source audits are still required.

Supplemental snapshot before r7:101/124 pass,2latestfail,21notrun. Information
recovery needs its two full cases after the fix with per-case owned API isolation.
Changelog default-reader failure was a newly prepared empty feed fixture;
owned feed corrected to candidate built-in bytes, complete files still need
rerun. No product locale/UI claim follows from that environment mistake.
