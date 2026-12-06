# Collaboration conversion dialog

Applies to `CollaborationConversionEntry` and `CollaborationConversionPanel` in
`packages/views/collaboration/conversion-form.tsx`, shared by Web and Desktop.
The wire protocol and recovery rules remain owned by
[the conversion contract](../../server/collaboration-conversion.md).

## Layout and authorized context

Keep the dialog bounded to the viewport, with persistent header, task summary
and footer. At desktop widths, settings and shared materials occupy separate
scrollable columns. Narrow viewports use one scrolling body; they must not
require horizontal scrolling to reach actions. Use project semantic tokens and
existing account, iteration and label controls. Footer actions retain 44px
minimum touch targets on coarse pointers.

The title is read from the current authorized description-material snapshot.
`ConversionOptions` does not provide a title or human-readable issue identifier.
Reuse the description query/cache rather than fetching an ordinary issue or
inventing an identifier. Hide cached summary content after permission loss or
when its snapshot is no longer current. Retain original-author attribution.

Only `accept_and_convert` exposes acceptance fields. Keep status, required
priority, project and iteration discoverable. Dates and labels may be disclosed
progressively, with saved values indicated and invalid or refused optional
fields revealed. Collapsing a section must not discard an edited value.

Built-in status keys use `useCollaborationLabels().status(key, name)`, even when
conversion options contain server-seeded English names. Match by status key,
not category: custom statuses keep their authorized catalog names. Preserve the
original option values and submitted status keys. Reuse the conversion catalog;
do not fetch ordinary workspace status data just to label these options.

Priority uses the shared Select, `PriorityIcon`, `PRIORITY_CONFIG` and
`PRIORITY_DISPLAY_ORDER` for both the selected value and the option list. Keep
localized text alongside the glyph; use warning/info foreground tokens for
badge text rather than the lighter fill tones. Keep the trigger labelled,
44px tall, and linked to required-field errors. Disable the Select and close
its portaled options while a write locks the form; a disabled fieldset alone
does not disable portaled items. Gate menu visibility on the parent dialog's
`open` state and reset it when the retained dialog closes, so reopening keeps
the draft selection without reopening the menu. Selection only changes the
draft priority key.

## Materials and action gates

| State | Required behavior |
| --- | --- |
| Successful, complete, zero-count category | Compact count row, no empty expandable body |
| Pending or failed category | Explicit pending/error state; never render as a successful zero |
| Collapsed nonempty category | Query remains mounted; pages and completeness gates still apply |
| Source snapshot loaded | Preparation may begin; no conversion is submitted |
| Ready preparation | Load all sections for the confirmed snapshot before enabling consent |
| Explicit consent for complete current snapshot | Final dispatch can become enabled if fields are valid |
| Changed snapshot or authority | Clear consent; remove unauthorized content |
| Unknown write result | Recover the original request; closing does not cancel it |

Disclosure state is a presentation choice, not permission, data completeness,
or proof that the person read every item. Do not condition material queries on
`details.open`. Keep whole-task sharing indivisible; excluded logs, private
development links and unrelated child details are explained separately.

Repeat the current recipient next to final consent so narrow layouts retain
confirmation context. Put cancellation beside preparation status in the material
pane; keep the fixed footer compact with Close and the current primary action.

Keep explicit preparation batching/cancellation and success navigation. Do not
silently batch, automatically dispatch or automatically navigate. Self handling
still needs formal self-acceptance. Source denial must leave content-free
original-result recovery available.

## Verification

`conversion-form.test.tsx` owns dialog behavior regressions: optional field
persistence/rejection, material completeness while collapsed, successful empty
rows, consent and permission-sensitive summary. Existing Core tests own wire,
snapshot and original-request matrices.

Render the real component with compiled project CSS to verify desktop split,
narrow stack, long titles, both locales/themes, reachable fixed footer and
retained hidden portals. A design HTML prototype or jsdom cannot prove these
geometries. Transport fixtures may prove component behavior but must be reported
separately from real backend and native Electron integration.


### Explicit conversion E2E allocation

The password journey requires `DISPATCH_E2E_DATABASE=TASK_DATABASE_NAME`, a
`multica_dispatch_*` or `multica_personal_work_*` database and the same database
in a loopback PostgreSQL URL. Reject connection overrides and prove
`SELECT current_database()` before writes. The native Server-switch case also
requires `DISPATCH_E2E_OTHER_API_URL`, a distinct owned loopback API origin with
no credentials/path/query. Never reuse a historical database or hardcoded port.
`collaboration-conversion-allocation.node-test.mjs` owns admission and ordering
cases; actual Web/Electron journeys own layout, consent, recovery and submission.
