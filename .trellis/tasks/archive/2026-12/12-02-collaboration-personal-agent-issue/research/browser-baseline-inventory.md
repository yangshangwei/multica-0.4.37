# Original browser failures and skips

Source: `/Users/artisan/.multica/personal-work-20261202/make-check-r3.log`. SHA-256 `f2bef44cdf33ffdc75537462220027d97d475ae893a10b3bfa03876dd9f04c4f`. Exact parsed result: **366 pass / 9 fail / 124 skip / 499 collected**. All 124 cases remain applicable. P6 current-contract fixture repair and actual full-file rerun passed 2/2; other rerun statuses await their lane evidence.

## Execution batches

Every batch uses the current task’s verified isolated services and a fresh evidence directory. Use `--workers=1 --retries=0`; execute each batch’s complete files (some contain additional baseline-passing cases). Configure the API itself, not only the test process. Preserve original logs.

### password-human (20 original skips)

Auth: password. Files: `e2e/collaboration-drawer-pointer.spec.ts`, `e2e/collaboration-handoff-chain-desktop.spec.ts`, `e2e/collaboration-offline-handoff.spec.ts`, `e2e/collaboration-offline-result-notifications.spec.ts`, `e2e/collaboration-retained-attachment.spec.ts`, `e2e/collaboration-runtime-handoff-desktop.spec.ts`, `e2e/collaboration-selection-boundary.spec.ts`, `e2e/collaboration-source-surface.spec.ts`, `e2e/collaboration-handoff-chain-web.spec.ts`, `e2e/collaboration-leave-web.spec.ts`, `e2e/collaboration-terminal-reopen-web.spec.ts`, `e2e/collaboration-business-scenarios.spec.ts`, `e2e/collaboration-runtime-handoff-web.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`

- Password signup enabled; synthetic accounts are created by fixtures
- collaboration_execution_gate.creation_enabled=true; execution/host gates remain false
- Real Electron executable and matching renderer/preload; no real model account

### password-auth (16 original skips)

Auth: password. Files: `e2e/password-branches.spec.ts`, `e2e/password-registration.spec.ts`, `e2e/password-server-switch.spec.ts`, `e2e/mcp-desktop.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`

- Password signup enabled
- Server-switch case starts its own proxy origins and real Electron
- MCP desktop uses real renderer/preload; add E2E_MCP_TEMPLATE_DIR to also exercise its optional deployment-catalog branch

### password-migration (3 original skips)

Auth: password. Files: `e2e/password-binding-desktop.spec.ts`, `e2e/password-migration.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`; `E2E_PASSWORD_SERVER_BINARY=<built current server binary>`; `JWT_SECRET=<same private API secret>`; `MULTICA_PASSWORD_MIGRATION_CUTOFF=<valid timestamp before now>`; `MULTICA_PASSWORD_MIGRATION_DEADLINE=<valid timestamp after now>`

- Migration window configured on actual API; APP_ENV is not production
- Fixture creates its own users and restores credential mutations

### admin (9 original skips)

Auth: password. Files: `e2e/admin-collaboration-switches.spec.ts`, `e2e/collaboration-administration-desktop.spec.ts`, `e2e/collaboration-administration-web.spec.ts`, `e2e/platform-admin-accounts.spec.ts`, `e2e/platform-admin-controls.spec.ts`, `e2e/platform-admin-executions.spec.ts`, `e2e/platform-admin-installations-read.spec.ts`, `e2e/platform-admin-observability.spec.ts`, `e2e/platform-admin.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `E2E_PLATFORM_ADMIN=1`; `E2E_PLATFORM_ADMIN_USERNAME=<synthetic super_admin username>`; `E2E_PLATFORM_ADMIN_PASSWORD=<private synthetic password>`

- Bootstrapped synthetic super administrator with zero workspaces
- Managed installation support for enrollment case; deployment ID configured
- Run serially: tests change global gates and roles

### admin-resource (3 original skips)

Auth: password. Files: `e2e/admin-resource-publishing.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`; `E2E_RESOURCE_PUBLISHING=1`; `E2E_PLATFORM_ADMIN_USERNAME=<synthetic super_admin username>`; `E2E_PLATFORM_ADMIN_PASSWORD=<private synthetic password>`; `E2E_RESOURCE_PUBLISHING_OUTPUT_DIR=<new private evidence directory>`

- Resource publishing enabled on API with task-owned storage
- Real Electron case inside final test; same renderer/preload/API

### admin-init (1 original skips)

Auth: password. Files: `e2e/platform-admin-initialization.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `E2E_ADMIN_AUTO_INIT=1`; `E2E_PASSWORD_SERVER_BINARY=<built current server binary>`

- Separate fresh database matching /admin[_-](auto[_-])?init/
- platform_admin_initialization count must be zero; never reset an existing administrator

### legacy-native (6 original skips)

Auth: legacy. Files: `e2e/changelog-desktop.spec.ts`, `e2e/desktop-audit-recovery.spec.ts`, `e2e/desktop-settings.spec.ts`, `e2e/quick-create-actor-picker.spec.ts`, `e2e/retained-languages-desktop.spec.ts`

Environment: `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`; `DATABASE_URL=<verified isolated DB URL>`; `NEXT_PUBLIC_API_URL=<owned legacy API>`; `MULTICA_AUTH_MODE=legacy`

- Email-code lane and configured dev verification code
- Real Electron executable and fresh task-owned profiles; matching production renderer/preload

### legacy-mentions (3 original skips)

Auth: legacy. Files: `e2e/issue-mention-picker.spec.ts`

Environment: `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`; `ISSUE_MENTION_E2E=1`; `DATABASE_URL=<verified isolated DB URL>`; `NEXT_PUBLIC_API_URL=<owned legacy API>`

- Legacy email-code login and built Electron renderer/preload

### legacy-cli (6 original skips)

Auth: legacy. Files: `e2e/cli-forbidden-reason.spec.ts`, `e2e/upstream-backports-cli.spec.ts`

Environment: `MULTICA_E2E_CLI_BINARY=<explicit built task-owned CLI binary>`; `DATABASE_URL=<verified isolated DB URL>`; `NEXT_PUBLIC_API_URL=<owned legacy API>`; `MULTICA_AUTH_MODE=legacy`

- No E2E_PASSWORD_AUTH=1; explicitly checks legacyLaneMissing
- Isolated temporary CLI home/config; no installed account

### legacy-assist (8 original skips)

Auth: legacy. Files: `e2e/issue-assist-flow.spec.ts`

Environment: `E2E_ASSIST_PROVIDER_URL=<owned deterministic e2e/support/assist-provider.mjs URL>`

- Actual legacy API LLM provider configured per e2e/support/README.md
- Do not call external provider or installed agent

### legacy-recommend (4 original skips)

Auth: legacy. Files: `e2e/quick-create-blocked-feedback.spec.ts`, `e2e/quick-create-actor-picker-phase2.spec.ts`

Environment: `CHANGELOG_E2E_API_URL=<owned API>`; `CHANGELOG_ELECTRON_RENDERER_URL=<matching built renderer>`; `ACTOR_RECOMMENDATION_PROVIDER_URL=<owned e2e/fixtures/creator-recommendation-provider.mjs URL>`

- Legacy API configured with local recommendation provider; no daemon execution

### legacy-changelog-live (1 original skips)

Auth: legacy. Files: `e2e/changelog.spec.ts`

Environment: `CHANGELOG_E2E_API_URL=<owned legacy API>`; `CHANGELOG_E2E_FEED=<repo>/.omx/state/desktop-changelog/live/<unique owned feed>`

- Actual API serves this feed; create owned feed first
- Test generates and publishes feed locally, restoring original bytes

### device (1 original skips)

Auth: device. Files: `e2e/auth-device.spec.ts`

Environment: `E2E_DEVICE_AUTH=1`; `MULTICA_DEVICE_AUTH_ENABLED=true`

- Dedicated API actually enables device identity; owned DB and matching Web build

### mcp-catalog (1 original skips)

Auth: legacy or password. Files: `e2e/mcp-market.spec.ts`

Environment: `E2E_MCP_TEMPLATE_DIR=<task-owned absolute mounted directory>`; `MULTICA_MCP_TEMPLATE_DIR=<same path in API environment>`

- Actual API reads directory; no external MCP service required

### pay241 (22 original skips)

Auth: password. Files: `e2e/collaboration-information-recovery.spec.ts`, `e2e/collaboration-pay-creation.spec.ts`, `e2e/collaboration-recovery-extras.spec.ts`, `e2e/collaboration-recovery-ordinary-ui.spec.ts`, `e2e/collaboration-recovery-subscriptions.spec.ts`, `e2e/collaboration-recovery.spec.ts`, `e2e/collaboration-requirements-history.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `PAY241_S3_RECOVERY_ACCEPTANCE=1`; `PAY241_S3_INFORMATION_RECOVERY_ACCEPTANCE=1`; `PAY241_TC01_CREATION_ACCEPTANCE=1`; `PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1`; `PAY241_S3_RECOVERY_EXTRAS_A_ACCEPTANCE=1`; `PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1`; `PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1`; `MULTICA_DEPLOYMENT_ID=<owned deployment identity>`

- Workers=1, retries=0; fresh output directory per run
- Actual DB name must match TASK_DATABASE_NAME
- Fixtures self-seed password accounts; matching native root required
- Extras-A managed password allocation

### four-role (4 original skips)

Auth: password. Files: `e2e/collaboration-four-role-acceptance.spec.ts`, `e2e/collaboration-four-role-desktop.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `E2E_FOUR_ROLE_ACCEPTANCE=1`; `FOUR_ROLE_CONTEXT_DIR=<new private absolute directory>`

- Run Web four-role suite before Desktop: Web seeds retained accounts.private.json and manifest.json reused by Desktop
- Keep retained evidence; fixture manifest uses historical fourRoleTask identifier but services remain current owned allocation

### detail-provenance (2 original skips)

Auth: legacy. Files: `e2e/collaboration-detail-journey.spec.ts`

Environment: `COLLABORATION_DETAIL_PROVENANCE_FILE=<fresh verified permit JSON>`; `COLLABORATION_DETAIL_ALLOCATION_FILE=<matching allocation JSON>`; `COLLABORATION_DETAIL_TASK=.trellis/tasks/12-02-collaboration-personal-agent-issue`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `MULTICA_DEV_VERIFICATION_CODE=<private dev verification code>`

- seedDetailJourney() uses legacy auth by default
- Permit validates exact listener PIDs, commit, Web build ID, source/artifact hashes, DB and all origins
- Creation gate true and retired execution gates false; production Web and actual Electron

### p6-knowledge (2 original skips)

Auth: password. Files: `e2e/project-knowledge-automation.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `P6_RUN_DIRECTORY=<new private runtime directory>`; `P6_DATABASE=mca_knowledge_browser_<unique>`; `P6_BINARY=<built current CLI>`; `P6_MODEL_URL=<owned deterministic model URL>`; `P6_PROVIDER_CAPTURE=<private capture file>`; `MULTICA_CLAUDE_PATH=<owned fake provider executable>`; `MULTICA_MANAGED_INSTALLATIONS_ENABLED=true`; `MULTICA_DEPLOYMENT_ID=<owned deployment identity>`; `COLLABORATION_DETAIL_PROVENANCE_FILE=<fresh password/managed detail permit>`; `COLLABORATION_DETAIL_ALLOCATION_FILE=<matching allocation JSON>`; `COLLABORATION_DETAIL_TASK=.trellis/tasks/12-02-collaboration-personal-agent-issue`

- Separate DB prefix mca_knowledge_browser_; actual daemon uses owned fake provider
- Fixture updated to the current human v1/exclusion contract; automatic extraction and ordinary daemon input assertions retained; full file passed 2/2.
- Controlled project-knowledge-model.mjs and project-knowledge-provider.py; isolated HOME/TMPDIR

### m1-completion (2 original skips)

Auth: legacy. Files: `e2e/issue-completion-authorization.spec.ts`

Environment: `M1_FIXTURE_FILE=<fresh generated explicit fixture JSON>`; `M1_DESKTOP_RENDERER_ORIGIN=<matching production renderer>`; `MULTICA_E2E_DESKTOP_OUTPUT_DIR=/Volumes/artisan/code/2026/multica-0.4.37/apps/desktop/out`

- Generate two ordinary issue fixtures (web/desktop) with evidence authorization; local_synthetic_success; providerCalls=0
- Historical stage-acceptance/m1-producer.mjs prepares then packages fixtures; Go TestDeliveryCompletionM1BrowserFixture uses a different schema and is not a direct substitute
- Real Electron via local forwarding server; preserve explicit evidence/keyboard assertions

### inbox-snooze (6 original skips)

Auth: password. Files: `e2e/inbox-snooze.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `INBOX_SNOOZE_E2E_RUNTIME_READY=1`; `INBOX_SNOOZE_E2E_ALLOCATION=<fresh allocation JSON>`; `PLAYWRIGHT_BROWSERS_PATH=<verified absolute browser cache>`

- Allocation contains private_root/private_environment_file/runtime_ports/databases.api/source_root/run_id
- Private environment records urls.api DB URL, api_env origins, e2e_env renderer
- Runtime guard verifies exact current_database and password API; native final case actual Electron

### personal-work (4 original skips)

Auth: password. Files: `e2e/collaboration-personal-work.spec.ts`, `e2e/collaboration-personal-work-compat.spec.ts`

Environment: `E2E_PASSWORD_AUTH=1`; `MULTICA_AUTH_MODE=password`; `DATABASE_URL=<verified isolated DB URL>`; `TASK_DATABASE_NAME=<actual current_database()>`; `NEXT_PUBLIC_API_URL=<owned API>`; `COLLABORATION_E2E_API_URL=<same owned API>`; `PLAYWRIGHT_BASE_URL=<owned production Web>`; `COLLABORATION_ELECTRON_RENDERER_URL=<matching built renderer>`; `COLLABORATION_ELECTRON_SOURCE_ROOT=/Volumes/artisan/code/2026/multica-0.4.37`; `MULTICA_PERSONAL_WORK_E2E=1`

- DB name starts multica_personal_work_; preserve original completed evidence separately
- Fixtures self-seed four password accounts; matching real Electron

## Nine failures

| ID | Test and original source | Observed failure | Rerun |
|---|---|---|---|
| F01 | `e2e/collaboration-account-desktop.spec.ts:379` — Desktop child links, recorded pages and result notifications survive popouts and restart | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |
| F02 | `e2e/collaboration-boundaries-web.spec.ts:261` — Gap 7: hidden manager actions POSTed by the wrong role are refused and change nothing; source members discuss without execution authority | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |
| F03 | `e2e/collaboration-mention-journeys-desktop.spec.ts:97` — Desktop offline mentions survive a fresh profile and edits notify only newly added people | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |
| F04 | `e2e/collaboration-mention-journeys-web.spec.ts:41` — Web offline mentions survive a fresh context and edits notify only newly added people | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |
| F05 | `e2e/collaboration-notifications-page.spec.ts:24` — Web collaboration notifications: complete filters, exact targets, processing and restored list/detail | Error: Notification fixture database differs from its allocation | Not run in this inventory lane |
| F06 | `e2e/collaboration-notifications-page.spec.ts:24` — Desktop collaboration notifications: complete filters, exact targets, processing and restored list/detail | Error: Notification fixture database differs from its allocation | Not run in this inventory lane |
| F07 | `e2e/collaboration-workbench-web.spec.ts:27` — Web workbench keeps account scope through comments, handoff and revocation | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |
| F08 | `e2e/core-business-workflow.spec.ts:159` — G-E1 assigning a teammate notifies them live; inbox bulk read/archive clear the badge until they are reassigned away | Test timeout of 150000ms exceeded.<br>Error: page.waitForResponse: Test ended.<br>Error: browserContext.close: Target page, context or browser has been closed | Not run in this inventory lane |
| F09 | `e2e/settings-preferences.spec.ts:59` — grouped settings remain reachable from the sidebar and floating chat survives navigation and reload | Error: expect(locator).toBeVisible() failed<br>Error: element(s) not found | Not run in this inventory lane |

## All 124 skipped cases

| ID | Test and original source | Enable batch / original guard | Rerun |
|---|---|---|---|
| S001 | `e2e/admin-collaboration-switches.spec.ts:23` — a super administrator closes and reopens new collaboration issues from Settings and members follow | **admin**; `adminLaneMissing() !== null, adminLaneMissing() ?? ""` | Not run in this inventory lane |
| S002 | `e2e/collaboration-administration-desktop.spec.ts:11` — Desktop administers human collaboration in the account shell without changing execution state and recovers the receipt | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1" \|\| process.env.E2E_PASSWORD_AUTH !== "1" \|\| !process.env.COLLABORATION_ELECTRON_RENDERER_URL,     "Requires the independent password/admin API and rebuilt production Electron renderer/preload"` | Not run in this inventory lane |
| S003 | `e2e/collaboration-administration-web.spec.ts:61` — Web administers human collaboration with explicit succession, unchanged execution state and original receipt recovery | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1" \|\| process.env.E2E_PASSWORD_AUTH !== "1",     "Requires the independent password/admin-enabled production Web environment"` | Not run in this inventory lane |
| S004 | `e2e/collaboration-detail-journey.spec.ts:31` — Production Web human detail: information, delivery, revision, resubmission and exact acceptance | **detail-provenance**; `!process.env.COLLABORATION_DETAIL_PROVENANCE_FILE,       "Requires the root session's task-owned production runtime permit"` | Not run in this inventory lane |
| S005 | `e2e/collaboration-detail-journey.spec.ts:31` — Electron Desktop human detail: information, delivery, revision, resubmission and exact acceptance | **detail-provenance**; `!process.env.COLLABORATION_DETAIL_PROVENANCE_FILE,       "Requires the root session's task-owned production runtime permit"` | Not run in this inventory lane |
| S006 | `e2e/collaboration-drawer-pointer.spec.ts:26` — Electron resource drawer keeps its titlebar close control clickable and retains drafts across every dismissal | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1" \|\| !process.env.COLLABORATION_ELECTRON_RENDERER_URL,     "Requires the task-owned password API and current production Desktop renderer"` | Not run in this inventory lane |
| S007 | `e2e/collaboration-four-role-desktop.spec.ts:100` — four retained role accounts deliver in Electron, download evidence, restart and isolate account switches | **four-role**; `process.env.E2E_FOUR_ROLE_ACCEPTANCE !== "1", "Requires explicit retained four-role acceptance opt-in"` | Not run in this inventory lane |
| S008 | `e2e/collaboration-handoff-chain-desktop.spec.ts:16` — Electron information return shows the original requester and note before restoring responsibility | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1" \|\| !process.env.COLLABORATION_ELECTRON_RENDERER_URL,     "Requires task-owned password services and the built desktop renderer"` | Not run in this inventory lane |
| S009 | `e2e/collaboration-information-recovery.spec.ts:38` — Web information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | **pay241**; `!informationRecoveryEnvironmentReady(), "Requires the fresh PAY-241 S3 password API, production Web and matching real Desktop information candidate"` | Not run in this inventory lane |
| S010 | `e2e/collaboration-information-recovery.spec.ts:38` — Desktop information recovery preserves structured blocks, exact repairs, original receipts and protected history across A B C E F G | **pay241**; `!informationRecoveryEnvironmentReady(), "Requires the fresh PAY-241 S3 password API, production Web and matching real Desktop information candidate"` | Not run in this inventory lane |
| S011 | `e2e/collaboration-offline-handoff.spec.ts:12` — Web offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S012 | `e2e/collaboration-offline-handoff.spec.ts:12` — Electron offline invite and assignment need no acceptance; transferred-away work survives archive and fresh login until removal | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S013 | `e2e/collaboration-offline-result-notifications.spec.ts:14` — Web offline external participant logs in to information and acceptance notifications without source inbox duplication | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S014 | `e2e/collaboration-offline-result-notifications.spec.ts:14` — Electron offline external participant logs in to information and acceptance notifications without source inbox duplication | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S015 | `e2e/collaboration-pay-creation.spec.ts:8` — Web creates one complete PAY issue through real controls and preserves its original creation identity | **pay241**; `!payCreationEnvironmentReady(),       "Requires PAY241_TC01_CREATION_ACCEPTANCE=1, owned password API/database, production Web and matching Desktop renderer/preload"` | Not run in this inventory lane |
| S016 | `e2e/collaboration-pay-creation.spec.ts:8` — Desktop creates one complete PAY issue through real controls and preserves its original creation identity | **pay241**; `!payCreationEnvironmentReady(),       "Requires PAY241_TC01_CREATION_ACCEPTANCE=1, owned password API/database, production Web and matching Desktop renderer/preload"` | Not run in this inventory lane |
| S017 | `e2e/collaboration-recovery-extras.spec.ts:15` — Web recovery extras preserve human mentions and original notification events | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S018 | `e2e/collaboration-recovery-extras.spec.ts:15` — Web recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S019 | `e2e/collaboration-recovery-extras.spec.ts:15` — Web recovery extras preserve offline and delayed protected reads across participant and source membership loss | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S020 | `e2e/collaboration-recovery-extras.spec.ts:15` — Desktop recovery extras preserve human mentions and original notification events | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S021 | `e2e/collaboration-recovery-extras.spec.ts:15` — Desktop recovery extras preserve three original multipart intents through GET, matching retry and changed reselection | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S022 | `e2e/collaboration-recovery-extras.spec.ts:15` — Desktop recovery extras preserve offline and delayed protected reads across participant and source membership loss | **pay241**; `!recoveryExtrasEnvironmentReady(), "Requires the separately authorized PAY-241 S3 managed password Extras-A allocation"` | Not run in this inventory lane |
| S023 | `e2e/collaboration-recovery-ordinary-ui.spec.ts:49` — Web ordinary child priority and assignee UI retain observed numeric revisions with a separate versionlessAPI control | **pay241**; `!recoveryOrdinaryUIEnvironmentReady(),       "Requires PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1 and the explicit S3 password/API/production Web/matching native allocation"` | Not run in this inventory lane |
| S024 | `e2e/collaboration-recovery-ordinary-ui.spec.ts:49` — Desktop ordinary child priority and assignee UI retain observed numeric revisions with a separate versionlessAPI control | **pay241**; `!recoveryOrdinaryUIEnvironmentReady(),       "Requires PAY241_S3_ORDINARY_UI_CAS_ACCEPTANCE=1 and the explicit S3 password/API/production Web/matching native allocation"` | Not run in this inventory lane |
| S025 | `e2e/collaboration-recovery-subscriptions.spec.ts:35` — Web ordinary subscription preserves exact comment delivery through reconnect, reload and unsubscribe | **pay241**; `!recoverySubscriptionsEnvironmentReady(), "Requires PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1 and the existing explicit S3 password/source/database allocation"` | Not run in this inventory lane |
| S026 | `e2e/collaboration-recovery-subscriptions.spec.ts:35` — Desktop ordinary subscription preserves exact comment delivery through reconnect, reload and unsubscribe | **pay241**; `!recoverySubscriptionsEnvironmentReady(), "Requires PAY241_S3_SUBSCRIPTION_ACCEPTANCE=1 and the existing explicit S3 password/source/database allocation"` | Not run in this inventory lane |
| S027 | `e2e/collaboration-recovery.spec.ts:36` — Web recovery priority and handler contention preserve original receipts in both submission orders | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S028 | `e2e/collaboration-recovery.spec.ts:43` — Web recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S029 | `e2e/collaboration-recovery.spec.ts:50` — Web recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S030 | `e2e/collaboration-recovery.spec.ts:36` — Desktop recovery priority and handler contention preserve original receipts in both submission orders | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S031 | `e2e/collaboration-recovery.spec.ts:43` — Desktop recovery ordinary child numeric API CAS preserves optional UI compatibility in both submission orders | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S032 | `e2e/collaboration-recovery.spec.ts:50` — Desktop recovery reads 55 offline comments through complete pages and a reauthenticated live WebSocket | **pay241**; `!recoveryEnvironmentReady(), "Requires the newly allocated PAY-241 S3 password API, production Web and matching Desktop source"` | Not run in this inventory lane |
| S033 | `e2e/collaboration-requirements-history.spec.ts:8` — Web three authorized sessions synchronize acceptance criteria and reopen complete V1 V2 V3 history | **pay241**; `!requirementsHistoryEnvironmentReady(),       "Requires PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1, owned password API/database, production Web and matching Desktop renderer/preload"` | Not run in this inventory lane |
| S034 | `e2e/collaboration-requirements-history.spec.ts:8` — Desktop three authorized sessions synchronize acceptance criteria and reopen complete V1 V2 V3 history | **pay241**; `!requirementsHistoryEnvironmentReady(),       "Requires PAY241_TC02_REQUIREMENTS_ACCEPTANCE=1, owned password API/database, production Web and matching Desktop renderer/preload"` | Not run in this inventory lane |
| S035 | `e2e/collaboration-retained-attachment.spec.ts:141` — Web human creation and file delivery stay atomic from its first private upload through restart | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S036 | `e2e/collaboration-retained-attachment.spec.ts:141` — Electron human creation and file delivery stay atomic from its first private upload through restart | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S037 | `e2e/collaboration-retained-attachment.spec.ts:156` — Web and Electron retain exact comment file bytes and original history after display removal, deletion, refresh and cross-client restart | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S038 | `e2e/collaboration-runtime-handoff-desktop.spec.ts:14` — Electron historical deep link opens the human task and preserves full comment recovery | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S039 | `e2e/collaboration-selection-boundary.spec.ts:12` — AC87 Web and actual Electron hide subtask creation for shared body/comment selections while ordinary children retain it | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires the task-owned password production Web and actual Electron environment"` | Not run in this inventory lane |
| S040 | `e2e/collaboration-source-surface.spec.ts:11` — Web and Electron source list, board, timeline and comments preserve external identity and scoped layout order | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires explicit task-owned password production services"` | Not run in this inventory lane |
| S041 | `e2e/project-knowledge-automation.spec.ts:34` — web: acceptance, automatic project knowledge, actual daemon input, reopen and fresh reacceptance proof | **p6-knowledge**; `!process.env.P6_RUN_DIRECTORY, "Requires the active task's isolated production runtime"` | Passed; `knowledge/full-current-contract.json` (2/2 full file) |
| S042 | `e2e/project-knowledge-automation.spec.ts:34` — desktop: acceptance, automatic project knowledge, actual daemon input, reopen and fresh reacceptance proof | **p6-knowledge**; `!process.env.P6_RUN_DIRECTORY, "Requires the active task's isolated production runtime"` | Passed; `knowledge/full-current-contract.json` (2/2 full file) |
| S043 | `e2e/admin-resource-publishing.spec.ts:172` — administrator resource publishing › first resource page screenshot | **admin-resource**; `process.env.E2E_RESOURCE_PUBLISHING !== "1", "Requires task-owned API, Web, database and managed storage"` | Not run in this inventory lane |
| S044 | `e2e/admin-resource-publishing.spec.ts:176` — administrator resource publishing › localized responsive states and deployment-disabled feedback | **admin-resource**; `process.env.E2E_RESOURCE_PUBLISHING !== "1", "Requires task-owned API, Web, database and managed storage"` | Not run in this inventory lane |
| S045 | `e2e/admin-resource-publishing.spec.ts:235` — administrator resource publishing › real uploads reach Web and native markets; revisions, recovery and withdrawal preserve copies | **admin-resource**; `process.env.E2E_RESOURCE_PUBLISHING !== "1", "Requires task-owned API, Web, database and managed storage"` | Not run in this inventory lane |
| S046 | `e2e/auth-device.spec.ts:5` — device login authenticates a distinct user without granting another user's workspace | **device**; `process.env.E2E_DEVICE_AUTH !== "1", "Requires a dedicated API with MULTICA_DEVICE_AUTH_ENABLED=true"` | Not run in this inventory lane |
| S047 | `e2e/changelog-desktop.spec.ts:7` — desktop Help, tab restoration and updater action use the in-app reader | **legacy-native**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL, "Requires built desktop preload and a local renderer/API fixture"` | Not run in this inventory lane |
| S048 | `e2e/changelog.spec.ts:99` — generated publication reaches an open reader and a fresh client without restart | **legacy-changelog-live**; `!fixtureApi \|\| !fixtureFeed, "Requires a task-owned CHANGELOG_E2E_API_URL and CHANGELOG_E2E_FEED"` | Not run in this inventory lane |
| S049 | `e2e/cli-forbidden-reason.spec.ts:84` — CLI surfaces the server's 403 reason › an Observer agent's status change prints the autonomy reason, not the workspace hint (en) | **legacy-cli**; `!suppliedBinary \|\| legacyLaneMissing() !== null,     legacyLaneMissing() ?? "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S050 | `e2e/cli-forbidden-reason.spec.ts:84` — CLI surfaces the server's 403 reason › an Observer agent's status change prints the autonomy reason, not the workspace hint (zh) | **legacy-cli**; `!suppliedBinary \|\| legacyLaneMissing() !== null,     legacyLaneMissing() ?? "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S051 | `e2e/cli-forbidden-reason.spec.ts:95` — CLI surfaces the server's 403 reason › an ordinary member editing someone else's comment sees the server's reason | **legacy-cli**; `!suppliedBinary \|\| legacyLaneMissing() !== null,     legacyLaneMissing() ?? "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S052 | `e2e/desktop-audit-recovery.spec.ts:8` — desktop keeps the matching issue through search failure and its draft through a failed save and reload | **legacy-native**; `!renderer \|\| !process.env.CHANGELOG_E2E_API_URL, "Requires the local desktop renderer and API fixture"` | Not run in this inventory lane |
| S053 | `e2e/desktop-settings.spec.ts:29` — desktop Help selects Updates by keyboard and grouped settings show the stopped daemon in Chinese | **legacy-native**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL,     "Requires built desktop preload and a local renderer/API fixture",` | Not run in this inventory lane |
| S054 | `e2e/issue-completion-authorization.spec.ts:208` — Web enforces the explicit evidence authorization and shows a narrow keyboard flow | **m1-completion**; `!fixtureFile, "Requires an explicit task-owned M1 fixture from m1-renderer-fixture-20261113.mjs"` | Not run in this inventory lane |
| S055 | `e2e/issue-completion-authorization.spec.ts:219` — Electron renderer enforces the explicit evidence authorization in a narrow window | **m1-completion**; `!fixtureFile, "Requires an explicit task-owned M1 fixture from m1-renderer-fixture-20261113.mjs"` | Not run in this inventory lane |
| S056 | `e2e/issue-mention-picker.spec.ts:147` — comment mention discovery preserves unsent drafts (en) | **legacy-mentions**; `process.env.ISSUE_MENTION_E2E !== "1", "Requires an isolated mention acceptance environment"` | Not run in this inventory lane |
| S057 | `e2e/issue-mention-picker.spec.ts:147` — comment mention discovery preserves unsent drafts (zh-Hans) | **legacy-mentions**; `process.env.ISSUE_MENTION_E2E !== "1", "Requires an isolated mention acceptance environment"` | Not run in this inventory lane |
| S058 | `e2e/issue-mention-picker.spec.ts:173` — native Electron mention discovery preserves its draft without daemon execution | **legacy-mentions**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL, "Requires built renderer/preload and isolated API"` | Not run in this inventory lane |
| S059 | `e2e/mcp-desktop.spec.ts:79` — native desktop MCP preserves collection, settings and agent discovery flows | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires a local password-mode API and freshly built desktop renderer/preload"` | Not run in this inventory lane |
| S060 | `e2e/mcp-market.spec.ts:71` — deployment MCP files appear live and saved snapshots survive updates and withdrawal | **mcp-catalog**; `!process.env.E2E_MCP_TEMPLATE_DIR, "Requires a task-owned directory mounted by the local API"` | Not run in this inventory lane |
| S061 | `e2e/password-binding-desktop.spec.ts:10` — an existing Desktop account binds password login without losing its history | **password-migration**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires a local password-mode server and migration window"` | Not run in this inventory lane |
| S062 | `e2e/password-branches.spec.ts:49` — password authentication branch recovery › invalid username preserves registration fields and can be corrected without restarting | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S063 | `e2e/password-branches.spec.ts:75` — password authentication branch recovery › five-character password error can be corrected to the supported six-character minimum | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S064 | `e2e/password-branches.spec.ts:98` — password authentication branch recovery › overlong pasted password is rejected and accepts the corrected 128-character boundary | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S065 | `e2e/password-branches.spec.ts:123` — password authentication branch recovery › whitespace-only display name reaches server validation and keeps credentials for correction | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S066 | `e2e/password-branches.spec.ts:146` — password authentication branch recovery › duplicate username after normalization leaves the original identity and password intact | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S067 | `e2e/password-branches.spec.ts:172` — password authentication branch recovery › incorrect password preserves the login form and a corrected retry restores the same identity | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S068 | `e2e/password-branches.spec.ts:196` — password authentication branch recovery › unknown account gives a generic error and can sign in after the account is created | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S069 | `e2e/password-branches.spec.ts:218` — password authentication branch recovery › lost registration response offers sign-in recovery for the account the server already created | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S070 | `e2e/password-branches.spec.ts:254` — password authentication branch recovery › network failure during login keeps credentials and succeeds after connection recovery | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S071 | `e2e/password-branches.spec.ts:284` — password authentication branch recovery › temporary authentication service failure preserves the form and permits a real retry | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S072 | `e2e/password-branches.spec.ts:314` — password authentication branch recovery › Retry-After disables login submissions until cooldown ends without discarding credentials | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S073 | `e2e/password-branches.spec.ts:358` — password authentication branch recovery › pending registration locks the form and ignores repeated native submissions | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment with signup enabled"` | Not run in this inventory lane |
| S074 | `e2e/password-migration.spec.ts:13` — intranet password migration › legacy setup returns to the original identity and workspace | **password-migration**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment"` | Not run in this inventory lane |
| S075 | `e2e/password-migration.spec.ts:13` — intranet password migration › temporary recovery returns to the original identity and workspace | **password-migration**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment"` | Not run in this inventory lane |
| S076 | `e2e/password-registration.spec.ts:8` — intranet password registration › confirmed password registers without email and a second device keeps the same identity | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment"` | Not run in this inventory lane |
| S077 | `e2e/password-registration.spec.ts:84` — intranet password registration › confirmation requires an exact match and password visibility stays independent | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires isolated password-mode deployment"` | Not run in this inventory lane |
| S078 | `e2e/password-server-switch.spec.ts:16` — Electron server switch clears same-host credentials and closes issue windows | **password-auth**; `process.env.E2E_PASSWORD_AUTH !== "1", "Opt-in isolated password acceptance"` | Not run in this inventory lane |
| S079 | `e2e/platform-admin-accounts.spec.ts:24` — platform account administration › account controls, lost response recovery, forced password change and observer UI | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires a task-owned password-mode production build"` | Not run in this inventory lane |
| S080 | `e2e/platform-admin-controls.spec.ts:10` — platform execution controls › admission receipts and original-key recovery survive a lost cancellation response and reload | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires the isolated password-mode production deployment"` | Not run in this inventory lane |
| S081 | `e2e/platform-admin-executions.spec.ts:11` — platform execution metadata › private metadata, filters, cursor, attempt detail and original content permissions | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires the isolated password-mode production deployment"` | Not run in this inventory lane |
| S082 | `e2e/platform-admin-initialization.spec.ts:11` — initialized administrator changes the temporary password before entering administration | **admin-init**; `process.env.E2E_ADMIN_AUTO_INIT !== "1", "Requires a fresh isolated administrator-initialization deployment"` | Not run in this inventory lane |
| S083 | `e2e/platform-admin-installations-read.spec.ts:14` — managed installation read model › real enrollment and binding keep client, daemon and engine status separate | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires the isolated password-mode production deployment"` | Not run in this inventory lane |
| S084 | `e2e/platform-admin-observability.spec.ts:15` — platform observability › windowed metrics, active alerts, original-key recovery and observer boundaries | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires the isolated password-mode production snapshot"` | Not run in this inventory lane |
| S085 | `e2e/platform-admin.spec.ts:36` — platform administration access › zero-workspace cookie access, ordinary-user denial, and live role revocation | **admin**; `process.env.E2E_PLATFORM_ADMIN !== "1", "Requires a task-owned password deployment and bootstrapped administrator"` | Not run in this inventory lane |
| S086 | `e2e/quick-create-actor-picker.spec.ts:429` — desktop renderer supports picker search and pinning without starting a daemon | **legacy-native**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL,     "Requires the built desktop renderer/preload and isolated local API fixture"` | Not run in this inventory lane |
| S087 | `e2e/retained-languages-desktop.spec.ts:9` — Desktop keeps retained languages after upgrading ja preferences | **legacy-native**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL       \|\| !process.env.NEXT_PUBLIC_API_URL \|\| !process.env.DATABASE_URL,       "Requires built Desktop renderer/preload and explicit isolated API/database configuration"` | Not run in this inventory lane |
| S088 | `e2e/retained-languages-desktop.spec.ts:9` — Desktop keeps retained languages after upgrading ko preferences | **legacy-native**; `!process.env.CHANGELOG_ELECTRON_RENDERER_URL \|\| !process.env.CHANGELOG_E2E_API_URL       \|\| !process.env.NEXT_PUBLIC_API_URL \|\| !process.env.DATABASE_URL,       "Requires built Desktop renderer/preload and explicit isolated API/database configuration"` | Not run in this inventory lane |
| S089 | `e2e/upstream-backports-cli.spec.ts:162` — B1 compiled CLI against the isolated API › skill labels remain typed and idempotent while issue labels still work | **legacy-cli**; `!suppliedBinary, "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S090 | `e2e/upstream-backports-cli.spec.ts:196` — B1 compiled CLI against the isolated API › comment updates preserve UTF-8 files and reject stale revisions | **legacy-cli**; `!suppliedBinary, "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S091 | `e2e/upstream-backports-cli.spec.ts:230` — B1 compiled CLI against the isolated API › an unrelated member and an outsider cannot update another member's comment | **legacy-cli**; `!suppliedBinary, "Requires an explicitly supplied task-owned MULTICA_E2E_CLI_BINARY"` | Not run in this inventory lane |
| S092 | `e2e/collaboration-handoff-chain-web.spec.ts:12` — Web directed handoff chain moves current todos with responsibility and only the creator completes | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S093 | `e2e/collaboration-leave-web.spec.ts:11` — Web creator and handler cannot leave; participant departure revokes access and rejoining preserves discussion | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S094 | `e2e/collaboration-terminal-reopen-web.spec.ts:10` — Web creator accepts and reopens a human task; discussion and delivery history survive without shared execution | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S095 | `e2e/issue-assist-flow.spec.ts:59` — AI refinement through real server and task creation › refines a vague feature, preserves folded answers, merges and undoes, then persists exactly once | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S096 | `e2e/issue-assist-flow.spec.ts:102` — AI refinement through real server and task creation › handles 0 dynamic clarification questions and undo | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S097 | `e2e/issue-assist-flow.spec.ts:102` — AI refinement through real server and task creation › handles 1 dynamic clarification questions and undo | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S098 | `e2e/issue-assist-flow.spec.ts:117` — AI refinement through real server and task creation › preserves edits during generation, supports cancellation and real provider failure | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S099 | `e2e/issue-assist-flow.spec.ts:144` — AI refinement through real server and task creation › creates the unchanged manual draft after a refinement failure | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S100 | `e2e/issue-assist-flow.spec.ts:176` — AI refinement through real server and task creation › manual keeps creation reachable at desktop and phone widths with long content | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S101 | `e2e/issue-assist-flow.spec.ts:176` — AI refinement through real server and task creation › agent keeps creation reachable at desktop and phone widths with long content | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S102 | `e2e/issue-assist-flow.spec.ts:206` — AI refinement through real server and task creation › agent creation queues the refined prompt through the real API without executing a daemon | **legacy-assist**; `!process.env.E2E_ASSIST_PROVIDER_URL, "Requires the deterministic AI provider and isolated API configuration"` | Not run in this inventory lane |
| S103 | `e2e/quick-create-blocked-feedback.spec.ts:229` — recommendation adoption submits from the restored picker focus | **legacy-recommend**; `!process.env.ACTOR_RECOMMENDATION_PROVIDER_URL, "Requires deterministic provider"` | Not run in this inventory lane |
| S104 | `e2e/quick-create-actor-picker-phase2.spec.ts:79` — recommendations require a click, adoption stays explicit, and changed text discards late results | **legacy-recommend**; `!provider,'Requires the deterministic local recommendation provider'` | Not run in this inventory lane |
| S105 | `e2e/quick-create-actor-picker-phase2.spec.ts:119` — actual Electron renderer adopts suggestions without running a daemon | **legacy-recommend**; `!provider\|\|!process.env.CHANGELOG_ELECTRON_RENDERER_URL\|\|!process.env.CHANGELOG_E2E_API_URL,'Requires isolated desktop renderer and provider'` | Not run in this inventory lane |
| S106 | `e2e/quick-create-actor-picker-phase2.spec.ts:135` — Chinese narrow-screen controls expose defaults and grounded suggestions | **legacy-recommend**; `!provider,'Requires deterministic local provider'` | Not run in this inventory lane |
| S107 | `e2e/collaboration-business-scenarios.spec.ts:75` — S2 support ticket: humans exchange information and files, accept delivery, then reopen for rework | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S108 | `e2e/collaboration-business-scenarios.spec.ts:179` — S3 governance: participant removal revokes access while cancellation and reopening preserve human delivery | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S109 | `e2e/collaboration-business-scenarios.spec.ts:229` — S1 outsourcing: client, vendor manager and workspace-less engineer revise delivery and preserve approved knowledge | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S110 | `e2e/collaboration-four-role-acceptance.spec.ts:41` — four real roles complete handoffs, information, QA rework, exact V1 return and V2 acceptance | **four-role**; `process.env.E2E_FOUR_ROLE_ACCEPTANCE !== "1", "Explicit retained four-role password environment required"` | Not run in this inventory lane |
| S111 | `e2e/collaboration-four-role-acceptance.spec.ts:181` — retains seven additional lifecycle and permission samples with real UI and API checks | **four-role**; `process.env.E2E_FOUR_ROLE_ACCEPTANCE !== "1", "Explicit retained four-role password environment required"` | Not run in this inventory lane |
| S112 | `e2e/collaboration-four-role-acceptance.spec.ts:278` — concurrent actors reject stale intent and recover one committed delivery without duplicate writes | **four-role**; `process.env.E2E_FOUR_ROLE_ACCEPTANCE !== "1", "Explicit retained four-role password environment required"` | Not run in this inventory lane |
| S113 | `e2e/collaboration-runtime-handoff-web.spec.ts:10` — Historical source API preserves a run's startup version after the human shared document changes | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S114 | `e2e/collaboration-runtime-handoff-web.spec.ts:45` — Web human discussion preserves pagination, full text and historical source ACLs | **password-human**; `process.env.E2E_PASSWORD_AUTH !== "1", "Requires task-owned password production services"` | Not run in this inventory lane |
| S115 | `e2e/inbox-snooze.spec.ts:73` — Inbox snooze on owned production clients › Web group snooze survives reload, changes time, undoes and reminds the original unread group | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S116 | `e2e/inbox-snooze.spec.ts:143` — Inbox snooze on owned production clients › Web failed save retains selection and custom input; another device invalidates the visible undo | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S117 | `e2e/inbox-snooze.spec.ts:185` — Inbox snooze on owned production clients › Web ordinary and group mentions stay snoozed; personal mentions and assignment wake across devices while another workspace is active | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S118 | `e2e/inbox-snooze.spec.ts:244` — Inbox snooze on owned production clients › Web server expiry returns original unread notifications near the top and never revives an archived plan | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S119 | `e2e/inbox-snooze.spec.ts:283` — Inbox snooze on owned production clients › Web Chinese touch controls preserve keyboard focus, custom time and narrow layouts in both themes | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S120 | `e2e/inbox-snooze.spec.ts:331` — Inbox snooze on owned production clients › Native Electron uses the shared snooze journey and keeps main, Snoozed and Archived tabs independent | **inbox-snooze**; `process.env.INBOX_SNOOZE_E2E_RUNTIME_READY !== "1", "Requires the explicit owned inbox-snooze runtime permit"` | Not run in this inventory lane |
| S121 | `e2e/collaboration-personal-work-compat.spec.ts:17` — Web: same-space backlog, self completion, compatibility and final handler acceptance | **personal-work**; `process.env.MULTICA_PERSONAL_WORK_E2E !== "1", "Requires task-owned personal-work API and built clients"` | Not run in this inventory lane |
| S122 | `e2e/collaboration-personal-work-compat.spec.ts:17` — Electron: same-space backlog, self completion, compatibility and final handler acceptance | **personal-work**; `process.env.MULTICA_PERSONAL_WORK_E2E !== "1", "Requires task-owned personal-work API and built clients"` | Not run in this inventory lane |
| S123 | `e2e/collaboration-personal-work.spec.ts:22` — Web: personal Agent creation recovery, reviewed delivery, returned draft and chained handlers | **personal-work**; `process.env.MULTICA_PERSONAL_WORK_E2E !== "1", "Requires the personal-work task-owned password API, production Web and native renderer"` | Not run in this inventory lane |
| S124 | `e2e/collaboration-personal-work.spec.ts:22` — Electron: personal Agent creation recovery, reviewed delivery, returned draft and chained handlers | **personal-work**; `process.env.MULTICA_PERSONAL_WORK_E2E !== "1", "Requires the personal-work task-owned password API, production Web and native renderer"` | Not run in this inventory lane |

## Retired contract review

The authoritative `.trellis/spec/server/collaboration-human-delivery.md` retires shared AI admission and execution but preserves human delivery, history, independent project knowledge, and ordinary workspace Agent execution. No original skipped browser title represents a wholly retired risk. The original P6 fixture POSTed `ai_policy: assisted` and asserted that obsolete response. The repair now creates ordinary human collaboration without this field, verifies the v1/exclusion contract, retains explicit historical manual exclusion, and passes both full journeys with automatic extraction, knowledge version/reacceptance and ordinary-daemon consumption assertions. See `repair-knowledge.md`. Historical runtime-handoff cases explicitly test retained history/ACL and remain applicable.

The original stdout reports skip occurrence but not runtime annotation text. Each guard above was inspected from the corresponding current source; exact source guard expressions are retained in JSON. The captured run’s missing environment values explain these opt-in skips; configured mismatches must fail rather than silently skip.
