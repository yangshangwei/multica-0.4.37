# Research: Scheme A production Web and Electron acceptance preparation

- Query: Find the existing W5 runtime allocation, production build, exact provenance permit and responsive/zoom verification entry points.
- Scope: internal, read-only inspection; no service, database, application or Git mutation.
- Date: 2026-12-06 (inspection began 2026-12-05, Asia/Shanghai)
- Candidate checkout: `/Users/artisan/.codex/worktrees/collaboration-result-first/multica-0.4.37`, branch supplied by main: `codex/collaboration-detail-result-first`.

## Findings

### Files and responsibilities

| File | Purpose |
| --- | --- |
| `scripts/check.sh:66` | `prepare_check_environment` allocates a new uniquely named `check-<UTC timestamp>-<pid>` environment, task database and ports; copies source configuration privately; overrides legacy authentication and binds all client origins. |
| `scripts/check.sh:141` | `start_check_desktop_renderer` serves built renderer/preload through an owned detached process; never starts production Main or a daemon. |
| `scripts/dev-env.sh:619`, `:817` | API launch and production Web build/start with current source/configuration/commit and owned-listener verification. |
| `scripts/dev-env.sh:670` | `checkout_source_id` hashes HEAD, tracked diff and untracked application sources; only the known Next generated route-types import is normalized. |
| `scripts/check-desktop-renderer.mjs:9` | Existing Vite preview runner serves build bytes; its record has `pid`, `renderer`, `origin`, `index_sha256`, not the complete detail permit service shape. |
| `e2e/fixtures/collaboration-detail-journey.ts:115` | Strict permit/allocation/environment/source/listener/API/database preflight before login or fixture writes. |
| `e2e/fixtures/collaboration-detail-journey.ts:258` | Public synthetic creator/external-handler setup, ordinary parent, shared task and self-completion task. |
| `e2e/fixtures/collaboration-detail-journey.ts:333` | Real Web contexts or real Electron sessions with isolated profiles. |
| `e2e/fixtures/collaboration-detail-journey.ts:742` | Settled geometry, fonts, animations, overflow and viewport capture, but forces native zoom to 1. |
| `e2e/fixtures/collaboration-native.ts:23`, `:89` | Real Electron launcher; compositor screenshots; existing actual 200% native zoom and tiled content-coverage helper. |
| `e2e/collaboration-detail-journey.spec.ts:30` | Two full human journey cases, Web and Desktop, under the root Chromium project. |
| `e2e/global-scope-navigation.spec.ts:209` | Two actual Web/Desktop navigation cases, including retained 620px/800px positions. |

### Available local prerequisites (read-only observation)

Node is available at `/Users/artisan/.nvm/versions/node/v22.23.2/bin/node`. `pnpm`, `go`, `lsof`, `make`, `curl` and `cmp` are available. `psql` is **not on the inherited PATH**, but `/opt/homebrew/opt/libpq/bin/psql` exists and reports PostgreSQL 18.6. Add that existing directory to PATH; no installation is required. The original checkout has Playwright and Electron binaries, renderer/preload output and an `.env`; none proves the new candidate build is current. Main reports candidate dependencies installed offline; recheck executable resolution in that checkout before launch.

The macOS Playwright cache contains `chromium-1208` and `chromium_headless_shell-1208`. The default registry contains ten allocations, including multiple original-checkout human and agent entries, plus the separate e2e-remediation checkout. Do not reuse any as this task's runtime. An unnamed `make status`/`make env-exec` on the original directory is ambiguous. The new checkout and explicit allocation name avoid this ambiguity.

### Minimal safe preparation recipe

Run after W1–W4 and the intended E2E edits are stable. The following is a **proposed command sequence, not an executed result**. Run it from the candidate checkout in a bounded background shell so build progress remains observable. It uses the repository's existing functions without running the complete six-stage `check_main` or touching another allocation. Sourcing `scripts/check.sh` is supported by its final `BASH_SOURCE` guard.

```bash
cd /Users/artisan/.codex/worktrees/collaboration-result-first/multica-0.4.37
export PATH="/opt/homebrew/opt/libpq/bin:$PATH"
unset BACKEND_PORT API_PORT SERVER_PORT E2E_PASSWORD_AUTH
umask 077
task_seed_dir="$(mktemp -d "$HOME/.multica/dev/result-first-seed.XXXXXX")"
install -m 600 /Volumes/artisan/code/2026/multica-0.4.37/.env "$task_seed_dir/source.env"
. scripts/check.sh
load_env_file "$task_seed_dir/source.env"
prepare_check_environment "$task_seed_dir/source.env"
export TMPDIR="$DEV_TMPDIR" TMP="$DEV_TMPDIR" TEMP="$DEV_TMPDIR"
mkdir -p "$DEV_TMPDIR"
ensure_database
migrate_database
pnpm --filter @multica/desktop build
start_check_desktop_renderer
start_api
start_web
print_status_json > "$STATE_DIR/verification.running.json"
printf '%s\n' "$NAME" "$STATE_DIR"
```

Persist the returned `NAME` and `STATE_DIR` in the task evidence. The generated check name is the **new named allocation**; do not rename its manifest after allocation. If a human-friendly name is essential, use current `make up --name` semantics with a correctly prepared private config, but that is more setup than this recipe and `cmd_up` also performs best-effort GC of other expired allocations. The function recipe above avoids that unrelated cleanup.

`prepare_check_environment` already supplies all of these **only in its mode-600 private `check.env` copy**, leaving the source `.env` unchanged:

- Fresh API database, matching `DATABASE_URL`, `POSTGRES_DB`, `TASK_DATABASE_NAME`; separate Go DB name is allocated but does not need creating for focused Views E2E.
- New signing key; matching API, Web, WS and renderer URLs; renderer and Web origins in both CORS/WS allowlists.
- `MULTICA_AUTH_MODE=legacy`, `MULTICA_DEVICE_AUTH_ENABLED=false`, `MULTICA_MANAGED_INSTALLATIONS_ENABLED=false`, `MULTICA_PLATFORM_ADMIN_ENABLED=false`, `MULTICA_KNOWLEDGE_CONTEXT_ENABLED=false`.
- `APP_ENV=development`, `MULTICA_DEV_VERIFICATION_CODE=888888`, local authentication rate limits 1000. Production **client** builds remain required; a local development API enables fixture verification-code login.
- `COLLABORATION_ELECTRON_SOURCE_ROOT` and `MULTICA_E2E_DESKTOP_OUTPUT_DIR` pointing to this candidate checkout.

The source deployment may use password auth. Do not change it or call `seedDetailJourney("password")` for this focused run: the ordinary detail spec calls the legacy default. Clearing inherited `E2E_PASSWORD_AUTH` is necessary because the navigation suite separately consults that flag. The private helper's explicit overrides prevent a copied password deployment from making the legacy fixture invalid.

`ensure_database` uses the actual configured PostgreSQL connection and the new database name; `migrate_database` prepares that database. Never use `docker exec` to claim a database exists. Migration 744 normally makes fresh collaboration creation available; migration 890 permanently constrains both execution flags false. Before permitting fixture writes, query `current_database(), creation_enabled, enabled, host_execution_enabled FROM collaboration_execution_gate` and require one row, the allocated database, `true,false,false`. If the brand-new owned DB unexpectedly has creation closed, investigate or explicitly update only its `id=1` fixture gate; never enable execution or edit a pre-existing deployment.

Keep the source copy and generated config out of Git and evidence attachments. Record only their paths/ownership and nonsecret fingerprints. No `cat`, shell tracing or environment dumps are needed. Cleanup should stop only this allocation's `desktop-renderer`, `web` and `api`; never call broad `pkill`. Retain its test DB/evidence until final inspection; dropping it is optional, not needed for a truthful test result.

### Exact allocation and permit files

The detail fixture **does not accept `manifest.env` directly** as its allocation file. Create a small JSON projection of the actual allocated values after launch and pin its bytes:

```json
{
  "task": ".trellis/tasks/12-05-collaboration-detail-result-first",
  "source_root": "/Users/artisan/.codex/worktrees/collaboration-result-first/multica-0.4.37",
  "api_origin": "<actual allocated loopback API origin>",
  "web_origin": "<actual allocated production Web origin>",
  "renderer_origin": "<actual allocated renderer origin>",
  "database": "<actual allocated API database>"
}
```

The permit JSON requires the following fields (`detailJourneyProvenance`, lines 115–216):

| Field | Required value/evidence |
| --- | --- |
| `runtime_permitted` | `true`, written by main only after proving the task-owned runtime. |
| `auth_mode` | `"legacy"` for these two focused specs. |
| `task`, `source_root` | Exact task string and real candidate checkout path as above. |
| `allocation_file`, `allocation_sha256` | Absolute path to the allocation JSON and SHA-256 of its exact bytes. |
| `api_url`, `production_web_url`, `renderer_url`, `database` | Exactly match allocation fields and exported process environment. |
| `api` | `listener_pid`, `commit`, `source_id`, `command` from verified `api.running.json`. |
| `web` | Same service fields, plus `mode:"production"` and `build_id` matching `apps/web/.next/BUILD_ID`. |
| `renderer` | Same service fields, plus `mode:"production"` and `artifact_hashes`. Its `listener_pid` comes from the actual renderer `pid` and `lsof`; supply current commit/source identity and the actual preview command rather than pretending its compact record already contains these fields. |
| `source_hashes` | Nonempty map of repo-relative files to SHA-256. Mandatory files listed below. |

Each service PID must be the **sole actual listening process** at its origin. Commit must match current HEAD; source ID is a 64-character SHA-256. Commands must not contain tokens, password assignments or PostgreSQL URLs. All origins must be credential-free localhost/127.0.0.1/[::1] HTTP(S) roots without search/hash. The DB URL must be loopback PostgreSQL and must not name `multica`, `postgres`, `template0` or `template1`.

Mandatory source hashes:

```text
server/internal/service/collaboration_delivery.go
packages/core/collaboration/delivery-schema.ts
packages/views/collaboration/collaboration-detail.tsx
packages/views/collaboration/workflow.tsx
packages/views/collaboration/comment-composer.tsx
```

Also pin changed `delivery-panel.tsx`, any new presentation helper, bilingual locale files and relevant E2E files. Mandatory renderer hashes are `apps/desktop/out/renderer/index.html` and `apps/desktop/out/preload/index.js`; pin emitted renderer assets as well for stronger artifact traceability. All hash keys must be checkout-relative, inside the checkout, and match actual bytes when the fixture runs.

Set these in the Playwright process (they need not be appended to the API's config file after startup):

```text
COLLABORATION_DETAIL_TASK=.trellis/tasks/12-05-collaboration-detail-result-first
COLLABORATION_DETAIL_ALLOCATION_FILE=<absolute allocation JSON>
COLLABORATION_DETAIL_PROVENANCE_FILE=<absolute permit JSON>
```

The existing check environment supplies the remaining mandatory values: `COLLABORATION_E2E_API_URL`, `NEXT_PUBLIC_API_URL`, `PLAYWRIGHT_BASE_URL`/`FRONTEND_ORIGIN`, `COLLABORATION_ELECTRON_RENDERER_URL`, `COLLABORATION_ELECTRON_SOURCE_ROOT`, `DATABASE_URL`, and the nonempty verification code.

The fixture also verifies `/health` PID/commit, `/api/config` legacy auth, 200 responses from all clients, the served renderer HTML hash, and the production Web login HTML's API/WS runtime binding. Preserve these checks; a listening port alone is not readiness. Freeze candidate code and HEAD across builds and testing. Later code edits or a commit require renewed source/build/permit evidence rather than reusing the earlier proof.

Run with the saved allocation name, preserving the environment guard:

```bash
make env-exec ARGS="<saved NAME> -- pnpm exec playwright test e2e/collaboration-detail-journey.spec.ts e2e/global-scope-navigation.spec.ts --project=chromium --workers=1 --retries=0"
```

Export the three detail variables before that command or supply them through its `env` child. The allocation name is positional for `exec`/`status`/`down`; only `up` takes `--name` (`dev-env.sh:1730`). Root Playwright has only the `chromium` project. Actual Electron is launched inside each spec; there is no `--project=electron`. Expect four focused cases (two specs × two platforms), with no required case skipped. Missing detail permit skips the two journey cases; missing API/DB/native URL skips navigation coverage. A zero-failure run with such skips is incomplete.

### Coverage and precise responsive/zoom gaps

The current journey already performs public start → request information → ordinary discussion → formal return → result from comment → lost submit response/reload/GET → return for revision → resubmit → exact acceptance. It checks the old comment snapshot, real source/parent identity, no Agent execution, self-completion/reopen in Chinese, and history/source-comment/navigation links. Reuse its `seedDetailJourney`, `openJourneySession`, `openJourneyAction`, `submitJourneyWithLostResponse`, `readJourneyHistory`, `captureJourney`, `nativeJourneyEvidence` and restoration helper.

The existing responsive loop is **1280/900/430**, not requested **1440/narrow detail container/390** (`collaboration-detail-journey.spec.ts:319`). `captureJourney` calls native `setZoomFactor(1)` on every invocation and asserts zoom 1 (`fixture:750,819`). Neither that loop nor the current scope-navigation suite proves 200% zoom. The task's earlier digest mentioning enlarged text is a planning target, not existing executed coverage.

- Extend the existing journey's geometry cases to 1440 and 390, with actual detail-container width measured separately from window width. Do not call a desktop-wide viewport a narrow split-detail test.
- Use `captureNativeSection` for genuine Electron 200%: it uses `webContents.setZoomFactor(2)`, physical content size 900×1200, verifies CSS `innerWidth === 450`, freezes geometry, captures compositor tiles and proves full content coverage (`collaboration-native.ts:120–197`). It resets zoom afterward. It targets the actual account-detail scroll root and supports long content; it is the reusable proof rather than CSS font-size substitution.
- A 390px native window may be constrained by macOS/display or product minimum dimensions. Measure returned content size and `innerWidth`; use real zoom if required to reach the intended CSS viewport, or report the exact limitation. Do not label the scope suite's existing native 450px case as 390px (`global-scope-navigation.spec.ts:558–559`).
- For Web, doubling root font size tests enlarged text only. `deviceScaleFactor` changes output density, and CDP `Emulation.setPageScaleFactor` is visual/pinch scaling; neither alone establishes desktop browser 200% reflow zoom. Use an actual browser zoom control with recorded before/after CSS viewport/DPR and verify keyboard/action reachability, or report Web zoom as not-run while separately recording text resize. No existing generic Web 200% browser-zoom helper was found in the scoped suites. A bounded candidate method is the browser's own `chrome://settings/appearance` page-zoom/defaultZoom control in a task-owned persistent Chromium profile, selecting 200% then revisiting the same production page; prove the control's selected value and actual layout/viewport change, and reset it in that profile afterward. This method was not executed here and must not be assumed to work in the nonpersistent/headless contexts returned by the existing journey fixture. Do not edit the user's normal browser profile or treat a hidden control's DOM value alone as successful zoom.
- Add representative **pending acceptance** captures before closing the task; existing screenshots mainly show completed/retained results. Preserve full text/records, expand the actual historical record before capture, and update `#delivery`-scoped history selectors to the separate history region without dropping assertions.
- Theme/locale/zoom changes and focus tests must wait for settled fonts, finite animations and paint. Native screen captures alone cannot demonstrate OS hit-testing; this task's keyboard/focus behavior still needs actual interaction.

### Related specs and references

- `.trellis/spec/web/frontend/e2e-run-environment.md`: production clients; exact named allocation; API/WS/native origin coherence; no secret dumps; frozen native geometry.
- `.trellis/spec/views/frontend/collaboration-detail.md`: exact immutable result, original-key recovery, stable component identity, real scroll restoration, captured viewport containment.
- `.trellis/spec/server/collaboration-human-delivery.md`: human workflow and permanent shared execution retirement.
- Task `research/e2e-context.md`, `research/history-navigation-and-validation.md`, `implement.md` W5.
- Versions: Node executable path indicates 22.23.2; local `psql --version` observed 18.6; Chromium cache revision 1208. No external documentation lookup was required for the repository-owned setup contract.

## Caveats / Not Found

No runtime was started, database queried/mutated, test run, browser operated or production source edited. Tool inventory does not prove service reachability, GUI accessibility or candidate build validity. This file is preparation guidance, not acceptance evidence.

The standalone `make up C=api,web` command does not start a built renderer or generate the detail permit; `make check` builds both but does not itself supply this task's explicit permit. Do not count its skipped detail tests as coverage. The selected minimal helper recipe must still create and validate the permit before its first fixture write.

The inherited original checkout has unrelated historical archive deletions and several registered allocations. The candidate worktree is the correct build root. No stale build/output/provenance should be copied as new acceptance evidence.
