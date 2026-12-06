# Upgrade documentation verification

Date: 2026-12-06 (Asia/Shanghai). Documentation only; no container rehearsal, native installation or publication performed in this lane.

## Changes

- `docs/offline-upgrade.zh-CN.md`: v0.9.1 target and v0.9.0 baseline, zero SQL/env delta, narrow unknown-backend preservation and local squad preference migration; historical config/retirement notes labeled; auth and recovery procedures retained; archive/tag examples updated.
- `docs/desktop-intranet-update-runbook.zh-CN.md`: version/date/baseline and artifact examples, preserved configuration/session guidance and honest signing requirements.
- `docs/releases/v0.9.1-upgrade.zh-CN.md`: focused operator sequence for Linux, Windows, auth, recovery and delivery evidence. No claims of completed release acceptance.

## Checks executed

1. Rehashed all 1,936 baseline SQL entries and enumerated `server/migrations` plus `server/pkg/db/queries`: 894 up, 894 down, 148 query files, zero modified/added/deleted. Initial read-only probe used nonexistent `server/queries` and failed set equality; corrected the probe before claiming success. No product failure.
2. Compared 43 baseline config inventory entries: differences only the two intentionally edited guides and `server/internal/cli/config.go`. Deployment config remains unchanged.
3. Auth/admin sections 7.1–7.5 compared with HEAD: byte-identical, including device/password choices, legacy migration, limits, fixed UUID and initialization.
4. New guide relative file links and explicit auth/admin anchors resolve.
5. All three command help checks passed: `offline-upgrade.sh`, `build-offline-upgrade.sh`, `desktop-updates.sh`; documented flags match. No services started.
6. `node --test scripts/offline-build-changelog.test.mjs`: 25 passed, 0 failed, 0 skipped, exit 0. Log: `research/upgrade-docs-build-contract.log`. Actual Compose resolution and mocked packaging contracts only; no real v0.9.1 archive evidence.
7. `git diff --check` for all three guides passed. No lint/typecheck rerun because only Markdown changed; parent owns full code checks.

## Parent follow-up

- Repeat SQL/config inventory against frozen final release commit after repairs; guide claims concern deployment configuration, not changes to test workflow inputs.
- Build and rehearse actual versioned archive, then compare extracted README.md and 操作文档.md byte-for-byte with final `docs/offline-upgrade.zh-CN.md`. Retain guide, image, CLI and outer archive hashes.
- Include server/auth guide in the desktop handoff. Version-specific source guide lives in `docs/releases/` and links `../offline-upgrade.zh-CN.md` and `../desktop-intranet-update-runbook.zh-CN.md`; preserve that relative directory structure in the docs bundle or adapt only the delivered version-specific copy links. The two generic package guide copies must remain exact source bytes.
- Native Windows v0.9.0 upgrade, real container upgrades, backup restoration, publication and signatures remain separate gates. No historical results were promoted to current acceptance.
