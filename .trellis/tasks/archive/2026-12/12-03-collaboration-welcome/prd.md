# Collaboration welcome empty states

## Goal
Give Current, Participating and Collaboration notifications useful introductions, documentation guidance and an illustrative case, matching existing issue/my-issue welcome pages. User explicitly approved task creation, design and implementation in this session.

## Scope and requirements
- Third target is the screenshot's Collaboration notifications, not a new overdue filter.
- Full-width welcome replaces the empty split-pane only after a successful complete empty read, with no selected detail. Loading, errors, partial pagination, search misses, selected/out-of-list details retain their recovery UI.
- Current: title “接下来需要你处理的事”, existing factual empty status, explain receiving work, asking for information, delivering results; primary View participating issues.
- Participating: title “一起推进，始终有迹可循”, factual empty status, explain initiation/participation, handoff history, delivery/acceptance; primary existing New collaboration issue trigger.
- Notifications: title “协作动态，在这里汇合”, current filter's factual empty status, explain assignments/mentions/results and read/archive. Keep Unread/All/Archived navigation and use accurate filter wording, never claim the whole account has no history.
- All: localized expandable getting-started guide based on existing collaboration documentation (usable with zero workspaces); passive clearly labeled example, no demo data written or pretend actions.
- Example case: website release readiness, assignment → information clarification → delivery/acceptance. Each surface emphasizes its relevant moment.
- Shared Web/Desktop implementation; responsive single-column at narrow widths; semantic tokens, existing typography, accessible focus/labels, English and Chinese.

## Acceptance
1. All three successful empty unselected screens show intro, useful action, docs and example.
2. Pending/error/incomplete/filtered misses never masquerade as welcome; selected detail remains usable.
3. No new API/store/dependency; existing creation and navigation boundaries retained.
4. Scoped regression tests, locale parity, lint/typecheck and visual inspection at wide/narrow, light/dark pass or documented unrelated limitations.

## Out of scope
Backend changes, overdue filters, changes to collaboration lifecycle, new tutorials or persistent dismissal state.
