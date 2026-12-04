# Compact collaboration activity timeline

## Goal and user authorization
Make collaboration activity readable at a glance inside the existing shared Web/Desktop detail panel. The user reviewed three interactive designs in this conversation and explicitly selected **Compact timeline**: “请按照方案一：紧凑时间轴. 新建一个任务，开始推进。” This approves the previously presented design and implementation; no product decision remains open.

## Background
`packages/views/collaboration/activity.tsx` renders every event as a similarly spaced block. Complete timestamps repeat and status diffs expose raw built-in keys. The existing protected infinite Query, exact comment links and independent information-history component already provide the correct read behavior.

## Requirements
- R1: Replace the activity event list with adjacent calendar-day groups, a quiet vertical rail, event icons, compact time, and primary actor/action text. Default order remains newest first. Full timestamps including seconds and timezone remain accessible.
- R2: Present status before/after inline with localized built-in labels and semantic status treatment. Preserve custom/unknown keys and actual historical facts; completion never implies acceptance.
- R3: Show handoff direction and original rich-text notes under their event. Keep discussion/reaction rows compact and exact comment links. Preserve stage metadata, field changes, information repairs, unavailable details and unknown actors.
- R4: Provide All / Handoffs / Status / Discussion filters and newest/oldest ordering for loaded entries. Explain partial results while older pages exist. Never claim loaded counts are global totals; keep Load more available after filtering, including no-match states. Do not auto-fetch all pages.
- R5: Preserve error/retry/attention, independent information history, protected access, retained panel lifecycle, source destination and platform navigation contracts.
- R6: Use shared semantic tokens, existing type scale, icons/components and both supported locales. Support narrow panels, long names/notes, light/dark and paper themes, keyboard operation and coarse-pointer targets.

## Acceptance criteria
1. Existing discussion/link, retry/attention and information-history tests pass.
2. Pure tests establish local-calendar grouping, adjacent non-contiguous groups, stable day keys, equal-time ordering, loaded filtering/sorting and deduplication without numeric precision loss.
3. Component tests demonstrate day headings and full accessible time; localized status arrows; original notes; filter/sort selection; partial loaded wording, filtered-empty recovery and pagination; no content loss for retained metadata.
4. Focused lint, Views typecheck, i18n parity and collaboration regressions pass, with pre-existing unrelated failures isolated if present.
5. Actual compiled UI is inspected in a browser at wide/narrow sizes and light/dark/paper themes. Verify actual Electron if available through a safe isolated test harness; report environment limits honestly.

## Scope boundaries
Only shared activity presentation, its pure display helpers, associated tests/locales, focused browser evidence and task/spec documentation. No server/API/schema/query protocol changes, database migration, new dependencies, other two design variants, comment-body invention, app-shell redesign or unrelated cleanup.
