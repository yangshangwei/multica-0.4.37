Raw output retained at /Users/artisan/.multica/simple-navigation-20261203/task-raw-logs/final-static.log. Trailing whitespace removed below; values unchanged.

```text
[WARN] The "pnpm" field in package.json is no longer read by pnpm. The following keys were ignored: "pnpm.onlyBuiltDependencies", "pnpm.overrides". See https://pnpm.io/settings for the new home of each setting.
• turbo 2.9.5

   • Packages in scope: @multica/core, @multica/desktop, @multica/views, @multica/web
   • Running lint, typecheck in 4 packages
   • Remote caching disabled

@multica/views:lint: cache miss, executing 5adc773beba54ca0
@multica/views:lint:
@multica/views:lint: > @multica/views@0.0.0 lint /Volumes/artisan/code/2026/multica-0.4.37/packages/views
@multica/views:lint: > eslint .
@multica/views:lint:
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/agents/agents-i18n-parity.test.ts
@multica/views:lint:   150:9  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:   166:9  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/agents/components/tabs/mcp-config-tab.tsx
@multica/views:lint:   112:9  warning  The 'assignedServers' logical expression could make the dependencies of useMemo Hook (at line 115) change on every render. To fix this, wrap the initialization of 'assignedServers' in its own useMemo() Hook  react-hooks/exhaustive-deps
@multica/views:lint:   112:9  warning  The 'assignedServers' logical expression could make the dependencies of useMemo Hook (at line 132) change on every render. To fix this, wrap the initialization of 'assignedServers' in its own useMemo() Hook  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/attachments/use-html-preview-scroll-restore.ts
@multica/views:lint:   211:5  warning  React Hook useCallback has an unnecessary dependency: 'sendRequestSync'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/common/single-row-fit.ts
@multica/views:lint:   64:3  warning  Unused eslint-disable directive (no problems were reported from 'react-hooks/exhaustive-deps')
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/editor/zoom-canvas.tsx
@multica/views:lint:   161:5  warning  React Hook useCallback has a missing dependency: 'canvas'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/execution-log-section.tsx
@multica/views:lint:   250:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/issue-usage-dialog.tsx
@multica/views:lint:    72:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:    85:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:   231:6  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/swimlane-view.tsx
@multica/views:lint:   964:6  warning  React Hook useMemo has a missing dependency: 'categoryOf'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/components/table-view.tsx
@multica/views:lint:   1852:5  warning  React Hook useCallback has a missing dependency: 'resolveStatusLabel'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/issues/surface/use-issue-group-branches.ts
@multica/views:lint:   331:6  warning  React Hook useMemo has a missing dependency: 'secondaryIsCategory'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/onboarding/onboarding-flow.tsx
@multica/views:lint:   243:6  warning  React Hook useCallback has a missing dependency: 't'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/projects/components/project-detail.tsx
@multica/views:lint:   154:6  warning  React Hook useEffect has a missing dependency: 'project'. Either include it or remove the dependency array          react-hooks/exhaustive-deps
@multica/views:lint:   263:5  warning  React Hook useCallback has a missing dependency: 'updateProject'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/runtimes/components/charts/activity-heatmap.tsx
@multica/views:lint:   204:6  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/runtimes/components/usage-section.tsx
@multica/views:lint:   373:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:   383:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:   699:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:   703:5  warning  React Hook useMemo has an unnecessary dependency: 'pricings'. Either exclude it or remove the dependency array  react-hooks/exhaustive-deps
@multica/views:lint:
@multica/views:lint: /Volumes/artisan/code/2026/multica-0.4.37/packages/views/runtimes/utils.test.ts
@multica/views:lint:   1079:5  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:   1089:5  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:   1101:5  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:   1123:5  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:   1133:5  warning  Unused eslint-disable directive (no problems were reported from '@typescript-eslint/no-explicit-any')
@multica/views:lint:
@multica/views:lint: ✖ 27 problems (0 errors, 27 warnings)
@multica/views:lint:   0 errors and 8 warnings potentially fixable with the `--fix` option.
@multica/views:lint:
@multica/web:mdx: cache hit, replaying logs dbcb6d0c7a806e33
@multica/web:mdx:
@multica/web:mdx: > @multica/web@0.4.40 mdx /Volumes/artisan/code/2026/multica-0.4.37/apps/web
@multica/web:mdx: > fumadocs-mdx
@multica/web:mdx:
@multica/web:mdx: [MDX] types generated
@multica/web:lint: cache hit, replaying logs dc6b618b2f7bb6ca
@multica/web:lint:
@multica/web:lint: > @multica/web@0.4.40 lint /Volumes/artisan/code/2026/multica-0.4.37/apps/web
@multica/web:lint: > eslint .
@multica/web:lint:
@multica/desktop:lint: cache hit, replaying logs 4a5feafa68bc89b9
@multica/desktop:lint:
@multica/desktop:lint: > @multica/desktop@0.1.0 lint /Volumes/artisan/code/2026/multica-0.4.37/apps/desktop
@multica/desktop:lint: > eslint .
@multica/desktop:lint:
@multica/desktop:lint:
@multica/desktop:lint: /Volumes/artisan/code/2026/multica-0.4.37/apps/desktop/src/renderer/src/components/tab-content.tsx
@multica/desktop:lint:   54:6  warning  React Hook useEffect has a missing dependency: 'group'. Either include it or remove the dependency array  react-hooks/exhaustive-deps
@multica/desktop:lint:
@multica/desktop:lint: ✖ 1 problem (0 errors, 1 warning)
@multica/desktop:lint:
@multica/core:lint: cache hit, replaying logs 191be934acc23e61
@multica/core:lint:
@multica/core:lint: > @multica/core@0.0.0 lint /Volumes/artisan/code/2026/multica-0.4.37/packages/core
@multica/core:lint: > eslint .
@multica/core:lint:
@multica/plugin-sdk:typecheck: cache hit, replaying logs 18fc695556edb7b3
@multica/plugin-sdk:typecheck:
@multica/plugin-sdk:typecheck: > @multica/plugin-sdk@0.1.0 typecheck /Volumes/artisan/code/2026/multica-0.4.37/packages/plugin-sdk
@multica/plugin-sdk:typecheck: > tsc --noEmit
@multica/plugin-sdk:typecheck:
@multica/ui:typecheck: cache hit, replaying logs 8754bd37f1cf28f2
@multica/ui:typecheck:
@multica/ui:typecheck: > @multica/ui@0.0.0 typecheck /Volumes/artisan/code/2026/multica-0.4.37/packages/ui
@multica/ui:typecheck: > tsc --noEmit
@multica/ui:typecheck:
@multica/core:typecheck: cache hit, replaying logs 90a6afd1e9f87a61
@multica/core:typecheck:
@multica/core:typecheck: > @multica/core@0.0.0 typecheck /Volumes/artisan/code/2026/multica-0.4.37/packages/core
@multica/core:typecheck: > tsc --noEmit
@multica/core:typecheck:
@multica/views:typecheck: cache miss, executing b052ec095113d504
@multica/views:typecheck:
@multica/views:typecheck: > @multica/views@0.0.0 typecheck /Volumes/artisan/code/2026/multica-0.4.37/packages/views
@multica/views:typecheck: > tsc --noEmit
@multica/views:typecheck:
@multica/desktop:typecheck: cache miss, executing 25ce29069d9078d7
@multica/desktop:typecheck:
@multica/desktop:typecheck: > @multica/desktop@0.1.0 typecheck /Volumes/artisan/code/2026/multica-0.4.37/apps/desktop
@multica/desktop:typecheck: > pnpm run typecheck:node && pnpm run typecheck:web
@multica/desktop:typecheck:
@multica/desktop:typecheck:
@multica/desktop:typecheck: > @multica/desktop@0.1.0 typecheck:node /Volumes/artisan/code/2026/multica-0.4.37/apps/desktop
@multica/desktop:typecheck: > tsc --noEmit -p tsconfig.node.json --composite false
@multica/desktop:typecheck:
@multica/desktop:typecheck:
@multica/desktop:typecheck: > @multica/desktop@0.1.0 typecheck:web /Volumes/artisan/code/2026/multica-0.4.37/apps/desktop
@multica/desktop:typecheck: > tsc --noEmit -p tsconfig.web.json --composite false
@multica/desktop:typecheck:
@multica/web:typecheck: cache miss, executing e3150d1bbe179009
@multica/web:typecheck:
@multica/web:typecheck: > @multica/web@0.4.40 typecheck /Volumes/artisan/code/2026/multica-0.4.37/apps/web
@multica/web:typecheck: > tsc --noEmit
@multica/web:typecheck:

 Tasks:    11 successful, 11 total
Cached:    7 cached, 11 total
  Time:    1m51.082s
```
