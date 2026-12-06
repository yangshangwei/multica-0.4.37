# Views full-suite classification

The current-source full suite ran 647 files and 8183 tests: 8177 passed and 6 failed. Four failed cases were 5000ms timeouts in unrelated collaboration/triage tests during the production build. Re-running all six affected files serially without that load yielded 141 passed and 2 failed; all four timeouts passed with unchanged tests.

The two remaining failures are existing API-call shape expectations:
- agents/components/agent-category-input.test.tsx expects listAgents({workspace_id, include_archived}) without current second argument {workspaceId, signal}.
- agents/create/template-create-agent-page.test.tsx has the same obsolete expectation.

A separate HEAD-only source tree for views/core/ui/tsconfig/eslint-config reproduced both failures: 26 passed,2 failed. This tree was extracted from d6dd6c33f746cab860ab0e1369ae15645fa3bb02 and contains no avatar-menu changes. Source tests and agent-query files were compared byte-for-byte with git show HEAD. Existing dependencies were reused; workspace package links point to the HEAD-only tree.

These are confirmed baseline failures and were not broadened into this task. Full Views must not be reported as all passing. Current task's focused tests and independent review passed separately. Logs: views-unit-tests-first.log, views-unit-tests-rerun.log, views-head-baseline.log.
