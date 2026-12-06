# Real Web / Electron acceptance — PASS (2026-12-06)

All four final-source end-to-end cases passed against the task-owned password API and PostgreSQL database, production Next.js, and actual Electron renderer/preload/native navigation fixture. No retries, skipped, unexpected or flaky cases. Duration: 93.1 seconds.

## Changes

- `e2e/collaboration-personal-work.spec.ts`: selected-workspace status catalog transport and todo preview assertions; existing lost-response/one-POST/one-dispatch recovery remains; restores the prior creation gate on cleanup.
- `e2e/collaboration-personal-work-compat.spec.ts`: verifies actual backlog preview returns zero with the selected workspace UUID and no ambient slug; retains zero dispatch and compatibility/final-handler assertions.
- Task-local `output/personal-work-creation-a-20261206/real-e2e/runtime.sh`: safely rebuilds its renderer, restores its captured gate after runs, and handles one stale environment registry entry only after proving both listener and parent run in a separate worktree. Shared launch scripts and the unrelated environment were not modified.

## Results and evidence

Evidence root: `output/personal-work-creation-a-20261206/real-e2e/`.

- `final-run-1/playwright.json` / `playwright.log`: 4 passed, 0 skipped, 0 failed. Two Web and two Electron journeys.
- `final-summary.json`: decoded business assertions, build provenance, result counts and cleanup.
- Real transport: status catalog returns HTTP 200 for chosen UUID with empty/missing ambient slug; todo preview returns 1; backlog preview returns 0; assertions pass on both clients.
- Recovery: dropped accepted create response produces exactly one POST and one queued dispatch; reload/check recovers the same task. Backlog creates a task with zero dispatches.
- Permission, chained-handler ownership, retained delivery drafts, reviewed delivery, self-completion and old-server capability omissions continue to pass.
- `final-run-1/artifacts/*/creation-preview.png`: real Web and native Electron form captures before submission, including workspace, initial status, preview and footer. Native capture reviewed visually: entire dialog and controls visible, no clipping.
- `go-handler.log` / `go-handler.exit`: fresh isolated Go run, 4 passed: `TestPersonalWorkHTTP*` and `TestPreviewIssueTrigger_CreateAgentVsBacklog`. Separate migrated Go database dropped afterward.
- `web-build.log`, `web-provenance.json`: successful optimized production Web build, ID `zNtxsIoK38wP_BZTX2_og`, commit `dba7c8e400`. The source remained stable during build; final source hashes are recorded separately by the coordinator.
- `desktop-build.log`, `desktop-renderer-provenance.json`: successful production Electron build, served on the owned renderer port.

## Cleanup and limitations

- Captured execution-gate values restored exactly: creation=true, shared execution=false, host execution=false, epoch=3 (`gate-after.json`).
- `final-cleanup.log`: owned renderer/API/Web stopped. Ports 5669, 18575, 13495 have no listeners. Acceptance database retained for evidence; no shared database touched.
- One unrelated registry entry pointed at this checkout while its live Web processes used the separate triage verification worktree. `moved-web-proof.json` records both process cwd values. The local launcher preserved that server and manifest; no shared tooling change or foreign process stop occurred.
- Real API and persistence semantics are verified with synthetic runtime/Agent records. No user-installed Agent CLI/model was run. This does not claim packaged installer/updater or production daemon lifecycle acceptance.
- The initial Web launch was refused by the stale registry check; after the narrowly verified task-local exception the build succeeded. A runner script edit during its execution produced a post-start parsing error; a fresh syntax check and idempotent Web confirmation exited 0 before final E2E. Neither failed wrapper attempt is counted as acceptance.
