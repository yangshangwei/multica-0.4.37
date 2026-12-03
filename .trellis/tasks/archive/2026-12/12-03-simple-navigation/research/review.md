# Independent W1–W5 review

Reviewed 2026-12-03. Read the saved native hook context and task artifacts; reviewed current code, not Git HEAD. No production/test files edited by this reviewer, per the main session's exclusive ownership assignments. The main session is still conducting production Web and actual Electron acceptance.

## Findings

1. **P2 — Hybrid coarse pointer target sizing.** `sidebar-navigation-panel.tsx` new rows and the settings Customize trigger initially used `pointer-coarse:min-h-11`. At desktop width on a primary-fine/secondary-coarse device this leaves More rows at 36px, contrary to R12 and existing `(any-pointer: coarse)` conventions. Sent to main. Re-inspection confirms the owner changed both to `[@media(any-pointer:coarse)]:min-h-11`. Actual browser geometry still belongs to W6; class inspection alone is not acceptance.
2. **P2 — English product search keywords on Chinese UI.** `NavigationSurfacesContent` initially supplied `[entry.id, entry.labelKey]` only. For 统计 the values are `usage`, so a Chinese user searching the existing English product label `Analytics` gets no destination; `My Issues` similarly differs from `myIssues` / `my_issues`. Sent to main with recommendation to reuse existing English labels or a small explicit stable alias map, plus Chinese-locale regression. Remains pending owner verification at this review snapshot.

## Verified boundaries

- Stable defaults, required My Issues normalization, ordering, legacy groups/key/version, damaged-record isolation and blocked-storage in-memory operation are implemented in Core.
- Durable owner consists solely of server base URL and viewer ID; empty Web base URL remains valid. Shared hook renders full before effects and checks the current identity again before writes, including stale callbacks.
- Shared navigation mode is independent of sidebar width/open and no mode key enters the business creation component or page tree.
- Real workspace query holders remain under WorkspaceNavigation. Account preview and NavigationSurfaces capability observers are cache-only (`enabled: false`); no API workspace installation was added.
- Chat unread observation survives favorite removal. CollaborationNavigation retains one notification observer and the existing scoped realtime bridge; independent inbox and collaboration values are not summed.
- Native navigation continues through AppLink; current account destination uses parseAccountPath including query/hash, and notifications/administration are excluded from the collaboration favorite activity.
- Group disclosure owners remain mounted while their nonselected presentation returns null; entity pins retain a stable key. Existing pins APIs and gesture implementation are untouched.
- More and editor use real existing primitives and external hosts. FinalFocus resolves a visible surviving opener/fallback, and collaboration handoff suppresses the closing popup's competing finalFocus.

## Coverage notes

- New simple AppSidebar assertions cover workspace mode change, retained business creation input, unchanged navigation and chat unread on More. Existing account preview/zero-workspace cases remain full mode. A focused simple-preview More/editor regression should assert `enabled: false` and unchanged scope, rather than relying solely on the broad mock's query names.
- Core/Hook tests cover other accounts/servers and relogin identity selection; the new two browser journeys do not actually log out/in or switch servers. Do not describe that as browser/native acceptance.
- W6 must establish real painted focus after compact handoff, short native geometry, and production/native behavior. This review does not turn preview screenshots, mocks or skipped tests into acceptance.
- The global navigation spec still needs the planned W7 update: owner map, simple/full vs size, compact labels following selected content mode, More/editor/focus contract.

## Executed verification

- `pnpm --filter @multica/views exec vitest run layout/sidebar-navigation-model.test.ts layout/use-sidebar-navigation-preferences.test.tsx layout/sidebar-display-mode.test.tsx layout/sidebar-navigation-panel.test.tsx layout/sidebar-navigation-editor.test.tsx layout/sidebar-navigation-group.test.tsx`: **6 files, 20 tests passed**, exit 0. `research/review-tests.log`.
- Targeted ESLint on model, hook, panel, editor, mode control, AppSidebar and PreferencesTab: **passed**, exit 0. `research/review-lint.log`.
- `pnpm --filter @multica/views typecheck`: **passed**, exit 0. `research/review-typecheck.log`.
- Full `make check` is owned by the main session, not duplicated here. Its static stage showed 15 successful tasks when inspected; later stages and eventual result are not claimed by this reviewer.
