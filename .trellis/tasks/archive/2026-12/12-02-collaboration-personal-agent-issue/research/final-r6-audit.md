# Independent final-r6 audit — interrupted run

## Verdict

The r6 full-check attempt is terminal but **interrupted by the parent**, not a
naturally completed or passing full check. Parent stopped only its owned process
group to permit a newly discovered browser-fixture repair before another full
candidate run. The Make child receipt records signal exit **-15**; shell cleanup
reports exit **143** at the dev-env script regression. This interruption is not
evidence that the script itself has a causal product defect.

Private evidence root:
`/Users/artisan/.multica/personal-work-20261202/repair/continuation-20261203-r6/`.
The audit starts no tests, builds, services or browser processes.

## Completed and unexecuted stages

| Stage | Observed outcome |
| --- | --- |
| Static lint/type checks | **15/15 passed**, UI export check passed |
| TypeScript | **1,139 files / 14,522 tests passed** |
| Script regressions | `test-go.test.sh` passed; `dev-env.test.sh` interrupted by SIGTERM; `check.test.sh` not executed |
| Go package tests | **Not executed in r6 full run** |
| Go vet | **Not executed** |
| API startup / production Web and Desktop builds | **Not executed by this full run** |
| Default full browser suite | **Not executed by this full run** |

TypeScript package totals read from the raw log: Core 353 files/4,861 tests;
Docs 10/64; Views 636/7,952; Desktop 104/1,321; Web 36/324. These sum exactly to
the totals above. There are no r6 full-run Go package/test terminals or browser
result counts to report. Earlier directed and supplemental executions remain
separate evidence.

## Source and receipt identity

Independently verified the raw full-log SHA256:
`8fbdd55ab2156283a6b084892399ea632bd18fc612f0ba14c921dfbcc6890922`.
`final/run.json` records start `2026-12-03T08:38:25.476300+00:00`, finish
`2026-12-03T08:56:55.032650+00:00`, source/final HEAD `315ac130d`,
`source_acceptance=true` and `gate_acceptance=false`.

Both candidate snapshots contain **44,226 identical tracked/untracked path
records**, including modes and symbolic links. Before/after tool/config input
hashes and all 24 workspace bindings match. Original checkout differs only in
three task research documents written during the run; final product drift is
empty. This confirms a stable recorded source interval for this interrupted
attempt; it does not turn the incomplete command into acceptance.

The run consumed the reviewed recorder SHA256
`ab2bf4573cc4e79a5a10aee11a435ab7eb2ed18ce01f35b716ca1f51142080ab`. Its isolated source root is
`/Users/artisan/.codex/worktrees/personal-agent-acceptance-r6/multica-0.4.37`;
original checkout is `/Volumes/artisan/code/2026/multica-0.4.37`.
New E2E fixture repairs after this interruption require a new run receipt and
fresh output/log names. Do not overwrite or relabel r6 as completed-success.

## Separate unresolved acceptance

The live skills supplementary test currently failed with GitHub HTTP403 primary
rate limit exceeded; it supersedes an older successful execution. S040 retains
its unresolved historical native drop cause. Windows drive-root and Unicode
cmd.exe tests remain blocked by absence of a native Windows execution. Current
supplemental browser errors and not-yet-executed identities are being reconciled
separately. No overall green or task archival claim is justified.
