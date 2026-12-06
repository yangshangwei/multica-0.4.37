# Technical design

## Boundary
Own the presentation in packages/views/collaboration/conversion-form.tsx and its colocated tests; add only necessary bilingual conversion copy. Prefer small private helpers in this module over changes to global controls. Task summary may reuse the existing authorized description query/cache; no generic ordinary-issue endpoint or new response field is needed. Show source/project/iteration facts only when authorized and known; do not invent an issue identifier that the current response does not provide.

## Layout
Keep DialogContent with bounded viewport height and persistent header/footer. Widen to approximately 960px at desktop widths using compiled-safe sizing. Put summary outside the scroll areas. At an appropriate breakpoint use a two-column, min-h-0 body with independently scrollable settings/material panes; below it use one parent scrolling stack. Retain Base UI focus and portal behavior, no custom fixed-position workaround.

Use native details or existing disclosure for dates/labels. Preserve query ownership while hiding material bodies. Never conditionalize query enablement on disclosure open state. Compact successful-empty sections only; pending/error must not masquerade as zero. Keep description accessible and long text wrapping. Use existing picker behavior unchanged.

## State and contracts
Reuse conversion write/recovery ownership and exact payloads. Keep allMaterials keyed to snapshot. Summary title must clear/hide after content access loss and respect current token; no copied stale server state in Zustand. Confirmation requires final snapshot, completeness and explicit consent. Field disclosure can use local view state when required for saved values or errors.

## Validation and rollback
Focused DOM behavior regressions plus actual compiled browser layout. No database or migration work. Revert scoped view/locales/tests to roll back; no data migration required. Prototype colors are translated to existing semantic tokens.
