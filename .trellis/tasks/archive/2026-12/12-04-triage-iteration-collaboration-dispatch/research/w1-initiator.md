# W1 independent initiator and commit owner

Implementation checkpoint, 2026-12-04. User approval is recorded in task.json/progress.md. All work is in the attached isolated worktree; inherited dependency overlay is preserved and is not counted as this lane's changes.

## Change boundary

The behavior gap is that collaboration creator/acceptance authority used the ordinary Issue author and creation could only allocate a new Issue. This lane separates authority without rewriting authors and owns the final single-issue conversion transaction. No shared AI, arbitrary initiator reassignment, reverse conversion or new client UI is introduced here.

## Implemented

- Migration 896 adds initiator_user_id, validates and backfills real human historical authors including disabled accounts, then enforces NOT NULL. Invalid/missing history refuses migration. Down migration refuses removing this security boundary. No foreign keys, default authority or dual-read fallback.
- GetCollaborationAccess and CollaborationIssueAccess expose InitiatorUserID. New collaboration create writes it explicitly. Workflow identity hints, removal/handoff, information return, delivery decisions/self acceptance, completion consumers/admin nomination, knowledge management/delivery and runtime authority projection now read it. Original Issue creator, ordinary child/chat authors and immutable historical event actors remain unchanged.
- SQL source/admin projections use the initiator; handler detail accepts an Agent historical author and projects the human initiator through the compatible creator DTO. Current-schema direct service/handler fixtures explicitly supply initiator; the migration 890 historical fixture drops the new column when reconstructing its prior schema.
- collaboration_conversion_commit.go owns strict mode/field normalization, sorted account locks, original-key recovery, source/triage/settings/member/catalog/I1/iteration/issue/preparation fences, complete snapshot checks, receiver eligibility and savepoint-bound rejection.
- convert preserves task identity, project, iteration and commitment. accept_and_convert applies the reviewed field subset, one acceptance history record and at most one iteration join. Both create the collaboration identity/participants/session without allocating a second Issue or scheduling execution.
- Every mapped preparation file is checked for exact source/draft/actor/hash/size and bound in the final transaction; all drafts are consumed once and comment references retain original comment revisions. A failure leaves the original task and admission untouched. One event, receiver notification, preparation consumption and immutable receipt commit together.
- I1 is the existing exclusive workspace fence shared by ordinary create/update and collaboration source writers. Existing child rows are additionally locked in UUID order FOR SHARE NOWAIT before the final content snapshot. Busy child writes produce a durable revision conflict via savepoint, and committed summary changes require new preparation. This prevents title changes after the snapshot check without reversing child/parent locks.
- Field refusals identify status/priority/project/labels/date fields. The preparation lane preserves supplied FieldErrors in durable rejected receipts.

## Validation evidence

- sqlc generation ran twice, most recently including 904/905 attempt records, 906 ordinary writer fence and imported-file query. Generated code is part of the shared integration result.
- go build ./internal/service ./internal/handler passed; service/handler/migrate test binaries compiled without running TestMain; go vet ./internal/service ./internal/handler ./cmd/migrate passed again after field-error and child-lock changes.
- Task-owned service DB: initiator-service-r03.jsonl passes the independent authority, self acceptance/knowledge and admin disabled-author cases. initiator-service-r04.jsonl additionally passes formal completion with a disabled different human author and an Agent original author.
- Task-owned migration DB: initiator-migration-r01.jsonl passes disabled-user backfill, unchanged Issue/receipt data, required new identity, downgrade refusal, and three invalid-history cases.
- Task-owned handler DB: initiator-handler-r02.jsonl passes an external participant reading an Agent-authored task while creator DTO identifies the dispatcher; original Agent comment content/attribution remains readable and stored author remains Agent.
- Task-owned service DB: conversion-commit-r03.jsonl passes six top-level tests and thirteen subcases: both modes and exact replay/conflict, no partial stale/invalid admission, 35 files all-bound or all-rolled-back, existing iteration/commitment preservation versus one join, concurrent child summary lock/change, and five field errors.
- Earlier failures retained: initial initiator fixture omitted status seeding (fixed without changing product expectations); initiator r02 failed compilation while another lane's handler awaited CommitConversion; commit r01 caught a genuine absent-settings preview default mismatch (false versus migration 567 true), fixed in the preparation owner's snapshot default. Later passing runs are not presented as original red runs passing.

## Independent preparation/recovery review

Every public mutation claims only after the actor row lock; the commit locks actor/receiver in the same sorted account order. Background recovery only operates an existing exact key, so no unguarded new-key INSERT race was found. Finish locks original operation then preparation; cancel/commit write their own distinct operation rows and deny active preparation, so the apparent reverse order does not close a same-row cycle. Attempt generation rotates private object identity, preventing an old uploader overwriting the winning object.

Sent to preparation owner for correction: temporary configured account disable must be checked during background authority, and definite source-not-found should become a durable source_unavailable refusal rather than indefinite transient retry. Related settings hashing should ignore irrelevant responsibility-only changes while still binding shown defaults and required priority. These findings are owned by that lane and need its final verification.

## Limits

This is a component checkpoint, not W4 acceptance. No real Electron/browser product journey, deployment compatibility, full Go suite, complete notification delivery or all competing writer matrix has been executed by this lane. Cross-lane integration remains owned by the main session. The same explicitly allocated package DB was reused serially for targeted runs, with exact fixture cleanup and retained logs; these are not fresh full-package acceptance runs.

Preparation reviewer follow-up: owner fixed temporary configured account disable and definite object absence with passing regression tests. Archived/default status eligibility and stale-state reason alignment were also flagged to that owner.
