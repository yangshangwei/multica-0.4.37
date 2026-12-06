# Recovery observation follow-up

Source-only work in the original checkout after candidate140fda3d19. No browser process, database connection, service restart, production edit or clean-worktree edit was performed in this follow-up. Parent retains full Go/database verification ownership.

## Requirements history: better evidence, still fail closed

The retained Web report contains one `observation_errors=["Error"]` and multiple request cancellations. It does **not** link that generic body/schema error to an exact canceled request. Treating every Error as cancellation would hide real protocol failures.

`collaboration-requirements-history.ts` now records the exact request path, collection stage (headers/body/JSON/detail schema/activity schema), method, response status, error name and sanitized message, request transport failure, client request ID, and a boolean identifying a confirmed body-phase `net::ERR_ABORTED`. A bounded1s wait observes only the same Request object's `requestfailed` event when event delivery lags the body rejection. No `response.finished()` wait was introduced. Errors continue to fail `Traffic.settle`, including confirmed cancellations; successful detail/history collections never contain canceled reads. This is diagnostic instrumentation, **not a claim that the original failure is fixed**.

The next low-contention replay must identify the exact phase/request. Only a proven body cancellation on the expected detail/history GET may justify a subsequent narrow canceled-read classification. JSON/schema/write failures must remain fatal. Existing all-actor version/history and original-receipt assertions remain unchanged.

## Information recovery: observe the post-write refresh

Core `executeCollaborationAction` awaits `waitForCollaborationIssueRefresh` before the Views mutation closes the form. The successful held POST alone is not that completion boundary. For normal successful writes, `submitForm` now registers a matching fresh GET observation immediately before releasing the held request, validates actual issue schema/identity and a revision newer than the form baseline, and compares it with the original operation receipt's revision. The unchanged form-close assertion follows that read. A new evidence checkpoint records the observation timestamp/revision and whether the form was still mounted before DOM settling. Only a body-read failure whose exact request reports `net::ERR_ABORTED` is ignored by this read selector; schema failures still throw. Lost-ack recovery stays on its existing original-result path.

This synchronization is source-backed and follows the already verified shared-detail pattern, but this specific DesktopA/B/C/E/F/G journey still needs fresh runtime execution to confirm the diagnosis.

## Upload extras: observe the actual reload detail

The two multipart-recovery reloads now register the exact current task GET before reloading, reject stale request start times/other methods or routes, parse the normal issue schema, verify task ID and title, and record its revision and elapsed time before the unchanged heading assertion. Original upload records, changed-file refusal, immutable request identity and matching-byte retry checks are unchanged. This specific complete Web multipart journey remains runtime-pending.

## Fresh checks

- 8 executable Node fixture checks passed. They execute the real Traffic collector and reload helper: valid response retention; unknown body error diagnostics/redaction; confirmed/late abort evidence without silent acceptance; JSON/schema failures cannot be relabeled as cancellation; reload observes before navigation and rejects malformed issue data before heading assertion.
- Targeted TypeScript check passed: `recovery-observation-tsconfig.json`, log `recovery-observation-typecheck.log`.
- Scoped ESLint reports three preexisting undeclared root `zod` imports, one in each existing fixture; this lane did not add or change those imports or dependencies. The original failure is retained in `recovery-observation-lint.log`. A separate style/syntax pass with only `import-x/no-extraneous-dependencies` disabled passed (`recovery-observation-lint-style.log`); it is not a clean dependency-lint claim.
- `git diff --check` passed for the modified fixtures and new test.

## Changed files

- `e2e/fixtures/collaboration-requirements-history.ts`
- `e2e/fixtures/collaboration-information-recovery.ts`
- `e2e/fixtures/collaboration-recovery-extras.ts`
- `e2e/fixtures/collaboration-recovery-observation.node-test.mjs` (new)

No existing test timeout, geometry tolerance or business acceptance assertion was removed. Low-contention full Web/native retries under new run labels remain required before release claims.


## Authorized low-contention Web diagnostic

After full Go ended, the parent authorized one bounded Web requirements-history diagnostic. The owned primary API restarted at product140fda3d19, preserving its database/JWT; provenance was regenerated. The first command's anchored title filter discovered no tests before fixture setup and was corrected to the exact Web title substring. The actual complete Web case then passed1/1 in13.8s with three independently authorized sessions, nine version observations and complete Activity histories. Every collector retained `observation_errors=[]`; the prior genericError did not reproduce.

No cancellation suppression or acceptance policy was added because this new evidence does not establish the old error's exact cause. Keep the diagnostic instrumentation for subsequent final verification. The original fixture source hash and sanitized result are recorded in `requirements-observer-diagnostic-03.json`; raw actor/session evidence remains private. Logs are retained under original `dist/release-build/v0.9.1/browser-diagnostics/requirements-observer-diagnostic-03.log`.

The owned primary API was stopped after this case, and port18920 had no listener. Web/renderer were left intact. The browser runtime was returned to the parent for the next Go verification stage. This diagnostic uses modified test source against140f product and does not replace the final candidate full Web/native receipt.
