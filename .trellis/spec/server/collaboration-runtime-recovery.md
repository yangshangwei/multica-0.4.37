# Collaboration scheduling and proof recovery

> Shared collaboration execution retired: see [human delivery](./collaboration-human-delivery.md). Positive admission, launch, write and UI instructions below are historical contracts only. Retain only necessary historical reads, original receipt/termination recovery and independent ordinary-object rules. Do not restore execution from these notes.

> 2026-10-26: ordinary host execution has a separate [implementation contract](./collaboration-host-execution.md) and default-closed admission. The Linux namespace guarantees below apply only to the retained legacy branch; do not apply them to host execution. Platform/account acceptance remains tracked by the active runtime task.

## 1. Scope / Trigger

Apply when changing runtime polling, candidate pagination, retained proof
recovery, host recording recovery, runtime deletion, or their transaction boundaries. Listing work must
give an eligible successor an actual attempt when an earlier object keeps
failing. Scanning does not establish permission, capacity, or a successful run.

## 2. Signatures

- `GET /api/collaboration/runtime/runs?runtime_id=<uuid>` retains the existing
  `{run_ids: string[]}` response. Installed daemon decoders reject unknown fields.
- `collaborationRuntimeScanPage` owns a short runtime/cursor transaction.
  `collaboration_runtime_scan_cursor` is keyed by
  `(runtime_id, binding_id, scan_kind)`; migration 730 creates the table and 731
  creates its unique index concurrently.
- Waiting/wake pages contain at most 16 objects. A candidate page contains at
  most **one** run, matching `collaborationPoller.dispatch` consumption.
- `Ledger.BeginProofRecovery()`, `ProofRecovery.Next()` and `Close()` coordinate
  a bounded round through `.collaboration-proof-recovery.cursor` and `.lock`
  in the shared installation ledger directory.
- Host ledger version 2 retains original checkpoint payloads/tokens and a
  metadata-only recording seal. `Runner.recoverHost` calls `recoverHostRecording`
  and `sealHostRecording`; their POSTs use the original business and termination
  credentials respectively, never the daemon's management credential.

## 3. Contracts

Acquire `LockAgentRuntime`, re-authorize the daemon under that row lock, then
ensure/lock the scan cursor. Keep the order runtime → cursor. Commit the scan
position and release both locks before any wake or promotion transaction. The
same runtime fence already precedes runtime/workspace teardown; without it, a
previously authorized scan can insert a cursor after deletion commits.

Waiting uses `(issue_id, target_id)`; wake uses `(group.created_at, group.id)`;
candidates use `(run.created_at, run.id)` within one current priority tier.
Wrap at most once per page. Only offered rows advance the cursor; an empty page
caused by a changed priority must preserve the old tier's position.

Select the highest eligible tier over the full runtime/binding scope before
rotation: reserved, reserved continuation, unreserved, unreserved continuation.
Recheck the highest tier in the page-query snapshot after waiting for the cursor
lock. A lower tier never fills an empty stale priority page. Pending derived-run
existence uses the complete eligibility predicate, independently of page size.

The server advances one candidate opportunity per List because the daemon
attempts one run. Advancing a 16-item page while attempting its first item can
cycle between 1 and 17 in pages `[1..16]` and `[17,18]`, never attempting 18.
Increasing candidate page size requires a matching consumption contract and
composed regression; a second local last-ID cursor does not repair this mismatch.

Only named object refusals, invalid-object-ledger errors and exhausted
rolled-back object contention are isolated. Preserve global daemon identity,
request cancellation, unclassified DB errors and uncertain commit failures.
Log only object IDs and fixed error codes. A cursor is never an operation receipt
or permission to replay an uncertain mutation.

Proof recovery validates the entire ledger inventory before even accepting a
busy shared recovery lock. Its versioned private cursor stores the last attempted
SHA-256 identity key; validate file ownership, permissions, links, size and JSON.
Persist and fsync that position **before** taking the run lock or making a proof
request. HTTP failure and `ErrBusy` both consume an attempt and advance position.
Keep these sidecars outside the `.json` run inventory.

On Linux/macOS, atomic publication may replace a private ledger after a reader's
`Open` but before `Stat`, leaving the opened old inode with `Nlink == 0`. Only a
strict `O_RDONLY` open may close and reopen that path, at most three attempts.
Every new descriptor must pass the original regular-file, current-owner, private
mode and single-link checks with `O_NOFOLLOW | O_CLOEXEC`. Never return the
unlinked descriptor, retry write/lock opens, accept multiple hardlinks or ignore
an unsafe original file. Exhausted replacement and any failed reopen return
`ErrUnconfirmed`. In particular, a missing replacement must not expose
`os.ErrNotExist` to `RunLedger.load` or cursor initialization: this operation has
already observed an existing record and must not recreate it as fresh state.
An initially missing path retains its existing initialization behavior; corrupt
JSON and other validation failures still refuse access.

`collaborationrun/ledger_unix_test.go` deterministically interleaves an actual
open and atomic rename, verifies the newly published content is read, and rejects
replacement hardlinks, symlinks, shared permissions, directories and missing
paths. It also checks write/lock refusal and descriptor closure on the bounded
retry path. Retain an actual `Ledger.Retained()` recovery witness as well as the
helper test. A matching race mechanism is not proof that a historical daemon
exit had that cause when its original diagnostic log was discarded.

At most eight proof attempts share one ten-second context deadline. Retained
pre-burn recovery keeps that context through sealing and proof upload; it must
not call the foreground abandonment path that deliberately detaches shutdown
cancellation. Original receipt, proof bytes and attempt nonce remain unchanged.
An unknown run still occupies its machine slot and update barrier. Recovery
neither invents proof nor resumes a queue.

Runtime/workspace deletion removes matching scan rows in the existing atomic
delete statement, under the runtime fence. Retained business runs, reservations
and termination evidence keep their existing lifetime.

For host version 2, a previously persisted `phaseProof` receives proof-ACK
priority before telemetry. `phaseAcknowledged` may still retain checkpoint,
outcome or seal recovery, but must never Claim, Permit, refresh handoff input,
start a Provider, or submit the acknowledged proof again. Original Stop and
launch-termination observations remain independent of recording success.

Checkpoint replay and seal delivery share one total telemetry budget of at most
one second, shortened to a quarter of the caller's remaining deadline. The
outcome has its own at-most-ten-second budget, shortened to half the remaining
caller deadline, so stalled recording cannot consume the outcome/proof window.
The metadata-only seal is staged after the original Stop/termination/proof path,
even when the exhausted telemetry budget leaves delivery pending. Never renew
the telemetry budget for each checkpoint or seal retry. A failed report retains
its original pending payload and cannot prevent the original proof attempt.

A transient checkpoint failure does not close recording: later timer flushes
and the final drain stage new batches and retry the oldest pending original
chunk in order. Locally lost content or a definitive refusal still closes the
stream. On fresh-session fallback, retry the old chunk identity first. Only
`business_capability_required` or `stale_execution` on an earlier attempt, with
a newer authorized launch already in the ledger, permits rebinding that
uncommitted chunk to the newer attempt/capability; preserve stream, sequence,
offset and messages. An uncertain upload never gets a new identity.

When every observed message was staged and no chunk was refused, v2 outcome
carries the still-unacknowledged contiguous suffix, within the existing record
and ledger bounds. The service joins/deduplicates by stream and offset;
a transient upload delay alone does not make the outcome permanently partial.
After a lost outcome ACK, an out-of-order checkpoint covered by that pending
outcome waits for the original outcome receipt. Once accepted, mark only its
covered chunks retained. A local loss, stream limit or refusal cannot be hidden
by this suffix path.

Recording refusal reasons remain distinct: `execution_stopped` seals as
`stopped`; malformed/conflicting/out-of-order content and 400/413 seal as
`incomplete`; other definitive authority refusals seal as `authority_lost`.
Transient transport failure stays pending, rather than being misclassified as
revocation. Cascaded later refusals retain the first closure reason.

An uncertain seal is replayed with identical identity, attempt, nonce, sequence,
reason and bounds. After its ACK, a newly learned checkpoint watermark may
require a same-reason sequence+1. Stage that advance only once every chunk has
resolved, so successive bounded passes do not exhaust the 32-seal limit. The
shared `ValidateCollaborationRecordingSealAdvance` enforces monotonic metadata;
the new sequence may be delivered in the same pass if its budget remains.
Never mutate an uncertain seal to reflect a newer ACK. The service derives
retained content from committed events, independently of the sender's count.
A persisted `Drained` marker is required to know the final observed bound;
restarting with only a staged prefix leaves the tail unknown.

`Client.RecordingSeal` decodes through the shared
`CollaborationRecordingRetention.UnmarshalJSON` and its retention validator,
then checks the response stream, reason and sealed state against the request.
Both retention-bound fields must be present: `retained_through` is a bounded
integer and `observed_through` is a bounded integer or explicit null. Missing
fields, null retained counts, negative/out-of-range counts and observed counts
below retained counts are `ErrProtocol` and cannot clear pending recovery.
Do not embed the custom-unmarshaled DTO in a second raw-field wrapper: Go can
promote its decoder and bypass the wrapper's fields. A `completed` sender
observation requires a known observed bound but does not prove every observed
message was retained; a known missing tail remains a valid, incomplete fact.
Later facts may increase returned bounds on an identical old-seal ACK.

## 4. Validation & Error Matrix

| Condition | Required result |
| --- | --- |
| Persistent object-specific waiting/wake failure | Later eligible object gets a bounded scanning opportunity |
| Failed first candidate | Next List advances one actual attempt opportunity |
| Reservation appears while scan waits | Stale lower tier returns no candidate; its prior position survives |
| Runtime deleted or binding changed during wait | Locked re-authorization refuses; no orphan cursor |
| Unknown commit or global identity/DB/context error | Propagate; never classify as a successful/durable object refusal |
| First eight proofs fail or have peer-held run locks | Later proof still gets a turn after restart |
| Corrupt ledger/cursor or failed cursor persistence | Fail closed; preserve capacity and launch barriers |
| Proof ACK arrives after Stop | Settle original run only; explicit Resume remains required |
| Recording upload remains unavailable or blocked | Bound reports, retain pending telemetry and complete original Stop/proof independently |
| Fresh host Runner opens an acknowledged but telemetry-pending ledger | Replay original requests only; no new Claim, Permit, Provider or proof |
| Seal ACK is lost while a checkpoint ACK becomes known | Confirm the identical old seal before staging a same-reason monotonic advance |
| Missing or invalid retention bounds in a supported seal response | ErrProtocol; keep the original seal pending and accepted proof unchanged |

## 5. Good / Base / Bad Cases

- Good: seventeen persistent Claim refusals are followed by a real eighteenth
  Claim/Permit, with reconstructed pollers between each one-item response.
- Good: blocked recording HTTP remains unreleased while a test-owned Provider
  process stops and its original proof is acknowledged; a fresh Runner later
  confirms the original retained requests without starting another process.
- Base: old clients keep consuming the original `run_ids` response; no metadata
  negotiation or ordinary-task fallback is necessary.
- Bad: proving that all IDs eventually appear in pages while never checking
  which IDs the daemon actually attempts.

## 6. Tests Required

- `collaboration_runtime_scan_test.go`: failed waiting/wake prefixes, real
  List→Claim progress, full-scope derived checks, priority before/after cursor
  locks, preserved empty-page position, shared pollers and uncertain commits.
- `collaboration_runtime_scan_delete_test.go`: actual runtime/workspace deletion
  in both orders, plus binding changes while the scan waits for its row fence.
- Existing FIFO cancellation tests must pause the transaction that reached
  `LockCollaborationIssue`, not every Commit: preliminary cursor transactions
  intentionally do not own the source lock.
- Hold rollback and lost-reply tests select the transaction that executed
  `SetCollaborationTargetHold`. A first-Commit injector now hits cursor metadata
  and cannot prove business rollback or uncertain-hold recovery. Require one
  selected pre-commit rejection with an unchanged business snapshot, or one
  committed hold/audit with the original waiting input and no run/reservation;
  a subsequent poll must preserve that exact state.
- `collaboration_candidates_test.go`: HTTP Claim/Permit over eighteen single-item
  pages, restart, legacy list order and unknown-launch capacity retention.
- `collaboration_recovery_test.go` / `collaborationrun/recovery_test.go`: nine
  proofs, real cross-process locks, lost ACK, shared deadline, all pre-burn
  phases, malformed files and unchanged authoritative identities/barriers.
- `host_recording_recovery_test.go`: explicit Stop/proof before blocked-upload
  release, bounded whole-backlog recovery and pending-proof priority, original
  seal ACK before monotonic advancement, unknown unflushed tails, and malformed
  receipts preserving the pending seal and accepted proof across a new Runner.
- `host_checkpoint_delivery_test.go`: in-run retry after a transient failure,
  the outcome's carried tail with replay before and after a committed outcome,
  rebinding an uncommitted chunk to the fallback attempt, seal reasons per
  refusal, and the trimmed tail inside the record and ledger bounds.
- `host_handoff_checkpoint_lifecycle_test.go`: fresh on-disk Runner recovery
  with unchanged checkpoint/attempt identity and no Claim, snapshot or start;
  combined handoff/recording failure cannot block original termination proof.
- `client_recording_ack_test.go`: HTTP receipt decoding and request binding,
  zero/unknown/missing-tail facts and later original-seal ACK bounds. The full
  retention matrix belongs to `collaboration_recording_retention_test.go` in
  `pkg/protocol`. HTTP fakes do not establish real-provider or full-daemon-crash
  acceptance.

## 7. Wrong vs Correct

Wrong: `LIMIT 16` advances past sixteen candidates while one dispatch consumes
only the first, or each retained proof creates its own detached timeout.

Correct: persist one candidate opportunity per dispatch and keep one caller-bound
deadline through the complete bounded proof round. Preserve every unconfirmed
execution until its original termination protocol supplies proof.

Wrong: wait for every recording chunk before proof, or rewrite an uncertain
seal after learning another ACK.

Correct: retain exact requests under one bounded telemetry budget, preserve
proof priority, then advance acknowledged seal metadata after the original ACK.
