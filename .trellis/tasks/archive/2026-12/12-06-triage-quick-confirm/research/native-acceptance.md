# Isolated native Desktop acceptance — 2026-12-06

## Result

**3/3 tests passed in 24.8 seconds, zero skips and zero retries.** The exact isolated feature worktree used for production Web was built with `pnpm --filter @multica/desktop build` (exit 0), and the native test child was explicitly bound to that worktree's renderer and preload. This replaces the earlier mixed-workspace native pass as the final feature-snapshot binding.

## Executed command

`pnpm exec playwright test e2e/triage-desktop.spec.ts e2e/triage-quick-confirm-desktop.spec.ts --workers=1 --retries=0`

Executed through the task environment wrapper, with `MULTICA_E2E_DESKTOP_OUTPUT_DIR` and `CHANGELOG_ELECTRON_PRELOAD` pointing to the isolated worktree's `apps/desktop/out`.

## Verified behavior

- Existing native triage navigation, rejection and 680px review history use the real backend; rejection creates no execution.
- English and Chinese quick confirmation preserve visible project-default suggestion, human-to-AI reassignment, keyboard/search/select/Escape/trigger-focus behavior and fixed footer reachability at 680px.
- Offline manual assignment plus future planned dates is accepted without an execution. The real action is `accept`/`not_requested`, the selected identity and fields persist, and queue count remains zero.
- An offline project default does not silently choose the second squad. Explicit selection of the alternate squad submits one command, one queue row for the squad leader, and original-action retry returns the same task ID.
- Pending cross/repeated submit attempts remain locked. Test fixture asserts zero daemon starts; no installed agent CLI or model is launched.
- Fixture temporary profiles and per-test workspaces are cleaned by the test teardown. No normal Desktop service was started by this acceptance lane.

## Evidence

- `isolated-desktop-build.json` / `.log`: build start/end and exit 0.
- `isolated-native-e2e.json` / `.log`: command, exit 0 and all three named passing results.
- `native-acceptance-source.json`: isolated worktree HEAD and renderer/preload/fixture source hashes.
- `playwright-native-isolated/`: native English/Chinese default/offline screenshots, prior review/history screenshots and durable receipt attachments.

## Limits

The test launches actual Electron with the built shared renderer and real preload/router, but uses a guarded fixture Main that refuses daemon operations. It is not certification of a packaged installer, updater, production Main lifecycle or model execution. Backend first-start-failure recovery is independently verified by the Go regression.

No product or test code was changed in this final acceptance lane.
