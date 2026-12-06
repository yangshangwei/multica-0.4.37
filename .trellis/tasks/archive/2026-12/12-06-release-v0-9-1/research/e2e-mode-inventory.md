# Research: complete root E2E authentication and fixture partition

- Query: Partition all root E2E files so a full production legacy run does not execute unconditional password fixtures, and identify every separate acceptance lane.
- Scope: Internal source inspection only; all175 root `e2e/*.spec.ts` imports, direct login/setup and opt-in guards inspected. No Git operations, test runs, runtime or database mutations.
- Date: 2026-12-07
- Inventory: Parent-generated clean-worktree list contains532 project cases in175files. JSON records every file, mode, case count, direct and immediate-fixture environment names, evidence lines and initial v0.9.0 delta membership.

## Findings

### Default legacy execution

`e2e-mode-inventory.json.legacy_run_files` is the explicit118-file default legacy list (105legacy +9dual-auth +4self-contained). `legacy_optional_files` adds6 opt-in files when their prerequisites are genuinely provisioned. Pass files as separate argv entries, never run the whole directory with inherited password flags. No new skips or relaxed assertions are proposed.

Use a new private legacy database, `MULTICA_AUTH_MODE=legacy`, `E2E_PASSWORD_AUTH=0`, `MULTICA_DEVICE_AUTH_ENABLED=false`, `MULTICA_MANAGED_INSTALLATIONS_ENABLED=false`, `MULTICA_PLATFORM_ADMIN_ENABLED=false`; bind matching API/Web/renderer/source/DB identities. Clear password/admin/device/knowledge/compatibility permits from the copied environment. Supply production Web and built native renderer/preload. Preserve generated JWT key and fixture DB proof. One worker, zero retries; keep each file/run outcome and every skip.

Important exceptions:

- **desktop-appearance.spec.ts is unconditional password**: line25 invokes registerPassword, no skip guard. Exclude it explicitly from legacy; run it in password lane.
- **password-session-persistence.spec.ts is self-contained**: its synthetic local API supplies password auth. Keep it in the default run; it needs the built Desktop assets, not an external password API.
- **password-server-switch.spec.ts is synthetic too**, but has an explicit `E2E_PASSWORD_AUTH=1` gate. Run separately with that opt-in; its servers are created locally by the test.
- **collaboration-detail-journey.spec.ts is legacy**: line88 calls seedDetailJourney() without password argument. The helper default is legacy; regenerated provenance must say legacy. A password environment fails identity admission.
- **collaboration-knowledge.spec.ts requires legacy**: beforeAll atline19 throws on legacyLaneMissing, and its native case319 requires renderer/source unconditionally. Do not remove the native case or omit native setup.
- Project/iteration/quick-confirm fixtures use p1Session's unconditional email-code login (`project-p1.ts:24`); core-journeys createActor does the same (`core-journeys.ts:23`). Helpers loginAsDefault/createTestApi also use it (`helpers.ts:40,67`). Those files are not password-compatible merely because their names lack an auth marker.
- Dual-auth files explicitly branch on E2E_PASSWORD_AUTH. Collaboration editing/records/mention fixtures do not: editing.ts32/39, records.ts36/42/49, mention-journeys.ts29 use email-code actors and belong to legacy.

### Separate lanes and exact permits

| Lane | Required configuration or artifact | Ordering / limits |
|---|---|---|
| Ordinary password | `MULTICA_AUTH_MODE=password`, `MULTICA_PASSWORD_LIMITER_MODE=single`, `E2E_PASSWORD_AUTH=1`, signup enabled, matching production clients/DB, device disabled | Restart only the owned API and regenerate provenance between independent specs to avoid accumulated registration budgets; retain rate limits unchanged |
| Avatar | Password plus native renderer/source | Four Web/native cases; explicit beforeEach gate |
| Conversion | Password plus `DISPATCH_E2E_DATABASE=TASK_DATABASE_NAME`, URLDB equal, queryless loopback URL, name prefix `multica_dispatch_` or `multica_personal_work_` | Full native recovery needs distinct owned `DISPATCH_E2E_OTHER_API_URL`; never historical port reuse |
| Participants | Password plus absolute private `PARTICIPANTS_CONTEXT_DIR` and native renderer | Shared20-person roster persisted in private file; same DB/API identity; manual HOLD flag unnecessary |
| Personal work | `MULTICA_PERSONAL_WORK_E2E=1`, password, DB prefix `multica_personal_work_` | Both personal-work files require real matching DB and Web/native builds |
| PAY recovery | `PAY241_S3_RECOVERY_ACCEPTANCE=1` + password + all matching API,DB,TASK_DATABASE_NAME,renderer/source | Additional flags below; run subscription file alone because its ledger expects two top-level cases |
| PAY subscriptions | Above plus `PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1` | Producer accounting belongs to one two-test invocation |
| PAY ordinary CAS | Above plus `PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1` | Independent file |
| PAY extras | Above plus `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1` and `MULTICA_DEPLOYMENT_ID` | Managed password allocation |
| Information recovery | `PAY241_S3_INFORMATION_RECOVERY_ACCEPTANCE=1`, password and all API/DB/native bindings | Web/native each exercises A/B/C/E/F/G; incomplete subcases are not passes |
| Creation / requirements | `PAY241_TC01_CREATION_ACCEPTANCE=1` / `PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1`, password and matching bindings | Different specialized permits, not implicit from recovery flag |
| Four-role | `E2E_FOUR_ROLE_ACCEPTANCE=1`, password, private `FOUR_ROLE_CONTEXT_DIR` | Run acceptance producer first; only then retained Desktop consumer using its complete manifest |
| Snooze | `INBOX_SNOOZE_E2E_RUNTIME_READY=1`, absolute `INBOX_SNOOZE_E2E_ALLOCATION` plus matching private environment JSON, database,ports,source and browser cache | `requireSnoozeAllocation` verifies actual DB before writes; test output must stay under its private root |
| Platform admin | `E2E_PLATFORM_ADMIN=1`, password mode/server admin enabled, synthetic admin username/password | Separate dedicated admin; do not share one account budget across files |
| First admin initialization | `E2E_ADMIN_AUTO_INIT=1`, fresh isolated password deployment and `E2E_PASSWORD_SERVER_BINARY` | Must not run on already-initialized deployment; separate database/process |
| Admin resource publishing | `E2E_RESOURCE_PUBLISHING=1`, admin credentials, explicit managed template/resource directories, output and native build | Additional deployment fixture, not default admin smoke |
| Password migration / binding | Password + valid `MULTICA_PASSWORD_MIGRATION_CUTOFF` and future `MULTICA_PASSWORD_MIGRATION_DEADLINE`, private JWT, recovery server binary | Special migration window; normal password environment with blank cutoffs does not satisfy it |
| Device | `E2E_DEVICE_AUTH=1`, legacy API with `MULTICA_DEVICE_AUTH_ENABLED=true` | Test also creates a distinct legacy email-code owner, so password deployment is invalid |
| Knowledge automation | `P6_RUN_DIRECTORY`, `P6_DATABASE` prefix `mca_knowledge_browser_`, `P6_BINARY`, `P6_MODEL_URL`, `P6_PROVIDER_CAPTURE`, controlled `MULTICA_CLAUDE_PATH`, managed password auth and detail provenance | Genuine local deterministic daemon/provider plus Web/native; does not need or authorize real model credentials |
| CLI | `MULTICA_E2E_CLI_BINARY` built from candidate | CLI files still use legacy email-code setup |
| Changelog live feed | `CHANGELOG_E2E_API_URL` + task-writable `CHANGELOG_E2E_FEED` mounted by same API; native `CHANGELOG_ELECTRON_RENDERER_URL` | Must prove live feed replacement in unchanged API process; unset feed means skipped, not passed |
| MCP market | `E2E_MCP_TEMPLATE_DIR` bound to API template directory | Dual-auth; native mcp-desktop is password-only |
| Mention picker | `ISSUE_MENTION_E2E=1`, optional evidence dir and native changelog URLs | Legacy fixture |
| Deterministic recommendations | `ACTOR_RECOMMENDATION_PROVIDER_URL`; issue assist uses `E2E_ASSIST_PROVIDER_URL` | Legacy with controlled local provider and API configuration; one blocked-feedback case also needs provider |
| M1 completion | `M1_FIXTURE_FILE`, renderer origin/output, artifact-backed owned acceptance fixture | Not a generic auth toggle; fixture carries pinned token/source data |
| Historical conversion compatibility | `DISPATCH_COMPAT_OLD_API`, `DISPATCH_COMPAT_OLD_WEB`, `DISPATCH_COMPAT_NEW_WEB` | **Current file still hardcodes old DB names and new API18371 atlines13–16. Do not set these against current allocation. Needs separate safe fixture repair or honest exclusion.** |

### Modes by file

The JSON is authoritative for executable file lists. Counts below describe source inventory, not passed tests.

- `admin-initialization`: 1files / 1cases.
- `device`: 1files / 1cases.
- `dual-auth`: 9files / 27cases.
- `explicit-artifact-fixture`: 1files / 2cases.
- `historical-compatibility`: 1files / 2cases.
- `legacy`: 105files / 357cases.
- `legacy-cli`: 2files / 6cases.
- `legacy-feed`: 1files / 2cases.
- `legacy-opt-in`: 1files / 3cases.
- `legacy-provider`: 2files / 12cases.
- `password`: 36files / 93cases.
- `password-admin`: 10files / 12cases.
- `password-knowledge-automation`: 1files / 2cases.
- `self-contained`: 4files / 12cases.

## Files found and code patterns

- `playwright.config.ts:1–22`: single Chromium project, external servers,60s default,one worker,zero retries.
- `e2e/env.ts:1–14`: imports dotenv from checkout when variables missing; launch through the exact loaded private environment, not merely a different Web URL.
- `e2e/fixtures/lane-guards.ts:14–40`: explicit loopback/default-DB refusal, legacy vs admin admission.
- `e2e/fixtures.ts:130–160`: legacy login sends verification code and reads its owned database; it does not switch automatically for password mode.
- `e2e/fixtures/project-p1.ts:21–30` and `project-p1-desktop.ts:11–20`: legacy setup shared by native project/iteration tests.
- `e2e/fixtures/collaboration-detail-journey.ts:166–245`: task/allocation hash, actual listeners/source/build and authentication identity checks.
- `e2e/fixtures/inbox-snooze.ts:41–82`: allocation identity gate before data writes.
- `e2e/fixtures/project-knowledge-automation.ts:26–34,129–192`: distinct DB prefix, controlled runtime binary/provider and capture paths.
- `e2e/fixtures/collaboration-conversion-allocation.ts:2–35`: queryless explicit current DB and distinct secondary API validation.

## Related specs / references

Internal references only: `.trellis/spec/web/frontend/e2e-run-environment.md`, `.trellis/spec/server/database-test-isolation.md`, task `research/test-coverage-audit.md`, clean-worktree `dist/qa-v0.9.1/password-verification-report.md`. Playwright1.58.2 is the locked browser toolchain referenced by the repository spec. No external browsing was needed.

## Caveats / Not Found

- Every175 root file is classified, but `prereqs` captures direct and immediate fixture env references, not an automatically sufficient environment generator. Use the semantic table above and existing admitted allocation helpers. No source-analysis inventory proves runtime success.
- Some default files contain provider/native/feed cases that skip when optional keys are absent. Keep the skip list and route each required changed behavior to a separate lane. A118-file green run alone is not532-case coverage.
- No root spec explicitly invokes authenticated real-model smoke by its own opt-in. Deterministic provider fixtures must point to test-created executables/endpoints; do not inherit real API keys/agent profiles.
- Native fixture tests isolate Main/daemon/update behavior; they do not replace the separately completed installed Windows lifecycle/business/update acceptance.
- `changed_since_v0_9_0` uses the parent-saved initial delta, not later release-test-only repairs. This distinction is explicit in the JSON metadata.
- The historical compatibility file remains unsafe for a fresh allocation without repair; it must not be forced past its identity assertions.
