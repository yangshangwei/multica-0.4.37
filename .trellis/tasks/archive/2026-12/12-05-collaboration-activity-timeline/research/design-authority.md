# Approved design and implementation constraints

The original request asks to improve collaboration activity using impeccable. Three working UI proposals were delivered and visually inspected. The user selected the first, Compact timeline, and explicitly authorized creating a task and moving forward. Do not reopen the design choice or ask for another process approval.

Prototype: `work/visualizations/collaboration-history-designs.html`; desktop capture: `work/visualizations/timeline-1040-light-final.png`. The original screenshot contains nine fully visible events and a cut-off tenth. Its sample notes and actors are illustrative evidence, never production fixtures to persist in the app.

The chosen variant has date grouping, a time/icon rail, actor/action, compact status diff, original handoff notes, comment links, type filter and sort. Use existing semantic tokens and localized labels. Respect partial loaded history. No hidden comments are available in the activity payload.

Current code anchors: `packages/views/collaboration/activity.tsx`; `packages/core/collaboration/content-queries.ts`; `packages/core/collaboration/activity-schema.ts`; `packages/views/triage/triage-history-dates.ts`; `packages/views/common/format-in-time-zone.ts`; `packages/views/collaboration/labels.ts`; `packages/views/collaboration/detail-auxiliary.tsx`.

The detail drawer stays mounted; its parent keys Server/viewer/issue identity. Do not change information-history reads, failure attention or exact comment destination resets.
