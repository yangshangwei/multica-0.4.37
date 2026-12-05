# Independent repair review

Read-only review of the workflow/backend lane changes. **No actionable defects
found in the inspected diff.** This is a focused source and evidence review;
parent's running full repository checks remain the integration gate.

## Environment allocation

Reviewed `scripts/dev-env.sh` and its selector regressions. Explicit `--name`
now resolves that exact manifest and rejects a different checkout before source
configuration edits or database setup. Without a name, multiple records produce
an explicit error instead of silently adopting the first sorted allocation.
No match remains a normal empty result so new allocation can proceed. The read
selector propagates ambiguity rather than treating it as no environment.

Resolution happens under the allocation lock before creating/updating the env
file. Existing manifest binding, database verification, listener/commit ownership
checks, lifecycle overrides and offset allocation are retained. The lock is
released and its EXIT trap removed before service startup. Worktree env creation
does not recursively acquire this lock. Tests drive the actual startup selector
with boundary-only service stubs and cover explicit existing/new names,
different checkout rejection, ambiguous unnamed read/start, no source/other
manifest mutation on refusal, and the unique-record fallback.

Lightweight independent check: `bash -n scripts/dev-env.sh scripts/dev-env.test.sh`
passed. Earlier red/green selector execution evidence belongs to the parent lane.

## CLI configuration preservation

Reviewed `BackendOverrides` custom JSON encoding and the unskipped regression.
The original skipped requirement is specifically a future backend entry under
`backends`; the implementation preserves those unknown values as raw JSON.
Known `openclaw` data is decoded through the ordinary typed decoder, removed
case-insensitively from the unknown map, and regenerated from current typed
state. Editing or clearing it therefore cannot resurrect stale original data.
Marshal copies the retained map rather than mutating it. Invalid JSON/type errors
continue to propagate; `SaveCLIConfig`'s existing atomic write/permissions remain.

The test now actually performs load/save and validates the future nested value,
known-value edits and known-value removal. Reported full CLI validation is
71 top-level tests / 276 test+subtest events, zero failures/skips, as recorded in
`repair-backend.md` and its raw package JSON.

Scope is correctly narrow: this change does **not** promise preservation of
unknown top-level `CLIConfig` fields or unknown fields inside a recognized
`openclaw` object. The original test and revised implementation comments target
unknown backend entries, so broader preservation is not required for this fix.

## Webhook failure coverage

Reviewed the formerly unconditional skipped DB lookup test. The existing
`lookupFaultPool` intercepts the named sqlc query and returns a real scan error;
the added `called` assertion proves the intended branch ran. The real handler
returns 500 with the generic `internal error` body. Rebinding the same handler to
the real pool and repeating the unknown token proves missing rows remain 404.
Rate-limit dependencies are intentionally nil at this boundary, and production
rate-limit behavior is covered separately. No production handler path is changed.

## Artifact fixture naming

The shared controlled-artifact fixture creates a new user UUID for every
scenario. Appending that UUID to its Agent name avoids collisions when two
scenarios coexist in one workspace; task/runtime/ownership/approval assertions
remain identical. This changes test setup only and retains actual local
artifact packaging behavior. The supplemental M1 fixture's two scenarios and
the separate Web/Electron M1 journeys now have actual passing evidence.

## Limits

No heavy test suite was rerun during review to avoid perturbing the main final
checks. Syntax checking and inspected existing evidence support the conclusions
above; they do not substitute for final lint/type/Go/browser verification.
