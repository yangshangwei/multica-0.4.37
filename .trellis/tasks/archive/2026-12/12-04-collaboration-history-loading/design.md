# Design
Fix the configuration at development startup and in the active local .env; do not weaken informationCursorKey or change history data. Reuse the dev-env preparation boundary, add only a small idempotent configuration helper and regression coverage. Preserve custom keys and production/unknown/interpolated modes. Compare persisted API configuration identity in development as well as production; include JWT_SECRET so interrupted restarts and inherited key changes cannot silently reuse an old process. Keep development source-only reuse behavior. Shared history UI supplies a localized generic-error override to CollaborationQueryState; specialized errors remain authoritative. No new dependencies or migrations.

## Ownership
Main: task artifacts, private local configuration, runtime restart, live acceptance, specs, final verification.
Startup implementer: scripts/dev-env.sh, scripts/dev-env.test.sh and a small helper/test file only if existing organization warrants it.
UI implementer: query-state.tsx, information-history.tsx, information-history.test.tsx and en/zh-Hans collaboration locale history keys.

## Risks
Rotating the development key invalidates current JWT sessions and pagination cursors. Preserve existing custom values and only restart the exact local environment. Large pre-existing uncommitted work must remain intact.
