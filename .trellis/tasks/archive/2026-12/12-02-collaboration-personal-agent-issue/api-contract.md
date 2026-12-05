# Personal work issue API (v1)

## Change boundary

Add a private actor-owned association between a collaboration and an ordinary issue. The server owns current authority and atomic creation; Core owns explicitly selected text drafts; shared Views own confirmation. Existing human delivery, ordinary comments and Agent execution remain their original owners. No new collaboration execution, shared mapping broadcast, attachment copying, parent relation or automatic delivery.

## Authority matrix

| Actor/state | Forward create/read | Reverse read |
|---|---|---|
| Current active human participant handler, backlog/todo/in_progress, no information request or pending delivery | Yes; target active membership required to create/open | Yes if target issue readable |
| Original creator who also handles | Same rules | Same rules |
| Creator only, former handler, successor reading predecessor, machine credential | Hidden 404 | Hidden 404 when own association/source authority is unavailable |
| Authorized ordinary target reader with no own mapping (including target-only member) | Hidden 404 | 200 JSON `null`, identical whether another member owns a mapping |
| Waiting information/acceptance or terminal | Hidden 404 | Hidden 404 |
| Current handler with revoked/deleted target | `unavailable`, no target identifiers | Hidden 404 |
| Old server without `personal_work_issue_version: 1` | No new entry; retain human delivery and drafts | No entry |

## Endpoints

Detail adds optional `personal_work_issue_version: 1` (independent of existing `human_delivery_version`). All decimal versions are strings. Errors follow `{code,error}`.

- `GET /api/collaboration/issues/{id}/my-work-issue`
- `POST /api/collaboration/issues/{id}/my-work-issue`
- `GET /api/collaboration/issues/{id}/my-work-issue/operations/{requestId}` (read-only exact original request recovery; 404 `not_found` if absent)
- `GET /api/issues/{id}/my-collaboration` (ordinary workspace scope via `X-Workspace-ID`)

Forward/read/create/recovery response:

```json
{"personal_work_issue_version":1,"state":"available","request_id":"original-uuid","work_issue":{"id":"uuid","workspace_id":"uuid","workspace_slug":"development","identifier":"DEV-142","title":"Confirmed title"}}
```

No association: `{personal_work_issue_version:1,state:"create"}`. Missing/inaccessible target: `{personal_work_issue_version:1,state:"unavailable",request_id:"original-uuid"}`. Only `available` has `work_issue`. Reverse response: `{personal_work_issue_version:1,collaboration_issue_id:"uuid",identifier:"COL-28"}` or JSON `null` for an authorized ordinary issue reader without their own mapping. Missing ordinary issues and unauthorized readers still receive 404. GET reads current authority, including recovery. No API returns prior handler associations.

POST body (strict: unknown properties rejected):

```json
{"request_id":"uuid","expected_collaboration_revision":"1","expected_lifecycle_epoch":"1","expected_participant_epoch":"1","expected_account_epoch":"1","target_workspace_id":"uuid","agent_id":"uuid","title":"Confirmed title","description":"Confirmed plain text","status":"todo","priority":"none","allow_duplicate":false}
```

`priority` defaults `none`, `status` defaults `todo`; ordinary status/priority validation and Agent invocation checks apply. POST 201 creates, 200 exact replay. Same key/different normalized body: 409 `idempotency_conflict`. Different key with existing actor association: 409 `work_issue_exists` (client GET offers existing task, never treats input as accepted). Versions stale: 409 `stale_authority`/`stale_revision`. Duplicate title: ordinary 409 `active_duplicate_issue` response; explicit new request with `allow_duplicate:true` required. Target membership/Agent denied: 403. Target removed/deleted after success never permits replacement or replay dispatch.

## Transaction and dispatch

Lock actor account first, then sorted distinct source/target workspaces, target membership and catalogs/iteration fences, then source issue/collaboration and private mapping. Revalidate source responsibility, authority epochs, status, pending delivery and target creation permissions inside transaction. Ordinary `CreateInTx` performs quota/duplicate/field validation. Mapping and ordinary issue commit together. Only winning first creation executes ordinary publication/assignment enqueue after commit; replays/conflicts never enqueue. A crash before postcommit enqueue retains ordinary issue and reports its actual execution state through normal issue APIs.

## Executed D1/D2 evidence (2026-12-02)

- `make sqlc`: passed; generated only the new association and scoped deletion CTEs/models.
- `go test -race ./internal/service -run '^TestPersonalWork' -count=1 -v`: 8 tests passed on explicitly allocated `multica_personal_work_service_20261202`. Covers twelve same-key parallel requests / one issue / one Agent enqueue, changed payload and second key, different targets race, deleted target and workspace tombstones, post-commit lost acknowledgement with zero replay dispatch, backlog, rollback, target revocation, forward/reverse role isolation, duplicate-title confirmation, both transfer ordering outcomes, return to original handler opposing workspace creates, and submitted → returned → resubmitted history with the same personal task.
- `go test -race ./internal/handler -run '^TestPersonalWorkHTTP' -count=1 -v`: 2 tests passed on separate `multica_personal_work_handler_20261202`. Covers strict HTTP body, cross-space actor selection, >64 KiB Chinese input, private Agent invocation refusal, revoked membership and reverse privacy.
- `go vet -p 2 ./...`: passed.
- Full `make test` running with private `ENV_FILE`, isolated HOME/TMP, dedicated loopback Redis and a private Go launcher splitting database packages into distinct freshly cloned migrated databases. Original migrate package caught missing concurrent-index cleanup registry for 893/894; registry corrected and complete migrate package reran with `-race` on fresh `personal_migrate_fixed_1202`: passed (22.398 s). Preserve original failure separately from corrected proof.

Body boundaries are 1024 UTF-8 title bytes, 1 MiB UTF-8 description bytes, and 2 MiB complete encoded JSON; Core validates before persisting an intent. Duplicate-title code is `active_duplicate_issue`.

No backend refactor was needed: the new service borrows `IssueService.CreateInTx`, `prepareIssueCreationInTx`, existing catalogs/iteration fences and normal publication/assignment queue functions. No new dependencies. Existing API has no permanent account deletion path; source issue/workspace cleanup is integrated, while deleted target/workspace keeps the minimal reference as a permanent no-recreate tombstone.

Independent review found destructive populated rollback; all three down migrations now refuse while mappings exist, under an exclusive table lock. `TestPersonalWorkMigrationsRetainPopulatedAssociations` proves each refusal retains the exact mapping and both unique indexes, then proves empty rollback/re-upgrade. The complete `cmd/migrate` suite passed with `-race` on fresh `personal_migrate_retention_1202` (20.640 s).
