# Final regression source review

Scope: original commits ac18b69561..be1bcc1212, the subsequently corrected post-write refresh selectors, and the completed seven-file Help-menu fixture change. Read-only product review; this reviewer changed only `e2e/fixtures/collaboration-recovery-observation.node-test.mjs` after the parent explicitly assigned its regression coverage. No database, browser, build, commit or publication action ran in this lane.

## Finding corrected during review

The shared-detail selector originally wrapped both response decoding and schema parsing in an abort catch; the information selector wrapped `response.json()`, which also includes JSON parsing. A malformed response combined with a later transport-abort signal could therefore be treated as an ignorable body cancellation. The parent moved only `response.body()` inside the exact-request `net::ERR_ABORTED` catch and left JSON/schema validation outside it. Both selectors remain fail-closed for malformed bytes and invalid payloads. The shared-detail selector also now requires a revision newer than the submitted baseline and compares the selected revision with the actual operation receipt, preventing an earlier same-issue read from satisfying post-write readiness.

This reviewer added eight executable regression cases to the existing observer suite. They extract the actual asynchronous selectors from their owning TypeScript functions and test stale start times, wrong methods/routes/statuses, different issue IDs, unchanged/older revisions, valid newer reads, confirmed body aborts, unknown transport failures, malformed JSON and schema failure despite a later abort. The tests do not duplicate the schema field matrix; schema ownership remains in Core.

## Reviewed contracts

- Participant baselines now wait for the real initial comments response and rendered no-comments state before recording coordinates. Opening/closing still requires <=1px movement; viewport, pointer, contrast, roster identity and recovery assertions remain intact.
- Conversion reads validate the authorized description's issue/workspace/title. The new preparation response observation is a readiness aid; actual checkbox, consent, disabled/enabled action and subsequent receipt/identity assertions still own business correctness. Existing finite-animation settling precedes geometry; no deadline or geometry tolerance was widened.
- Post-write detail/information selectors bind method, issue path, request start time and parsed identity/revision. Successful writes still validate request identity, expected observations, original receipt and final form closure. Lost-ack recovery stays on its original request path.
- Upload reload waits register before navigation, reject stale/different reads and validate current issue ID/title before the unchanged heading and upload-key/byte assertions.
- Requirements-history Traffic records exact phase/request diagnostics; JSON/schema/write failures and confirmed transport aborts still enter `errors` and fail `settle()`. There is no generic Error suppression. A single low-contention Web pass does not replace full final Web/native coverage.
- Heartbeat repairs update only the selected intended-positive runtime's timestamp immediately before claim. They do not change status, the freshness window or stale/offline rejection. The regression explicitly ages the shared runtime and restores its previous timestamp after nested fixture cleanup. No selected nested case uses `t.Parallel`.
- Knowledge expiry retains two seconds, proves initial readable/approvable admission, and waits past both database and host clocks. It does not rewrite immutable expiry or production logic. The terminal-insert expiry test remains unchanged.
- Actor tuple inference and the `Window & typeof globalThis` intersection are typing corrections; they do not alter fixture actor identities or Electron behavior.
- Help callers reuse the existing avatar helper, open the real Help and feedback submenu, retain keyboard ArrowDown/ArrowRight and Docs/Changelog/Feedback/version ordering, and check the persistent avatar's closed state. Account Feedback remains available without workspace-only links. Capture directories are initialized before screenshots. Frozen seed assertions remain appropriate only for the explicitly initialized seed feed; the cumulative final release feed is a separate artifact gate.

## Verification

- Fresh targeted observer execution: **16 passed, 0 failed, 0 skipped**; log `research/final-regression-observer-tests.log`.
- Fresh Node syntax check and scoped `git diff --check`: passed.
- Parent-retained expanded password-fixture typecheck: passed after selector and tuple/window changes; Help agent's seven-file typecheck and dependency-scope-aware ESLint logs passed. No heavy typecheck/build was repeated by this lane, per dispatch.
- The three original root `zod` dependency-lint findings remain preexisting and documented; they were not relabeled as clean lint or removed with a suppression.
- Parent reports full serial service and handler replays passing. This source review did not execute those database suites.

No remaining blocking source finding was identified in the reviewed changes. Final whole-mode browser execution, immutable final artifact/feed checks and release publication remain coordinator gates; this review is not a release-success claim.
