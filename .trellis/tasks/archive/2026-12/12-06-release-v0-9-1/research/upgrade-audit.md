# Research: v0.9.0 → v0.9.1 configuration, database and offline upgrade

- Query: Determine deployment/configuration/SQL changes and Linux amd64 / Windows x64 upgrade checks.
- Scope: Internal source, parent-produced immutable Git diff, and existing v0.9.0 delivery inventories; no product edits or deployment execution.
- Date: 2026-12-06 (Asia/Shanghai).
- Baseline: v0.9.0, `7c9e6bf2c045a28787c86a24954c429113847fdb`.
- Audited candidate: initial HEAD `1aa38db74d09a40a50140d1b6ccd2757b19101d0`; repeat against the final frozen release commit after fixes.
- Evidence: parent supplied `research/delta-files.txt` and `research/upgrade-diff.txt`. This researcher executed no Git commands. Current SQL/config files were independently rehashed against baseline delivery manifests.

## Findings

### Database schema is unchanged from v0.9.0

| Inventory | v0.9.0 | Candidate | Added | Modified | Deleted |
| --- | ---: | ---: | ---: | ---: | ---: |
| Up migrations | 894 | 894 | 0 | 0 | 0 |
| Down migrations | 894 | 894 | 0 | 0 | 0 |
| Application query SQL | 148 | 148 | 0 | 0 | 0 |
| Total audited SQL files | 1936 | 1936 | 0 | 0 | 0 |

All 1,936 candidate files have the same SHA-256 as the corresponding rows in `dist/release/v0.9.0/SQL-INVENTORY-v0.9.0.json`. Baseline inventory SHA-256: `c66a268bcd3e66837206c372434b9aed0f83261c3901b6885a31630835e10ab0`. Enumerating both SQL directories found no additional or missing files. The parent-provided full Git path delta contains no migrations, query SQL, sqlc configuration, migration runner or generated DB changes.

Maximum migration numeric prefix remains **906**. Full filename, not numeric prefix, is the migration identity and execution order. Historical number gaps/duplicate prefixes mean the maximum prefix is not the migration count. `server/internal/migrations/migrations.go:52` sorts filenames; `:74` returns the complete expected version set, and `:94` strips `.up.sql` / `.down.sql`.

There is **no v0.9.1-specific SQL script to run manually**. The existing backend image entrypoint still runs `./migrate up` before the API (`docker/entrypoint.sh:26`), aborting on failure (`:36`). On a complete v0.9.0 deployment it should apply zero pending migrations and retain every migration timestamp. On an incomplete/customized installation, diagnose the full set difference; do not add ledger rows to manufacture readiness. `/healthz`, not merely `/health`, remains the acceptance check.

The 17 migration pairs 890–906 belong to **v0.8.9 → v0.9.0**, not this release. Do not copy the v0.9.0 release's “17 new migrations / 877 → 894” assertions into v0.9.1 documentation or test scripts.

### Deployment environment and server configuration

Rehashing all 43 entries of `dist/release/v0.9.0/CONFIG-INVENTORY-v0.9.0.json` found exactly one changed source: `server/internal/cli/config.go`, described below. Every other file matches baseline bytes. Audited scope includes:

- `.env.example`, main/selfhost/build/resource-publishing/desktop-updates Compose files.
- Dockerfiles, image entrypoint, Go dependencies, pnpm workspace/lockfile.
- Offline builder/installer/upgrade, changelog publisher and admin initialization scripts.
- Desktop package/bundle CLI/update collection/publication/verification/configuration scripts and electron-builder config.
- Download page/config template/Nginx/updates.env template.
- Existing desktop theme preferences and sidebar preference persistence modules.
- Migration runner and sqlc configuration.

The full immutable path delta contains no server startup/configuration runtime changes. The candidate adds/removes/renames **zero deployment env keys**, changes **zero env template defaults**, and needs **no new required secret or deployment setting**.

Preserve JWT secret, database password, encryption secrets, deployment UUID, authentication mode, signup policy, published URLs/ports, feature choices and ordered Compose overlays. Do not overwrite an existing `.env` with `.env.example`. The updater deliberately changes only image-selection and changelog-path keys while preserving unrelated configuration (`scripts/offline-upgrade.sh:225`).

### CLI config compatibility improvement

`server/internal/cli/config.go:162–203` introduces a RawMessage map in `BackendOverrides`: saving config now retains unknown entries under `backends`, while editing/deleting known `openclaw` settings takes effect. Baseline hash `b73c435388ef0f0feb3052e9bebd0ffe18f95ec0b420186cd69c25fb34afad31`; current hash `1ec9950672c97e7ee629dda8c67a6c63e8575a80549da8f30d8b70678e79893d`.

This is not a new environment key, a required file migration, or support for arbitrary unknown fields anywhere in the document. Unknown fields *inside* a known backend struct or top-level config are not covered by this change. `server/internal/cli/config_test.go:259` now exercises previously skipped unknown-backend preservation plus known-backend edit/delete (lines 293–324).

The v0.9.0 delivery explicitly excluded this then-uncommitted patch (`CONFIG-INVENTORY-v0.9.0.json.pending_worktree_cli_config_patch`). It is included in the v0.9.1 source delta. Existing config loads unchanged; preserve per-profile `.multica` data and do not ask operators to invent backend settings. Downgrading CLI to v0.9.0 restores its old lossy save behavior, so retain a config backup before any downgrade.

### Client-local preference migration

`packages/core/squads/stores/view-store.ts:125` bumps the persisted `multica_squads_view` store to version 1. The exact old default pair `hiddenColumns = [creator, created]` (either order) migrates to `[]`, showing creator and creation date by default. Other saved selections are preserved. An existing version-1 selection is not reinterpreted. Scope/sort/filter settings continue to use existing storage.

This is an automatic client preference migration, not SQL or a deployment setting. It should be mentioned in upgrade notes as a visible default change. Tests at `packages/core/squads/stores/view-store.test.ts:128` and `:152` verify old defaults migrate and explicitly saved post-migration choices persist. Cross-workspace defaults are covered at `:168`.

The new avatar/personal-settings surfaces use existing theme/locale/sidebar/comment preferences rather than new deployment configuration (`packages/views/settings/components/personal-preferences.tsx:38`, `:83`, `:201`). Desktop runtime config, updater URL behavior and native theme storage are unchanged in the audited delta. Keep desktop `desktop.json`, device identity and user data intact.

### Delivered upgrade guides are stale in source

`docs/offline-upgrade.zh-CN.md:27` still declares v0.8.8 and v0.6.7 as its baseline, including obsolete migration counts; its old table is also inconsistent with its prose. `docs/desktop-intranet-update-runbook.zh-CN.md:3` still names v0.8.8 and its old comparison begins at line 45. These are byte-identical to baseline *source*, while v0.9.0's final delivered copies were separately corrected in the packaging checkout.

Update the tracked source guides to v0.9.1/v0.9.0 **before building**, retain full authentication/admin sections, and verify packaged bytes. `scripts/build-offline-upgrade.sh:78–79` copies source into both `README.md` and `操作文档.md`; adding a separate correct release note while shipping stale copied instructions is insufficient. Desktop handoff must include updated authentication instructions separately.

No download-center program/config change is required by the audited delta. Publish the new Windows x64 installer, blockmap and `latest.yml` through the existing artifact tools; preserve update URL and immutable old versioned artifacts. Download projection changes when publishing the new version. `.trellis/spec/desktop/frontend/intranet-updates.md` defines this behavior.

## Recommended actual upgrade verification

Do not treat this source audit or previous release acceptance as v0.9.1 runtime verification.

1. Freeze final source SHA and regenerate final SQL/config inventories from that commit. Bind backend, web, bundled CLI, desktop package, changelog and release notes to it. Validate the saved image config for `os=linux`, `architecture=amd64` and exact image/binary provenance.
2. Validate and use the actual baseline `dist/release/v0.9.0/multica-server-upgrade-v0.9.0-linux-amd64.tar.gz`, whose recorded SHA-256 is `7c09e0f0c43f7f0159d22ab055f0aa822acb556ed7ecd2d5125cb85441ffd7db`; rehash before use. Start separate task-owned Compose projects for **legacy/device** and **password** modes, distinct database/uploads volumes and safe local ports. Do not reuse existing development/deployment data.
3. Seed each baseline using real APIs: account/session, workspace, ordinary issue, comment, attachment with known bytes, and representative collaboration state. Capture complete migration ledger `(version, applied_at)` and schema fingerprint, all relevant nonsecret configuration equality assertions, volume/mount identities, baseline version/source, original session and fresh-login behavior. Keep secret-bearing state/logs outside delivery output.
4. Execute the **unmodified bundled** v0.9.1 `offline-upgrade.sh` with the exact existing overlay order. Require exit 0, retained backup, selected image persistence, `/healthz`, version/source, original session and new login, data/attachment retention, same auth mode, same deployment UUID and secret equality, unchanged named volumes/overlays, and all 894 original ledger entries with original timestamps. Expected migration delta is **zero**. Check all user indexes `indisvalid` and `indisready`.
5. Run a normal subsequent Compose up/restart using saved configuration, without transient image variables. Verify it still starts v0.9.1 and retained data/authorization work. Confirm all backend/frontend/database running containers report `x86_64`; use target-aware Docker inspect, not host-default inspect.
6. Restore the actual script-generated SQL backup into another isolated empty database. Launch original v0.9.0 backend against that restored database and a read-only retained upload snapshot, verify original account/session/data/attachment. This proves a recovery route without mutating the upgraded database. Never pipe a plain dump into the nonempty upgraded database as a downgrade.
7. Optional fresh v0.9.1 deployment must produce the same expected schema/894 ledger set as upgrade and survive restart; retain separate results.
8. Native Windows acceptance should install baseline v0.9.0, preserve configured server/update URL/device/session/user data across v0.9.1 upgrade, check application and bundled CLI version/source/x64 architecture, run installed business journeys, and validate updater metadata. Cross-compilation or renderer-only Electron tests do not prove Windows installer lifecycle.

Reusable previous-rehearsal implementation exists at `dist/release-build/v0.9.0/repair/corrected/work/rehearsal-tools/rehearse.py` and `run-final.py`. These are **reference material only**: hardcoded v0.8.9/v0.9.0 commits, counts 877→894, project names, paths and final receipt assertions must be replaced. Do not execute them unchanged or copy private prior fixture state.

On ARM macOS, the real upgrade script rejects host `uname` against `linux/amd64` (`scripts/offline-upgrade.sh:115–121`). The previous rehearsal used a real amd64 Linux helper container plus Docker socket; the script stayed unchanged and the result explicitly recorded emulation. Docker Desktop daemon-side mount paths must contain the actual fixture/package bytes. Do not fake `uname` or disable architecture guards. A real x86 Linux runner is preferable when available.

## Build and provenance checks

- `scripts/offline-bundle.sh:91` defaults version from Git; supply `VERSION=v0.9.1` and full `COMMIT=<frozen SHA>` deliberately. Default COMMIT at line 144 is short, so do not rely on it for full provenance.
- It builds current checkout images at lines 180–185, explicitly pulls database target architecture at 188–189, saves selected platform at 197, and stages chosen changelog bytes at 159–165. A dirty or mismatching checkout can still build, so release coordination must enforce source identity externally.
- Supply the exact completed release-generated cumulative changelog with `--changelog`; do not ship the checked-in unreleased preview as published v0.9.1 history. Workflow and offline feed bytes must match.
- On macOS use `COPYFILE_DISABLE=1` to avoid AppleDouble entries; verify archive roots, absence of traversal/links/devices/private admin files, inner image SHA-256, final outer checksum and both guide copies. Guidance: `.trellis/spec/server/offline-delivery.md`.
- Docker can expose a multiarch index as image `.Id`; inspect explicit `--platform linux/amd64`, saved image configuration and running `ImageManifestDescriptor`, and record `uname -m`. Do not equate index digest with config digest.
- The unchanged backend/Postgres Compose image tag does not imply unchanged registry bytes: the builder pulls mutable `pgvector/pgvector:pg17`. Record actual version/digest and avoid claiming a PostgreSQL upgrade unless the existing database container actually changed.
- If emulated web build requires a temporary heap limit, confine it to the build command, record recipe delta/hash, and verify runtime image does not contain added `NODE_OPTIONS`. Prefer a deliberate tracked/reviewed fix rather than undocumented build mutation.

## Proposed operator text for the updated guide

> 本次从 **v0.9.0 升级到 v0.9.1**，交付 Linux x86_64（`linux/amd64`）服务端 Docker 升级包与 Windows x64 桌面端。升级前核对随包记录的完整源码提交和 SHA-256。
>
> **数据库没有新增、修改或删除迁移。** 两版均包含 894 个 up SQL、894 个 down SQL，最大数字前缀为 906；148 个应用查询 SQL 也没有变化。后端容器仍会先运行迁移检查，再启动 API。完整 v0.9.0 部署的预期结果为零条新迁移，原迁移记录和时间戳保留。不要重复执行历史 SQL、运行 down 或手工改迁移账本。最终逐文件清单和实际升级演练结果见随包验证记录。
>
> **没有新增必填环境变量，也没有部署配置默认值变化。** 保留现有 `.env`、认证模式、数据库密码、JWT 和其他加密密钥、部署 UUID、公开地址、端口及 Compose 覆盖文件；不要用模板覆盖已有配置。设备自动登录和密码登录继续按原部署选择，本次升级无需切换认证模式。
>
> CLI 现在保存配置时会保留 `backends` 下暂不认识的后端条目。无需手工改配置；继续保留原账号和各配置目录。这项修复不代表所有位置的未知 JSON 字段都受保护，回退旧 CLI 前应备份配置。
>
> 小队列表默认显示创建者和创建时间。客户端会自动更新旧默认隐藏组合，其他自定义列选择继续保留。个人设置移入头像菜单，沿用已有主题、语言和侧栏偏好；不需要数据库迁移或重新注册设备。
>
> 先升级服务端/Web，确认 `/healthz`、原账号登录和业务数据，再更新 Windows 桌面端与其同源 CLI。保留桌面 `desktop.json`、设备身份、登录数据和 `updateUrl`。安装器、blockmap 和 `latest.yml` 使用本版完整文件组，先发布不可变产物，最后切换更新元数据。
>
> 升级脚本仍会备份数据库、配置和覆盖文件。没有新 SQL 不等于自动保证所有降级路径：若需要回退，先停止写入，核对相同迁移集合、实际业务数据和客户端配置兼容性，并在隔离环境验证备份可恢复。不得删除数据卷或把旧 SQL dump 导入非空运行库。

Retain the existing detailed authentication-mode, legacy-account migration, administrator initialization, deployment UUID and backup/restore sections after this version-specific introduction. Historical 890–906 warnings may be retained only under an explicitly historical “older than v0.9.0” heading.

## Files found and related specs

- `CLAUDE.md`: authoritative migration, API compatibility, auth-preserving delivery and source provenance rules.
- `.trellis/spec/server/offline-delivery.md`: overlays, actual upgrade rehearsal, platform checks and copied guide contract.
- `.trellis/spec/guides/changelog-release-flow.md`: immutable cumulative history and exact build/publication artifact contract.
- `.trellis/spec/desktop/frontend/intranet-updates.md`: update source, artifact sequence and native candidate provenance.
- `docs/offline-upgrade.zh-CN.md`: source guide currently stale; builder copies exact bytes twice.
- `docs/desktop-intranet-update-runbook.zh-CN.md`: stale desktop guide; preserves identity/auth instructions.
- `scripts/offline-upgrade.sh`: backup, config/feed publication and health validation; no atomic database/container rollback.
- `scripts/offline-bundle.sh` / `scripts/build-offline-upgrade.sh`: current-checkout image build and archive construction.
- `docker/entrypoint.sh`: startup migration-before-API behavior.
- `server/internal/cli/config.go` / `config_test.go`: unknown backend-entry preservation.
- `packages/core/squads/stores/view-store.ts` / `view-store.test.ts`: automatic local preference migration.
- `dist/release/v0.9.0/{SQL-INVENTORY-v0.9.0.json,CONFIG-INVENTORY-v0.9.0.json,build-source.json,server-verification.json}`: audited baseline inventories and prior evidence (not current verification).

## External references

No external documentation was required to establish this delta. Existing v0.9.0 release target is `https://github.com/yangshangwei/multica-0.4.37/releases/tag/v0.9.0`; the inherited parent verified the repository identity. Any GitHub commands must specify `--repo yangshangwei/multica-0.4.37` because CLI defaults may resolve upstream.

## Caveats / Not Found

- This is a source/config audit and proposed test plan. No tests, container deployment, backup restore, Windows installation or v0.9.1 publishing were performed by this researcher.
- Candidate may change after bug fixes. Recheck final commit inventories; do not promote these initial hashes to final artifact verification automatically.
- Current source guide staleness is a release-delivery defect even though runtime deployment config is unchanged.
- Existing version-0 squads selections equal to the old default pair cannot be distinguished from a user explicitly choosing that same pair; current code deliberately migrates both. Documentation should say “旧默认组合”, not promise every historically explicit selection survives.
- The CLI fix preserves unknown backend entries only; avoid broad forward-compatibility claims.
