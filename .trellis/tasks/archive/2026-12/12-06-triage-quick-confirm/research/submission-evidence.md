# D5 submission and result integration evidence

## Changes and simplifications

- `triage-action-dialog.tsx`: one keyed confirmation session owns the canonical selection draft, project epoch, initial assignment and two explicit action buttons. Existing ordinary actions retain their layout. Automatic suggestions apply only while unlocked and through the D1 transition; all executor/project/form updates use the current draft.
- Both acceptance buttons share a synchronous in-flight lock. A frozen complete payload includes action, fields, reason, revision and request ID. Transport/parse/5xx uncertainty keeps fields and competing decisions locked and allows replay of exactly that original input even when current execution readiness changes. Failed reconciliation (including later permission loss) cannot prove the original request unaccepted and remains locked.
- Accepted receipts require a recognized action/admission/execution combination. Unknown status keeps reconciliation available. A refreshed accepted task cannot be accepted again. The keyed inner lifetime invalidates callbacks after workspace/task/action replacement or close, independently of normal original-workspace mutation cache updates.
- Quick confirmation uses the actual D3/D4 form; only-accept validates assignment/project independently of runtime/resources. Priority/date validation expands and focuses arrangement; explanation stays a two-row audit note. Every submitted field is retained.
- `triage-history.tsx`: reused one execution-action presentation for item history and selected-task status. Pending/failed/queued remain distinct. Retry uses the original action and original-authorizer gate with a synchronous lock; a specific context-change conflict replaces retry with a formal-task link. Removed duplicated retry/status rendering.
- `triage-page.tsx`: keys dialog identity and acknowledges actual queued receipts with existing toast infrastructure.
- `triage-ui.ts`, `triage-create-dialog.tsx`: moved the existing date-only pure helper unchanged into the shared triage utility so the action dialog does not import the entire intake UI graph. Updated direct test imports; no compatibility forwarding layer.

## Verification

- `d5-red.log`: 3 new D5 regressions fail against old UI (4 existing tests pass): only-accept/shared lock, uncertain replay, stale-session result.
- `d5-tests.log`: 5 affected suites / 37 tests passed, including real executor picker selection to a complete only-accept payload and original-action context recovery.
- `d5-all-triage.log`: 19 files / 222 tests passed. Includes ordinary acceptance, intake, batch, duplicate picker, actual executor picker/form, default-from-member integration, action-change new request ID, unknown receipt lock, accepted-after-refresh refusal, and scope fencing.
- `d5-replay-access-red.log`: added reconciliation-after-permission-loss regression fails with unlocked only-accept (10 existing dialog tests pass).
- `d5-replay-access-green.log`: dialog regressions pass after retaining uncertainty for failed replay.
- `d5-lint.log`: narrow lint for all D5 product/test files and moved date helper passed with zero warnings; `d5-replay-access-lint.log` rechecks final dialog edit.
- `d5-typecheck.log`: no D5 errors; only three incomplete fixtures in the concurrent D4 form suite remained at that run and were reported to its owner for repair.

## Boundaries and follow-up

- No commits, backend changes, dependencies or global picker behavior changes in this lane.
- The readonly readiness matrix remains canonical in core tests; the views integration suite keeps actual picker selection and payload assertions. Existing field-editor-mocked preview coverage is not cited as proof of schedule editing; D4 tests own real schedule controls.
- Browser, native Desktop, real API queue counts and final repository-wide checks belong to coordinator/D6. These component/static checks alone do not certify those acceptance criteria.
- Product implementation is frozen after final reconciliation guard; future changes should be coordinated before rebuilding artifacts.

## D6 independent-review follow-up

- Reproduced the revision-refresh race (`d5-refresh-race-red.log`): an acceptance could start during a pending conflict read; its late completion could erase the newer frozen intention. The refresh now takes the same synchronous submit lock, locks fields/buttons, and only updates revision/clears the intention after a successful, non-placeholder, non-paused read for the current session. A failed read with retained data preserves conflict recovery and the old revision. `d5-refresh-race-green.log`: 13 dialog tests passed at that checkpoint.
- Reproduced persisted context-change recovery loss (`d5-persisted-context-red.log`): reopening history forgot a prior conflict. Shared status now recognizes the exact persisted server conflict message as well as the live 409; remount preserves the formal-task exit and does not offer stale authorization retry.
- Added `triage-quick-confirm-races.test.tsx` with the real QueryClient, execution-context hook, dialog default effect, ProjectPicker and ExecutorPicker. Three wiring journeys verify a slow project default after manual selection, the same after explicit clear, and A→B→A default transitions followed by manual-target preservation on a project change. They assert no mutation before confirmation and final exact assignment/project payload.
- Added same-task-ID/different-workspace asynchronous completion regression; the previous callback cannot close the new session or clear its typed note. Existing task-ID isolation remains separate.
- Final focused suites/type/lint are recorded in `d6-integration-regressions.log`, `d6-integration-typecheck.log`, `d6-integration-lint.log`. No browser/API result is inferred from these tests.

## Verification correction

The initial D6 typecheck was read before its process finished; the completed `d6-integration-typecheck.log` failed on seven unsupported RTL `getByRole`/`findByRole` `exact: true` options in the new race suite. This was a test typing error, not a product issue. Removed those options (string accessible names already match exactly). The earlier typecheck-pass report is withdrawn; final sequential verification uses `d6-triage-final.log`, `d6-typecheck-final.log`, and `d6-races-lint-final.log` and must be read after process completion.

Final sequential process exited 0. Actual final outputs: triage 20 files / 230 tests passed with one worker; views typecheck completed with no errors; race-suite eslint completed with no warnings/errors. Final test edit removed unsupported RTL options only; product source unchanged.
