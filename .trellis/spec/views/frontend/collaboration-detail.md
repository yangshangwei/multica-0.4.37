# Shared collaboration detail and next action

## 1. Scope / Trigger

Applies to `packages/views/collaboration` on account and source-workspace entries
in Web/Desktop. Preserve the established UI tokens, vocabulary, platform
navigation and restricted rich-content/file rendering. Business state derives
from [Core](../../core/frontend/collaboration-workbench.md) and
[Server delivery](../../server/collaboration-delivery.md), without a Views store
or a second workflow model.

## 2. Signatures

Personal Agent entry, ordinary-issue back link, reviewed result append and returned
comment draft follow [personal development issues](../../server/collaboration-personal-work.md).
Keep exact-request recovery visible even when a mapping exists; opening a draft sends nothing.

- `CollaborationDetail({scope, destination})` composes the current authorized
  issue, workflow, result, discussion and auxiliary panels.
- Its optional `returnRestorationKey?: string | null` consumes matching
  notification history/scope mementos without remounting a same-issue draft;
  undefined preserves normal fresh-link behavior. The complete page contract is
  [account notifications](../../core/frontend/collaboration-notifications.md).
- `deriveCollaborationDetailState(issue, viewerId)` supplies stage,
  primary/secondary actions, current/latest submission, `canAccept` and
  `canSelfComplete`. Every rendered action also requires current capabilities.
- `CollaborationDeliveryPanel({scope, issue})` renders immutable result/basis,
  author/time, decision and protected evidence, with lazy bounded history.
- Full Detail composes `CollaborationWorkflow.renderLayout({workflow,
  deliveryActions})` and `CollaborationDeliveryPanel.renderLayout({current,
  history})`. These are already-rendered nodes, not a second controller API.
  Panel accepts `actions?: ReactNode`; default/embedded callers keep their
  existing composition. `CollaborationSubmissionRecord.primary` changes only
  primary-record typography and the judgment-basis label.
- `CollaborationWorkflow` receives explicit `resultFromComment` preparation;
  `CollaborationCommentComposer` captures a human draft and sends once without an AI preview.
- No execution console, shared resource/authorization/mode control or managed-stage workflow is rendered. Historical run links return safely to the task description. See [human delivery](../../server/collaboration-human-delivery.md).

## 3. Contracts

### Information request resolution time

Use the shared Input with `type="datetime-local"` for the estimated resolution
time and explain the device time zone beside it. Convert a complete local edit
to an ISO instant before preparing the action. Reject invalid calendar dates
and nonexistent daylight-saving times without silently shifting them; do not
add a future-only constraint. The native input owns partially typed segments.
Displaying or focusing a restored request must not rewrite its original offset
or fractional-second precision. Only an actual edit replaces that retained
string; restored intents remount the form. Managed requests keep full metadata
validation, including clearing the required time.

Canonical conversion coverage lives in `information-estimate.test.ts`; the
field and workflow suites cover accessible wiring and original-intent recovery.

### Information request form feedback and dismissal

For a new ordinary request, show the recipient and required information-needed
text. This text states what the recipient must supply; do not ask for a second
unblock-condition description. Keep expected reply time optional in an expandable
section, and use the server's valid default status without an ordinary status
choice. If no valid default exists, expose the status choice instead of guessing.
When a reply time is supplied, send the exact information-needed text as the
unblock condition with the estimate; otherwise omit both metadata fields. This
preserves the existing paired API/storage contract without inventing metadata.
An invalid or partial native time blocks submission even while collapsed, and
collapsing must not unmount or clear its input.

Managed projects still expose reason, condition and estimate with their required
markers. Restored requests with an independently recorded condition expose and
retain their original fields rather than replacing the condition with the note.
Keep original-key GET recovery unchanged. Use neutral missing-metadata copy:
omitting an optional estimate on a new request does not make it an old request.
Describe missing or invalid fields near confirmation for both form modes.

Closing a request-information form with unsent input requires an explicit choice
to continue editing or discard and close. Apply the same guard to the footer,
close icon, Escape and backdrop. Keep the original form mounted while the
confirmation is open, including partial native date segments, and default focus
to continue editing. Successful submission and pristine dismissal do not ask to
discard. Source action containers delegate outer dismissal to the same workflow
guard. An already submitted request with an unknown result keeps its original-key
recovery and may close without claiming that it is an unsent discarded request.
Limit this protection to this workflow; never retain private form state
across task/viewer/server changes or authoritative permission loss.

### Hierarchy and role-specific actions

Information Q&A uses Scheme A: `CollaborationInformationDiscussion` renders a
compact factual notice in Workflow's information slot and portals the conversation
into the task discussion host. Each exact request handoff is an independent
accordion, with the selected/current round initially expanded and historical
rounds collapsed. Do not infer unread state from the latest response. Ordinary
comments remain in their own section. “View this round’s handoff” shows only the
request/return records bound to that card; unknown linkage never borrows another
round's content.

Each Q&A reply carries `information_request_id`. Display the original request,
formal return and ordinary replies in chronological order, accounting for offsets
and sub-millisecond timestamps. Reuse comment controls, attachments and restricted
rich content. Ordinary reply submits a comment only; the explicit formal-return
button invokes Workflow's existing allowed callback/dialog and is present only
on the current request. Do not create a second workflow mutation or silently
hand back on Send. Titles may use the original question excerpt, never an inferred
answer or invented topic. Load history and comments with their protected queries,
preserve partial-coverage wording, and keep exact-request cards for comments whose
original question lies outside the loaded history page.

`useCollaborationDeliveryForm(scope, "comment", { informationRequestId })` isolates
thread drafts; omission selects ordinary discussion. Keep a mounted editor hidden
when collapsing so local editing and upload state survives. Restore pending create
receipts in their owning card even when the original question cannot be loaded;
disable fresh sends in that case, but retain original-key recovery. Detail restores
pending edit/discussion comment identities before splitting them into Q&A and
ordinary lists, so one comment/recovery control never renders in both places.

Readiness includes selected exchange/history and any explicitly targeted Q&A
comment's enclosing card. A collapsed selected card still reports settled geometry.
Revision refresh must not reopen a collapsed card or unmount it by temporarily
forgetting known request identities. Include a late linked comment's information
request identity in Detail's readiness observation before consuming its anchor.
History returns/scope resume suppress fresh thread reveal; fresh repeated links
expand and focus again. Preserve the existing auxiliary-close-before-focus and
same-issue draft ownership contracts. Errors do not retain stale question previews.

Workflow status controls and read-only after-action/fallback summaries resolve built-in keys through `useCollaborationLabels().status(key, customName)`. Preserve custom server names and submitted keys. Do not fetch the source workspace status catalog: external collaborators may lack workspace membership. The shared Select receives localized `items` and uses the existing category StatusIcon; it must retain loading, unavailable-selection, keyboard and original-request recovery behavior. Status-only change/cancel/reopen dialogs use a compact width and trailing secondary/primary actions; result, information and editing forms retain their wider layout.

The labelled task status uses the same source status as the workbench. Present
the derived human stage as next-action guidance instead of giving two different
values the same "Status" label. Workbench rows do not contain delivery or
information-request facts: never infer a pending submission from `in_review`,
or an information request from `blocked`. Participant rows show the viewer's
self marker and factual duties without a duplicate role summary. Guidance must use current capabilities and the existing
`deriveCollaborationDetailState`; a role alone does not grant an action.

Unresolved discussions are advisory, never a completion requirement. Reuse the
detail's loaded thread aggregation near the workflow and in acceptance review;
retain the partial-coverage wording until all comments are loaded. Unknown or
failed reads must not claim zero outstanding discussions. Opening a discussion
from an acceptance dialog closes the modal before moving focus to the thread,
without adding any condition to action availability or form readiness.
If a pending original receipt locks the action after visiting discussion, the
original-result recovery control must reveal the retained form and query the
same request key. Do not strand it behind the discussion-view flag or send a
second completion request.

Explain formal handoffs where users choose them. A result submission goes to
the initiator for acceptance; an ordinary comment is not formal delivery.
Returning a result records a revision decision and assigns the selected person
to revise and submit again. An information request temporarily assigns its
recipient; returning information hands back to that request's requester and
restores the server-selected status. Nested requests return one level at a
time, not always to the initiator. Existing delivery evidence is preserved.

Project completion authorization remains a mounted advanced disclosure. The
issue projection has no authoritative policy-required flag; neither `complete`
capability nor child count can determine whether authorization is required.
Keep active authorization and retained recovery visible. A confirmed
`delivery_completion_authorization_required` refusal must reveal the relevant
guidance and authorization controls. Disclosure never resets a binding or
weakens server enforcement. Cover advisory acceptance, dialog-to-discussion
focus, role/capability guidance, and authorization recovery in shared Views tests.

Use the title and labelled status/current handler/due date before the main
content. On a fresh successful readable detail observation, `pending_acceptance`
selects current delivery → complete requirements → earlier results → comments;
all other stages select requirements → current/latest delivery → earlier
results → comments. Freeze that order for the mounted Server/viewer/API-scope/
issue identity. Refreshes update records, labels, authority and available actions
immediately without exchanging the major reading blocks. Access loss ends that
readable lifetime; a new identity or fresh entry chooses again.

In full-detail pending acceptance, place the existing acceptance/revision/
information controls beside the exact current result, with one primary and at
most two secondary actions. `canAccept` still guards acceptance; stage alone
does not authorize it. Self-completion, information return/repair and legacy
review retain their ordinary workflow position. Keep the remaining current
actions in one portaled More menu. Workflow remains the sole owner of selection,
mutation, frozen form observations, drafts, confirmations and original recovery.
Keep current/requirements/history as stable keyed siblings under the same Panel
parent and retain the Workflow, information and composer lifetimes. Do not use
CSS order or duplicate trees to implement the reading order.

The single Participants entry follows
the current handler in the detail metadata; its lazy roster uses an anchored
400px end-aligned Popover, or a bottom Sheet below the existing 768px mobile breakpoint.
Opening the roster does not move the requirements/result/discussion flow.
Keep the trigger height stable when loaded avatars replace the initial icon;
the snapshot must not move document content. End alignment keeps the right
primary action uncovered in the standard split-detail desktop layout.
Below 768px the participant metadata group takes its own row before the first
read, preventing the wider loaded snapshot from moving subsequent content.
A compact labelled icon toolbar below the workflow opens one right-side auxiliary drawer
for issue information, files, shared context, knowledge, children and activity.
Use the existing Dialog primitive with keepMounted, fixed header/category
navigation and independently scrolling content. It is bounded to 44rem on wide
windows and full width below the small breakpoint. Empty properties belong in
editing; no secondary disclosure stack remains below discussion. Long titles,
names, result/basis and translated controls wrap without horizontal overflow.

### Participant roster and Workflow ownership

`CollaborationWorkflow.renderHeader?: (participants: ReactNode) => ReactNode`
lets Detail compose its existing header around the sole participant node.
Embedded SourceAction keeps its compact disclosure. Participants owns only the
protected lazy query, read-only surface and pending UI handoff; Workflow owns
the existing mutation, locks, frozen removal selection and original recovery.
Never introduce another mutation/controller or mirror the roster in local state.

Before a successful read, show the labelled entry without a count or invented
avatars. Matching-revision successful data may supply two real avatars/initials
and `participants.length`, including unavailable accounts. Describe that number
as the last confirmed snapshot, not online activity. Hide the summary during
refetch, read errors, revision mismatch or denial; do not use Query `isStale`
because this query intentionally has `staleTime: 0`. Cached rows may remain
readable during refresh/error with explicit status and disabled management.
Refresh invalidates the issue subtree so authority and roster align together.
Denied scope hides identities and summaries immediately.

Render one `li` per account with `data-participant-id`, self marker, both creator
and handler duties when applicable, external identity and availability. The
folded `participants.keyPermissions` summary is distinct from
`participants.permissionContext`, which still labels a comment author's
permissions. A source member without participation may retain read/discuss;
never infer read-only access from missing `write_context`.

Full detail's Add uses the existing invite form; embedded disclosures do not
add an invitation that could replace an edited form. Legal removal targets live
in row menus and require the existing creator/capability/write context/current
roster guards plus human-delivery v1. Freeze request ID, target and revision on
explicit selection. Menu close completion then roster close completion hands
off to a Workflow sibling AlertDialog; never nest its lifetime under the roster.
Cancel is initially focused. Closing or crossing the breakpoint cancels an
unexecuted handoff, while already-open forms/confirmations and dispatched
requests retain their identity. A declined handoff must return focus to a live
entry; hidden/changed scopes must not pull focus back to an old page.

Removal explains participation revocation, conditional responsibility return
and possible independent source-workspace access. It makes no retired-execution
or blanket-access promise. Only a validated `participant_removed` receipt closes
the confirmation; failures/unknown results retain local feedback. Once sent,
ordinary confirmation cannot resend; original-result recovery is GET-only for
removal. Feedback appears once, inside the active confirmation or its surviving
Workflow host after close. Preserve the original embedded form selection, key
and DOM while the temporary removal confirmation is open. Cancel clears only
that confirmation; pending submission prevents outer dismissal; success follows
the existing `onApplied`/dismiss path.

Use shared popup visibility boundaries, a localized close, no maximize control,
bounded internal scrolling, reduced-motion overrides and 44px coarse-pointer
targets. Declare native no-drag boundaries on entry and portaled controls.
Local reduced-motion utilities must override the primitive's data-state
animation specificity (`motion-reduce:animate-none!` and
`motion-reduce:transition-none!`). Verify computed animation and transition
property, not a dormant duration alone. Shared backdrops retain short opacity
fades; do not claim every overlay property becomes zero.
`workflow.test.tsx` owns real Query/Workflow/SourceAction wiring, frozen revisions,
response loss, breakpoint/hidden surfaces and retained inputs. Core owns receipt
and recovery matrices; real Chromium/Electron and OS-pointer evidence remains a
separate acceptance requirement, never established by jsdom or concept images.

The top-aligned resource popup must declare `WebkitAppRegion: "no-drag"` on its
`DialogContent`, matching the collaboration creation popup. Its close control
overlaps the Electron account shell's 48px native drag bar; a portal or higher
z-index does not exclude it from native window drag hit-testing. Preserve the
real `DialogClose` wiring and retained lifetime. The component test pins the
no-drag boundary, but native acceptance must click the visible X with OS screen
coordinates and verify the full popup and backdrop disappear. Accessibility
activation, DOM `.click()`, Playwright clicks and renderer input injection do
not prove OS pointer delivery; Escape/backdrop success alone is insufficient.

Preparing a result from a comment copies its current text/file identity into a
separate editable result draft only on an explicit user action. Require basis and
an explicit formal submit; no ordinary comment or preparation performs a handoff.
Exact acceptance pins the displayed current submission. Revision requires a
reason and explicit eligible recipient, defaulting to that submission's author.
For an initiator completing their own task, show one required completion note.
Preserve a separate basis from an older draft and allow edits to it. Use the sole
valid default completion status automatically and expose the picker for multiple
choices or an unavailable selection. Group optional files under one disclosure
and reveal completion authorization when required or being recovered. An empty
submit focuses the note and explains what is missing.

Render legacy/unavailable data factually. Missing decision actor/reason/basis
does not become inferred acceptance. Completed status plus a result without a
linked decision says “No initiator acceptance is recorded for this result.” in
both locales, preserving the R38 management exception. History cannot say there
are no earlier results while `hasNextPage` is true.

### Current delivery and truthful lazy history

Use “Current delivery” only for `delivery.current`; `latest` alone is “Latest
delivery”, retaining its actual decision without implying that a reopened task
was accepted. Preserve full restricted rich content, basis, exact evidence-file
IDs and source-comment links. Current content lives in `#delivery`, requirements
in `#description`, and history in the separate named `#delivery-history` region.
Panel's neutral outer root encloses all three and owns submission-ID lookup;
never query the whole document, where an open decision dialog repeats the record.

`has_history` includes the displayed result and does not prove an earlier result
exists. Keep history lazy: explicit disclosure or a fresh older-submission link
enables the existing protected Query. Unknown, loading, failed and partial reads
cannot become an empty count. Confirm “No earlier results” only after an exhausted
successful fetch with zero other IDs, observed from start to finish under the
same Server/viewer/API-scope/issue/lifecycle/revision/primary-record identity.
Bind that observation to the Query's successful data timestamp and update count;
cached success, manual cache writes, invalidation or a changed observation cannot
certify current absence. A closed invalidated empty state returns to the unknown
entry without eager reading. Errors retain explicit retry and authorized rows.

When confirmed empty text replaces the focused disclosure, transfer focus with
`preventScroll` to the stable named history region only if the disappearing
trigger still held focus. Never pull focus back after the user moved elsewhere.
Earlier records have real author/time/decision summaries, individually expandable
to the complete shared record. Exclude the primary ID and invent no version or
total. Explicit submission links expand both disclosures and the exact row before
using the existing consumed-navigation guard; automatic discovery stops on error
and after ten pages, with manual continuation still available.

### One-action human comments

Comment lists and reply hints share `collaborationCommentAuthor`. Named Agent
comments display the current name plus a textual localized Agent badge; missing,
empty or whitespace-only names display the generic Agent label once. Human names,
avatars and external badges retain their existing behavior. Long names wrap in
both locations; same-named humans remain distinguishable. Do not fetch Agent
details or consult the display summary when granting edit/execute/accept actions.
The public projection and fallback matrix live in
[collaboration content](../../server/collaboration-content.md).

Comment tools retain compact mention and attachment toggles. Typing `@` at the
caret also opens a bounded list below the textarea, filtered by the typed name.
Candidates come only from this issue's authorized participants plus `@all`;
historical AI targets are not selectable. Mouse or arrow-key/Enter selection
replaces only the active query with canonical mention Markdown and restores the
caret before the preserved suffix. Escape dismisses the list; email addresses,
existing mention labels and IME confirmation must not select a candidate.
The attachment picker stays mounted, and retained files/uploads/errors reveal
it; hiding optional tools must never reset the composer or change send semantics.

An ordinary Publish click captures the exact draft UUID, text, parent and selected files and sends once under the verified human-delivery contract. No AI preflight, suppression or target confirmation remains. A lost response keeps its original intent and original-key GET recovery. A new client on an old server remains read-only and preserves drafts; historical execution pending records cannot disable human forms.

### Comment threads, folding and row actions

`deriveCollaborationCommentThreads` (Core, pure) groups the loaded, deduplicated
comments once in `collaboration-detail.tsx`; the header count and the list both
consume that result. A thread is a root plus every loaded descendant, matching
the Server resolution scope. It is unresolved (`pending`) when no loaded member
carries `resolved_at` and at least one member is not deleted. Replies whose
parent is not loaded group under that missing parent id, start at depth 1 and
keep the "View parent comment" link; a loaded parent removes the link.

The list stays one flat `<ol>` of `<li key=commentId>`; thread structure is
`data-depth` (indent capped at 3), a left rule and an optional fold row
(`key=thread:<id>`, `data-thread-fold`). Never nest lists or re-parent rows: a
separately restored comment (`additionalIds`) must keep its component identity
and unsent edit when it later joins a loaded thread.

Folding hides rows with `hidden`; it never unmounts them. A thread that is
resolved when first shown starts folded; an unresolved one starts open. A thread
stays open when it was resolved on this page, when any member has a retained
comment-change or discussion request (the fold button is disabled meanwhile, and
the forced expansion is recorded so the settled result stays in view), or when
its rows were already shown open before an older page re-grouped them. A
`revealCommentId` + `revealKey` intent expands the containing thread during
render, before the parent anchor effect scrolls and focuses; an intent whose
comment is not loaded yet stays armed until it arrives.

Each row has one action line: Reply, reactions and, on the thread's single
resolve host (root when resolvable, else the first resolvable member, or the
member carrying the resolution), Resolve/Reopen. Edit, Delete, history, "Use in
result", per-row resolve and the read-only authority summary live in the row
menu, whose trigger is named `commentActions.more` ("Comment actions" /
"评论操作") — it must stay distinct from the workflow "More actions" trigger
because E2E disclosure helpers select that name page-wide. A deleted comment is
one line (author, deleted notice, time, menu) and keeps its reactions.

Hand focus off from the menu's `finalFocus`, not from the item's click handler:
Chromium keeps the popup mounted for its exit animation and re-focuses it when
the chosen item is removed, so a click-time `focus()` is undone and jsdom will
not show it. Inline forms take focus there; "Use in result" runs one macrotask
after the trigger has focus so the result dialog records the trigger as its
return target. Closing a form returns focus to the row's menu trigger.

The header shows the Server total (absent when not provided) and, when above
zero, the unresolved-thread count as a button that focuses the first unresolved
thread. While another page exists the count uses the "in loaded comments"
wording and the fold row omits its size; "Loaded x of y" renders only beside
Load more. Timestamps are relative within seven days, a localized date after,
with the ISO value in `dateTime` and the full localized time in `title`.
"Edited" (`updated_at` later than `created_at`, not deleted) opens the history.

### Auxiliary discovery, recovery and anchors

Keep all auxiliary panel instances mounted across drawer close and category
changes; hide/inert inactive content so uploads, pending operations and unsaved
memory/knowledge input survive without entering the keyboard/accessibility tree.
Key the entire drawer by Server/viewer/issue identity and unmount on denied access.

Pass the category's `active` state through memory history/version reads,
selected knowledge review and retained proposal source discovery. Inactive
optional observers are disabled, so interval/refocus/deadline/realtime cannot
keep rereading hidden history or candidate bodies. Keep required current-context
and source/target list root status reads for toolbar facts/recovery, and retain
all knowledge projection expiry/erasure. Reopen through current protected reads
without resetting drafts, reopening a dismissed version or refocusing a consumed
selection. Hiding one observer must not cancel another visible consumer's shared
Query.

`CollaborationPanelStatus` reports only ephemeral `{attention, count?}` to stable
callbacks. Errors and retained recovery requests appear in an actionable toolbar
status without opening a modal or taking focus. Attachment count requires a
successful current query; child count comes from the complete ordinary_children
projection. Unknown counts stay absent. Knowledge is paginated and pending
identities are account-wide: never label a page length or global request count as
this issue's total or pending count. Activity query errors also report attention.
Standalone panel disclosures retain their own ancestor-reveal effects.

File reference links open the drawer and become its return-focus target. Memory
and memoryVersion destinations route explicitly into the portaled drawer; its DOM
is outside the detail root. Repeated explicit navigation keys re-open the
requested view; scope resume and Back/Forward history traversal do not.
`CollaborationDetail` combines `navigation.isScopeResume` and
`navigation.isHistoryTraversal` for its normal scroll restoration, anchor
focus guards and the existing comment/run/submission/memory child props.
Both platform adapters deliberately mark history traversal separately from
scope resume; checking only the latter would replay an old URL anchor and
overwrite the saved memento. Notification returns retain their distinct
`returnRestorationKey` owner. Comment/run/description navigation closes the drawer and
nested previews before focusing the main target. Await modal close completion,
replace any queued callback with the latest navigation, and do not focus inert
background content. Panels with nested portals receive `active`; hidden panels
must not open previews or steal focus after async responses. A nested file preview
closes on deactivation; ordinary nested Escape closes only that preview.

Omit a large empty AI console only after supported execution and history discovery
prove there are no meaningful targets/runs/inputs, selected run, error or pending
intent. Existing execution facts skip redundant history discovery; record bodies
stay lazy. Empty current manual execution does not erase historical inputs. An
unavailable history read remains a discoverable factual error, not empty success.

Comment rows deduplicate by exact ID; the main progress stream must not repeat
the same comment. Repeated comment/run/memory navigation uses the navigation
intent key, opens enclosing disclosures, scrolls the real account-detail root and
focuses the target. Scope resume and history traversal restore tab scroll
without consuming a fresh anchor; Server/viewer/issue changes remount scoped forms. Navigation goes through
the shared adapter in both clients.

### Recovery visibility and intentional form focus

A missing initial memory response is not an empty document. Keep the named
`memory` region mounted through loading, unavailable and failed reads, with a
protected-query retry. Render retained memory-request recovery independently
of current memory content; denial still removes protected data. Report attention to the drawer toolbar; in standalone disclosure hosts, open all
ancestor disclosures when a retained operation needs attention.

`CollaborationCommentAttachments` must distinguish no attachment references
(no query/UI) from pending/failed metadata and partially missing references.
Use protected query retry and a factual missing-file notice. Active previews
must derive from currently supplied metadata so removed files cannot retain a
stale open preview. Never use workspace attachment APIs as a fallback.

Workflow actions open a named, scroll-bounded shared Dialog without moving the
underlying detail. The form heading receives focus; closing returns to the actual
button or persistent More trigger. If the original control is disabled by an
unknown receipt, return to the visible original-result recovery control instead.
Mutation feedback and original-key recovery belong inside the open dialog, and
remain outside when it closes.

Full-detail exterior feedback follows the current action area, including when a
current result disappears. Keep exactly one active feedback instance; a form
retained while visiting discussion receives no duplicate feedback. An explicit
recovery-control ref and a stable neutral action-root fallback cover controls
outside the original Workflow section. Return to the live, enabled, visible
original opener, otherwise recovery, otherwise that root; intentional discussion
navigation and hidden owners must not reclaim focus.
Realtime completion can move a focused exterior recovery button from the
delivery footer back to Workflow after dialog focus has already returned.
Its callback ref transfers only focus held by that removed button, through the
existing guarded `recoverFocus`, to the same visible owner's replacement.
If the user has focused another live control, do nothing. A source-comment menu
that remains enabled is still a valid original opener; do not force all unknown
submissions to return to recovery instead.

Source-workspace action dialogs pass `embedded`
and forward `onDismiss` / `onBusyChange` so only one modal owns focus.
Their optional `onApplied: () => void` callback reports a successful original
receipt, including successful original-result recovery, before dismissal. The
source bridge uses it for the success toast after its dialog unmounts. Do not
attach success feedback to `onDismiss`: cancellation also calls that callback.
Failures and unknown receipts never invoke `onApplied`. Keep tests for success,
cancel, refusal and later successful recovery in the source-bridge suite.

Active writes/uploads prevent dismissal. Keep the upload cancellation control
enabled: the form's mutation/receipt lock must be separate from the toolbar and
dismissal upload lock. Retained unknown operations are dismissible and recoverable.
Comment preparation still requires explicit submission; result drafts survive close.
Do not repeat this on a refetch or a keystroke, and do not automatically submit
prepared content. Associate byte-limit errors with each affected reason/result/
basis field; an unrelated field must not become invalid.

Workbench search/sort apply to loaded rows. Show loaded/total and match context,
retain explicit pagination, and let Clear search restore the list without
changing the selected issue. History/comment timestamps use `useLocale()`.

Workflow status-option failures offer `options.refetch()` through the existing
error component in the same form; show loading while the retry is pending and
keep submission gated by successful current status options. Read retry cannot
discard a typed reason/result or send an action POST. Context restore/purge
confirmation is locally bounded to the viewport, with a nonshrinking title and
footer and a scrolling description/reason/error area. Bound the growing reason
Textarea; even a legal 1,000-byte multiline reason must leave both cancel and
confirm reachable at narrow/short/enlarged-text sizes. Keep the original
snapshot/revision and permission guards when resizing the form.

## 4. Validation & Error Matrix

| Condition | UI result |
| --- | --- |
| Stale input during ordinary preflight | Keep draft; no publish |
| Explicit AI targeting | Show impact/target confirmation before send |
| Missing completion note, formal submission result/basis or revision reason | Local validation; no write |
| Exact submission/authority changed | Keep original/refused intent and show current revalidation path |
| Completed result without initiator decision | Factual unaccepted-record caption; no Accepted label |
| Current-only history page with another page | Keep More; no premature absence claim |
| Exhausted same-observation empty history | Replace disclosure with quiet empty text; retain focused-trigger continuity |
| Cached history, invalidation, error or changed observation | No claim of confirmed absence; retain the appropriate read/retry entry |
| Background stage transition | Keep current reading order and mounted drafts; update facts and authority immediately |
| Pending operation in hidden auxiliary panel | Toolbar attention opens the correct recovery panel; no automatic POST |
| Drawer close/category switch | Preserve editor/upload lifetime; hidden content inert |
| Main anchor with nested preview open | Close all auxiliary overlays, then focus main target |
| Empty manual current state with retained history/error | Keep AI entry/history/Stop/recovery accessible |
| Protected Query denial | Remove private content and use existing scoped recovery |
| Repeated explicit anchor versus scope resume/history traversal | Fresh target focus versus saved scroll, respectively |
| Thread already resolved when first shown | One fold row; expanding shows every member and Reopen |
| Thread resolved on this page | Stays open; feedback and Reopen remain visible |
| Retained comment/discussion request inside a resolved thread | Thread open, fold button disabled, recovery controls visible |
| Anchor to a comment inside a folded thread | Thread expands, then the existing scroll/focus runs |
| Unresolved count while another comment page exists | "In loaded comments" wording; never presented as the issue total |
| All comment pages loaded | No "Loaded x of y"; fold rows show their comment count |
| Default information read pending on history/anchor navigation | Wait for settled geometry, including successful no-history |
| Historical information target while another request is active | Retain old pair; current link; no return action for the newer request |

## 5. Good / Base / Bad Cases

- Good: a handler sees Submit result as primary, the initiator sees exact
  acceptance/revision, and an ordinary participant sees discussion; all use one
  shared issue identity.
- Base: encrypted evidence, knowledge source/approval scope, source picker and
  parent lifecycle keep their existing authority and recovery contracts.
- Bad: hide unresolved intent in a collapsed ancestor, show an empty manual
  console despite historical commands, publish changed text after stale preview,
  or infer acceptance from done status.

## 6. Tests Required

The Scheme A regressions stay in the existing Detail/Workflow/Panel suites.
Detail covers initial stage order, first valid data, identity/access resets and
same-visit order/composer continuity. Workflow covers a single exterior action
surface, exact submission binding, single feedback, recovery moving between
footer and ordinary workflow, and dialog return focus. Panel covers actual Query
fetch observations, cached/manual/invalidation/cross-revision boundaries,
focused and already-moved-away empty transitions, collapsed historical records,
scoped anchors, failed-page stop and ten-page/manual continuation. Preserve Core's
canonical permission and parsing matrices instead of duplicating them in DOM.

`collaboration-detail.test.tsx` owns the workbench anchored-history regression:
with `isHistoryTraversal: true` and `isScopeResume: false`, call the existing
scroll restoration with the actual detail container and do not focus the old
description anchor. Keep the repeated fresh-anchor navigation regression too.
`e2e/global-scope-navigation.spec.ts` proves a saved 800px anchored workbench
returns at 800px on production Web and actual Electron, alongside unanchored
620px and query-error recovery. A trace that proves departure at 800px and a new
returning detail explicitly focuses the description at 325px diagnoses guard
replay; do not weaken the expected position or add a delay to hide it.

Views tests own actual happy-path wiring, accessible names/keyboard actions,
captured-preflight edits, distinct AI confirmation, result/basis/decision/history
presentation, participants, ancestor recovery, both locales and repeated anchors.
Use endpoint-routed mocks when history discovery adds an independent Query.
The workflow upload regression covers Cancel upload inside the modal, and the
unknown-result regression covers focus returning to recovery. Core owns pure parsing/action/page/recovery matrices; Server owns transactions
and admission. Do not multiply these matrices through DOM mounts.

The thread grouping/pending/resolve-host matrix lives in
`packages/core/collaboration/comment-threads.test.ts`. `comment-list.test.tsx`
keeps the wiring: one action line and menu contents, fold/expand/forced-open,
hide-not-unmount, reveal, restored-row identity, and the two focus regressions
that run under `closeMenusLikeChromium` (exit animation plus focus loss on
removal). A menu-item focus test without that helper proves nothing about
Chromium. E2E reaches row actions only through
`e2e/fixtures/collaboration-comment-menu.ts`; use `expectCommentMenuWithout`
for absence so the assertion first proves the menu is open, and check a comment
row before opening another modal menu on the page.

`e2e/collaboration-detail-journey.spec.ts` proves the full production Web/actual
Electron human chain, original GET with one POST, source and parent identity,
Chinese self-completion, long/narrow/enlarged-text states and repeated anchor/
scroll restoration. Screenshot capture must wait for fonts/frames/animations
**after** scrolling, and assert the intended heading/content lies within the
real viewport before compositor capture. A screenshot of the previous scroll
position is not delivery evidence. Persist the batched visual verdict and source
hashes. Installed Main, provider execution and native proof require separate tests.

The detail journey uses actual browser zoom: an isolated full Chromium profile's
`chrome://settings/appearance` page-zoom control for Web, and Electron's
`webContents.setZoomFactor` for native. Keep physical/requested viewport, CSS
viewport, DPR and PNG dimensions separate; Web `scale: "css"` captures still
have the requested physical dimensions at real browser zoom. Restore explicit
wide geometry and a known source/account route before the wide-shell scope
restoration scenario; locale reloads do not preserve Web's in-memory source
destination. Narrow participant Sheets hide their background trigger: capture
its stable controls ID before opening, use the popup's real close control and
check return focus only after it closes.

`createJourneyReadTransport` confines synthetic metadata/legacy/no-decision reads
to the task fixture. Validate actual prefetched records with the existing schema
and label the altered projection in evidence. Native's existing global
`onBeforeSendHeaders` hook makes CDP `route.fulfill` responses report status zero,
even when their JSON is readable. Keep that production hook: redirect only the
selected GET to the fixture's loopback HTTP responder with `route.continue`,
exact allowed-origin headers and real 200/503 responses, then close the responder.
Never accept status zero as a successful protected read or weaken the UI warning
assertions. The fixture preserves real formal-file IDs and restores the actual
Server response after every controlled case.

## 7. Wrong vs Correct

Wrong: unmount an auxiliary panel when switching category, or leave its portaled
preview open after hiding the panel. Correct: retain the panel instance, gate
nested overlays with active, and expose recovery through an actionable toolbar.

Capture only after fonts, finite animations and scroll painting settle; verify
main geometry and the intended visible target, not screenshot dimensions alone.

Wrong: nest reply lists, unmount a folded thread, or fold a thread that still
holds a retained request. Correct: one flat keyed list, `hidden` rows, and a
forced-open thread until the request settles.

Wrong: duplicate Server stage logic in Views or automatically submit prepared
comment text as a result.

Correct: use Core's facts and permissions to distinguish a self-completion note from a formal submission with result and basis.
