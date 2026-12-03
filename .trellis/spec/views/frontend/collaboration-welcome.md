# Collaboration empty welcome

## Owners
`CollaborationWelcome({ view, emptyMessage, action, embedded? })` is a presentation-only shared Web/Desktop component. The three variants are current, participating and notifications. It reuses the issue welcome layout and my-issues example styles; it performs no reads, writes or persistence. Examples must be labeled and passive.

## Confirmed empty guards
The workbench mounts the full-width welcome only for `isSuccess`, no next page, no rows, `total === 0`, no selected issue and a blank trimmed search. Error (including failed refresh), loading, incomplete page, populated search miss and selected/out-of-list detail retain their existing list/detail/recovery UI. Clearing saved search can remove the focused search control; recover to the surviving search field or welcome primary action.

Notification welcome requires a successful complete empty current filter with no selected notification or issue. Keep Unread/All/Archived controls and use the exact filter-specific empty message. An empty Unread filter is not evidence of an empty account or first use. The notification list root stays mounted, scrollable and focusable; embed the welcome inside it and remove only the unselected detail placeholder. Final-row read/archive recovery must still focus that root.

## Actions and guide
Current links to Participating; Participating uses `CollaborationCreationEntry` and its real permission/error handling; Notifications links to Current. The creation dialog must remain mounted independently of welcome visibility: a realtime empty-to-populated update or failed refresh must not dismiss an active form. Only the trigger belongs in the conditional welcome. No example creates a task or notification. Native details/summary exposes a localized concise guide based on `collaboration.zh.mdx`, usable with zero workspaces. There is no account-level embedded docs route: `/{workspace}/docs` requires workspace context and root `/docs` belongs to the public docs rewrite. Never invent a workspace slug or a global reader link for this surface.

## Verification
Workbench/notification page tests own gates, action wiring, selected detail and disappearing-control focus; locale parity owns translation keys. Browser harness should render actual shared pages, verify bilingual light/dark at wide and narrow widths, native guide keyboard activation, route actions and no-results/error/incomplete-page preservation. Shared-component browser evidence is not native Electron acceptance.
