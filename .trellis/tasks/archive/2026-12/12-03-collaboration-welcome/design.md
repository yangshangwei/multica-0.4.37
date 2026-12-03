# Design
Operate mode. Preserve the visual language of MyIssuesWelcome/IssueWelcome: restrained two-column editorial introduction and one bordered product example, generous spacing, semantic tokens, no illustration assets or animation. Reuse issue-welcome.module.css and a small collaboration-specific example style only as needed. One shared CollaborationWelcome with current/participating/notifications variants and an injected action slot avoids duplicated presentation or fetching.

Page owners keep queries, scope, selection and notifications focus/scroll restoration. Workbench welcome gate: successful complete empty rows, known total zero, no selected issue, no active search. Notifications welcome: successful complete empty items, no notification/issue selection; keep list root mounted and focusable to protect read/archive recovery, span columns and suppress unselected detail placeholder while showing welcome inside it. Filters remain visible with their exact empty text. The existing full docs reader is workspace-scoped; there is no global reader route. Use native details/summary to expose concise localized collaboration guidance based on the existing guide, without requiring workspace context. No invented global URL or hardcoded external domain.

Examples use human responsibility and factual collaboration lifecycle, never automatic execution claims. Existing collaboration creation is reused via renderTrigger. No fetch on behalf of the passive example.

Rollback is removal of the welcome component and the two page gates; no data migration.
