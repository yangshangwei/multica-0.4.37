# W6 authored browser coverage

`e2e/sidebar-display-mode.spec.ts` defines two shared journeys: production Web and actual Electron (built renderer/preload via the existing native harness). API setup uses synthetic TestApiClient accounts/workspaces and cleanup. Required environment is gated explicitly; a skipped case is not acceptance.

The authored journey covers:
- Legacy groups-only storage defaults to Full; groups survive Simple/Full.
- A real Tiptap comment node stays connected, keeps unsent content, and does not change URL when toggling modes.
- Required My Issues, add/remove favorites, unpin current MCP without navigation, selected More, search/empty state, native link discovery, editor/reset behavior and focus return.
- Owner key, refresh persistence, workspace-independent preferences, rail mode controls and stored width.
- Compact editor/More single-dialog handoff and visible focus, 44px painted/clickable geometry, actual Electron 200% zoom at 450×500 CSS pixels.
- Source-bound collaboration creation, unsent draft retained across compact/expanded resize, dismissal focus.
- English/light and Chinese/dark captures, English module keyword search with Chinese labels.

Executed: `pnpm exec playwright test e2e/sidebar-display-mode.spec.ts --list`: 2 tests discovered. This is syntax/discovery only; no browser acceptance has been executed by this agent. Main owns production build/environment and actual execution.

Existing suites remain the canonical browser checks for entity pins, detailed notification counts, full-mode rail and scope restoration. Auth/server isolation matrices are in W1 Core/hook tests; this journey does not simulate multi-window sync, an installer, physical touch or full production Main lifecycle. Concurrent mode mutation while a modal blocks the sidebar belongs to component integration tests; the browser uses legitimate visible controls and checks actual comment/draft retention.
