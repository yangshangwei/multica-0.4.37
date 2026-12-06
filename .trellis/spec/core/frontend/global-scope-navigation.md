# Global scope navigation and restoration

## 1. Scope / Trigger

Apply when changing Web/Desktop shell navigation, account destinations, tab
activation, or collaboration scroll/focus. Collaboration is account-owned and
must remain available with zero, pending or unavailable workspaces.

## 2. Signatures

- The shared `AppSidebar` owns the accessible Start work, Collaboration and
  Workspace groups. Platform shells provide workspace-selection callbacks;
  they do not render a separate fixed scope-switch row.
- `AppSidebar` uses `<Sidebar variant="inset" collapsible="icon">`. Icon
  presentation is `state === "collapsed" && !isCompact`; compact Sheets always
  use complete labels for the selected content mode. `SIDEBAR_WIDTH_INSET_ICON` from the generic primitive
  owns both the painted/reserved 64px width and Desktop's remaining clearance.
- `AppSidebar({ navigationWorkspace?, onWorkspaceSelect?, onAccountResume?,
  workspaceListUnavailable?, onRetryWorkspaces?,
  topSlot?, searchSlot?, versionSlot? })` accepts an authoritative directory
  member or null as its navigation preview. Omitted `navigationWorkspace`
  uses the actual route workspace. Selection callbacks receive its slug.
- Core `useModalStore.workspaceIssueCreation` is a nonpersisted
  `WorkspaceIssueCreationIntent | null` with `api`, `sessionScope`, `userId`,
  `workspaceId`, `workspaceSlug`, `originPath` and `targetPath`.
  `queueWorkspaceIssueCreation(intent)` replaces the waiting action;
  `cancelWorkspaceIssueCreation()` retires it. The atomic
  `reconcileWorkspaceIssueCreation(intent, context): boolean` ignores an obsolete
  intent reference, clears an invalid owner/path, and returns true only when
  the current target context consumes the same slot. Context supplies `api`,
  `sessionScope`, nullable authenticated `userId`, full `path`, and optional
  workspace UUID/slug admitted by the real provider and API mirror.
- Core `useSidebarPreferences` persists `groups.work`, `groups.ai`,
  `groups.resources` and `groups.collaboration` booleans plus `navigationByOwner` through
  `StorageAdapter`. `useNavigationGroupDisclosure(group, active)` shares
  active-route reveal and path-local manual collapse between `NavigationGroup`
  and the collaboration directory; it returns `{ open, onOpenChange }`.
- Core `navigationScope(path)`, `resolveScopePath(state, owner, scope, workspaceSlugs?)`
  and `useScopeHistoryStore` own Web's session-lifetime last destinations.
- Desktop `resumeDesktopScope(scope, workspaceSlugs?)` restores via no-argument
  `switchAccount()` or `switchWorkspace(slug)`. `lastWorkspaceSlug` is persisted
  independently of `activeWorkspaceSlug`, which stays null in account scope.
- `NavigationAdapter.isScopeResume?` suppresses a consumed URL anchor on resume;
  `navigationKey?` distinguishes repeated explicit opens of the same URL.
- `NavigationAdapter.isHistoryTraversal?` identifies committed Back/Forward
  returns. It is transient and separate from scope resume.
- `NavigationAdapter.replace(path, { preserveView?: boolean })` allows a caller
  to normalize an alias of the already-resolved resource without replacing its
  mounted view. Only canonical issue URLs currently request this option.

## 3. Contracts

Platform restoration operations consult remembered destinations. Notifications
and task links keep explicit path/query/fragment semantics. Group disclosure
only changes its open state; it never navigates. Do not send a default issue/list
path to a global resume operation.

The shared sidebar header omits the Multica wordmark and its dedicated row.
Keep search and the sidebar toggle available; platform-provided controls and
Desktop drag clearance retain their existing ownership.

In complete navigation, Collaboration appears after AI Team and before Resources
& connections, both in the active workspace and in an account workspace preview.
Without a displayed workspace, it remains available below the workspace picker
and empty/retry state. This visual position does not change its account scope. Its fresh
preference is collapsed, presenting a single quiet heading with a neutral Beta
marker. The heading is one native disclosure button: clicking its title,
Beta marker, unread count, arrow or remaining row space toggles the directory
without navigating, matching the other first-level groups. Entering
a collaboration destination reveals Current handling, Participating and
Collaboration notifications, with
the selected list remaining highlighted when its detail is open. Manual collapse
is still allowed on that full path. The workspace avatar, name and arrow share
one menu trigger; selecting a workspace from that menu opens its destination.

`CollaborationNavigation` owns one protected notification Query observer so
collapsing the directory retains authoritative unread feedback. Its collapsed
heading shows a named count only when known and positive; unavailable counts
are not zero. The notification item is an active native link to
`/account?view=notifications&filter=unread`; collapse removes the child links
while the protected count observer and main notification page remain available.

The “Resume last view” action (“恢复上次浏览” in Simplified Chinese) resumes the remembered
account destination, including selected issue, fragment and scroll, without
selecting an issue again. It appears exactly once after notifications inside
the expanded collaboration directory. Closing the group or switching to
icon-only navigation hides the action along with the other directory children.
It is disabled in account scope to avoid resetting an editor or focus already
there. The disclosure and explicit list links keep their existing behavior.
`onAccountResume` comes from the platform: Web resolves the current viewer's
`resolveScopePath(..., "account")` and calls `useWebScopeResume`; Desktop calls
`resumeDesktopScope("account")` without an explicit path. Web invalidates any
pending workspace lookup at the moment of account-resume intent, before route
commit, so a late directory response cannot replace that destination. Do not substitute
Back/Forward or `accountPath({ view })` for this operation.

The standalone `CollaborationNotifications` link keeps its own query for other
callers. Filtering, exact targets and mounted return restoration follow
[the notification contract](./collaboration-notifications.md).

The title's hover/focus tooltip and shared workbench header explain cross-workspace
scope and Beta maturity in both supported locales. The sidebar plus shares the
group's single neutral Beta marker. The heading and creation entry provide the same
localized `aria-description` independently of the floating content. The heading
has a localized expand/collapse name, one keyboard stop and a coarse-pointer
target; Enter and Space each toggle it once. Child links own account navigation.

The displayed Workspace picker, active-workspace Search and New issue form the
top operation area, in that order. On desktop this area sits outside the
directory scrollport, including in icon mode. Search stays available as a named
magnifier in the icon rail, with a localized shortcut tooltip and no hidden
keycaps consuming width. The accessible Start work group contains Search and
New issue without a visible heading. New issue occupies a full-width row with a
restrained sidebar-accent fill and its shortcut visible in expanded navigation.
AI Chat starts the scrolling directory as a standard navigation row, retaining its native link, selected
state and known positive unread-message count. Both icons remain visible at
expanded widths, including when Chat has unread messages. Inbox and My Issues
follow Chat in the same navigation list without a separate vertical gap. Account previews
reuse those destinations without workspace-owned reads; icon mode retains the
existing My Issues rail link and Inbox menu entry exactly once. The workspace name is
shown once in the picker, with full scope descriptions on both actions rather
than repeated visual captions. The Workspace label is omitted when a named
workspace is available. Keep existing draft indicators and route-owned shortcuts.
Coarse controls remain at least 44px tall; compact Sheets always show full labels.
Search uses the existing workspace search palette and route-owned scope. Account
previews do not mount it. Opening search from a compact sidebar closes navigation
and transfers focus to the real search input; verify focus after the Sheet exit
animation as well as immediately after opening the palette.

Start collaboration is an always-visible plus button beside the Collaboration
disclosure in complete navigation. It is a separate sibling control, never
nested in the disclosure and never toggling the group. The group owns the single
Beta marker. The plus keeps the localized action name and Beta/scope accessible
description, a hover/focus tooltip, the original creation ref and dialog focus
return. In icon-only mode, collaboration creation remains in More navigation.

Select the navigation workspace from the actual route, otherwise the remembered
available workspace, otherwise the first authoritative directory member. A
preview must never populate `WorkspaceSlugProvider`, the API workspace header
or the route singleton. Workspace hooks, pins, search, shortcuts and ordinary
forms mount only under the real workspace route. Cache-only capability
queries in the preview use `enabled: false`. Web scope history is session-only:
an account document reload can fall back to the first workspace; Desktop keeps
its existing persisted `lastWorkspaceSlug`.

New issue opens the existing preference-backed form directly in an actual
workspace. From account scope, its explicit action records a nonpersisted,
target-bound intent in the existing Core modal store and navigates through the
adapter to that workspace's issue list. Only its real `ModalRegistry` consumes
the intent: target path, real provider UUID/slug, live platform workspace mirror,
API instance/session epochs and authenticated viewer must match. Consume the
slot atomically before opening the form, so remounts and StrictMode cannot
replay it. A different committed destination, identity/session teardown, another
modal action or a superseding explicit navigation retires the old request.
Remaining on the original account path during a delayed transition preserves
the request; sidebar unmount alone must not cancel it. Never await `push`, use
a timer/microtask as admission, or install the preview as API workspace identity.

AI Chat is one native workspace-action link to the displayed workspace's existing chat
route; remove its duplicate personal-directory entry. Its unread observer stays
under actual workspace authority and retains the shared unread-message count,
foreground/current-session and floating-window exclusions. Account previews
must not fetch chat sessions. The link's stable accessible name stays AI Chat;
its description includes the full workspace name and a known positive unread
**message** count. Use `sidebar.chat_unread` (English one/other, Chinese other),
not the floating-launcher's unread-chat translation. Zero/unknown retains the
workspace-only description. A numeric child badge cannot substitute for this
description once `aria-label` overrides name-from-content.
Without a displayed workspace, both local actions
remain visibly explained and unavailable; collaboration access remains usable.

Collaboration creation preselects the workspace displayed in the sidebar in
both account and workspace scope; users can switch its source in the dialog.
Pass this source separately from the real workspace-route context used by
ordinary creation. Without a sidebar workspace, retain the creation panel's
existing source selection and recovery. Pending creation/upload recovery still
owns and locks its original source. The ordinary shortcut remains
workspace-scoped. The controlled collaboration dialog returns focus to the
visible Start collaboration button, or to More navigation in icon mode. Shared notifications keep the protected account
Query and original exact links/read/archive flow. Workspace-side realtime owns
notification invalidation only; the account workbench owns issue subscriptions.

Work defaults open; AI Team, Resources & connections and Collaboration default
closed. Legacy persisted groups acquire the missing collaboration default through
the existing boolean merge. Persist only manual boolean preferences, not server data or automatic active-route
reveal. Entering a different child route reveals its group; manual collapse on
the current route remains possible. Clear a path-local manual override when the
path changes: `/agents` collapse → `/squads` → Back to `/agents` must reveal the
active group again, rather than resurrecting the old collapse. Compact sheets close on full-path changes,
including account query-only navigation. Account Help uses `FeedbackModalHost`
from the existing modal registry module; workspace shells use `ModalRegistry`
exclusively, so one feedback dialog is mounted and no workspace modal opens on
behalf of a preview.

Web's route history and scroll/view-state maps are Server/viewer/session-owned.
Changing ownership clears the former identity, including if that identity later
returns. An obsolete callback cannot write into the new owner's state. Account
mementos use `accountRouteKey(fullPath)` to distinguish list/view/filter,
notification and selected issue, removing the fragment;
workspace mementos keep their existing pathname semantics. No server data is
copied into these client stores.

Next may keep the outgoing route mounted after accepting a push. Publish the
new focus intent only with the rendered destination. Otherwise changing a key
on the outgoing anchored detail can refocus it and overwrite its saved scroll.
Next may also commit a query before browser history updates its fragment, or
update the browser fragment while an outgoing query is still rendered. Publish
one matching complete destination; issue-less notification links cannot inherit
an outgoing comment/run/body fragment. Same-destination explicit opens must
still advance the focus key. Shared detail
restores after data readiness on resume, including URLs with run/comment or
section anchors; explicit opens retain anchor focus. Shared-context version URLs
retain their exact meaning; a global resume must not reopen a dismissed dialog.
Back/Forward is a restoration intent too: both adapters set
`isHistoryTraversal: true` while `isScopeResume` stays false. Workbench detail
restoration and anchor-dependent comment/run/submission/memory wiring must use
their combined return condition; replaying the old URL anchor would replace the
saved offset. Fresh explicit links still advance `navigationKey` and reveal
their target. Notification details keep their separate matching
`returnRestorationKey` contract.

The account detail container owns its numeric scroll memento, so opt that
container out of browser scroll anchoring with `overflow-anchor: none`. A cached
read-error banner can remain during restoration and disappear after a successful
background refetch; native anchoring otherwise moves the restored offset by the
banner's height and gap, even when the scroll range still permits the saved
position. Keep this policy local to the account detail root, not the generic
restoration hook or every application scroller. The tradeoff is that later
layout changes in this container no longer receive automatic anchor adjustment;
explicit comment/run/description navigation still owns its deliberate scroll.
Do not compensate with a timer or repeated writes of the saved position.

An issue UUID and its human-readable identifier name the same resource. After
resolving that identity and participation, canonicalization preserves the query
and fragment and calls `replace(canonicalHref, { preserveView: true })`. The Web
adapter uses Next's supported `history.replaceState` integration for same-origin
aliases, keeping its route tree, open picker and pending editor mounted. The
shared provider forwards the option; native SPA adapters keep their existing
replacement behavior. Never request `preserveView` to open a different resource
or workspace. Ordinary `replace` calls still use the platform router.

The shared sidebar remains outside the content canvas and owns both scope
headings. Desktop's toolbar sits in the top 48px with 92px traffic-light
clearance and no-drag sidebar/history controls. Its tab clearance is 136px beside
the 64px icon rail, 200px with a compact Sheet and zero beside complete navigation.
The top sidebar spacer is draggable only beyond the toolbar controls; an icon
rail's narrow spacer is no-drag. Do not reintroduce
a fixed scope-switch row, footer switch, or content-level workspace selector.

### Common icon rail

Large-screen collapse retains New Issue, AI Chat, Collaboration notifications,
workspace selection, My Issues, Workspace issues, Projects, Agents and More
navigation. Settings, Help and the account remain in the footer. Common links
are independent of the complete directory's disclosure preferences; do not
leave opacity-hidden group buttons focusable. Route icons and action handlers
stay under their existing owners. Known positive chat/notification counts remain
visible; unknown counts are not zero.

More navigation uses Base UI dropdown groups/submenus for existing omitted
destinations, retaining the same Iterations/Triage capability gates. Account
creation/current/participating destinations remain available without a workspace.
Workspace resources and Analytics require the displayed workspace. Pin menu
rows reuse resolved PinRow destinations and view activation, return native menu
items before sortable hooks, and do not register dragging/unpinning in the menu.
Empty pins do not create an empty submenu. More marks its current location when
an omitted destination is active, and closes on full-path/workspace changes.

The collapsed web rail owns one reachable toggle on `lg` and larger screens;
page/account content openers are compact-only. Desktop retains its external
window toolbar toggle. `hasExternalTrigger` means an always-reachable shell
control, not a content trigger hidden by a breakpoint. Collapse state remains
nonpersisted and route-provider-owned: Web account/workspace shell remounts may
expand, while the stored expanded width survives. Do not add a collapse cookie
or global preference implicitly.

Resize begins only in expanded noncompact presentation. Folding, compact
transition or unmount cancels live inline width previews without committing
them. Icon content can scroll vertically in short windows; coarse icon controls
retain centered 16px icons in 44px targets inside the same 64px rail. Compact
complete navigation puts its header (search and available toggle) and directory, including
the workspace action row, in one
`SidebarContent` scrollport, with a nonshrinking content wrapper; the footer stays
outside. Fixing a tall compact header outside the only directory scroller can
reduce that scroller to zero height at 200% native zoom. Native popup focus and tooltips
must be verified in production browser/actual Electron, not inferred from CSS
class assertions.

### Creation dialog ownership across breakpoints

Keep `CollaborationCreationEntry` as a stable sibling of `Sidebar` inside
`AppSidebar`. `Sidebar` replaces its desktop subtree with a compact `Sheet`;
placing a dialog inside that subtree unmounts its form when a closed Sheet takes
over. Keep the API/viewer/workspace key and existing creation state under their
current owners so a scope change still resets the form deliberately.

Starting collaboration closes the compact navigation before opening the dialog.
Explicit cancellation, Escape or Close use `CollaborationCreationEntry.onDismiss`
to reopen compact navigation; successful creation closes and navigates without
that callback. `Sidebar.compactInitialFocus` forwards the native Sheet initial
focus option, allowing the reopened navigation to focus its actual Start
collaboration control. Consume the restoration request once and clear it on
route/scope changes; ordinary navigation openings keep the primitive default.

Verify desktop-to-compact and compact-to-desktop transitions preserve the same
draft instance and accessible dialog, explicit dismissal restores keyboard
focus, and successful creation leaves navigation closed. Use the actual
Sidebar/Sheet in the component regression and preserve the original
Web/Electron sidebar and recipient-picker browser assertions.

## 4. Validation / Error Matrix

| Condition | Behavior |
| --- | --- |
| Last workspace is in authoritative directory | Restore its exact page/tab |
| Directory is unknown | Keep remembered path; unknown is not membership loss |
| Last workspace was removed | Use an available workspace, preserving account state |
| Confirmed empty directory | Use existing create-workspace flow |
| Directory load fails | Keep account content and retry available |
| Late directory fetch after navigation/identity change | Ignore it |
| Auth/admin/one-shot/external or malformed path | Do not record as a resumable workspace |
| Explicit account target while already in account | Open target; never replace it with history |
| Resume with old anchor after user scrolls | Restore latest offset without refocusing old anchor |
| Back/Forward returns to a workbench URL with an old anchor | Restore its latest offset using history-traversal intent; do not refocus the old anchor |
| Explicit same-anchor link repeated | Refocus through a new navigation key |
| Resolved UUID becomes its canonical issue identifier | Preserve mounted controls, query and fragment; replace history entry |
| Navigation to another resource | Use ordinary routing; never retain the outgoing view with `preserveView` |
| Account previews a remembered workspace | Render explicit workspace links without installing its identity or fetching workspace resources |
| Account page reload on Web | Use the first authoritative workspace if session history no longer exists |
| Group entered through a child route | Reveal it without persisting an automatic preference |
| Fresh workspace sidebar or legacy preferences without collaboration | Show one collapsed Collaboration/Beta heading |
| Collaboration manually collapsed on its current full path | Keep it collapsed until the heading is activated or the path changes |
| Collaboration collapsed on the notification page | Remove directory child links; retain the Query, positive unread feedback and main page |
| Same-filter/same-issue notification Back/Forward | Retain list/detail/draft nodes and restore the destination's offsets |
| New query commits before the old browser hash clears | Publish its exact target fragment, including an empty one |
| Compact account query changes | Dismiss the sidebar sheet after destination commit |
| Account Help opens Feedback | Render one feedback host; keep workspace-only modals unmounted |
| New issue clicked from account with a displayed workspace | Retain one target-bound intent; navigate before opening the actual workspace form |
| Target navigation is still showing the original account path | Keep waiting; do not open a workspace form or issue workspace reads |
| Target route/provider/mirror and owner all match | Consume once before opening the preference-backed form |
| Different destination, owner/session, modal action or explicit navigation | Retire the waiting intent; a later target visit cannot resurrect it |
| No authoritative displayed workspace | Explain disabled New issue/AI Chat; keep account collaboration available |
| AI Chat entered from account | Navigate to the displayed workspace's native chat route without preview requests |
| Named AI Chat link has positive unread messages | Keep its action name stable; announce the workspace and message count in its description |
| Large-screen navigation collapses | Keep the 64px common rail and More; retain stored expanded width |
| Compact Sheet opens with parked collapsed desktop state | Show labeled navigation for the selected simple/full mode and its original actions |
| Compact header and footer exceed available directory height | Scroll header and directory together; keep the footer reachable |
| Sidebar folds while a resize preview is active | Cancel preview styles; do not write the pending width |
| Web account/workspace shell provider remounts | Preserve stored expanded width; open state follows the new provider |
| More enters a gated resource or pinned view | Keep original capability/identity rules and native exact destination |

## 5. Good / Base / Bad Cases

Good: the whole Collaboration heading toggles its directory in place; an
explicit child link opens its named account view. From a participating detail,
the Workspace heading resumes the displayed workspace. Navigation history
retains the account detail, search, sort and both scroll roots when returning.

Base: first use enters the existing default list, then remembers later visits.

Bad: deriving workspace MRU from object insertion order; treating a failed list
read as an empty account; using window.location as Desktop route authority.

## 6. Tests Required

Core scope-history tests own valid paths, ownership and membership fallback.
Core `sidebar-preferences.test.ts` covers legacy group hydration and manual
collaboration choices. Shared `app-sidebar.test.tsx` owns collaboration's
full-row disclosure, keyboard activation, route reveal, collapsed unread feedback and page
navigation; other groups retain their canonical disclosure regressions.
The Beta browser assertion uses real Tab/Shift+Tab focus and checks the actual
`data-slot="tooltip-content"` floating element's visibility/text plus the title's
accessible description. Base UI 1.3 does not assign a default `tooltip` role;
programmatic focus after pointer input also need not be `:focus-visible`. Do not
change the shared primitive or assume a role merely to satisfy a selector.
Desktop account-tab tests own pointer migration/persistence/pruning and exact
tab/history/memento roundtrips. Platform tests cover workspace mirror clearing,
resume/direct opens, current-scope no-op and delayed Next route commits. Shared
tests own sidebar keyboard/current state, group preferences and anchor/scroll
behavior. `layout/app-sidebar.test.tsx` covers preview query gating, pins and
unread counts, including stable chat names with positive message-count
descriptions and workspace-only descriptions for zero/unknown. Core modal-store tests own one-shot request/ownership/cancellation
matrices, and the shared registry test owns real-provider/mirror admission and
preference-backed form wiring. The session-cleanup regression must prove a
finished login cannot retain a pending creation request.
`modals/feedback-host.test.tsx` and platform shell tests cover
account modal ownership. Production
Web and actual Electron navigation journeys live in
`e2e/global-scope-navigation.spec.ts`; record build identity and exact native
harness scope. Class assertions or JSDOM offsets are not visual/native proof.
That journey also verifies the stacked workspace action rows, shared workspace
menu trigger, independent
collaboration plus, accessible scope descriptions, account-to-workspace ordinary
creation and AI Chat, native
collaboration focus return, and compact sheet dismissal. Preserve its original
account/workspace restoration assertions when adding these interactions.
`e2e/sidebar-icon-rail.spec.ts` owns the focused production Web/actual Electron
rail journey: painted/reserved width, common route links, More/current location,
positive unread, keyboard tooltips/menu dismissal, source-bound creation,
stored width recovery, viewport transitions and native toolbar hit/clearance.
Await an actual visible popup before negative capability assertions or Escape.
Tooltips may retain a closed outgoing popup during a focus transition: select
the open popup for the expected action, not every tooltip mentioning the same
workspace. Retain short/coarse geometry and theme/locale captures separately
from packaged Main/installer claims. The native compact original must activate
the collaboration disclosure and a child link at 450×500 CSS pixels under actual
200% zoom; a zero-height directory hidden beneath the fixed header/footer is a
product failure, not a reason to force-click or enlarge the test viewport.
`e2e/collaboration-notifications-page.spec.ts` adds complete filtered pages,
exact targets, processing and same-issue list/detail return offsets. Assert real
Base UI active-attribute presence and NumberFlow's accessible numeric label;
unit mocks do not define those primitives' rendered DOM.

The browser journey targets the workspace-name heading, never the removed
Workspaces scope button. In compact layouts open the actual sidebar trigger
before selecting a destination and assert that query-only view changes close
the sheet. Before compact captures, await the actual responsive branch, the
sheet's final in-viewport geometry and its finite opening animations. An
attached or visible navigation landmark alone can still be the outgoing desktop
branch or an offscreen sheet in transition; it is not painted layout evidence.
Preserve the same-session exact workspace restoration checks; after
a document reload distinguish Web's directory fallback from Desktop's persisted
workspace pointer. `E2E_PASSWORD_AUTH=1` uses synthetic password registration
and the public onboarding APIs, with isolated-account cleanup; the legacy
email-code branch remains available.

The scope-navigation browser regression injects a failed issue read, resumes the
cached detail at 620, drains earlier handlers, then activates the current error
banner's Refresh control with Enter. Focus it with `preventScroll` so an offscreen
pointer click does not move the offset. Hold that GET, assert 620, and release it
with `route.continue()`. Match the browser response by Request identity and require
200 and completed transport before error removal, painted frames and the same
offset on Web and actual Electron. In the native harness, synthesized
`route.fulfill` responses can surface status 0 even when `route.fetch()` returned
200; that upstream result alone does not prove recovery. A check that finishes
before the banner disappears can pass while the later position is wrong. Retain
the complete detail journeys and their exact restoration assertions.

Web document reloads process the URL's explicit comment anchor; wait for its
actual focus before choosing a screenshot position. Desktop rehydration restores
the persisted account tab with `isScopeResume: true`, so it must not be required
to refocus the old anchor. Keep explicit native deep-link focus assertions and
all screenshot geometry checks separate from reload/memento restoration.

`e2e/canonical-issue-interaction.spec.ts` holds the former canonical route
request, opens the status picker before normalization completes, and verifies
that the original trigger stays mounted and one write reaches the correct issue.
Check Back/Forward and navigation to a second issue before reloading; reloading
first replaces the retained UUID tree and misses that history boundary. Verify
reload persistence separately. Do not hide this race with `networkidle` or a
fixed delay before clicking a visible control.

## 7. Wrong vs Correct

### Sidebar input and recovery contracts

`SidebarProvider` owns the stable sidebar ID. `SidebarTrigger` exposes the
desktop open state or compact Sheet state through `aria-expanded`; its controlled
target must resolve while displayed. The compact Sheet owns a localized header
and explicit 44px close button. Keep its body `min-h-0 flex-1`, and do not reserve
an empty desktop-toggle row inside the compact AppSidebar. Close/Escape restore
the opener, while `compactInitialFocus` still supports collaboration dismissal.

`SidebarRail` is a focusable vertical separator when expanded. Left/Right adjust
10px, Home/End select the 200/360px limits, and the right-side variant reverses
arrow direction. Pointer, keyboard and the `SidebarWidthMenu` presets share
`commitWidth`; explicit preset selection reveals the expanded sidebar even when
the chosen width already matches storage. Preserve drag-cancel cleanup and the
two-shell direct preview writes; do not rerender the whole navigation per move.

`SidebarPinList` freezes only a gesture snapshot. Query data owns the order at
rest. Every terminal path releases the snapshot; a drop reorders the latest pins
by identity so updates during dragging are not lost. A workspace change remounts
the gesture owner. While a pointer drag is active, window blur forwards a
`pointercancel` to the owning document so dnd-kit cancels its actual sensor;
clearing only the React snapshot leaves listeners and pressed state alive.
`SortablePinItem` keeps its named drag handle, navigation link
and action-menu button as siblings. Never spread draggable button semantics onto
the outer list item or nest removal controls inside its link. Keyboard sensors
and Move up/down menu actions complement pointer dragging; ordinary label swipes
remain scroll gestures. Removal restores focus to a surviving control.

Transient detail errors retain cached pin labels and links. Cold failures retain
a localized, focusable retry control during pending retry. Definitive 401/403/404
responses must not expose old protected data, including after a subsequent
transient failure; clear only the exact failing Query snapshot. Preserve view
404 non-deletion for older servers. Successful retry transfers focus to the
recovered link only when the removed retry control still owned focus. Main
navigation, group headings, pin controls
and sidebar popups support compact and `any-pointer: coarse` input sizing without
changing unrelated menus globally.

Regression owners: `layout/sidebar-pins.test.tsx` exercises actual Base UI menus
and dnd-kit sensors; `layout/sidebar-pin-recovery.test.tsx` owns real Query cache
failure/retry protection and focus recovery; `layout/sidebar-accessibility.test.tsx`
owns keyboard resizing and drawer semantics; `layout/help-sidebar-width.test.tsx`
covers Help wiring and stable trigger focus when a preset expands the sidebar.
Do not use the mocked dnd-kit in `app-sidebar.test.tsx` as proof of real gestures.
Compiled browser geometry and synthesized touch supplement these tests; they
do not prove physical Safari or packaged Electron behavior.

Wrong: `nav.push(accountPath())` for the Collaboration disclosure heading and
`nav.push(paths.workspace(slug).issues())` for its Workspace counterpart.

Correct: compose the Collaboration heading with `CollapsibleTrigger`; use the
platform resume operation for the Workspace heading and explicit account paths
for child links. Reuse existing restoration adapters rather than keeping both
application trees mounted or adding a second scroll state store.

Wrong: canonical UUID-to-identifier normalization through Web `router.replace`,
which changes Next's dynamic segment identity and closes an in-use picker.
Correct: use the explicit same-resource `preserveView` option after resolution.

Wrong: opening the ordinary creation modal from an account workspace preview,
or clearing its pending intent on the sidebar's Web route-layout unmount.
Correct: record the owned transient request, use the existing navigation
adapter, then consume only after the actual target workspace provider and API
mirror agree. Session teardown and superseding destinations cancel the request.

Wrong: setting a stable `aria-label="AI Chat"` while leaving its unread count
only in name-from-content children. Correct: retain that action name and include
the localized positive unread-message count in the link's accessible description.


## Simple navigation and favorites

The content mode (`simple`/`full`) is independent of Sidebar width, collapsed state
and compact Sheet presentation. Full is the SSR/client-first default. It retains
the existing complete directory and common icon rail. Simple shows the ordered
personal favorites, More, independent Inbox and collaboration notifications,
existing entity pins and the original footer tools. Content mode does not key or
remount route content or the source-owned collaboration creation dialog.

Navigation mode lives in Sidebar settings inside the bottom account menu.
Simple/Full are native menu radio items styled as a segmented choice, with
`closeOnClick={false}` so selection previews the directory while keeping the
menu open. The current mode has a localized explanation. Both modes expose
Edit simple navigation; Full explains that favorites appear in Simple, without
switching modes. The same submenu contains the existing width presets on wide
layouts. Settings retains its existing preference controls. Mode changes never
discard favorites, change routes, remount drafts or change sidebar width.

Opening the editor closes the account menu and suppresses its final focus. The
editor returns focus to the visible account trigger, or the platform sidebar
trigger after the compact drawer has unmounted. Use real menu radio semantics
for arrow/Enter navigation, not ordinary buttons inside a menu. Escape and outside
click dismiss the account menu normally; Escape closes a submenu before its
parent. Compact and coarse targets remain at least 44px.
The avatar Sidebar settings and Help submenus are opened by click or keyboard.
Their Escape event restores their own trigger before child removal; suppress
delayed child final focus so sibling changes and panel handoffs keep ownership.
Do not rely on a hover corridor to preserve a pointer-selected personal control.
Root Escape restores the visible avatar only after native close completion has
committed if focus was left on body/disconnected content. Reopen, route/session
replacement and surface handoff clear that intent; never steal focus from a
live outside control or use a timeout to repair nested portal cleanup.

`sidebar-navigation.ts` owns stable entry IDs and normalization. The shared
sidebar preference store keeps its existing key/version and groups, adding
`navigationByOwner[JSON.stringify([getApi().getBaseUrl(), user.id])]`. An empty
Web base URL is valid. Workspace ID and session epoch must not enter this key.
The shared hook requires authenticated identity, hydrates in an effect, and
rejects stale-identity writes. Setters hydrate before writing; blocked/corrupt
storage keeps in-memory operation available without a persistence-success claim.
Missing/invalid arrays use the recommended five entries; a valid empty array
keeps only mandatory `myIssues`. Unknown/duplicate IDs are removed. Reset changes
only the current owner's favorites; logout retains these non-sensitive choices.
Separate windows/devices do not have a synchronization guarantee.

`sidebar-navigation-model.ts` owns the catalog, destinations and current-parent
matching. More includes pinned destinations too and exposes searchable one-level
collaboration actions. An unpinned current module marks More without changing
favorites. Account notifications and administration do not select Collaboration.
Workspace capability eligibility is unchanged; disabled and unknown choices stay
stored and are explained in the editor. More/editor never install a workspace
identity or initiate workspace reads from account previews. Cache-only capability
observers subscribe with `enabled: false`.

The actual workspace query holder retains chat unread observation even when Chat
is unpinned; More announces only known positive Chat messages. Inbox and account
notifications are never summed. The collaboration directory retains one account
notification observer across mode changes. Entity pins keep their original API,
ordering and recovery behavior and a stable node key across directory layouts.
Manual group disclosure state stays mounted even when its content is omitted.

Temporary navigation panels close on mode/owner/route changes. They live outside
the responsive Sidebar subtree. Compact navigation closes before a new panel
opens so only one modal focus trap owns input. Focus returns to the actual visible
opener, otherwise visible More or a platform sidebar trigger. Business creation
suppresses the outgoing panel's final focus and keeps its existing owner key.
Panel rows and controls honor `(any-pointer: coarse)` 44px sizing, including
hybrid devices whose primary pointer is fine.

Canonical verification: Core sidebar-navigation/preferences tests own parsing,
owner and storage matrices; the shared hook tests own hydration and stale writes;
model tests own route/capability mapping; panel/editor and settings tests own
native primitive interactions. AppSidebar tests cover query boundaries, stable
business drafts and disclosure state. `e2e/sidebar-display-mode.spec.ts` adds
production Web and actual Electron journeys for persisted choices, unsent comment
node identity, More/current location, compact focus transfer and 200% native zoom.
The existing global-scope/icon-rail/pin recovery suites remain required regressions.
Actual run status belongs in task validation; authored tests alone are not
acceptance evidence or proof of packaged Electron Main/installer behavior.

## Personal account menu and settings panel

`SidebarAccountMenu` presents a clickable identity followed by six visual rows:
Theme, Sidebar settings, Preferences, Keyboard shortcuts, Help and feedback,
and Logout. Theme has three native menu radio items; six visual rows does not
mean six ARIA menuitems. Selection reads the stored `theme`, never
`resolvedTheme`. Await `void | Promise<boolean>` from the existing adapter:
false retains the committed choice and its native error feedback; pending
activation is serialized while focus and the menu remain usable.

`PersonalSettingsPanel({ section, onClose, appearanceSlot, finalFocus })` is a
transient shared Sheet, mounted outside responsive Sidebar replacement even
when closed. Profile, Preferences and Shortcuts open directly without changing
route, workspace, or desktop tabs. Desktop injects its existing appearance
content; shared views import no platform router or Electron APIs. Personal
content works with zero, pending or failed workspace discovery. Only the
extracted `PersonalPreferences` General section belongs here; workspace create
fields and chat configuration remain on the full Settings page.
The panel section strip uses a content-sized, start-aligned tablist inside its
horizontal scrollport, with a full-width minimum. Do not center overflowing tabs
inside a forced-width list: this clips the first label beyond the reachable
scroll origin at 320px. Native keyboard focus and scrolling must reveal the
first, selected and last tabs without shrinking or clipping their labels.

The panel protects profile edits on user dismissal/section change, including
an in-flight change followed by a return to the original value. The detailed
save, unconfirmed-result and session ownership rules live in
[settings recovery](../../views/frontend/settings-recovery.md). Route or
session replacement closes old content immediately. No account settings route,
persisted panel state or global unsaved-navigation blocker is introduced.

`HelpMenuContent` serves both the question mark and avatar submenu, preserving
Menu.Group ancestry for version slots. Documentation and changelog require
the actual route workspace; account previews never supply authority or invented
links. Feedback and factual version information remain available without a
workspace. Width belongs to Sidebar settings, not Help.

Menu-to-panel/editor/feedback transitions close the outgoing menu and compact
navigation and suppress their final focus. Restore to a visible avatar or
visible sidebar trigger after dismissal; width expansion may replace the
original avatar. Shortcut recording and nested avatar dialogs own their first
Escape. Test real primitives and post-animation browser focus, not flattened
menu mocks. `e2e/avatar-menu-c.spec.ts` owns the personal-menu journeys;
`e2e/desktop-appearance.spec.ts` owns native restart/persistence proof.
