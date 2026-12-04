# Validation and delivery

Implementation commit: `4ed6b972e` on `codex/collaboration-information-visibility`.

## Verified behavior

- Active information request appears on the main task with original question and formal return action.
- Returned exchange keeps question and response paired, with real accounts and current handler guidance.
- Exact notification targets still show their original pair after a second request/return round.
- Authorized notification rows show bounded plain-text request/reply previews without changing read state on open.
- Same-task navigation preserves an unsent comment. Current permissions and original workflow dialogs remain the write authority.
- Default and exact information geometry settles before history restoration or other anchor reveals. The independent reviewer reproduced the original ordering defect, then verified the repair.
- Chinese UI and narrow layout were inspected in production Web and actual Electron. Production theme tokens remain authoritative.

## Checks

| Check | Result |
| --- | --- |
| Core focused suite | 8 files / 189 tests passed (implementer); independent subset 138 passed |
| Final shared Views suite | 9 files / 194 tests passed; `research/views-final-tests.log` |
| Independent final Views recheck | 5 files / 68 tests passed; `research/review-final-tests.log` |
| Core full lint/typecheck | Passed |
| Views typecheck and changed-file lint | Passed; full Views lint had 0 errors and 27 unrelated existing warnings |
| Web/Desktop and dependency typechecks | Passed; `research/platform-typecheck.log` |
| Go build/vet | Service, handler and server packages passed |
| Owned service database | InformationExchange, InformationHistory, nested returns and notification tests passed; `research/server-exchange-service-v3.log` |
| Owned handler database | Exchange query/wire validation tests passed; `research/server-exchange-handler-v1.log` |
| Production Web build | Passed; final build identity in `research/verified-product-sources.json` |
| Desktop build | Passed; `research/desktop-build-v2.log` |
| Final Web and Electron journeys | 2/2 passed, no retries, no page errors; `research/browser-v5.log` |
| Staged diff and preservation | 38 task files; 6 partially staged files preserved preexisting edits; no worktree bytes changed by staging |

The final browser journey creates two isolated accounts, opens the recipient's
main-card return form, submits the response through UI, checks the requester
pair, adds a second API request/return, selects both notification targets, verifies
the old response and retained draft, verifies no implicit read mutation, switches
to Chinese and captures desktop/narrow layouts. Electron uses real renderer,
preload, production routing functions and compositor screenshots in the existing
native test harness; it does not exercise a packaged installed Main lifecycle.

## Evidence and limitations

- Final screenshots: `research/browser-v5/` (Web and Desktop journey directories).
- Committed text logs normalize trailing whitespace only; original raw copies
  are preserved in the task-owned private evidence directory.
- Initial `browser-v1` passed the Web business flow; its supposed Chinese capture
  remained English due test setup. `browser-v2` selected no tests due an overly
  anchored grep. `browser-v3` passed Desktop and failed only the Web language
  expectation because its locale cookie was not set. `browser-v4` passed both;
  `browser-v5` additionally ensures the displayed panel heading is in the actual
  viewport before screenshots. Prior evidence is retained.
- No full repository `make check`, packaged installed Main, production deployment,
  or release publishing was performed. No migration or dependency was added.
- Tests/builds ran against the current checkout with its preexisting unrelated
  changes; the staged commit contains only this feature. Relevant source hashes
  and build IDs were recorded.
- The first standard environment startup triggered the repository script's
  automatic cleanup of expired/missing-checkout test environments. It reported
  removal of old test profiles/workspace/cache directories, while database drops
  failed because `psql` was absent from PATH. The user was informed. Subsequent
  work used a dedicated registry to prevent further unrelated cleanup; no
  speculative restoration or database cleanup was attempted.
- Service/handler/API databases were independently allocated and identity-checked
  before migrations/tests. Private configuration and credentials remain outside
  the repository. Final owned services are stopped; evidence and databases remain
  available for inspection.

## Simplifications

Reuse the existing formal request/return dialogs, protected Query ownership and
navigation adapter. Add a separate bounded exchange projection instead of
rewriting closed legacy history shapes or scanning the activity stream. Keep
notification read state distinct from information submission and task completion.
