# Existing-issue collaboration conversion

## 1. Scope / Trigger

Apply to converting ordinary issues, atomic triage acceptance/dispatch, imported
historical content, independent initiator authority and ordinary writer fences.
The implementation is under acceptance in task `12-04-triage-iteration-collaboration-dispatch`;
task evidence determines verified scope, not this contract document.

## 2. Signatures

- `issue_collaboration.initiator_user_id` is the only collaboration initiation and
  acceptance identity. Migration 896 backfills lawful human creators, including
  disabled accounts, and rejects invalid history without inventing an owner.
- Base route: `/api/issues/{id}/collaboration-conversion`. GET `options`,
  `materials`, `preparations/{id}`, `preparations/{id}/files` and protected content;
  POST `preparations`, preparation `advance`/`cancel`, and the base route itself
  for the final commit (there is no `/commit` suffix).
- GET `operations/{request_id}/result` returns the original kind. Preparation-specific
  result lookup also verifies its target. Requests use `Idempotency-Key`.
- `ConversionCommitInput` distinguishes `convert` and `accept_and_convert`; revision
  and admission versions are canonical positive decimal int64 strings, not JS numbers.
- Storage/schema lives in migrations 897–905 and `collaboration_conversion.sql`.
  Migration 906 extends ordinary-write/execution classification fences.

## 3. Contracts

Conversion changes the existing issue; it never allocates another ID/number or
rewrites historical authors. The authenticated human dispatcher owns acceptance.
Ordinary conversion preserves project/current iteration/commitment; triage commits
confirmed admission fields and at most one actual iteration join in the same
transaction. Neither mode starts shared execution.

Eligibility requires current human/source/recipient authority, an enabled creation
gate and a nonterminal issue. Active/deferred/retryable or in-flight source execution
and any private development target association block conversion. Historical terminal
execution remains protected ordinary history; no private association identity leaks.

Snapshot tokens bind actor/source/issue, revisions and the complete description,
comments, files and permitted child summaries. All files must prepare before
commit; batches are bounded at 32 files/128 MiB. Source URLs must round-trip through
configured storage, never remote fetch or basename guessing. Import mappings retain
original author/time/identity and rewrite only exact registered Markdown destinations.
Historical comment authors also include the existing `plugin` type. The strict
client comment schema preserves that type and original content; it does not expand
ordinary issue creator or attachment uploader types or drop unsupported history.

Reserved drafts cannot be uploaded, discarded, bound, delivered or read by ordinary
attachment APIs, including the same actor. Dedicated previews recheck authority;
consumed files use collaboration reads. Unknown commit never triggers cleanup.

Actor/source/issue/request identity is unique across all four operation kinds.
Changing kind, target or payload conflicts; exact replay returns the immutable
receipt. Claim/upload/publication use persisted fixed batches and lease generations.
Recovery resumes only a claimed batch, without automatically advancing or committing.
Old workers cannot publish or overwrite the winning object's bytes.

Preparation creation uses a repeatable-read snapshot for whole materials. Waiting
for the actor lock can leave that snapshot older than another operation's commit.
An exact `23505` on `collaboration_conversion_operation_identity` before commit
rolls back, then retries the identical request once with a fresh snapshot to recover
the original result/conflict. Unrelated uniqueness failures and uncertain commits
must never enter this retry. Keep deterministic same-create and cross-kind barrier
tests in `TestConversionPreparationConcurrentOriginalRequest`.

Final commit verifies current facts under the existing workspace/iteration/issue
fences, consumes all prepared drafts and persists event/notification/result together.
Read-only result recovery remains available to the original actor after source loss,
without returning task content. Ordinary writers classify again after serialization.

Comment update/delete must wait for their existing issue-lock owner before the
fresh classification fence runs. SQL `WHERE` predicate order does not establish
that dependency: gate `lock_ordinary_issue_write` with a `CASE` that consumes the
materialized issue-fence result. Preserve the ordinary teardown lock-order tests
alongside conversion's two-order race tests.

Workspace deletion retains conversion operation/preparation/file/attempt records
in the deletion manifest. Original receipts remain recoverable while content
authorization requires a live source. Cleanup owns unconsumed protected objects,
including after source deletion. New concurrent index migrations also require
the migration runner's exact interrupted-build recovery registration.
If a workspace disappears after a batch is durably claimed, its missing-row result
becomes `authorization_changed`, not a retryable raw database error. Finalize the
original rejection and release active preparation ownership so expired objects can
be cleaned. Keep claim-before-upload and upload-before-mapping deletion regressions.

## 4. Validation & Error Matrix

| Condition | Result |
| --- | --- |
| Missing conversion capability/disabled creation | No usable conversion entry; ordinary operations remain available |
| Same key with different kind/target/payload | Identity conflict, no second action |
| Snapshot or admission/iteration revision changes | Durable refusal; human reviews fresh facts |
| Interrupted upload or unknown transport | Incomplete/unknown original request, never inferred rejection |
| Exact durable rejection | Preserve editable input; corrected intent uses a new key |
| Strict absent result | Explicit same-key/same-payload continuation only |
| Source membership removed | Withdraw content; actor-only content-free receipt recovery |
| Ordinary writer after conversion | Refuse mutation/execution; no new ordinary authority |
| Partial file mapping/failed commit | No collaboration/admission/partial sharing persists |

## 5. Good / Base / Bad Cases

- Good: 35 historical files prepare as 32+3, then bind atomically with retained attribution.
- Base: zero attachments still requires description/comment review and explicit consent.
- Bad: accept triage and create collaboration in separate requests, overwrite original
  creator, grant creator OR initiator authority, or restart old ordinary work after conversion.

## 6. Tests Required

Service conversion commit/preparation/recovery/reservation/initiator suites prove
identity, exact replay, whole-file rollback, child locks, authority changes, two-order
writer races, lease takeover and event/notification uniqueness. Handler journey tests
exercise strict wire fixtures and external protected history. Migration tests prove
backfill, invalid-history refusal and retained receipts. Core owns parsing/recovery;
Web/native Electron own three entry points, formal completion and protected downloads.
Keep V01–V24 evidence in the task; a prototype or build does not substitute for a run.

## 7. Wrong vs Correct

Wrong: treat the source author as acceptance owner or retry a timed-out conversion
with a new key. Correct: use the independent dispatcher identity and query the exact
original receipt before any explicit continuation.

Upgrade all writers and initiator readers before admitting conversions. Old servers
must use their own old databases during compatibility tests. Hiding the new entry
stops new conversions but retained converted issues must remain readable/operable;
do not roll converted data back into an old writer or destructively downgrade it.
