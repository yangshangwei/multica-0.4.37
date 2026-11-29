# Research: v0.8.9 release delta and upgrade audit

- Query: Audit v0.8.8 to frozen b22bec26b for runtime changes, deployment/config/script/SQL/download changes and release-plan blockers.
- Scope: internal; source inspection and read-only byte comparison with actual v0.8.8 delivery. No builds, deployments, credentials, workflow mutations or runtime acceptance performed by this researcher.
- Date: 2026-11-29 (Asia/Shanghai)
- Baseline: v0.8.8, d2c9240eaf9f768446faba93cac625bd63e9cf53.
- Candidate: b22bec26b71a1977d942313298c8b169cd622f6c.

## Findings

### Plan review

**PASS for activation.** PRD/design/implementation plan cover Linux amd64 offline upgrade, exact native Windows x64 artifact, conditional download-service update, Chinese operator instructions, immutable source/changelog provenance, checksums and completion of GitHub Release.

The parent reports Windows run `46271476253` was dispatched with `windows_acceptance=true`, `windows_business_acceptance=false`, `windows_collaboration_acceptance=true`, `previous_tag=v0.8.8`, `candidate_version=0.8.9`. This is the correct existing workflow path for the requested immediate prior-version upgrade: `.github/workflows/desktop-smoke.yml:243` downloads the v0.8.8 EXE plus SHA256 and verifies it. Do not change business acceptance to true for this run: lines 230–242 then select the pinned 0.5.2-rc.11.1 baseline and ignore previous_tag. Dispatch is not a pass; check final headSha, reports and accepted-candidate bytes.

The plan already correctly orders tag/CI generation before local formal package creation, allowing one exact cumulative changelog for embedded backend, offline package and GitHub assets. Fork tag publication does not build a Windows installer or standalone CLI through upstream-only GoReleaser jobs. Supplement the verified Windows EXE/blockmap/metadata explicitly; derive standalone CLI from the same final binary if retaining the prior delivery's CLI artifacts.

### Runtime changes users will see

1. Shared Web/Desktop task welcome screen for a successfully resolved empty unfiltered workspace. `packages/views/issues/components/issues-page.tsx:54` requires `workspace:all`, no saved-view baseline and successful empty evidence before showing `IssueWelcome`; failed/loading/search-filtered results are not advertised as a new workspace. Header retains new-task and cross-workspace collaboration actions. Table empty-state detection uses successful real total counts (`table-view.tsx:2436`); `use-issue-surface-controller.ts:889` exposes the successful-empty proof.
2. Sidebar prioritizes the active workspace and ordinary task work. Workspace picker, create-task/chat/personal links come first; collaboration navigation is placed after AI-team navigation and before resources (`app-sidebar.tsx:610`, `:1034`, `:1182`). The entire expanded workspace row opens the picker. Starting collaboration sits in the collaboration heading, and resume lives inside that expanded group. Selected navigation behavior and narrow/touch layouts have updated regression/E2E coverage. Shared views deliver this to both Web and Desktop; desktop platform implementation itself did not change.
3. Security Remediation Squad v3 advances already-authorized local/nonproduction remediation without a routine human gate. Independent evidence and review remain required, output is delivered to `in_review`, and production work, real credentials, customer data, disclosure, irreversible actions, accepting risk or choosing not to fix remain human decisions. Both squad and leader template bodies changed; diagnostics and QA defaults now support this bounded work.
4. Platform-owned completion returns for actual delegated security reviewers can wake their original coordinator. Reviewer comments remain inert and completion is not approval. `security_squad_return.go:18` validates saved template identity, assignment, squad membership, delegation, originator, runtime, membership and invocation access; `:94` rechecks current authority at credential delivery/execution start; `:159` distinguishes real result evidence from progress/failure notices. `task.go` integrates return/outbox/coalescing; `task_start.go:76` rejects invalid returns before execution. New evidence kind is `delegated_result`, backed by existing schema fields.
5. Embedded bilingual squad/security documentation, catalogs and skills match the above behavior. These are source/content changes, not a new server environment switch.

Template version changes:

| Registry key | v0.8.8 | v0.8.9 candidate |
| --- | --- | --- |
| Squad `security-remediation` | 2 | 3 |
| Agent `security-remediation-lead` | 2 | 3 |
| Agent `diagnostician` | 1 | 2 |
| Agent `qa-engineer` | 1 | 2 |
| Role skill `multica-debugging` | 1 | 2 |
| Role skill `multica-test-report` | 1 | 2 |

### Exact deployment and SQL delta

The inspected version range has **no changes** to `scripts/`, `.github/` workflows, `.env` templates, Dockerfiles, Docker Compose files, Helm, `deploy/desktop-updates/`, `apps/desktop/`, `packages/core/`, dependency manifests/lockfiles or migration files. Runtime edits are in shared views and the server service/SQL-query paths listed above.

Independent comparison against the actual previous archive `dist/release/v0.8.8/multica-server-upgrade-v0.8.8-linux-amd64.tar.gz` found identical bytes for all of these:

| Current source | SHA256 of both baseline package entry and current source |
| --- | --- |
| `.env.example` | `9c9d73b715ceaeadd4cda52b132b7914d64770cfafd067dde2cc04f94ef5fcaf` |
| `docker-compose.selfhost.yml` | `47e6b17ef373cfb7babeb5ff3cb6dcb44706931e87b82562000a365b4d8a4e54` |
| `docker-compose.resource-publishing.yml` | `35431b82cb0eb993c26f9a8b34a53d51ddf7f5017c715af797547adbcc5853c5` |
| `scripts/offline-upgrade.sh` | `2b618f1e372ca99bd2acc7aa9704a14481d0d6d629daae440cc9d95e8b3d317a` |
| `scripts/install-changelog.sh` | `3b09552f7a1e94846b71e61a455c3f81f35146b1a5381baf2d0b33b7d2eb1015` |
| `scripts/initialize-platform-admin.sh` | `f88bf6758d4e3f0d4150374f47917778cdb04d4e9c8faaa6a89156bcc142deee` |
| `scripts/install-changelog.mjs` | `d7bfb299708375e8373af20a1543ce666be4ea7cd277b6d7febd65e09aaea077` |
| `scripts/admin-init-compose.mjs` | `7de3d7551edc8514545b25a3ef3b9b7f216be9c3df8f895e4e7a0ce662ad1441` |
| `docs/offline-upgrade.zh-CN.md` (previous packaged README.md) | `47de6290715cb1dd601f665f72f72b484c0ae41177480232e9ade331f6bcdb7b` |

There are **no new/removed/changed environment settings or defaults required for this version**. Existing `.env`, ordered overlays, authentication mode, secrets, deployment UUID, database identity and volumes must be preserved. The installer intentionally persists selected version/image and changelog settings; this is existing behavior, not a newly required manual configuration.

Compared all 1,900 current SQL source files against `dist/release/v0.8.8/SQL-INVENTORY-v0.8.8.json` by SHA256: zero additions, zero removals; exactly two changed files: `server/pkg/db/queries/agent.sql` and `server/pkg/db/queries/comment.sql`. All 877 up and 877 down migration files are byte-identical. Their generated Go counterparts changed. Query changes add current-authority/coalescing boundaries and security review result/withdrawal operations; they are compiled application queries, not operator SQL to execute. A fully upgraded v0.8.8 database should retain its 877-entry ledger; validate the exact ledger and schema, not the numeric maximum filename.

### Download center decision

Byte-compared the following eight files from actual previous `multica-desktop-download-service-v0.8.8-update.tar.gz` against current source; all are identical:

- `docker-compose.desktop-updates.yml`
- `scripts/desktop-updates.sh`
- `deploy/desktop-updates/nginx.conf`
- `deploy/desktop-updates/download.html`
- `deploy/desktop-updates/download-config.example.json`
- `deploy/desktop-updates/updates.env.example`
- `docs/desktop-intranet-update-runbook.zh-CN.md`
- `docs/offline-upgrade.zh-CN.md`

**No download-service application/configuration upgrade is needed.** Its published payload must still be updated to the exact new Windows EXE, blockmap, latest.yml and generated download.json. Preserve administrator `download-config.json`, updates.env, old installer and old blockmap. Publish binary/blockmap before replacing latest metadata using existing collector/publisher, and verify HEAD, HTTP Range, length, SHA512, no-cache metadata and download.json consistency in an isolated service. There is no need to manufacture a new Nginx service upgrade or overwrite operator settings simply because the application version changed.

### Required version-specific upgrade text

The generic server guide is unchanged and still describes the previous delivery. Include a v0.8.9-specific README/upgrade supplement alongside it, with at least:

1. Scope is v0.8.8→v0.8.9, Linux amd64 (x86-64), Windows x64. State no deployment script/env/schema changes; do not copy cumulative v0.6.7→v0.8.8 changes as new v0.8.9 requirements.
2. Quiesce writers/old API and preserve backups of database, .env, ordered Compose overlays, attachments/resources and identities. Upgrade backend/Web and check health plus original login/data before upgrading Desktop/daemon and exposing latest update metadata. Use the bundled operator script with the actual existing project/deployment and overlay list. Never replace .env with .env.example or run destructive volume removal.
3. Preserve the authentication choice; ordinary upgrades do not convert device accounts to passwords or enable platform administration. Keep the existing authentication and first-time administrator sections from the generic guide.
4. **Existing security squads require explicit saved-content updates to adopt the new autonomous defaults.** Per `apps/docs/content/docs/squads.zh.mdx:142`: first upgrade backend, preserve custom instructions, update both squad Guidance and leader system instructions; update reused Diagnostician/QA instructions and their `multica-debugging`/`multica-test-report` skill copies, checking other squads that share these agents. Recreating the squad can reuse old agents and skills and is not proof of migration. Check Access/runtime and resume by mentioning the assigned squad; actual reviewer completion should return to the leader and lead to review delivery without routine human approval comments. Template versions record creation provenance, so do not rewrite provenance IDs/version to fake an upgrade. Display names do not enable the platform return.
5. Production actions and risk acceptance remain human decisions; automated fixtures prove routing and evidence contracts, not every model's compliance or already-deployed saved prompts.
6. Keep v0.8.8 binaries/images/configuration and a consistent backup recovery point. This version adds no migration, but rollback still requires operational/data assessment; never state that exchanging images reverses arbitrary database or user data changes.
7. Download center service is unchanged; update artifacts/metadata only and preserve existing settings/old blockmap. Explicitly note Windows signing/SmartScreen and customer intranet limitations according to final evidence.

### Existing build and verification path

- `.github/RELEASING.md:3`: new semver tag on reviewed main is the only Release trigger; verify/tests/live govulncheck precede publication.
- `.trellis/spec/guides/changelog-release-flow.md`: one exact generated cumulative feed; don't regenerate per consumer or reset history.
- `scripts/build-offline-upgrade.sh:75`: invokes offline bundle; lines 80–81 copy source guide into both README.md and 操作文档.md. Validate exact packaged guide bytes.
- `scripts/offline-bundle.sh:180`: builds application images with source/version and chosen feed, pulls target architecture database image, saves only linux/amd64. Build with `COPYFILE_DISABLE=1`; archive must reject AppleDouble/path traversal/private credentials.
- `.github/workflows/desktop-smoke.yml:229`: build once with --publish never; download the accepted candidate and report artifacts and deliver the exact installer bytes that were tested.
- `apps/desktop/scripts/update-artifacts.mjs`: existing collect/publish verifies referenced installer data and writes download.json. `verify-updates.mjs` verifies HTTP updater delivery but does not by itself validate download.json or actual GUI download-page behavior.
- Prior release research and final proof in `.trellis/tasks/archive/2026-11/11-26-release-v0-8-8/` provide rehearsal examples. Their hardcoded baselines/ports/counts/version strings must be adapted into isolated paths before use.

Relevant checks: `node --test scripts/*changelog*.test.mjs`; `bash scripts/selfhost-config.test.sh`; current frozen main CI and Release verify/vulnerability job; native Windows lifecycle/collaboration; actual offline v0.8.8→v0.8.9 Docker rehearsal in both existing auth modes, final archive/hash/architecture/embedded feed inspection, metadata HTTP delivery, and complete remote-asset SHA256 equality. Prior results are method references only, never current-version pass evidence.

## Files found

- `.github/RELEASING.md`, `.github/workflows/release.yml`, `.github/workflows/desktop-smoke.yml`: publication triggers, fork exclusions, Windows baseline selection.
- `scripts/build-offline-upgrade.sh`, `scripts/offline-bundle.sh`, `scripts/offline-upgrade.sh`: complete offline archive and existing upgrade semantics.
- `deploy/desktop-updates/*`, `docker-compose.desktop-updates.yml`, `scripts/desktop-updates.sh`: unchanged download center.
- `packages/views/issues/components/issue-welcome.*`, `issues-page.tsx`, `table-view.tsx`, `surface/*`, `layout/app-sidebar.tsx`: shared UI changes.
- `server/internal/service/security_squad_return.go`, `task.go`, `task_start.go`, `server/pkg/db/queries/{agent,comment}.sql`: restricted review lifecycle return.
- `server/internal/service/builtin_*`, `apps/docs/content/docs/squads.zh.mdx`: new defaults and explicit saved-copy update instructions.
- `dist/release/v0.8.8/`: actual baseline package bytes and SQL inventory used for comparisons.

## External references

No external documentation was needed for this fixed-repository audit. Parent owns live GitHub CI/release inspection. Mutable base-image tags require final digest/toolchain capture; identical Dockerfiles alone do not establish identical base-image versions.

## Related specs

- `.trellis/spec/server/offline-delivery.md`
- `.trellis/spec/guides/changelog-release-flow.md`
- `.trellis/spec/server/builtin-templates.md`
- `.trellis/spec/core/frontend/global-scope-navigation.md`
- `CLAUDE.md` package, auth, migration and verification constraints.

## Caveats / Not Found

- This file is research and plan review, not release acceptance. No final v0.8.9 archive or Windows report was inspected here.
- Parent-reported workflow dispatch is explicitly identified as such; final run result/headSha/artifact proof remains required.
- Generic guide bytes are unchanged; version-specific supplement is required to avoid omitting saved security-squad instruction updates.
- Current source has no new schema/env/script changes; mutable Docker base tags may still resolve to new builds and must be documented from actual artifact evidence.
