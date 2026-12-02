# Collaboration results and exact human decisions

## 1. Scope / Trigger

Applies to formal human delivery, initiator acceptance/revision, self-completion,
delivery history. These contracts extend the existing workflow owner, handoff/event ledger and private attachments. Shared execution is permanently retired under [human delivery](./collaboration-human-delivery.md).
Account and source-workspace entries resolve the same collaboration issue.
Ordinary parents retain their independent lifecycle.

The disabled-creator super-admin exception in
[collaboration administration](./collaboration-administration.md) remains scoped
to R38. An administrative completion must not fabricate an initiator decision.
This human workflow does not establish provider or kernel-containment acceptance.

## 2. Signatures

`CollaborationService` exposes:

- `SubmitAcceptance(ctx, CollaborationAcceptanceParams)` — result handoff to the
  initiator, with immutable `note`, `basis` and optional retained evidence.
- `ReturnAcceptance(ctx, CollaborationAcceptanceReturnParams)` — return the exact
  undecided `SubmissionID` with a reason and explicit eligible `TargetUserID`.
- `ChangeLifecycle(ctx, CollaborationLifecycleParams)` — accept an exact pending
  `SubmissionID`, or atomically record and accept the initiator's self-result.
- `DeliveryView(ctx, CollaborationIssueAccess)` and
  `ListAcceptanceSubmissions(ctx, issueID, CollaborationDeliveryHistoryQuery)` —
  authorized current/latest and bounded immutable history projections.


The Auth-only `/api/collaboration/issues/{id}` API adds:

| Route | Fields in addition to the workflow observations |
| --- | --- |
| `POST /acceptance-submissions` | `note`, `basis`, `expected_status`, `status_options_version`; optional `draft_id`, `attachment_ids`, `source_comment_id` |
| `POST /acceptance-returns` | `submission_id`, `note`, `target_user_id`, `expected_status`, `status_options_version` |
| `POST /lifecycle` | Existing `action`, `status`, `status_options_version`; exact `submission_id` for acceptance, or a completion note and optional evidence for self-completion |
| `GET /acceptance-submissions?limit=1..100&cursor=…` | Issue/actor-bound sequence cursor; descending submission pages |
| Retired `POST /ai-policy` | Authorized requests receive `410 collaboration_ai_removed` |

Writes retain `Idempotency-Key` plus positive signed-64-bit decimal strings:
`expected_collaboration_revision`, `expected_lifecycle_epoch`,
`expected_participant_epoch`, `expected_account_epoch`. Directed status catalogs
include `return_acceptance`; generic change/reopen catalogs omit review.

Migration 890 removes the required/default AI policy. Historical `manual` rows remain only as automatic-knowledge exclusions. New creation omits a policy; compatible old manual creation/drafts preserve exclusion. No API may switch it back into execution authority.

## 3. Contracts

### Immutable result and decision

An acceptance handoff ID is the exact submission identity. Its note freezes the
result. A version-1 `delivery` event payload binds issue, submission, author,
lifecycle, basis, retained attachment IDs and optional source-comment ID.
`delivery_decision` binds that same submission and lifecycle to `accepted`,
`returned` or `cancelled`. Projection validates the event, handoff, actor,
source workspace and retained evidence together; timestamps or current comment
text cannot reconstruct missing links.

Formal submissions require nonblank result and basis fields, each at most 65,536 UTF-8 bytes. An initiator completing their own task supplies a nonblank result and may omit the basis. Result-only self-completion writes a version-2 delivery event. Text-only
delivery needs no file. Optional files use the existing draft/source/uploader
authorization and atomic binding. Reusing already delivered files omits their
old draft ID. Editing/deleting the source comment preserves the submitted prose
and delivered evidence. File bytes remain encrypted on the Server; protected
metadata/download authority is rechecked independently of the result record.

`GET` detail declares `human_delivery_version: 1` and `delivery`, plus the human `capabilities.return_acceptance`. Retired AI capabilities are false for old-client compatibility.

```ts
type DeliverySummary = {
  current: Submission | null;
  latest: Submission | null;
  has_history: boolean;
};
type Submission = {
  id: string; issue_id: string; event_seq: string;
  lifecycle_epoch: string | null;
  author_user_id: string; author: AccountSummary | null; created_at: string;
  result: string | null; basis: string | null;
  attachment_ids: string[]; source_comment_id: string | null;
  evidence_state: "available" | "legacy" | "unavailable";
  decision: {
    kind: "accepted" | "returned" | "cancelled";
    submission_id: string; event_seq: string;
    actor_user_id: string; actor: AccountSummary | null; created_at: string;
    reason: string | null; target_user_id: string | null;
  } | null;
};
```

`current` is undecided evidence in the current open lifecycle; an information
request does not replace it. `latest` survives revision, completion and reopen.
Available evidence requires its exact lifecycle and result. Version 1 requires a basis. Version 2 may expose an empty basis for a self-completion with a linked acceptance. Legacy or
malformed facts never authorize acceptance; replacement is explicit. Missing
detail fields on an older Server remain unknown. Completed status without a
linked initiator decision remains distinct from recorded acceptance.

Only the initiator may accept/return through the ordinary workflow. Acceptance
rechecks the exact current submission, current initiator responsibility, review
status and absence of an open information request. External work requires a
delivery. An initiator currently handling their own work with no pending result
may provide a completion note and complete in one transaction, without a self-transfer.
Self-result and decision roll back together, advance collaboration revision once,
and retain original-key recovery. Return requires a nonblank bounded reason and
explicit eligible recipient; UI defaults to the real submission author, and the
writer revalidates that recipient. Generic transfer/status cannot skip a pending
acceptance. Human submission and lifecycle closure are independent of queue/run state; they neither require nor change execution settlement.

History returns `{issue_id, items, next_cursor}` with at most 100 descending
submission records. Queries bind exact event/handoff IDs and retained decisions;
the opaque cursor binds actor, issue and upper sequence. Every page rechecks
current issue access. No proximity join, mutable comment lookup or unbounded
all-history load may replace this projection.

### Receipts and recovery

Success and original-key result recovery carry
`delivery_confirmation: {submission_id, attachment_ids}`. It contains no prose,
file metadata, storage key or signed URL. Clients compare the exact submission
and selected file IDs before retiring the original result bundle.

The existing minimal workflow receipt retains `code`, exact
`collaboration_revision`, and optional status-options/confirmation fields. A
committed refusal includes its original body `status`; own GET returns HTTP 200
with that stored refusal status. Historical receipt access grants no fresh issue
authority. Unknown commits, absent/malformed receipts and contradictory statuses
retain the original request; recovery performs GET, never an automatic new POST.

HTTP decoders require JSON objects, reject duplicate/unknown fields and trailing
JSON, and validate UUID/version boundaries before writes. Submission/lifecycle
bodies allow 1 MiB and return bodies 512 KiB so escaped JSON can carry the prose
byte limit. Other workflow bodies retain 64 KiB; prose limits apply after decoding.

### Legacy knowledge exclusion and existing execution facts

See [human delivery](./collaboration-human-delivery.md) for permanent refusal, nullable legacy policy, retained termination identities and upgrade ordering. Historical manual intent is never interpreted as a temporary execution switch. Human lifecycle does not lock queues, grants or channels. Independent ordinary project/child completion requirements remain on those ordinary objects.

## 4. Validation & Error Matrix

| Condition | Result |
| --- | --- |
| Blank/invalid or oversized result/basis | 400 `result_required`, `basis_required`, `result_too_large`, `basis_too_large` |
| External completion without a delivery | 409 `delivery_required` |
| Wrong exact pending submission | 409 `submission_changed` or `submission_not_pending`; no acceptance |
| Missing/legacy/malformed retained evidence | 409 `delivery_unavailable`; explicit replacement required |
| Blank/oversized revision reason | 400 `revision_reason_required` / `revision_reason_too_large` |
| Pending result bypass through transfer/status/submission | 409 `acceptance_pending` |
| Changed status catalog/authority/revision | Existing durable stale/refusal receipt; no adopted newer intent |
| Unavailable return recipient | 409 `target_unavailable`; no implicit enrollment |
| Any task requests retired shared AI admission | 410 `collaboration_ai_removed`; existing proof/history preserved |
| Invalid policy value | 400 `invalid_ai_policy`; no policy/control side effects |
| Source-comment/file identity belongs elsewhere | Existing not-found/scope refusal; no evidence disclosure |
| Write/storage/commit fault | Roll back known failure; unknown commit keeps original-key recovery |
| Retained manual row on downgrade | Migration refuses; no silent assisted fallback |

## 5. Good / Base / Bad Cases

- Good: handler submits text result/basis, initiator returns that ID to its author
  with a reason, author resubmits, and initiator accepts the new ID. Both versions
  and the exact decisions remain readable after reopen.
- Good: upgrade requests termination for a permitted historical execution while retaining its reservation until original terminal proof.
- Base: information chains, plain comments, encrypted evidence and ordinary
  parent lifecycle preserve their own identities and permissions.
- Bad: infer acceptance from review/done, a successful AI run, nearby comments or
  an administrative lifecycle event; accept a stale ID; restore execution on a lifecycle change.

## 6. Tests Required

- `collaboration_delivery_test.go`: prose/byte bounds, generic-review bypass,
  external delivery requirement, exact return/resubmit/accept, legacy/malformed
  replacement, atomic self-result, retained comment/encrypted evidence and parent
  independence. Assert original receipts and no partial mutation on refusals.
- `collaboration_delivery_projection_test.go`: exact handoff/author/initiator,
  revision target and source-comment/file workspace identity. Deny cross-source
  retained evidence rather than infer a valid snapshot.
- `collaboration_ai_retirement_test.go`: retired writers, replay/refusal, no permit/claim/continuation and original termination preservation.
- Handler `collaboration_delivery_test.go`: strict bodies, escaped byte limits,
  optional UUID/file validation, committed refusal status, exact confirmation,
  compatible manual creation preserving knowledge exclusion and null default for new tasks.
- `cmd/migrate/migrate_collaboration_human_delivery_test.go`: execute actual 890 up/down; retain policy/content/event history, settle only proven never-authorized runs, keep uncertain reservations, reject old gate writers and downgrade.
- Existing lifecycle/admin/queue/runtime/caller suites: prepare actual formal
  delivery and exact acceptance while preserving R38, waiting-input history,
  unconfirmed proof and independently scoped controls. Refused own GET asserts
  stored status separately from successful minimal receipt assertions.
- Core delivery-result/history/result-operation/presentation suites: malformed
  identities, bounded page chains, optional history denial, confirmation matching,
  exact bundle retirement and unknown/refused intent. Shared Views owns wiring,
  both locales, factual unaccepted completion and enclosing recovery disclosures.
- `e2e/collaboration-detail-journey.spec.ts`: production Web and actual Electron
  information → submit → revise → resubmit → exact acceptance, source identity,
  independent parent, one original POST/lost-response GET, Chinese self-result,
  repeated anchors and restored scroll. Captures must prove the intended target
  is inside the actual viewport. Renderer/preload evidence is not installed Main,
  provider-account or native kernel-proof evidence.

## 7. Wrong vs Correct

Wrong: `ChangeLifecycle(action: "complete")` accepts external work without a
submission, or a test sets review and treats it as delivered evidence.

Correct: submit immutable result/basis first, then complete with that exact
`submission_id` and current observations; self-handled work supplies its completion note in the atomic lifecycle request.

Wrong: clear input/grants or force a run settled to implement manual mode; restore
assisted and silently Resume.

Correct: persist policy through the workflow owner, request Stop with retained
proof identity, fence every new admission path, and require a fresh explicit
Resume after assisted is restored.

## Source delivery enforcement

The later [transactional completion contract](./delivery-completion-enforcement.md)
adds explicit authorizations and current checks in actual writers. The historical
observe/hint increment above remains non-authorizing; its private evidence and
original actor/retention boundaries remain. Current source-policy enforcement,
project-change rules and distinct R38 handling follow that shared contract.
