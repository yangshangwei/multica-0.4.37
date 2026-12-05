# W1b conversion preparation and boundary implementation

2026-12-04. Product implementation authorized by the user's explicit approval. Work exists only in the isolated implementation worktree; no source checkout product edits or commits.

## Owned changes

- Migrations 897–905: preparation, across-kind operation identity, per-file reservation, generation-owned storage attempt ledger and separate concurrent indexes; downgrade refuses retained-data destruction.
- `collaboration_conversion_{model,store,snapshot,preparation,import,recovery,projection}.go`: fixed full materials snapshot and signed actor/source/issue tokens, exact receipt recovery, bounded imports, purpose-reserved drafts, current-authority previews, claimed-batch lease recovery and object cleanup. Imports use configured storage URL round trips, never remote HTTP fetches. Batches are at most32 files/128MiB and each processing attempt is bounded to2 minutes.
- `handler/collaboration_conversion.go`: all planned HTTP adapters including source-independent own-result recovery, strict body decoding, current source content access and controlled binary response headers. Main owns router/startup wiring.
- Existing attachment helper changes reject reserved drafts/files from ordinary upload/discard/create/bind/read paths; consumed files return to normal collaboration access. Description/comment projections replace exact registered Markdown destinations without rewriting history. File metadata exposes optional historical `import_origin`.
- New preparation and boundary tests. Final atomic commit, iteration facts and triage acceptance are owned by W1a (`collaboration_conversion_commit.go`), not this subtask.

## Lock / ownership boundaries

Preparation creation serializes on authenticated actor and uses a repeatable-read source snapshot. No recipient is granted during preparation. Advance claims a fixed batch under actor then preparation; storage I/O is outside that transaction. Publication rechecks actor/source membership, issue existence, operation lease generation and preparation state. Background recovery resumes only already-claimed batches; it does not create another preparation, advance another batch or commit conversion. The final commit owner checks all source/material facts and reservation mapping again.

Per-generation objects prevent a stale worker from overwriting the winning object's bytes. Attempts are persisted before uploads. Superseded object cleanup keeps a retryable tombstone because a previously suspended worker could upload late; no stale generation can publish a mapping. Cancellation/expiry cleanup claims preparation/file state before deleting storage and excludes active batches or consumed preparations. Failed database/storage transport stays unknown; durable content/authorization rejection is distinct.

Exact source URL mapping never uses basename alone. Existing relative local URLs must round-trip through configured ObjectURL; unsupported historical URL aliases are safely refused until explicitly validated. Original ordinary objects stay intact. Plain text external URLs are not rewritten into new authority.

## Verification actually run

- `go -C server build ./internal/service ./internal/handler`: passed.
- `go -C server test -c -o /tmp/dispatch-conversion-service.test ./internal/service`: compilation passed.
- `go -C server vet ./internal/service ./internal/handler`: passed; repeated after final local corrections.
- Main-allocated service database, through `.artifacts/dispatch-implementation/test-owned.py service ./internal/service '^TestCollaborationConversion'`: r04 **9 named tests passed, zero failed/skipped**. Log: `.artifacts/dispatch-implementation/conversion-prep-r04.jsonl`. Earlier r01/r02/r03 are retained.
- Main-allocated handler database, `... test-owned.py handler ./internal/handler '^TestCollaborationConversionMalformed'`: **1 top-level +2 boundary cases passed**, zero failed/skipped. Log: `conversion-handler-r01.jsonl`.

These checks prove zero-file preparation,35-file32+3 completion, exact cross-kind conflict, retained result after source loss, reserved read/discard refusal, controlled bytes, changed-content refusal, transient upload → durable incomplete → lease recovery, cancellation/cleanup, gate503 with no claimed request, missing local/S3 source objects as durable rejection, storage URL validation, int64 versions and parser boundaries. They are not full W1 or W4 acceptance.

## Remaining verification and integration

- Run the combined commit/preparation/initiator suites and broader package checks on the final combined source, plus required two-order writer/lease/revocation races and every crash injection point. Existing meaningful tests cover representative paths, not the entire V01–V24 matrix.
- Shared-core wire fixtures and real product API/browser/native Electron must verify response shape, late-result/UI recovery, native preview/download, permission revocation, notifications and counts. No browser/Electron acceptance was run by this worker.
- Markdown projection handles exact inline destinations (including angle and title forms) and reference definitions; arbitrary HTML attributes/exotic Markdown encodings require explicit final review against the product editor's accepted syntax. Stored original text and plain external links remain unchanged.
- Current deployment `ObjectURL` round-trip intentionally fails closed on unknown historical storage aliases; do not bypass with KeyFromURL fallback.
- No migrations, database creation/deletion or shared-environment writes were run by this worker. Databases were exclusively allocated/migrated by main; service slot is released after r04, handler slot released after r01.

Independent W1a review corrections: background preparation import now checks configured temporary account disablement as well as persisted disabled_at; definite missing-source local/S3 errors are durable attachment_unavailable while transport errors stay incomplete. Handler existing-collaboration options use the classification-aware loader and retain service-side source membership checks.

## V18/V19 hard-boundary continuation

Main requested completion of the planned hard-boundary verification. Added real-DB fault and concurrency tests in `collaboration_conversion_recovery_test.go` and `collaboration_conversion_reservation_test.go`:

- Process/response interruption after durable batch claim, after object upload, before mapping transaction commit, and after final receipt commit. Recovery preserves original identity and produces exactly one effective attachment.
- A deliberately suspended old worker resumes uploading after a lease takeover. The new generation uses another persisted object identity; exact winner ciphertext remains unchanged, stale mapping publication fails, and repeated orphan cleanup removes only the old object.
- Source membership removal during storage and after mapping causes a durable authorization_changed rejection; removal after committed receipt preserves that historical success. Both receipt kinds remain readable after deleting the original issue, while content access is refused.
- Actual file counts0/1/32/33/35; same-actor ordinary create/upload/discard/list/download metadata/upload lookup/native capability mint cannot use reserved preparation files. All reservation refusals preserve the full prepared count and grant no collaboration.
- Determinate missing local/S3 source versus transient store failure, disabled gate, exact parser/version paths remain covered by the full targeted prefix.

Production correction from boundary review: successful batch finalization now rechecks current actor/source/issue/lease authority even when every file was already mapped. Previously a revocation between mapping and receipt could incorrectly produce ready. Invalid triage default now returns unavailable eligibility without a token; stale/expired finalization reports stale state and its reason.

Execution history is retained honestly:

1. `conversion-boundary-r01.jsonl`: interrupted exact owned test process after a test-only Commit fault failed to rollback, leaving its transaction locked. SIGQUIT stack retained. Main preserved service_r01 and allocated/migrated fresh service_r02. No speculative cleanup occurred.
2. `conversion-boundary-r02.jsonl`: all crash/lease/revocation cases passed, but ordinary creation reached duplicate-number fixture failure before the intended reservation guard. Raw Issue fixture did not advance workspace.issue_counter. Corrected that fixture prerequisite without weakening assertions.
3. `conversion-boundary-r03.jsonl`: full `^TestCollaborationConversion` on allocated service_r02 **14 top-level tests plus12 subcases passed (26 named pass events), zero failures/skips**. Service slot released to W1a. This replaces the earlier9-test count for W1b targeted coverage.

Final Go vet passed for service and handler. Combined package/race checks, complete route+core wire integration and product Web/Electron acceptance remain the main session's integration gate; these targeted passes do not replace W4.
