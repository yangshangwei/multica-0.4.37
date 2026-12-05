# MCP dialog viewport assertion after shared sizing update

## Confirmed cause

The final r3 gate found an outdated class assertion in
`packages/views/settings/components/mcp-tab.test.tsx`. Commit `315ac130d`
(`feat(ui): give long-form task work enough editing space`) intentionally
changed `McpServerDialog` from `max-h-[88vh]` to
`max-h-[calc(100dvh-2rem)]`. That commit also records the shared dynamic-viewport
and 1rem-gutter contract in `.trellis/spec/ui/frontend/component-guidelines.md`.
The rendered dialog has the new cap, a nonshrinking header/footer, and a
separate scrolling form. This is a stale test expectation, not evidence of a
production layout regression.

The repair changes only the exact expected max-height utility. Existing checks
for the flex column, scrollable body, footer outside that body, nonshrinking
bordered footer, submit button's form binding, and close/reopen behavior remain.
No production code, timeout, retry, skip or business assertion changed.

## Fresh verification

Private evidence root:
`/Users/artisan/.multica/personal-work-20261202/repair/`.

| Check | Result | Evidence |
| --- | --- | --- |
| Original layout test, before correction | 1 failed; 60 unselected by title filter | `mcp-dialog-r4-red.log` |
| Complete `mcp-tab.test.tsx` and `mcp-server-dialog.test.tsx` | 80 passed, 0 failed/skipped; 2 files | `mcp-dialog-r4-green.log` |
| ESLint on those two test files | Exit 0 | `mcp-dialog-r4-lint.log` |
| Scoped `git diff --check` | Exit 0 | Command result |

The full files retain create/edit configuration coverage, fixed-footer submit
placement and input/error retention across maximize/restore. These are jsdom
tests: they verify the component contract, not real compiled viewport geometry.
No browser/native runtime or shared build was started in this repair lane.
The parent-owned complete repository gate remains required.
