# Final independent navigation review

Reviewed 2026-12-03 after the target production journeys. Scope: navigation feature files, their tests, updated navigation spec, and recorded acceptance evidence. No production/test files were modified by this reviewer; ownership was restricted to this report. Pre-existing and concurrent unrelated edits remain outside the review and commit scope.

## Verdict

No remaining actionable navigation product defect found in the reviewed code. The two earlier P2 findings are fixed and verified. The targeted product journey log contains eight actual passes and no skips. This is a feature-scoped acceptance result, not a successful repository-wide `make check`.

## Earlier findings verified fixed

- **Hybrid coarse-pointer sizing:** More rows and the Preferences Customize trigger now use `(any-pointer: coarse)` with 44px targets. The new E2E journey enables touch emulation and checks painted geometry/hit-testing; this is browser input emulation, not physical touch-hardware proof.
- **English search in Chinese UI:** the exhaustive catalog now includes stable English product names/aliases, including `analytics`, `my issues`, `automation` and `capability market`. AppSidebar's Chinese real-popup test checks exact hrefs for analytics and My Issues. The new product journey also searches those names in Chinese and passes on both Web and actual Electron.
- **Simple account boundary coverage:** the added table-driven AppSidebar test covers zero workspace and a cached workspace preview. It opens both More and Customize, verifies collaboration remains available, workspace query enablement stays off, route/API workspace mirrors stay null and no navigation occurs while editing.
- The updated global-scope navigation spec records owner-scoped preferences, selected-mode compact behavior, cache-only preview capability observers, notification ownership and focus fallback.

## Code contracts rechecked

- Preference defaults/key/version and existing groups survive; normalization removes unknown/duplicate IDs, keeps required My Issues, and preserves legal minimal menus. Reset changes only the current owner's favorites.
- Server base URL plus authenticated viewer ID owns preferences; workspace/session IDs do not. Initial render uses stable full-mode defaults, hydration is effect-driven, and stale callbacks recheck identity before writing. Corrupt/blocked storage does not prevent in-memory changes.
- Workspace queries and chat unread observation remain inside the real workspace holder. Account preview and surface capability observers use `enabled: false`; they do not install API workspace identity. Collaboration notification observation stays in one existing component, independent of simple/full placement; counts are not combined.
- Mode does not enter content-tree or business creation keys. Complete directory groups keep their hook state while omitted from DOM; entity pins retain their stable key and existing API/gesture implementation.
- More/current matching uses existing account path parsing; notifications and administration do not become collaboration favorites. Destination links remain AppLink, while create/resume remain explicit actions.
- Panels are hosted outside responsive Sidebar; compact handoff closes the sidebar trap. Outgoing panel final focus is suppressed when collaboration creation takes over. Product journeys exercise actual visible focus and draft preservation, rather than class assertions alone.

## Executed independent checks

- `pnpm --filter @multica/views exec vitest run layout/app-sidebar.test.tsx layout/sidebar-navigation-model.test.ts layout/sidebar-display-mode.test.tsx layout/sidebar-navigation-panel.test.tsx layout/sidebar-navigation-editor.test.tsx layout/use-sidebar-navigation-preferences.test.tsx layout/sidebar-navigation-group.test.tsx`: **7 files / 120 tests passed**, zero skips. `/tmp/simple-navigation-final-review-tests.log`.
- `pnpm --filter @multica/views typecheck`: **passed**, exit 0. `/tmp/simple-navigation-final-review-types.log`.
- Scoped ESLint on AppSidebar, model, display-mode test, panel, editor, shared hook, navigation group and PreferencesTab: **passed**, exit 0. `/tmp/simple-navigation-final-review-lint.log`.
- Parent-owned `/Users/artisan/.multica/simple-navigation-20261203/e2e-r3.log`: **8 passed** in 1.7 minutes: 5 production-Web cases and 3 actual-Electron cases across global scope, simple navigation, original icon rail and preferences.
- Parent-owned final focused lint/typecheck: `research/final-static.log` confirms **11/11 tasks passed** after the fixes.
- Parent-owned full `make-check-r1.log`: static 15/15, TypeScript 1,139 files / 14,512 tests and script regressions passed; Go stage failed and later stages of that invocation did not run. Separate focused production runs provide the eight passes above; do not substitute them for a full-check pass.

## Evidence and source-drift notes for final delivery

1. **Resolved by fresh receipt:** `research/acceptance-live-proof.json` was inspected at 17:40 local: API health PID33112/commit315ac130d matches its recorded owner, Web listener74965 runs under launcher74864 and responds HTTP200 with copied build ID8uxwAN4KMckDLSd7I6_g-, and current served/disk renderer hashes match. The original `acceptance-running.json` contains API/desktop mismatch and Web stopped statuses. It was generated during startup and is not a valid final ready-state receipt. The fresh receipt supersedes that startup snapshot for live identity; the original remains historical evidence.
2. `desktop-renderer.running.json` records initial index SHA256 `26ea5c4dfb65c6039abc19396c24dfa7cf31ff8720e60fdeeb40d8bfa1df2550`; final built index hash is `ca410b4f7a7ad841e08894823aac4089b409516ee283a3fcc1d53f02ca2090b6`. The static server continued serving the rebuilt files. The fresh receipt now independently records the final served/disk hash plus preload hash; the old receipt was preserved.
3. Navigation production source `app-sidebar.tsx` timestamp is 15:09:20 local, before Desktop final index 15:10:36 and Web BUILD_ID 15:16:18. The E2E log completed at 15:36:31. Concurrent unrelated `content-editor.tsx` (15:22:20) and `create-issue.tsx` (15:52:25) edits occurred later than those builds and were not in the task-start dirty inventory. Preserve them, exclude them from the navigation commit and qualify that the recorded E2E run certifies its built candidate, not every later concurrent workspace change.

## Remaining limitations, not discovered product defects

- Other-account/server selection, logout/relogin, corruption and blocked storage are exercised by canonical Core/Hook tests. The two original new browser journeys do not physically log out/in or switch servers. Parent has a separate identity journey in progress; its eventual result must be reported separately, not inferred from these eight passes.
- Native evidence is real Electron loading built renderer/preload through the repository harness, including actual 200% zoom at 450×500 CSS pixels. It is not packaged production Main lifecycle, installer/updater or physical touchscreen acceptance.
- Unrelated Go failures must remain separately classified by the parent. Frontend-only scope alone does not prove their original baseline status; do not call them pre-existing without independent failure evidence.
- The current native compact editor screenshot was inspected: header/close and bottom reset remain visible, the item list owns scrolling, and no horizontal clipping is evident. Screenshot inspection supplements the journey assertions; it is not a pixel-identical comparison to a design mock.
