# Design: directly readable information exchanges

## Approved boundary

Implement the user's approved task-top card and notification detail combination. Production uses the existing shared workflow, typography and navigation. Do not reproduce mock-only tabs or replace the task shell. The source gap crosses server projection, Core transport/routes and shared Views; no new dependency or migration is needed.

## Read contract

Add `GET /api/collaboration/issues/{id}/information-exchange` with optional `handoff_id=<uuid>`. It is a current-authority, read-only, bounded snapshot. Default selects the active information request first, otherwise the newest information-related handoff (including repair/unavailable records; do not skip them to show stale success). Explicit selection resolves only that issue's exact handoff. A return points to its request by the persisted parent request link; a selected request finds its return by that same exact persisted relation, bounded to detect ambiguous links. Reuse existing history provenance validation; never match by names, time or text. Repairs do not become question/answer pairs.

Envelope:

```ts
{
  protocol_version: 1;
  issue_id: string;
  collaboration_revision: string;
  lifecycle_epoch: string;
  state: 'none' | 'available' | 'unavailable';
  selected_handoff_id: string | null;
  request: CollaborationInformationHistoryItem | null;
  response: CollaborationInformationHistoryItem | null;
  accounts: CollaborationContentAccount[];
}
```

Only information_request belongs in request; only information_return belongs in response. Available requires at least one readable record. When both exist, response.consumed_request_id must equal request.handoff_id. Selected identity must be one of those records for available. None is allowed only for a default request with no history, null selection/records and no accounts. Unavailable retains selected identity only, with no private prose/accounts. A legacy readable return with no verified parent can show its real response with a factual original-question-unavailable message. Account summaries contain only verified participants referenced by the displayed pair; missing names render the established unknown-author fallback. Preserve strict v1 history response shapes unchanged. Use a bounded response budget sufficient for two existing legal notes (at most 256 KiB) and the existing five-second read deadline.

## Notifications

Keep existing persisted source_kind and source_id semantics. Add optional `information_handoff_id` and `information_preview` (plain note excerpt, at most 240 Unicode characters) to readable information_requested/information_returned notification views. Resolve exact event_seq and validated handoff identity in the current authorized read snapshot. Do not enrich mismatched, unavailable or denied rows. This supports existing persisted notifications and installed old clients without a new source enum or backfill. New Core strips optional information fields from denied/removed/other-kind rows and safely ignores malformed optional extensions rather than rejecting otherwise valid old notifications. Exact ID is required before preview is used.

## Core and routing

- Add a strict exchange schema/parser with identity and relation validation, API method and protected query options under the issue query prefix. Exact handoff 404 must not poison issue access; probe current issue access using existing information-read conventions.
- Extend AccountTarget with optional `informationHandoffId`; canonical fragment `#information-<uuid>`, mutually exclusive with existing targets. accountRouteKey continues omitting fragments.
- Preserve target in copy links; clear it when spreading a destination into another target (especially activity comment links).
- Query key includes selected handoff (or current/default) plus issue revision/lifecycle observation. Existing invalidations refresh the read.

## Shared UI

The new information panel renders below the main next-step/action row and above auxiliary resources. Reuse a narrow render slot on CollaborationWorkflow for authorized request/return callbacks and locked state; never duplicate mutations, dialogs or recovery state. Current recipient sees the question and formal return action. Normal task opening shows active or latest exchange. Explicit notification opening shows that exchange with historical wording and a current-information path if a later request exists. A historical card cannot return a different current request.

Display request and response together, author/time, factual next step and optional existing block metadata. Retain readable content after return, with collapsible details for long notes/history when appropriate. Use neutral '补充回复/已补充' without assuming latest means unread. Only actual notification read state may justify unread labels. No new acknowledgment step.

Notification rows show the bounded preview and use the same exact href for title/row click. Preserve explicit read/archive and stopped propagation. The existing notification split view reuses CollaborationDetail.

Selected content identity stays present on Back/Forward; only fresh reveal intent is suppressed. Once exact content or a factual error is ready, close auxiliary overlays before scrolling/focusing the named panel. Repeated navigation keys reveal again. Stale asynchronous callbacks must not focus an outgoing handoff. Keep same-issue drafts mounted.

## Verification and rollback

Server tests prove linked pairing, latest/current selection, older notifications, no cross-issue/private leakage and legacy/ambiguous facts. Core owns transport and route matrices. Views own visible composition/actions/focus. Run focused tests, lint/typechecks and a two-account production Web journey; run real Electron when available, reporting limits honestly. Additive endpoint/fields permit reverting clients independently; retain old history APIs.

## Existing workspace

The checkout contains extensive unrelated work. Baselines of already-modified files in affected domains are saved under research/baseline. Preserve those changes and stage only this task's hunks if committing. Research agents do not write product code; implementation ownership is divided by layer.
