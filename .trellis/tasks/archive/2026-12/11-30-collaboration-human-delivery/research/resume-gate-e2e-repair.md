# Final-gate E2E contract repairs

Date: 2026-12-01. Scope: four pre-existing browser test contract mismatches found by `make-check-03`. These are not new product regressions introduced by collaboration retirement. No product files, fixture permissions, retry budgets or timeouts changed.

## Evidence and changes

| File | Retained failure | Current source contract | Repair and retained assertions |
| --- | --- | --- | --- |
| `e2e/core-business-agent-loops.spec.ts` | G6 waits for a button whose accessible name ends in `Agent` (`make-check-03.log:11467`) | `packages/views/editor/extensions/categorized-mention-list.tsx` renders each candidate as `role="option"`; the seeded agent has no description, so its name is exact | Select the exact named option. Keep editor focus, persisted `mention://agent/<id>`, exact queued target/task/comment and `/note` no-dispatch assertions. |
| `e2e/localized-template-defaults.spec.ts` | Diagnostician expects template version 1 but receives 2 (`make-check-03.log:11533`) | `server/internal/service/builtin_agent_templates_roster.go` explicitly defines version 2; the current Go template tests require 2 | Require version 2, keeping skill-copy preservation, edited agent instructions, autonomy, concurrency and second-copy UI assertions. |
| `e2e/settings.spec.ts` | Workspace rename assertion searches for the workspace name as a button name (`make-check-03.log:12106`) | `AppSidebar` uses a fixed `Switch workspace` accessible name; visible content and `aria-description` contain the selected workspace name | Locate that button and require visibility, new visible text and exact accessible description before reload; require restoration of all three after cleanup. Keep PATCH response and persisted textbox assertions. |
| `e2e/upstream-selected-fixes.spec.ts` | Inbox compact navigation expects dialog name `Sidebar` (`make-check-03.log:12165`) | `Sidebar` still uses the compact Sheet below 1024px; English `ui.sidebar_title` is now `Application navigation` | Use the exact current dialog name for open/close checks. Keep both 851px and 390px viewports, unique toggle, list/detail/back navigation and screenshots. |

The four files were clean relative to HEAD before this repair; their outdated assertions predated this task's current worktree changes. Existing failed logs remain unchanged.

## Verification

- `pnpm exec playwright test e2e/core-business-agent-loops.spec.ts e2e/localized-template-defaults.spec.ts e2e/settings.spec.ts e2e/upstream-selected-fixes.spec.ts --list` — exit 0, 16 cases in 4 files collected. Log: `.context/collaboration-human-delivery/resume-gate-e2e-collection.log`.
- `git diff --check -- <the four files>` — exit 0.
- Browser execution is coordinated by the root session against its allocated production environment. Collection is not a business pass; this report does not claim the four journeys passed.

## Follow-up: global navigation browser contract

`make-check-04` subsequently reached both `global-scope-navigation.spec.ts` journeys, which had previously stopped during password fixture creation. Both failed after approximately seven seconds. The fixture's `finally` cleanup left only a cleared page in the saved Web snapshot; no trace was available for these cases. Root owns the terminal failure-log confirmation and actual replay.

Current `AppSidebar` source and `.trellis/spec/core/frontend/global-scope-navigation.md` establish these concrete mismatches:

| Old test assumption | Current contract and repair |
| --- | --- |
| Collaboration heading must occupy its parent's full width | The row has a separate creation plus. The replacement geometry assertion requires positive heading/plus widths, exact row-edge coverage and the actual CSS gap with no overlap. It preserves a usable complete row while keeping the two independent controls. |
| AI Chat belongs to the `Start work` group | That group contains Search and New Issue; AI Chat begins the scrolling navigation directory. Locate Chat within the same named navigation landmark and retain uniqueness, workspace destination, description, focus and route assertions. |
| Start collaboration is above New Issue | The creation plus now belongs beside the Collaboration heading later in the directory. Require its position below Chat while retaining New Issue-before-Chat ordering, row alignment/width and coarse-target geometry. |
| All four compact action rows are children of `Start work` | Resolve the exact New Issue button and AI Chat/Inbox/My Issues links across the named navigation landmark. Run the unchanged painted-target, viewport containment, full visible text, ancestor clipping and coarse-target checks on all four named controls in English and Chinese. |

Only `e2e/global-scope-navigation.spec.ts` changed in this follow-up. Human collaboration list selection, filters, exact saved list/detail offsets, Back/Forward, account/workspace identity, reload/modal-once, original recovery requests, late replacement reads, explicit deep links and two-language compact navigation assertions remain intact. No product code, timeout, retry, skip or force-click changes were made. No test or database command ran in this child; `git diff --check` is the only local follow-up check. Root will execute the full browser phase.

### Browser-gate-01 Desktop diagnosis checkpoint

The full browser replay passed the Web journey in 13.5 seconds and failed the Desktop journey in 11.6 seconds. Read-only inspection found Desktop screenshots through `desktop-scope-resumed.png` (captured 2026-12-01 06:26:56 local file time), including notifications, workspace, both themes, ordinary creation and chat. This proves those preceding assertions and the initial exact filter/list/detail scroll restoration reached their completion point. No compact screenshot was produced.

The remaining interval contains injected read-error recovery, replacement requests, explicit deep-link focus and later scroll restoration. The test had no trace enabled, no Desktop error-context was saved, and its `finally` closes the native window. While the full replay remains running, its reporter has not printed the failure stack. The elapsed time and absent screenshots do not establish which assertion failed or a product root cause. Source bytes remain frozen and no further code change was made. Root was asked to obtain the terminal failure stack or authorize one Desktop-only replay with retained trace in a distinct output directory on the existing owned environment; no test/database/service action was performed by this child.

## Follow-up: previously opt-in PAY creation and native drawer

The skip audit identified explicit-password acceptance cases needing their first current-task execution. Source inspection found a removed `AI participation` selector and an old new-request `ai_policy: "manual"` expectation in `e2e/fixtures/collaboration-pay-creation.ts`.

The current server deliberately returns `ai_policy: "manual"` as an inert old-client compatibility projection (`handler/collaboration.go`); the stored policy and `legacy_knowledge_excluded` are independent. A fresh creation without old manual intent must have `human_delivery_version: 1`, `legacy_knowledge_excluded: false`, and SQL `issue_collaboration.ai_policy IS NULL`. The Core schema deliberately parses obsolete execution projections to `null`.

Changes remain limited to the two authorized test files:

- PAY creation asserts the AI mode control is absent, requires v1 in the actual creation-options response, asserts the actual POST contains no `ai_policy`, verifies SQL null policy and the detail DTO's false legacy exclusion, and requires parsed execution to be null. Existing exact SQL zero commands/runs/dispatches assertions continue to prove no execution. The retired execution member accesses were replaced because they accessed fields on a Core value whose contract is now null. Original creation key/body, GET receipt, same-body replay, unchanged SQL rows, three independent human sessions, fields, history and actor assertions remain unchanged.
- Native drawer now seeds a fresh human v1 task without an old manual request field, checks the creation-options marker before POST, and retains the inert manual response assertion alongside false historical knowledge exclusion. This makes its fixture represent current creation semantics; it does not change its native purpose. Real pointer hit testing, no-drag titlebar, all four dismissal paths, retained DOM/editor/draft identities, zero memory writes and zero daemon starts remain unchanged. Legacy manual request compatibility continues to belong to its existing boundary tests.

No product file, database command or E2E run was changed/executed by this child. Root owns the new isolated password environment and actual replay.

### Exact Desktop clipping failure and diagnostic-only follow-up

The completed `browser-gate-01` reports 372 PASS / 1 FAIL / 117 SKIP. Its only failure is the Desktop global-navigation journey at the first compact geometry check: `My Issues must remain readable inside its clipping ancestors`, with `labelClipped=true`. This occurs after error recovery and explicit deep-link restoration have already succeeded, at a native content size of 900×1000 and zoom 2 (CSS viewport 450×500). The earlier stage-only localization is superseded by this exact stack.

Source inspection confirms compact `AppSidebar` places the header and directory together inside the `overflow-auto` SidebarContent, while the footer remains outside its scrollport. This makes ordinary scrollport clipping a plausible explanation, but the prior Boolean result cannot distinguish it from actual text truncation or an unsettled transition. No claim of root cause or fix is made yet.

With root approval, only failure diagnostics were added to `expectCompactStartWorkBounds`: the failed assertion now prints the complete control/label/viewport geometry and font state, plus each clipping ancestor's tag, slot, class, overflow modes, bounds, scroll offsets, client/scroll dimensions and animation states. The clipping predicate, thresholds and assertion are unchanged. No scrolling, timeout, retry or product change was added. Root's next isolated-password run will provide the evidence needed to choose a correction.

### Password-supplement-01 findings and bounded correction

Root's complete supplement returned 7 PASS / 3 FAIL / 0 SKIP. The native drawer, ordinary UI pair (six subcases), subscriptions pair, selection boundary and global-navigation Web journey passed. Both PAY journeys reached `Traffic.settle()` but exposed only the observer's uninformative `errors: ["Error"]`; no root cause can be assigned to that result yet.

The added Desktop geometry identifies the exact failed clip: My Issues label Y336.25–355.5 crosses `sidebar-content` bottom342; its overflow is auto, scrollTop0, clientHeight242 and scrollHeight876. Fonts were loaded and there were no animations. This is a valid scrollable navigation region at the 450×500 CSS viewport, rather than evidence that the label itself truncates. Root authorized each requested control to be brought into view sequentially using normal Playwright `scrollIntoViewIfNeeded()` before measurement. All existing painted target, full-label, ancestor-clipping, viewport and 44px assertions remain unchanged; simultaneous scrolling is not used. Route and preceding keyboard/focus checks remain in place.

PAY observer diagnostics now retain path, observation stage, error name/message, response completion failure and request failure without adding response bodies or credential headers. URLs are reduced to paths and credential-like message fields are redacted. Every observer failure still enters `errors` and fails `settle()`; cancellation has not been silently accepted. Root will run only PAY Web/Desktop and global-navigation Web/Desktop on its next fresh password allocation, preserving the six already verified supplement scenarios.

### Password-focused-02: confirmed catalog cancellation

Root's focused run returned 3 PASS / 1 FAIL: PAY Desktop and both global-navigation journeys passed. PAY Web identified a creation-options GET response-body observation failure: Chromium `Network.getResponseBody` reported `No data found for resource with given identifier`, and that exact request reported `net::ERR_ABORTED`. The diagnostic `await response.finished()` itself waited until the 360-second test deadline and returned `Test ended`; that unbounded diagnostic wait was a test-observer defect and has been removed.

`packages/core/collaboration/creation.ts:18` keys catalog queries by source/project and passes the TanStack Query AbortSignal through `getCollaborationCreationOptions`; `packages/core/api/client.ts:1070` forwards it to the actual fetch. Changing the selected catalog therefore legitimately cancels superseded reads. The final successful catalog must still match the selected source/project before creation.

The observer now classifies a cancellation only when all facts hold: exact `/api/collaboration/creation-options` path, GET method, `response_body` stage and actual request failure `net::ERR_ABORTED`. If the failed-body callback precedes the corresponding failure event, it waits at most one second for `requestfailed` on that exact Request object. An unconfirmed event, timeout, different error, detail response or schema parse error remains in `errors` and still fails `settle()`. Confirmed cancellations are retained separately as `cancelled_reads` in the existing traffic evidence; they are neither counted as successfully parsed catalogs nor discarded. No diagnostic awaits response completion.

The source/project catalog, human v1, exact original payload/key, API replay, SQL row preservation and human-session assertions are unchanged. Only the PAY fixture and this report changed. Root will rerun the PAY pair because both consume this observer; already passing global-navigation and other supplement journeys need no repeat for this change.
