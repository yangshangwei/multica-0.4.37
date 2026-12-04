# Collaboration activity timeline

## Scope and ownership

`packages/views/collaboration/activity.tsx` owns the shared Web/Desktop activity
read, loading/error feedback, pagination and combined panel attention. Its
presentation helpers and rows own the compact event timeline. Keep the existing
protected account Query and navigation adapter; this surface must not fetch
workspace membership or introduce a second history protocol.

The auxiliary drawer supplies its heading, navigation and bounded scroll area.
Size the timeline against that container rather than assuming a wide viewport
means a wide panel. Use shared semantic colors and role-named type sizes so all
desktop skins and light/dark themes retain their normal appearance.

## Chronology and identity

The API's descending event sequence determines order. Deduplicate loaded entries
by event ID, retaining their position and the latest payload for that ID. Do not
coerce event sequence strings to JavaScript numbers or sort by displayed minutes.
Oldest-first reverses the loaded ordered entries; it does not fetch all history.

Group adjacent events on the same displayed calendar day. Use the reader's local
clock, `useLocale()` and the existing `formatInTimeZone` helper. Day headings
include the year; compact times retain a full accessible timestamp with seconds
and timezone. Calendar identity is independent of localized date text. A day key
contains the day and occurrence, not its first event ID, so prepending a new event
does not remount that day's existing rows. Noncontiguous repeated dates remain
separate. Every event row retains its own event ID and list-item semantics.

## Filtering and pagination

All includes every event, including stage, participant, edit and unknown records.
Handoffs includes transfer, information request/return/repair and acceptance
submission. Status includes changed/completed/cancelled/reopened. Discussion
includes comment and discussion/reaction events.

These controls apply to loaded activity only. When another page exists, identify
the results as loaded records and keep a partial-history hint. Neither a loaded
day count nor a filtered count is a complete history total. A filtered empty view
offers clearing the filter and keeps Load more when available. Pagination errors
remain visible with retry; an empty response with another cursor is not proof of
an empty history. Never auto-load every page to satisfy a display preference.

## Event content

Actor and action are primary. Time and secondary links are quiet, but readable.
Use decorative event icons and a thin connecting rule; color is never the only
signal. Compact discussion and reaction rows keep their exact comment target.
Comment navigation preserves the originating account view and notification
context while clearing incompatible run/submission/information/memory targets.

Status changes show accessible Before and After values inline. Localize built-in
historic status keys through the existing collaboration label helper, retaining
unknown/custom values. A completed task must never be relabeled as accepted.
Handoff records preserve the original from/to identities and restricted rich-text
note. Do not invent comment excerpts absent from the activity payload.

Keep all existing stage metadata, information-repair facts, field changes,
unavailable-detail notices, unknown-actor labels and reaction values. Rich-text
descriptions and notes retain the restricted resource policy. Long names, UUIDs
and unbroken content wrap within the panel; controls retain keyboard focus and
coarse-pointer target sizes.

## Independent information history

`CollaborationInformationHistory` remains mounted outside activity filtering,
ordering and counts. Its open/selected state and `active` gating remain intact.
The activity panel's attention is the OR of activity read failure and independent
information-history attention. Filtering never hides an error or resets history
selection. Parent Server/viewer/issue identity still owns remount boundaries.

## Verification ownership

- Pure presentation tests own deduplication, category membership, loaded order,
  adjacent day grouping, timezone boundaries and stable keys.
- `activity.test.tsx` owns rendered dates/times, compact localized status changes,
  filter/sort/pagination wiring, restricted content and exact navigation links.
- `information-history.test.tsx` and `detail-auxiliary.test.tsx` protect independent
  history reads, recovery attention and retained drawer lifetime.
- Inspect actual compiled components at wide and narrow container sizes with
  realistic long content in both locales and relevant themes. Record whether
  evidence uses the full application or a component harness; a component harness
  does not establish production API or installed Electron behavior.
