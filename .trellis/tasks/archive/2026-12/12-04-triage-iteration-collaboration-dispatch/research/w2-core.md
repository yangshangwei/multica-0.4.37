# W2 and shared conversion panel implementation

2026-12-04. User approved product implementation. Work only in the isolated `codex/triage-collaboration-dispatch` worktree; inherited dependency overlay was preserved. No database, migration, product API deployment or browser/Electron acceptance was run by this agent.

## Change boundary

The missing behavior was a schema-validated conversion workflow retaining the exact request across closure, refresh and identity changes. Core now owns that contract and durable client intent; shared views own presentation only. No ordinary PATCH fallback, new dependency, shared AI execution, alternate issue identity or duplicate creation contract was introduced.

Authored files:

- `packages/core/collaboration/conversion-schema.ts`: strict Options/materials/preparation/request/result schemas, identity/refinement checks, positive int64 strings, full-count invariants.
- `packages/core/collaboration/conversion.ts`: protected Query options, complete snapshot page-chain checks, immutable per-request recovery records, minimal final checkpoint and form values, original-result recovery/explicit continuation, source invalidation and restricted content clearing.
- `packages/core/api/client.ts`: dedicated conversion reads/POST/result transport, explicit source header, scoped credentials and status/envelope classification; binary prepared-file read.
- `packages/core/collaboration/index.ts`: public exports.
- `packages/core/collaboration/conversion-fixtures.json`: shared Go/TS wire examples.
- `packages/core/collaboration/conversion-schema.test.ts`, `conversion.test.ts`, `packages/core/api/conversion-client.test.ts`: canonical parsing/recovery/transport regressions.
- `packages/core/collaboration/attachment-schema.ts` and test: optional imported-file original attribution stays distinct from the human importer; malformed/undelivered import provenance is refused.
- `packages/views/collaboration/conversion-form.tsx` and test: shared controlled dialog/panel, recipient, acceptance fields, complete materials, multi-batch preparation, consent, original operation recovery, explicit success navigation; unopened row entries do not mount query owners.
- `packages/views/locales/{en,zh-Hans}/collaboration.json`: conversion keys plus imported attachment attribution; preserve main-session creation keys and baseline text.
- `packages/views/collaboration/attachment-panel.tsx` and test: authorized follow-up displays original imported author/time in the shared delivered/comment file list without changing permission or download helpers.

## Integration interface

`CollaborationConversionEntry({scope, sourceId, issueId, open, onOpenChange, hideTrigger=true, renderTrigger?})` is the shared entry. The main session owns the existing issue/triage/iteration wiring and iteration creation prefill. Account/source/issue changes remount the panel; closing keeps its operation alive. Core independently preserves pending intents if the whole entry unmounts.

`readConversionOperation` selects the earliest unresolved request; `readConversionOperations` retains multiple distinct keys if windows raced. No local overwrite discards another request. A final checkpoint stores the frozen content-free request plus final result; preparation can resume after refresh. Form values contain recipient ID and acceptance values only, never copied description/comments/file bytes. Old identity records remain under their own key and cannot be displayed under another scope.

`executeConversionOperation(..., action)` supports send/recover/continue. Continue first rechecks the original result, then resends only a strict absent outcome with the unchanged key/payload and current source eligibility. Unknown/malformed/mismatched results keep the key. Preparation cancellation is a separate keyed operation. Closed views never cancel its transport or auto-navigate.

Materials use the final ready token for confirmation; fresh Options source tokens may differ solely by expiry, so token string inequality is not a stale detector. The service rechecks the source digest for both source/final tokens. A material 409 removes consent and requires explicit review. Complete counts and same-token page chains are checked in Core, including the 32+3 preparation case.

## Verification

- Core typecheck passed.
- Core lint passed.
- Conversion Core tests: 29 passed across schema/operation/real ApiClient mock-transport suites.
- Existing attachment schema suite including imported provenance: 33 passed.
- Existing personal-work transport tests were included in a 40-test intermediate run alongside conversion tests; passed.
- Views full typecheck passed after shared entry integration. Component checks use actual Core and mocked API, not product E2E.
- Shared conversion component suite: 6 named tests (full self-dispatch, unknown closure/Escape, loss of content authority, stale-material re-review, late success without navigation, unopened entry laziness).
- Mechanical design detector returned `[]`; no real visual or native pointer assertion was performed here.

Initial RED was missing conversion schema module. A development check exposed that CreationOptions is a transformed Zod schema; its underlying field schema is now accessed through `.in`. Test harness initially used the wrong NavigationProvider prop; corrected to the actual adapter contract. These failures were not product acceptance failures.

## Read-only backend wire review

Reviewed actual handler, model, snapshot, preparation and operation store. Found and reported two integration mismatches, corrected by W1 owner: disabled gate must return nonreceipt 503 instead of rejected/collaboration_unavailable, and cleaned/cleaning progress mapped to blocked requires a non-null failure code. UUID/null/empty arrays and four receipt kinds otherwise align in the reviewed source. Shared prepared-file token/source digest behavior was confirmed with W1 owner. This static review does not replace real HTTP cross-layer fixtures.

## Remaining integration evidence

Real API, transactions, ACL/races, object integrity, statistics, notifications, legacy compatibility and production Web/real Electron remain with W1/W4. The main session authorized the delivered attachment attribution follow-up, now implemented in the shared file list with both-locale tests. Conversion preview renders exact Markdown source as safe text and prepared file download buttons; real inline-rendered-image behavior must be checked with the existing protected rendering path during product acceptance. No claim of W4 completion is made.

## Entry integration and live-API correction follow-up

Main session authorized entry wiring regression updates in existing tests. Added scope/entry test doubles only at shared component boundaries and made triage's locale mock namespace-aware, preserving all original ordinary-task expectations. The existing four targeted suites passed 58 tests; then added ordinary accept-versus-conversion, exact source/issue binding, existing collaboration refusal, and old-server unavailable controls coverage. Main owns iteration prefill tests.

The first live product Web run exposed HTTP 415 for preparation POST. Root cause was the new conversion transport using fetchRaw without an explicit JSON Content-Type. Added `Content-Type: application/json` to the actual POST, and extended the real ApiClient transport test to assert it. All 12 conversion transport tests pass after correction. HTTP 415 remains an unknown request result, never a durable rejection. Earlier mock-response passes did not exercise a real server's content-type gate; the main session retains the failed E2E evidence and owns a fresh rebuilt replay.
