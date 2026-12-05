# P6 knowledge acceptance repair

## Scope and pre-edit findings

The original browser run skipped two P6 cases because `P6_RUN_DIRECTORY` was absent. The tests protect human acceptance → automatic project knowledge → actual ordinary daemon input, including reopen/reacceptance invalidating old proof and excluded/manual/no-project negatives. These are still current product risks.

The fixture's creation helper supplies `ai_policy: assisted` and asserts the response remains assisted. Current `CreateInTx` accepts historical assisted input but does not store that execution policy; `collaboration.go` DTO projects inert `ai_policy: manual` for old clients and reports actual exclusion in `legacy_knowledge_excluded`. Therefore the assisted assertion is obsolete. New positive creation should omit AI policy and assert human v1 plus exclusion false; the historical manual negative should preserve its explicit input and assert exclusion true.

Expected source change: `e2e/fixtures/project-knowledge-automation.ts` creation input/contract assertion only, retaining all downstream extraction, source provenance, real managed daemon and denial assertions. No product behavior changes or mocked business responses are intended. Private environment runner is `/Users/artisan/.multica/personal-work-20261202/repair/knowledge/runtime.py`, with a new isolated `mca_knowledge_browser_*` database and dedicated API/Web/renderer/model ports. It uses the existing verified production build read-only and never launches installed provider accounts.

## Run evidence

- `web-contract-red-r2`: original assertion reproduced against owned migrated database in 499 ms: expected `assisted`, received inert compatibility `manual`. Original failed report retained.
- `web-current-contract`: human-contract fix reached actual managed daemon consumption and reopen denial, then exposed another stale fixture: self-completion sought `Result`/`Basis` but current form has `Completion note`. Failure and DOM screenshot retained. The spec now uses the current note and additionally asserts persisted result plus accepted decision; restoration and exact proof assertions remain unchanged.
- `web-self-completion`: 1 passed / 0 failed / 0 skipped (18.9 s overall, 16.6 s test).
- `desktop-current-contract`: actual Electron, 1 passed / 0 failed / 0 skipped (25.1 s overall, 23.0 s test).
- `full-current-contract`: complete original two-case file, **2 passed / 0 failed / 0 skipped / 0 not-run**, workers=1/retries=0, 40.3 s overall (Web 16.9 s, Electron 21.4 s). Evidence files include each journey's automatic-job counts/model calls, candidate content and version, actual daemon/managed identity, captured provider stdin, stale continuation denials, renewed proof and zero negative-case side effects.

Evidence directory: `/Users/artisan/.multica/personal-work-20261202/repair/knowledge/`; report and JSON names above, with per-case artifacts in matching subdirectories. Database `mca_knowledge_browser_personal_20261202235454`; exact origins, listener PIDs, launch commands, commit, Web BUILD_ID and source/artifact digests are in `allocation.json`, `processes.json`, `provenance.json`. All API/Web/renderer/model process groups started by this lane were stopped after the successful full run. Database and original failed evidence retained. Only the owned deterministic provider was executable; no real provider account was accessed.

Source changes: `e2e/fixtures/project-knowledge-automation.ts` and `e2e/project-knowledge-automation.spec.ts`. `git diff --check` passed. Root E2E has no dedicated ESLint config: bare ESLint refused the missing config; applying Core config to E2E reported its pre-existing devDependency/import declarations, so neither attempt is reported as a passing repository lint. Parent final repository lint/typecheck remains required.

Preparation defects were environmental, before business execution: initial migration invocation omitted `up`; first managed API startup rejected a non-UUID deployment ID; first test selection anchored `^web` against Playwright's full title and collected zero tests. Their logs are retained, corrected invocations use the same explicitly owned allocation, and all business results above exclude those attempts.
