# Research: Participants A acceptance environment

- Query: How can the approved T1 → T2 → T3 implementation be verified with production Web and real Electron without touching existing previews or personal accounts?
- Scope: internal code and read-only local environment inspection
- Date: 2026-12-05 (Asia/Shanghai)
- Active task: `12-05-participants-a-semantics`. Research-role writes are limited to this task's `research/`; the coordinating parent can link or relocate this report.

## Findings

### Observed environment (read-only; no services started)

- `make list`: `main-preview` is human-owned, API `mismatch`, Desktop running (renderer port 5543). Do not reuse/stop it. `sidebar-favorites` is stopped and expired; do not collect it as part of this task.
- `make status ARGS="main-preview --json"`: API 18449 does not match this checkout/process. The status reports a manifest frontend 13369 but an effective stopped Web address 13493, further reason not to adopt it.
- Root `.env` currently selects password auth and a database `multica_multica_0_4_37_493` which does not exist (read-only connection returned PostgreSQL code `3D000`). It also sets a custom `MULTICA_DEV_HOME`; blindly running `make up` would operate that registry and can automatically GC the expired environment.
- The same configured loopback PostgreSQL credentials successfully connect to `postgres`; observed PostgreSQL 17.11, current role has `CREATEDB`. A new allocation can be created without repairing or reusing the missing source database.
- Node 22.23.2, pnpm 10.28.2, Go 1.27.0 available. `psql` is installed at `/opt/homebrew/opt/libpq/bin/psql` but absent from PATH. Add that directory for verification processes; no installation required.
- `node_modules`, Electron executable, `apps/desktop/out/renderer/index.html`, Web `.next/BUILD_ID`, server binary all exist. These are existing outputs, **not candidate build evidence**. Chromium 1208 and chromium_headless_shell 1208 are installed.
- Shell AX trust and event-post preflight are false. This was only a permission read, with no event injection or prompt. Root confirmed native CUA app access is available and will own actual OS pointer verification; do not use CGEvent/osascript as a substitute.

### Allocate without `make up` automatic GC

Reuse the existing allocator/build helpers by sourcing `scripts/check.sh`; its main only executes when run directly (`check.sh:224`). `prepare_check_environment()` allocates under a lock and writes a private copy, with fresh database name and JWT; it does **not** call `cmd_gc`. The standalone `cmd_up()` does (`dev-env.sh:1381`). Use a task-specific registry and no daemon/Desktop production Main launch.

The following is an implementation-phase command recipe, **not executed by this research pass**. Put it in a task-owned temporary runner or execute it as one bash session. `prepare_check_environment` gives a unique `check-*` name; record its NAME/ENV_FILE/STATE_DIR in the parent evidence as the participants acceptance allocation. Do not rename only half the ledger.

```bash
export PATH="/opt/homebrew/opt/libpq/bin:$PATH"
export MULTICA_DEV_HOME="$PWD/.multica/participants-a-registry"
export MULTICA_DEV_PROFILES_HOME="$MULTICA_DEV_HOME/profiles"
export MULTICA_DEV_WORKSPACES_PARENT="$MULTICA_DEV_HOME/workspaces"
source scripts/check.sh
source_env="$REPO_ROOT/.env"
load_env_file "$source_env"
prepare_check_environment "$source_env"
{
  # Root .env contains old registry settings: persist the task-only binding.
  write_manifest_value MULTICA_DEV_HOME "$DEV_HOME"
  write_manifest_value MULTICA_DEV_PROFILES_HOME "$DEV_PROFILES_HOME"
  write_manifest_value MULTICA_DEV_WORKSPACES_PARENT "$DEV_WORKSPACES_PARENT"
  write_manifest_value MULTICA_AUTH_MODE password
  write_manifest_value MULTICA_PASSWORD_LIMITER_MODE single
  write_manifest_value MULTICA_DEVICE_AUTH_ENABLED false
  write_manifest_value MULTICA_CLOUD_URL ''
  write_manifest_value MULTICA_MANAGED_INSTALLATIONS_ENABLED false
  write_manifest_value MULTICA_PLATFORM_ADMIN_ENABLED false
  write_manifest_value MULTICA_PASSWORD_MIGRATION_CUTOFF ''
  write_manifest_value MULTICA_PASSWORD_MIGRATION_DEADLINE ''
  write_manifest_value ALLOW_SIGNUP true
  write_manifest_value E2E_PASSWORD_AUTH 1
  write_manifest_value LOCAL_UPLOAD_DIR "$STATE_DIR/uploads"
} >> "$ENV_FILE"
load_env_file "$ENV_FILE"
export PORT="$BACKEND_PORT" FRONTEND_PORT DATABASE_URL POSTGRES_DB="$DB_NAME"
ensure_database
migrate_database
start_api
# Record only nonsecret NAME/STATE_DIR/ENV_FILE and health/config JSON.
curl --fail --silent "http://localhost:$BACKEND_PORT/health"
curl --fail --silent "http://localhost:$BACKEND_PORT/api/config"
```

API can be started during T2 because product edits are Views-only. Candidate Web/Desktop build must wait until T2 has stopped modifying product files. `start_web` freezes source/configuration identity and refuses if source changes during build (`dev-env.sh:849-856`). Do not call `check_main`: that forces legacy mode and runs the entire suite.

The command must run with its original environment variables exported **before** sourcing `check.sh`; internal `DEV_HOME`/`DEV_PROFILES_HOME` are captured then. `load_env_file(.env)` may overwrite exported `MULTICA_*` values; writing the captured task-only values back to the private copied env above restores the intended child configuration. Never print the copied file or complete manifest, which contain secrets.

### Resume allocation, build and preview after T2

In a later bash session, set the exact task registry, source the helpers, and call `resolve_env_for_read '<recorded check-name>'`. Then load its recorded ENV_FILE and export the manifest database/API bindings. Example:

```bash
export PATH="/opt/homebrew/opt/libpq/bin:$PATH"
export MULTICA_DEV_HOME="$PWD/.multica/participants-a-registry"
source scripts/check.sh
resolve_env_for_read '<recorded check-name>'
load_env_file "$ENV_FILE"
export PORT="$BACKEND_PORT" FRONTEND_PORT DATABASE_URL POSTGRES_DB="$DB_NAME"
pnpm --filter @multica/desktop build
start_check_desktop_renderer
start_web
print_status_json > "$STATE_DIR/participants-running.json"
pnpm exec playwright test e2e/collaboration-business-scenarios.spec.ts \
  --grep 'S3 governance' --project=chromium --workers=1 --retries=0
pnpm exec playwright test e2e/collaboration-drawer-pointer.spec.ts \
  --project=chromium --workers=1 --retries=0
```

`start_check_desktop_renderer()` serves the actual `out/renderer` and requires the matching built preload. It uses the allocated renderer port, owns a pid/provenance file, checks served index bytes, and adds no native daemon (`check.sh:141-163`). The private environment already supplies `COLLABORATION_E2E_API_URL`, `NEXT_PUBLIC_API_URL`, `PLAYWRIGHT_BASE_URL`, `COLLABORATION_ELECTRON_{RENDERER_URL,SOURCE_ROOT,WS_URL}`, exact CORS/WS origins and `TASK_DATABASE_NAME` (`check.sh:96-118`).

Do not run two production Web builds simultaneously in this checkout: they share `.next`. The registry checks only its own records, so also retain the preflight fact that the other existing registry's Web was stopped. Stop only task-owned listeners before changing its mode/build. Direct `stop_component web`, `stop_component desktop-renderer`, `stop_component api` in the resolved helper context preserves fixture database and records. Avoid `destroy`/GC.

### Authentication lanes are distinct

| Suite | Actual fixture auth | Required path |
| --- | --- | --- |
| `collaboration-business-scenarios.spec.ts` S3 | `passwordActor`, real register/login | Password allocation above; `E2E_PASSWORD_AUTH=1` |
| `collaboration-drawer-pointer.spec.ts` | registerPassword | Same password allocation + built renderer/preload |
| `collaboration-account-desktop.spec.ts` selected account/tab cases | `TestApiClient.login()` invokes send-code/verify-code | Legacy allocation; setting E2E_PASSWORD_AUTH does not adapt it |
| `collaboration-workbench-web.spec.ts` | `TestApiClient.login()` | Legacy allocation |
| `collaboration-four-role-acceptance.spec.ts` retained samples | Retained password credentials | Password allocation + `E2E_FOUR_ROLE_ACCEPTANCE=1`, absolute `FOUR_ROLE_CONTEXT_DIR`, exact `TASK_DATABASE_NAME` and prepared accounts/manifest |

For the legacy regression lane, repeat the allocator recipe into a **second unique allocation in the same task registry**, retaining `prepare_check_environment`'s legacy mode, explicitly clearing copied `MULTICA_CLOUD_URL`, password migration fields and `E2E_PASSWORD_AUTH`, and setting the task-only upload directory/registry fields. Stop the password lane's task-owned Web before rebuilding for legacy API URLs. Keep password API/DB for native/manual acceptance if needed. Run:

```bash
pnpm exec playwright test e2e/collaboration-account-desktop.spec.ts \
  --grep 'Desktop account links retain one tab|Desktop viewer and server changes' \
  --project=chromium --workers=1 --retries=0
pnpm exec playwright test e2e/collaboration-workbench-web.spec.ts \
  --project=chromium --workers=1 --retries=0
```

Running only the retained four-role grep in a fresh directory fails: that test calls `loadFourRoleActors()` rather than preparing accounts (`four-role-acceptance.spec.ts:183`). Either explicitly prepare via its existing helper first, or run its first preparation-owning case before retained cases. Do not reuse old credentials/manifest from another API. This broader suite is only necessary if shared helper edits affect it. Password registration is limited to 30/IP/5 minutes (`auth_password.go:132`); a 20-person sample plus other journeys should reuse synthetic actors where possible and respect Retry-After rather than bypass auth limits.

### Real Electron and native pointer ownership

`openDesktop` launches the installed Electron binary with `e2e/fixtures/collaboration-account-electron.mjs`, a task-owned temp profile, real renderer/preload and selected production native routing/IPC (`collaboration-native.ts:18-68`). It does not launch production Main's daemon/install lifecycle. The harness app name is **Multica Collaboration Acceptance** (`collaboration-account-electron.mjs:93`), but the binary bundle still shares `com.github.Electron`; root should identify the target using its unique collaboration title/profile window and observed CUA snapshot. Keep the window running for root's pointer check.

Current `pointerClick()` in the drawer suite is Playwright `page.mouse` with hit testing (`collaboration-drawer-pointer.spec.ts:13-21`). It is valuable renderer evidence, **not OS click evidence**. Root must independently click actual participant trigger and close/menu controls via native CUA and inspect resulting open/closed state. Retain a screenshot and record the exact target window/screen coordinates or CUA event result; do not infer success from CSS no-drag alone.

### T3 file ownership and canonical tests

- Update `e2e/fixtures/collaboration-business-scenarios.ts::removeParticipantInUI` once for row-menu removal; keep its consumers on this helper. Avoid per-suite broad `.first()` selectors.
- Existing invitation helper in `collaboration-human-workflow.ts` and `simpleWorkflow` can preserve More action entry if retained; header path receives focused new coverage.
- `collaboration-drawer-pointer.spec.ts:117-121` assumes repeat trigger toggling; adapt it to actual popup close semantics and add participant focus/lifecycle checks.
- Account/Desktop suites own retained tabs/popouts/viewer changes; add participant-open preconditions rather than duplicate routing matrices.
- Workflow Views tests own real SourceAction underlying form preservation; do not count source-bridge's Workflow mock as evidence.
- Core suites own capability, freeze/recovery and access fences; UI test verifies wiring and the popup transition.
- Use a focused real-app visual matrix for en/zh-Hans × light/dark × 320/390 plus 1360 desktop, long/same names, unavailable and 20 participants, 200% native zoom, reduced motion, touch context. Existing workbench 390px case alone is insufficient.

## Files found / code patterns

- `scripts/check.sh:61`: safe allocator and private task env; no automatic GC.
- `scripts/check.sh:141`: owned production Desktop preview launcher.
- `scripts/dev-env.sh:30`: registry/profile/workspace overrides; `:338` env source; `:830` production Web source/build provenance; `:1381` auto-GC in normal up.
- `scripts/local-env.sh:7`: BACKEND_PORT/API_PORT/SERVER_PORT override PORT, so copied aliases must match allocation (check helper sets BACKEND_PORT).
- `e2e/env.ts:4`: dotenv root loading does not override already exported task values.
- `e2e/fixtures.ts:131`: legacy login's direct send-code/verify-code path.
- `e2e/fixtures/collaboration-offline-handoff.ts:15`: password/loopback/nondefault-database admission.
- `e2e/fixtures/collaboration-native.ts:18`: task-profile Electron launch; `:92` native zoom/capture helpers.
- `e2e/fixtures/collaboration-account-electron.mjs:93`: named native fixture and localhost network fence; Main daemon calls fail deliberately.
- `server/internal/auth/password_config.go:26`: password limiter and Cloud/device constraints.

## Related specs and references

- `.trellis/spec/web/frontend/e2e-run-environment.md`: production builds, exact allocation identity, CORS/native config and password startup.
- `.trellis/spec/views/frontend/collaboration-detail.md:171`: actual OS pointer distinction and no-drag contract.
- Parent `research/verification-plan.md`: canonical layers, acceptance matrix and ordered responsibility.
- T3 `prd.md`, `design.md`, `implement.md`: real environment proof and incomplete-on-missing-evidence rule.
- No external documentation required; all commands derive from the current checked-in scripts. Local versions above are observed, not compatibility guarantees.

## Caveats / Not Found

- This pass ran no product tests, builds, fixture writes or service startup. All command recipes remain unexecuted.
- Old outputs' existence is not current build identity. Build after T2 and record source digest/build id alongside screenshots.
- No `cliclick`; shell event-post permission unavailable. Root's confirmed native CUA path is the available route, and must be exercised before claiming AC-16.
- Exact ports are allocator results, not assumptions. Root source database is missing, but a new database can be allocated using the working admin connection.
- The existing controlled Electron Main harness proves renderer/preload and selected native routing/appearance, not packaged Main/install/updater acceptance. macOS is the only inspected native platform; Windows/Linux unexecuted.
