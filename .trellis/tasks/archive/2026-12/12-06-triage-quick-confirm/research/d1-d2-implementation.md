# D1–D2 implementation checkpoint

D1 pure reducer and D2 read-only Query model implemented; exact public interfaces are in core-interface.md.

Changed product files:
- packages/core/triage/executor-selection.ts (new): single draft identity/source owner with explicit selection, project epochs and no silent replacement.
- packages/core/triage/execution-context.ts (new): scoped candidate queries, independent first-default proposal, reference validity separate from runtime/resource readiness, protected display data.
- packages/core/triage/index.ts: actual shared exports.
- packages/views/triage/triage-execution-preview.tsx: removed local hook, retained summary with shared context type.
- packages/core/api/client.ts: optional explicit workspace/signal parameters on existing listAgents/listSquads/listRuntimes client reads, preserving older callers. Coordinator authorized this bounded extension after discovering ambient slug precedence; no endpoint or schema changed.

Tests: new executor-selection.test.ts (13 cases), execution-context.test.tsx (16 cases), triage-client.test.ts adds three captured-scope/cancellation cases.

Verification: targeted core suite 8 files / 140 tests passed; entire core typecheck and lint passed. Logs: d1-d2-tests.log, d1-d2-typecheck.log, d1-d2-lint.log. Initial new-suite runs failed because the implementation modules did not exist. One API assertion initially assumed signal identity; corrected to test actual abort propagation through the existing composed signal.

Remaining: D5 migrates action-dialog and existing preview test imports/mocks to the new hook. Product browser/native checks are owned by D6 and not claimed here. Existing listAgents/listSquads schema fallbacks can normalize malformed payloads to empty lists; this feature cannot reconstruct original invalid wire payloads from normalized cached data. The new model rejects observable foreign-scope/invalid data and does not broaden parser changes.
