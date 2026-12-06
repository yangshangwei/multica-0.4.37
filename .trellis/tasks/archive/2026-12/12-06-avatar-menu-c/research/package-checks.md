# Affected package checks

Task: avatar-menu-c. Date: 2026-12-06. Checks run against the current shared working tree; this lane does not modify product source while independent review owns integration files.

Installed tool binaries are used directly with each package as working directory. This avoids an unrelated pnpm executable-version registry verification step. Commands remain equivalent to each package's source-of-truth lint/typecheck scripts.

| Package / check | Command | Exit / result | Evidence |
| --- | --- | --- | --- |
| views lint | `./node_modules/.bin/eslint .` from `packages/views` | 0; 28 warnings, zero errors | `/private/tmp/avatar-package-views-lint.log` |
| Views types | Parent-owned `tsc --noEmit` | Reuse parent report: exit 0 | Parent records |
| UI lint / types | Parent-owned full package checks | Reuse parent evidence: typecheck passed; lint passed with 3 baseline stepper warnings | Parent records |
| Web lint | `../../node_modules/.bin/eslint .` from `apps/web` | 0; no warnings | `/private/tmp/avatar-package-web-lint.log` |
| Desktop lint | `../../node_modules/.bin/eslint .` from `apps/desktop` | 0; one baseline hook-dependency warning | `/private/tmp/avatar-package-desktop-lint.log` |
| Web types | `./node_modules/.bin/tsc --noEmit` from `apps/web` | 0; no diagnostics | `/private/tmp/avatar-package-web-types.log` |
| Desktop node types | `./node_modules/.bin/tsc --noEmit -p tsconfig.node.json --composite false` from `apps/desktop` | 0; no diagnostics | `/private/tmp/avatar-package-desktop-node-types.log` |
| Desktop renderer types | `./node_modules/.bin/tsc --noEmit -p tsconfig.web.json --composite false` from `apps/desktop` | 0; no diagnostics | `/private/tmp/avatar-package-desktop-renderer-types.log` |

## Scope notes

- No skip is counted as a passing check.
- Web's generated Next route types may be stale until its production build; source will not be altered to accommodate obsolete generated files.
- Check statuses and any existing warnings are recorded as commands finish.

## Views lint baseline

28 warnings occur in 16 files outside the task change set (hook dependencies and unused eslint-disable comments). Every warning file was compared with HEAD and is unchanged. No warning belongs to the avatar-menu task.

## Desktop lint baseline

One hook-dependency warning in `apps/desktop/src/renderer/src/components/tab-content.tsx:54` (`group`). The file is unchanged from HEAD.

## Final result

All checks assigned to this lane completed successfully (exit 0): full views/Web/Desktop lint and Web/Desktop node/Desktop renderer typechecks. Lint warnings are limited to the unchanged files documented above. Views and UI full typechecks plus UI full lint reuse parent-owned results as requested. No product source was edited by this verification lane.

## Final task checks

- Independent reviewer reran views typecheck after root Escape and320panel fixes: exit0.
- Final narrow panel10/10 and menu13/13 tests passed, zero skips; touched lint passed.
- Root task-focused seven suites78 tests passed before final targeted regressions; full suite baseline classification in views-suite-baseline.md.
- Production Web and Desktop final builds succeeded; provenance records retained alongside source manifests.
