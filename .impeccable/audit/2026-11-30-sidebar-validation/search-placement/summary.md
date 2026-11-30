# Search placement verification

Date: 2026-11-30. User approved moving search below the workspace picker and
above creation, retaining an icon-rail entry and compact search focus. No new
Trellis task or dependency was created.

## Result

- Desktop operation area: workspace picker → Search → New issue, outside the
  navigation scrollport. Chat, Inbox, My Issues and groups remain in the directory.
- Collapsed rail: named magnifier, localized tooltip with the configured shortcut,
  no invisible label/keycaps consuming button width.
- Compact: existing single header/directory scroller retained, 44px search target;
  tapping search closes the actual Sheet and focuses the existing SearchCommand
  input after normal exit animation. Reopening works twice in sequence.
- Account previews still omit workspace search and do not install workspace
  identity or extra workspace resource queries. Existing unread summary and
  creation intent behavior are preserved.

Product changes: `packages/views/layout/app-sidebar.tsx` and
`packages/views/search/search-trigger.tsx`. Tests extend the existing AppSidebar
and SearchCommand suites; no shared primitive or search backend changes were needed.

## Evidence

- Implementer verification: 8 focused Vitest suites / 165 tests passed; the four
  changed TSX files pass ESLint and Views TypeScript.
- Parent verification: Web and Desktop renderer TypeScript pass; `git diff --check`
  passes. Independent read-only review found no blocking or newly introduced defect.
- [Compiled Chromium results](results.json): eight captures covering desktop
  1440px, 200px sidebar, collapsed Chinese/dark, Chinese390px and English320px
  compact layouts, focused search dialogs and 1100×500 coarse input.
- No horizontal viewport overflow, page errors or console errors. The short
  desktop directory retains 122px scroll height; compact320×480 retains270px.
- [Visual verdict](visual-verdict.json): pass95, aligned to the existing sidebar
  tokens and the approved hierarchy. [Cleanup](cleanup.json): owned server stopped
  and fixture cache removed.

This fixture renders real components/CSS with synthetic in-memory API and a
shallow navigation adapter. Touch is Chromium synthesis, not a physical device.
Safari, OS screen readers, packaged Electron Main and backend E2E were not tested.
