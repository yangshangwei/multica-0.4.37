# Final-check environment regression: confirmed diagnosis and repair

## Actual inherited-environment reproduction

The original `make-check-final-r1.log` remains unchanged. This investigation
loaded the exact private source `repair/final-check.env`, then the original
generated `repair/final-check-registry/envs/check-20261203023604-85205/check.env`
through the real `load_env_file` function, and restored the check's exported
allocation variables and temporary-directory settings. It ran the unchanged
`scripts/dev-env.test.sh`, without starting services or running a build.
The suite failed with the original message:
`a new explicit name reused an existing allocation`.

A separate diagnostic copy retained the exact assertion and printed only the
selected nonsecret identity and port aliases before normal fixture cleanup:

```text
Selected: new|18572|13901|multica_checkout_901
BACKEND_PORT=18572 API_PORT=unset SERVER_PORT=unset PORT=18572 FRONTEND_PORT=13492
```

The registry selected the requested new name, not alpha or zeta. The actual
fault was the selector fixture's incomplete input isolation. The check exports
`BACKEND_PORT=18572`; the fixture's config defines only `PORT=18981` and
`FRONTEND_PORT=13901`. `local-env.sh` intentionally resolves
`BACKEND_PORT -> API_PORT -> SERVER_PORT -> PORT`, so the inherited alias
overrode the fixture's API port. That broke the expected port pair and entered
the fresh-slot branch, which rewrote the fixture database name. Reloading the
fixture still retained the higher-priority alias. The exact combined
name/ports/database assertion correctly failed, though its message suggested
the wrong cause. This precedence is established in `Makefile`,
`scripts/local-env.sh`, and the alias cases in `scripts/selfhost-config.test.sh`;
changing production precedence would be a separate behavior change.

## Narrow repair

Only `scripts/dev-env.test.sh` changed in this session. Its selector probe now
unsets `BACKEND_PORT`, `API_PORT`, and `SERVER_PORT` before loading the owned
fixture configuration. The new-name case explicitly injects three conflicting
aliases, so standalone runs also exercise this isolation. Existing exact-name,
port/database, ambiguity refusal, other-checkout refusal and no-mutation
assertions remain unchanged. Production selector and check orchestration code
were not edited by this session; previous-session edits remain intact.

Removing only the isolation from a private copy of the repaired suite makes
the added conflicting-alias case fail outside the final-check environment.
That independent red result protects against the prior standalone-only green.

## Verification and evidence

All paths below are relative to
`/Users/artisan/.multica/personal-work-20261202/repair/environment-r2/`.

| Evidence | Result |
| --- | --- |
| `dev-env-original-red.log` | Unchanged suite, exact inherited check environment: exit 1 |
| `dev-env-diagnostic-red.log` | Same assertion and recorded actual selection: exit 1 |
| `alias-regression-red.log` | Repaired suite minus isolation, injected aliases: exit 1 |
| `dev-env-inherited-green.log` | Complete repaired registry suite, original check environment: exit 0 |
| `dev-env-standalone-green.log` | Complete repaired registry suite, standalone: exit 0 |
| `check-inherited.log` | Complete orchestration suite, original check environment: exit 0; renderer 3 passed, 0 failed/skipped |
| `test-go-inherited.log` | Complete Go-wrapper shell regression, original check environment: exit 0 |

`summary.json` records log hashes, both unchanged private configuration hashes
and the repaired test source hash. `reproduce.sh` records the exact replay
recipe. `bash -n` for both dev-env/check script pairs and their scoped
`git diff --check` passed. No application source, dependency or build output
changed, so no frontend type/lint/build process was started in this lane.

These focused passes resolve the stage-3 shell regression. They do not replace
the main session's required new complete `make check`, browser reconciliation,
or native Windows verification. No task archival or all-green claim is made.
