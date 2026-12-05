# Implementation progress

## W1 — baseline and regression specification

- Worktree: `/Users/artisan/.codex/worktrees/collaboration-result-first/multica-0.4.37`; branch `codex/collaboration-detail-result-first`; baseline `b7acfb6608c4ff25a024fc20693f1ac3f2295f02`. Original checkout archive deletions are untouched.
- Change boundary: existing Workflow owns controls, drafts and dialogs; existing DeliveryPanel owns lazy history and submission navigation; Detail composes their rendered slots. Production changes remain in Views and its two locale files. No Core permission logic, Server, dependency, route or mobile changes.
- Baseline command: `pnpm --filter @multica/views exec vitest run collaboration/collaboration-detail.test.tsx collaboration/delivery-panel.test.tsx collaboration/workflow.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts`: **5 files, 153 tests passed**, log `w1-baseline.log`.
- Added initial pending reading order and same-visit frozen-order/draft-identity regressions in existing Detail suite. Red run: **3 failed, 26 passed**, on the intended pending-first expectations (`w1-reading-order-red.log`).
- Small composition refactors are protected by the existing baseline plus named placement/recovery/history tests; no new controller abstraction is needed.
- W1 regression implementation remains connected to W2/W3; no product or browser acceptance is claimed.

## W2 — Workflow layout composition

- Added rendered workflow/deliveryActions slots, with one existing mutation/form/dialog owner. Actual authorized review controls move to the delivery slot; default and embedded layouts retain their behavior.
- One active feedback instance, explicit recovery ref and neutral owner focus fallback. Header and external comment preparation openers retain their original focus semantics.
- Updated exact acceptance and unknown-original-result regression to exercise the exterior slot. Workflow + SourceBridge: **54/54 passed** (`w2-workflow-green.log`), after intended layout red evidence and focus correction.

## W3 — current delivery and detail assembly

- Detail always supplies one composition tree. Initial valid stage selects visit-local order; refreshed state updates labels and actions without moving requirements/current nodes or replacing the composer. Full identity includes Server, viewer, API scope and issue.
- Panel has one neutral navigation root with distinct current/history regions; primary record metadata and review basis use scoped presentation. Current and latest delivery titles are translated in both locales.
- Detail suite: **29/29 passed**, including the three W1 regressions (`w3-detail-green.log`). Panel history tests are being updated with W4 to scope history outside the current region.

## W4 — history truth, disclosure and focus

- Retained one protected infinite Query and one exact-target consumer. Query-cache fetch/success observations bind confirmed emptiness to full scope, issue, lifecycle, revision, primary ID, data timestamp and update count. Manual cache writes and new observers cannot certify absence; explicit invalidation or revision changes return to unknown while closed reads stay disabled.
- A stable named, focusable `#delivery-history` region receives `preventScroll` focus only when the removed disclosure still owned focus. Already-moved focus is untouched. Using the region as the stable target avoids revealing an otherwise hidden heading and changing layout.
- Earlier submissions have true submitter/time/decision summaries with independently collapsed immutable records. Exact historical links expand the parent and specific row before the existing local-root callback. Errors halt automatic pagination; the original ten-page limit and manual continuation remain.
- Regression coverage includes current-only partial pages, failure/retry, focused and unfocused empty transitions, changed revision during a read, cached remount, invalidation/manual writes, current-target zero history reads, absent-target exhausted emptiness, failed automatic page, and ten-page cap with explicit page eleven.
- A new footer-loss regression confirms a dialog closed by refreshed current/authority facts focuses the one surviving original-request recovery control in Workflow.

## Final W1–W4 evidence

- `pnpm --filter @multica/views exec vitest run collaboration/collaboration-detail.test.tsx collaboration/delivery-panel.test.tsx collaboration/workflow.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts`: **5 files, 172 tests passed**, zero skipped (`w1-w4-focused-green.log`).
- `pnpm --filter @multica/core exec vitest run collaboration/presentation.test.ts collaboration/delivery-history.test.ts`: **2 files, 25 tests passed**, zero skipped (`w1-w4-core-green.log`). Core production code unchanged.
- `pnpm --filter @multica/views lint`: **0 errors, 28 existing warnings**, none in the changed files (`w1-w4-views-lint.log`).
- `git diff --check`: passed for the current worktree changes.
- Shared production/test ownership handed to main for independent check and W5. W1–W4 do not establish production browser, Electron, visual or native pointer acceptance. W5/W6 remain unchecked.
- Final `pnpm --filter @multica/views typecheck`: **passed, exit 0** (`w1-w4-views-typecheck.log`).
