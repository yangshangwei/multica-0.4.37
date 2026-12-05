# Backend verification — 2026-12-02

D1/D2 implementation and focused regression verification completed. No real Agent CLI or model was invoked. Private configuration remains outside the repository.

## Executed checks

- `make sqlc`: passed, regeneration reviewed.
- `go vet -p 2 ./...`: passed after final production edits.
- `go test -race ./internal/service -run '^TestPersonalWork' -count=1 -v`: 8 named tests passed. Covers same-key concurrent requests (12 callers, one issue, one dispatch), competing different targets, exact recovery, input conflict, backlog, rollback, deleted issue/workspace, membership loss, role privacy, handoff both orders, opposing workspace creation, and return/resubmission retaining both results and reason.
- `go test -race ./internal/handler -run '^TestPersonalWorkHTTP' -count=1 -v`: 2 named tests passed, including strict fields, private Agent refusal, target membership, reverse privacy, large Chinese JSON, and identifier fallback.
- Complete `cmd/migrate` package with `-race` on a fresh database after review fixes: passed (20.640 s). New populated downgrade test proves each down migration retains row bytes and unique indexes; empty rollback/re-upgrade passes.
- Complete `internal/migrations` package with `-race` after fixture update: passed (26.931 s).
- Handler workspace deletion manifest tests plus new HTTP tests with `-race`: passed (4.230 s).
- Built-in skill budget test with `-race` after documentation tightening: passed (3.005 s).
- Guarded complete `pkg/agent/...` with `-race`: passed; 1,997 passing test/subtest events, 4 skipped events.

## Full run and corrections

Literal `make test ENV_FILE=<private full.env>` ran all 85 non-Agent packages using the existing wrapper and a private Go launcher. Each DB-backed package received a new independently verified migrated database; packages ran sequentially. HOME/TMP/GOTMPDIR were isolated, module/build caches explicit, no global pool overrides, and Redis used the task-owned Docker container `personal-work-tests-20261202` on loopback port 53061. The template was `multica_personal_work_full_template_20261202`.

The original full run returned exit 2: 23,031 passing, 104 skipped, 5 failing test/subtest events across four packages. These are event counts, not unique top-level test counts. Every failure was identified and fixed:

1. `cmd/migrate`: new concurrent indexes lacked recovery registrations; added both registrations and reran the complete package.
2. `internal/handler`: new table absent from workspace deletion schema manifest; classified retained target references and reran owning tests.
3. `internal/migrations`: the historical project rollback fixture lacked the new unrelated table shape required by current workspace deletion SQL; added that fixture shape and reran the complete package.
4. `internal/service`: updated built-in skill body was 501 lines, one over the budget; parent tightened the document and owning test passed.

The original full run remains failed evidence. Full handler/service packages have not been rerun in this lane after these isolated fixes; parent `make check` is a separate later verification. See `backend-full-run.json` for package results and private raw log paths.

## Limits

Web, Electron, broad frontend checks and final `make check` are owned by the parent session. No permanent account-purge endpoint exists; current account disable retains references and authority denies reads. Source issue/workspace cleanup is explicit and atomic; target deletion keeps the reference so old requests cannot create or dispatch again. A committed issue whose postcommit dispatch was interrupted remains ordinary work and uses its normal explicit retry path.
