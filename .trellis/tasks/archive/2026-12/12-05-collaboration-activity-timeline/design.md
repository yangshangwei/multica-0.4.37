# Design

## Authority and boundaries
The accepted prototype is `work/visualizations/collaboration-history-designs.html`, variant Compact timeline. Its screenshot is `work/visualizations/timeline-1040-light-final.png`. Preserve the repository design-token system instead of copying hardcoded prototype colors. The host already supplies heading and navigation; change the activity contents only.

## Data and presentation
Keep `CollaborationActivity` as the Query/error/attention/history owner. A small activity presentation helper owns loaded-entry selection and adjacent display-day grouping; event presentation may be extracted into a focused row component to keep the query component readable. Do not introduce a general timeline framework or stores. Local filter/order state is ephemeral and already contained by the existing Server/viewer/issue drawer identity.

The API returns event sequence descending. Preserve this authoritative chronology for default ordering; reverse the deduplicated loaded list for oldest first rather than sorting by rounded display time or coercing event_seq to Number. Group adjacent entries by the displayed calendar day, using `formatInTimeZone`, locale-independent Gregorian keys and day occurrence. Keep row IDs; stable day keys must survive a newly prepended event. Same timestamp events remain separate.

Filters apply only to loaded activity. The default All includes every kind, including stage/participant/edit events. Handoffs includes transfer/information/acceptance and information repair; Status includes status/completed/cancelled/reopened; Discussion includes comment/discussion/reaction kinds. When next_cursor exists, use loaded wording and a clear partial-results hint. An empty filtered page retains pagination and a clear-filter action. Do not apply activity filtering to independent information history.

Use `useCollaborationLabels().status` for built-in historic status names without introducing workspace membership queries on the account surface. Unknown/custom historic values remain visible. Keep before/after accessible labels with a decorative arrow. Preserve RichContent's restricted policy for descriptions and notes. Actor/action remains textual; icons are decorative and status color is redundant.

## Layout
A date header, short time column, icon/rail column and flexible content column. Narrow containers move time above the actor/action if necessary; use container-aware styles where viewport breakpoints do not describe the drawer. No fixed content heights, elaborate cards or heavy dividers. A compact comment link sits with the row's main information and still has a coarse-pointer target. Dates/times use `useLocale()` and the reader's local clock.

## Risks and rollback
The checkout contains extensive unrelated dirty work, including both locale files and collaboration-detail spec. Baselines were copied to `/Volumes/artisan/dev-cache/tmp/collaboration-timeline-baseline-20261205`; preserve those edits and commit only task-owned hunks. An independent in-progress task owns dispatch behavior: do not edit its files. The last handoff-history fix is committed and must remain intact.

API response changes, global search, full-history sorting and broader information-history redesign are excluded. Rollback is the narrow task commit; no data changes occur.
