# Independent prebuild code check

Date: 2026-12-06 (Asia/Shanghai). Reviewer: `/root/independent_check`, separate from the implementation owner. Candidate: `codex/collaboration-detail-result-first`, baseline `b7acfb6608c4ff25a024fc20693f1ac3f2295f02` in the isolated worktree.

## Scope and method

Reviewed the actual W1–W4 production/test/locale diff against the approved PRD, design, execution plan, curated check context, current CLAUDE.md and Views spec/quality index. The saved native context payload was read and the actual current worktree files supersede its older injected spec text. Also inspected the W5 two-file E2E diff for harness ownership, updated selectors and real zoom semantics; runtime acceptance is separate.

The review traced:

- The single Workflow mutation/form/draft/dialog owner and rendered-node composition; Detail and Panel stay beneath stable identities and semantic sibling keys. Reading order is selected only from valid readable data, scoped to Server/viewer/API scope/issue, while actions use current Core authority.
- Pending-result action placement, self/information/legacy path preservation, one active feedback copy, explicit recovery fallback outside the old section, intentional discussion focus and current-result removal.
- Panel's single protected Query and root-local exact submission lookup; individually expanded prior records, primary exclusion, consumption guard, stop-on-error pagination and ten-page/manual boundary.
- Empty-history certification from actual fetch start/end observation plus data timestamp/update count; cache-only/manual writes, invalidation, changed revision and closed observers. Focus moves only when removal detached the active disclosure.
- Original restricted rich content, exact evidence-file identities, current/latest/decision truth, complete bilingual labels and shared SubmissionRecord sizing.
- Updated `.trellis/spec/views/frontend/collaboration-detail.md` against the code. No correction requested.

## Findings fixed

- `packages/views/collaboration/run-navigation.test.tsx`: the existing Workflow mock ignored the newly used rendered-layout callback, omitting the actual detail subtree and making both historical-notification regressions fail. Updated only that mock to render its existing header and `renderLayout({workflow: informationNode, deliveryActions: null})`. All navigation offsets, draft identity and focus assertions remain intact. The main broad gate exposed this missing test touch point; this reviewer confirmed and fixed it. No production, locale or specification code was changed.

## Findings not fixed

No confirmed in-scope source defect. W5 runtime/visual acceptance remains unexecuted at this review point. The narrow screenshot helper requires every requested anchor to fit its viewport; a whole long basis may need first/last paragraph captures if it exceeds that viewport. Preserve the content and containment checks rather than weakening product assertions. This is a harness feasibility note, not an observed product defect.

## Verification

- `git diff --check`: passed.
- Independent focused Views command: `pnpm --filter @multica/views exec vitest run collaboration/collaboration-detail.test.tsx collaboration/delivery-panel.test.tsx collaboration/workflow.test.tsx collaboration/source-bridge.test.tsx locales/parity.test.ts` ran while the main broad static/test gates were concurrent. **169 passed, 3 failed**, all existing Workflow tests at their unchanged 5000ms timeout: both localized status-choice tests and the text-only result/basis input/dismissal test. No assertion mismatch. Duration 97.02s; transform 36.62s, import 71.49s. Log: `independent-focused-tests.log`. This run is retained as failed, not relabeled passed. The implementation owner's earlier focused run recorded 172/172. After the broad gate stopped, the unchanged three timed-out cases passed in the targeted single-worker rerun below; concurrency was the differentiator.
- Views typecheck **passed** and Views lint **passed with 0 errors / 28 pre-existing warnings**. Logs: `independent-typecheck.log`, `independent-lint.log`. The subsequently modified notification mock also passed file-scoped ESLint (`independent-navigation-lint.log`).
- Main's `quality-knip.log` was inspected for every task-touched source/test/helper name: **zero matching findings**. Reported archive snapshots and unrelated zod/yaml imports do not establish a task regression; no unrelated cleanup was attempted.
- Targeted single-worker rerun after the main broad gate finished: `pnpm --filter @multica/views exec vitest run collaboration/run-navigation.test.tsx collaboration/workflow.test.tsx --maxWorkers=1 -t 'opens historical run notifications|restores distinct same-issue notification|localizes workflow status choices|requires a result and basis for text-only'`: **5 passed, 39 not selected**, 2 files passed, 6.39s. This includes both corrected notification tests and all three unchanged timed-out Workflow cases. Log: `independent-targeted-rerun.log`. The 39 filtered cases are not counted as newly passed.
- Native/browser geometry, keyboard behavior, full handoffs, true200% zoom and screenshots remain W5 evidence, not inferred from this review.

Production candidate handed back to main without production changes. The notification test-mock correction is verified and handed back. No unresolved production issue remains from this code review; the main session still owns the complete quality gate and W5/W6 acceptance evidence.
