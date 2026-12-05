# Workflow regression repair

## Boundary

Only `e2e/core-business-workflow.spec.ts` and `e2e/settings-preferences.spec.ts` need updates. Historical evidence and current product code agree that these fixtures target obsolete UI/receipt contracts. Preserve live notification, exact count, badge, durable read/archive, reassignment, preferences persistence, and sole chat surface assertions. No product behavior, timeout, retry or skip changes.

## Original evidence and cause

- `G-E1 assigning a teammate notifies them live; inbox bulk read/archive clear the badge until they are reassigned away` (`e2e/core-business-workflow.spec.ts:159`): original trace pauses at the exact menu locator `Mark all as read`; screenshot `full-e2e-original/core-business-workflow-G-E-aa272-il-they-are-reassigned-away-chromium/test-failed-2.png` visibly has `Mark as read (2)` and `Archive all (2)`. No inbox write occurs. The response waiter is the timeout symptom, not a slow response. Current locale and `inbox-page.tsx` supply the exact counted labels. The archive endpoint also now returns `{ count, undo_token }`; retain exact response-shape validation including the token.
- `grouped settings remain reachable from the sidebar and floating chat survives navigation and reload` (`e2e/settings-preferences.spec.ts:59`): the dedicated Chat route deliberately renders `ChatWelcome` for successfully loaded empty history (`chat-page.tsx`); `select_prompt` only applies when history exists and no thread is selected. This fixture has a newly created workspace with no history. Assert the current labelled welcome region and its start action while retaining the absence of the floating chat surface.

Original evidence root: `/Users/artisan/.multica/personal-work-20261202/full-e2e-original/`. Its files remain unchanged. The `error-context.md` files show onboarding after fixture teardown; the retained trace and pre-teardown screenshots are the relevant evidence.

## Verification

Both originally failing tests passed after fixture repair, then the complete two-file suite passed.

| Run | Passed | Failed | Skipped | Not run within selection | Duration | Evidence |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Targeted original failures (`--grep 'G-E1\|grouped settings remain'`) | 2 | 0 | 0 | 0 | 29.1 s | `repair/workflows-targeted.log`, `repair/workflows-targeted.json` |
| Complete `core-business-workflow.spec.ts` and `settings-preferences.spec.ts` | 6 | 0 | 0 | 0 | 46.9 s | `repair/workflows-complete.log`, `repair/workflows-complete.json` |

Both invocations used `--workers=1 --retries=0 --reporter=list,json`; unique output directories `repair/workflows-targeted/` and `repair/workflows-complete/` preserve any artifacts without overwriting historical evidence. The directed run is a subset of the six complete-suite tests, not eight unique tests. Test discovery listed all six; scoped `git diff --check` passed.

All paths above are relative to `/Users/artisan/.multica/personal-work-20261202/`. The parent verified task-owned configuration `repair/legacy.json`: database `multica_check_20261202131940_42227_api`, API port 18574, production Web port 13494, renderer port 5668, API health PID 56598 / commit `2665904ba`. Execution used `python3 /Users/artisan/.multica/personal-work-20261202/run-json.py <repair/legacy.json> env PLAYWRIGHT_JSON_OUTPUT_NAME=<unique-json-path> pnpm exec playwright test ...`.

No product files changed, no assertions removed, no timeouts/retries/skips added, no services stopped. Main-session full repository lint/typecheck/Go/browser verification remains separate from this lane.
