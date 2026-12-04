# Restore collaboration information history

## Request
The user sees “无法加载协作任务，请重试” under information handoff history and explicitly requests a direct repair.

## Confirmed problem
The running local API at port 18449 uses a blank JWT_SECRET, falling back to a public development default. The history signing-key guard intentionally returns 503 for that default. At 23:18 on December 4, the recorded request for 需求1 failed. Read-only database inspection confirmed the required schema is ready and that issue has zero information handoffs.

## Requirements
- Restore information history in the existing local development environment with a securely generated persisted signing key.
- Keep the backend refusal of public default signing keys intact.
- Prevent normal development environment startup from leaving a missing/public-default key in use; preserve existing custom keys and avoid changing production or unknown/interpolated modes automatically.
- Show an information-history-specific generic loading error in that panel, retaining permission/upgrade/unavailable error semantics and retry behavior.
- Preserve unrelated working-tree changes and existing task data.

## Acceptance
- The real authenticated history endpoint returns 200 and an empty items array for 需求1.
- Empty history renders its truthful empty message; a transient generic failure shows a scoped message and retry recovers.
- Development key preparation handles missing/blank/known defaults in known local modes, preserves custom values and production/unknown modes, persists securely, and is idempotent even across interrupted startup retries.
- Focused regression tests and changed-package lint/typechecks pass; report unrelated baseline failures accurately.

## Operational constraint
User authorized direct repair after being told a backend restart and re-login may be necessary. Never print or commit generated credentials. Restart only the identified local API.
