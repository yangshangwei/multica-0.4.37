# Collaboration dispatch split dialog

## Goal
Implement approved design A so people can simultaneously review who will handle an existing task and what whole-task materials will be shared, without scrolling past empty sections.

## Authority and background
The user chose A from three completed visual alternatives and explicitly requested development. On 2026-12-06 they additionally approved task creation and development. The accepted visual and detailed review are in /Volumes/artisan/dev-cache/tmp/collaboration-dispatch-design-20261206/. This is the final selected scope; no unresolved product questions remain.

Current conversion-form.tsx is shared by Web and Desktop. It vertically stacks recipient, seven acceptance attributes and four always-expanded material sections. Existing conversion protections and error recovery already exist. Baseline conversion-form.test.tsx: 14 tests passed on 2026-12-06.

## Requirements
R1. Fixed task summary above a responsive split body; desktop left settings/right materials, narrow view single scrollable stack. Preserve visible footer and viewport gutters.
R2. Prioritize recipient, dispatcher acceptance responsibility and retained original attribution. Keep status/priority/project/iteration immediately available; dates and labels disclose on demand. Existing optional values and field errors must remain discoverable; priority requirement reflects source policy.
R3. Show whole-task sharing as a fixed scope, distinct from excluded private content. Zero material types show compact counts without empty disclosure bodies. Nonempty materials remain reviewable, including pagination and file downloads.
R4. Explain preparation versus final dispatch and show recipient/acceptance context with final sharing confirmation.
R5. Preserve atomic accept-and-convert versus convert mode, snapshot completeness, explicit consent, preparation batches/cancel, pending request recovery, authority loss, success navigation and persisted form semantics.
R6. Use existing semantic tokens, shared controls and English/Simplified Chinese translations, including long content and keyboard/touch usability.

## Acceptance criteria
AC1. Desktop screenshot shows task context, left settings, right scope/materials and footer together; narrow screenshot has no horizontal overflow and reachable controls.
AC2. All four material queries still reach completion even when sections are collapsed or empty; missing pages/errors continue to block preparation/confirmation.
AC3. Optional fields are initially compact when unset, edit correctly when opened, and reveal saved values or actionable errors.
AC4. Successful and stale/denied/unknown-result flows continue passing existing tests; prepare never silently commits; explicit checkbox still gates submission.
AC5. Both locales have matching keys; lint, typecheck and focused tests pass. A browser check renders actual shared React components and compiled project CSS rather than the design HTML.

## Exclusions
No backend/protocol changes, automatic preparation batching, per-item sharing choices, new dependencies, global design-token changes, mobile-native changes or navigation redesign. Preserve unrelated working-tree changes.
