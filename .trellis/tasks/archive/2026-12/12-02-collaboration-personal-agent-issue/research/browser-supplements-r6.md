# Current candidate browser supplements — r6, in progress

All services and browser runs belong to the isolated candidate
`/Users/artisan/.codex/worktrees/personal-agent-acceptance-r6/multica-0.4.37`.
Private evidence/scripts: `/Users/artisan/.multica/personal-work-20261202/repair/browser-supplements-r6/`.
Parent granted the serial native slot after candidate Web/Desktop builds.
No source builds occur while these artifacts are consumed. API and CLI are new
private binaries built from candidate sources; artifact hashes are saved before
runs. New per-environment DBs, ports and private paths replace all stale PID records.

The immutable baseline has124 skipped identities. Planned batches cover
password human20, four-role4, PAY22, personal4, Snooze6, password-auth16,
password-migration3, legacy detail2/native6/CLI6/mentions3/changelog1,
AI assist8/recommendation4, MCP1, admin9/resources3/init1, device1, P6knowledge2
and M1completion2. Reruns are not new identities. Reports preserve actual
pass/fail/skip/not-run separately; S040 remains causally unresolved on any pass.

## First execution and causal follow-up

`personal-snooze-r1.json`:9pass/1fail/0skip. The native compatibility case
failed in refreshDirectedIssue: the renderer's actual reload GET succeeded200,
but a second page.request.get to the localhost proxy returned401. This new
allocation uses127.0.0.1 for the API cookie domain; the compatibility test's
owned proxy useslocalhost. The renderer has its own Bearer identity, while
Playwright's separate request context lacks a matching cookie for that host.
The earlier password allocation usedlocalhost, which concealed this assumption.

Parent authorized repairing the helper in the original repository and copying
only that E2E file into candidate. It now performs the second fresh read inside
the renderer, matching the established detail-journey pattern, and preserves
status200, task identity, heading and handler assertions. Token bytes never leave
the renderer. The original failure/log is retained; full compat rerun pending.


## Environment isolation correction

The first pooled password batches eventually exhausted the real password
limiter: registration limit keys and login limits accumulated across specs in
one process. Original reports retain all429 failures (and distinguish the two
old PAY response-body errors). No product limit was changed or disabled. The
runner now verifies and restarts only its owned API before each complete spec,
retaining DB and client builds. The long information-recovery spec requires a
separate owned process for each of its Web/Desktop scenarios; each scenario
still executes all A/B/C/E/F/G checks. This removes cross-test accumulated state,
not failed-assertion retries. Original failures and API logs remain immutable.

After complete per-spec reruns,74 of124 baseline identities passed, S010's
cross-scenario429 remained pending isolated execution,49 had not yet executed.
All password/native suites otherwise passed. Original S040 passed again with
its existing diagnostics, without establishing the historical root cause.
`coverage-current.json` is a derived current ledger; raw timestamped reports
remain the authority and are never rewritten. Later final counts supersede
this intermediate progress snapshot only when actual runs finish.


## Additional causal findings

- The password limiter has `register-ip`30/5min and `login-account`10/5min
  buckets (`server/internal/handler/auth_password.go:132,191`), so the large
  information-recovery Web+Desktop pair can exhaust one shared process even
  when each scenario is individually valid. Separate owned process lifetimes
  preserve those real limits and the complete scenario assertions.
- PAY's initial report also captured two CDP response-body lookup failures,
  distinct from429. Parent/reviewer authorized a second bounded fixture repair:
  `collaboration-information-recovery.ts` still observes the exact successful
  navigation GET, then reads that URL using the renderer's current cookie/Bearer
  identity. It retains status200, schema, ID, heading and evidence checkpoint.
  Original file snapshot and copied candidate hash are retained privately.
- An attempted Web/Desktop split used an incorrectly anchored Playwright grep,
  producing zero tests in `information-{web,desktop}-r3`. These are execution
  setup failures, not passes or skipped identities. Correct selection uses
  the actual title suffix; the subsequent r4 reports contain one entire
  scenario apiece.
- The newly allocated changelog feed was initially empty (`releases:[]`).
  This invalidated the default reader content assertions; live publication
  itself passed. The retained empty file and correction receipt show the
  owned feed replaced with the candidate's builtin feed bytes, without changing
  product, locale or test assertions. Both complete changelog files are rerun.

Current intermediate reconciliation after admin/provider batches:
118 baseline identities passed,2 await final corrected execution,4 (M1/P6)
not yet run. AI assistance8, recommendation provider quick-create18 and phase2
4, admin9/resource3/init1/device1 all completed with zero skips. The18-test
quick-create provider file also includes the original focus regression and
previously environment-skipped recommendation-adoption case.


## Final-batch progress before M1 renewal

The corrected information-recovery Web64.9s/Desktop95.0s scenarios both passed
with all A/B/C/E/F/G checks. Corrected-feed complete changelog files passed:
Desktop1 and Web2. P6 controlled-model/actual-daemon knowledge acceptance passed
Web1 and real Electron1 with fresh reacceptance proof. All these runs have
zero skips and retries. The current unique baseline ledger is122passed/2failed.

M1's first current run failed both tests. Web evidence correctly stayed disabled:
its real15minute approval expired before the browser consumed it. Backend GET
readback preserves the exact successful packaging and digests; no TTL is
extended. A fresh approval and actual packaging are required immediately before
rerun. The native case failed because the wrapper incorrectly started a
renderer on a port the spec itself owns. That owned renderer is stopped; the
new wrapper starts only Web and leaves native renderer lifetime to the spec.
All original M1 failures are retained in m1-r1.json/log/results.

All own main-batch processes have stopped, verified by
`supplement-process-audit-before-m1-r2.json`. The backend lane owns the retained
M1 API. Only the M1 renewal/rerun remains in this supplement lane.
