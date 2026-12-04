# Independent implementation review

## Scope

Reviewed the task-owned exchange endpoint, notification enrichment, Core transport/query/schema/route changes and shared information panel/workflow/detail/notification integration against the approved first + third UI combination. Existing unrelated dirty files were excluded. Review was read-only for product code; the reviewer added one failing regression to the existing detail test suite and handed it to the Views owner for repair.

## Confirmed finding — pending default panel consumes navigation too early

Priority: P2. In the initial implementation, `CollaborationDetail` waited for information readiness only when the URL had `informationHandoffId`. On an ordinary task history return, issue and comments could settle before the new default exchange read. The saved scroll position was consumed while the top card was still loading; later card expansion or removal changed the position of the content. The account-detail scroll root deliberately disables browser anchoring, so there is no automatic compensation. Existing fresh description/comment anchor effects had the same ordering gap.

Evidence: `review-default-restoration-red.log` records the new regression failing because `restoreScroll` was called once while `state.informationReady` was false. The test exercises the real `CollaborationDetail`, with its information sibling held pending. Initial relevant checks otherwise passed.

Recommended bounded repair: allow the panel's settled callback to report `HTMLElement | null` (null for successful no-history), record readiness independently of whether a visible card exists, and gate both saved-offset restoration and generic anchor reveal until that observation settles. Exact information targets continue to focus only a nonnull element and retain current navigation-intent fences. The Views owner is applying this repair and extending pending-to-settled coverage.

## Other reviewed behavior

- Exact request/return pairing uses the persisted parent request relation, never temporal/text heuristics. Request-to-return lookup is bounded to two rows and rejects ambiguity. The selected handoff remains exact after later rounds.
- Active nested parent requests remain current; a nested return does not become the parent's response. Latest repair/unavailable records do not reveal an older response as current.
- Existing strict v1 history wire shapes remain unchanged. The new endpoint is separate, and notification metadata is additive without a new source-kind enum.
- Query ownership, read deadlines, current authority, final server fence, response size limits, rejected cross-issue selectors and protected cache erasure are retained. Denied/malformed notification extensions do not expose previews.
- Shared UI uses restricted rich content, real account summaries, factual missing/legacy states, no invented unread flag, and current permissions/locks via the existing workflow action selection. Historical cards cannot return another active request.
- Notification read/archive remain explicit. Same-issue notification selection preserves the detail instance and drafts; exact target copy links remain exact, and activity comment links clear the information target.
- No new dependencies or migrations were introduced.

## Verification performed by reviewer

- `pnpm --filter @multica/core typecheck`: pass.
- `pnpm --filter @multica/views typecheck`: pass.
- `pnpm --filter @multica/core lint`: pass.
- ESLint on changed information panel/detail/notification/workflow files and their new tests: pass.
- Five focused Core suites: 138 tests passed.
- Four focused Views suites before adding the new regression: 58 tests passed.
- New delayed-default restoration regression: expected red, one failure, retained in `review-default-restoration-red.log`.
- No database tests were run by this reviewer; root/Server owner hold the isolated database permits. Root owns real Web/Desktop acceptance and screenshot review.

## Final status

The navigation-order finding is fixed and independently verified. The nullable
settled callback reports default-none completion, restoration and generic anchors
wait on the matching observation, and exact focus remains navigation-intent bound
without revision-only refocus. Delivery reveal defers through the existing
consumed-identity contract. Final independent rerun: five Views suites / 68 tests
passed (`review-final-tests.log`), Views typecheck and changed-file ESLint passed.
No material findings remain in the reviewed scope. Root owns production Web and
actual Electron acceptance evidence.
