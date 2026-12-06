# Release changes independent review

Date: 2026-12-06, Asia/Shanghai. Reviewed working-tree task changes on baseline `1aa38db74d09a40a50140d1b6ccd2757b19101d0`; historical archive deletions and unrelated untracked evidence excluded. This review did not execute servers, browsers, native installers or publication.

## Findings fixed

None. No implementation defect requiring reviewer edits was found in the owned change set.

## Findings not fixed / coordinator follow-up

- The existing desktop spec `.trellis/spec/desktop/frontend/intranet-updates.md` still describes a `windows_collaboration_acceptance` input which the current workflow does not expose. Sync that stale paragraph and document the new explicit `windows_business_use_previous_release` baseline choice during the main session's spec-update step. This is documentation drift, not a defect in the new workflow wiring.
- Record the generalized conversion fixture allocation contract in the E2E specification: an explicit task DB name in an allowed test prefix must equal `TASK_DATABASE_NAME`, the loopback URL database and the connected database. No connection-query overrides. The separate Server-switch API is explicitly selected through `DISPATCH_E2E_OTHER_API_URL`; the coordinator must prove both API allocations before permitting fixture writes. Current local admission tests prove rejection/ordering, not live ownership.
- Required live gates remain open: all four avatar tests in the password lane, all conversion cases including native retained-profile Server switch against a second owned API, complete fresh regression, actual Windows v0.9.0 baseline business/lifecycle/updater and final Linux upgrade rehearsal. Do not count the deliberate legacy avatar skip as pass.
- Before delivery, compare final extracted `README.md` and `操作文档.md` byte-for-byte with the final source guide. Preserve `docs/releases/` relative layout when delivering the version-specific guide or adapt that delivered copy's links. No installer/container/release success is claimed by the reviewed docs.

## Review conclusions

- Windows historical and stable baseline routes are mutually exclusive. Stable tags are canonical SemVer, the checksum sidecar must name the exact EXE, bytes are hashed before environment identity is published, and both native lifecycle and updater use the same verified `PREVIOUS_INSTALLER_PATH`/`PREVIOUS_VERSION`. Stable selection is opt-in; old behavior remains the default.
- The new PowerShell fixture executes the actual workflow body against a synthetic download boundary, covering wrong tag, checksum filename, extra lines, malformed digest, changed bytes and failed download. Explicit repository binding is checked. It is a logic test, not Windows installation proof.
- Conversion admission rejects wrong/default/remote/query-overridden DB targets before constructing a client. A live database-name mismatch closes the connection before account creation. The new secondary API selector removes the historical hardcoded listener. Real preparation/commit/read, request identity and recovery assertions remain intact.
- The split-dialog updates follow current Priority Select/disclosure semantics, retain date values through collapse/reopen, assert explicit consent before final dispatch, and check actual wide/narrow geometry and fixed-footer reachability. They require fresh real runtime execution.
- Avatar tests retain password-mode prerequisites and cover the final product contract: no standalone Help button; the avatar submenu still contains Docs, Changelog and Feedback.
- Both Agent DOM tests now assert the explicit workspace and AbortSignal passed by the production query. Neither assertion is weakened.
- Upgrade docs accurately distinguish zero SQL/deployment-config delta from CLI backend-map preservation and local squad-preference migration. Authentication/admin instructions remain complete; rollback and signing limits are explicit.

## Verification executed by reviewer

- Scoped Views ESLint on both modified Agent test files: pass.
- `pnpm --filter @multica/views exec tsc --noEmit`: pass.
- Targeted E2E TypeScript project `research/e2e-repairs-tsconfig.json`: pass.
- Node Windows workflow/candidate contracts and conversion allocation/ordering suites: **41 pass, 0 fail, 0 skipped**. Log: `research/release-review-focused-tests.log`.
- Actual PowerShell workflow-body fixture using the independently installed portable runtime: **11 cases pass**.
- Scoped `git diff --check`: pass.

No additional product edits, commits, pushes, workflow dispatches or resource mutations were performed. Repository-wide lint/test and native/container acceptance are parent-owned gates; the focused checks above are not a substitute.
