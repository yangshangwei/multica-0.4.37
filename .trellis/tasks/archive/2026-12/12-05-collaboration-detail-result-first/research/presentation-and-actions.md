# Presentation and action ownership research

## Baseline and boundary

- Read on 2026-12-05. Actual checkout HEAD observed during research: `b7acfb6608` (the dispatch mentioned `7a01aa4533`; the checkout advanced before this read). `git diff --name-only` was empty at the observation, with many unrelated untracked artifacts. No production file was changed.
- Scope: planning for the user-selected Scheme A. At the first ready successful detail read, only `pending_acceptance` selects current-delivery-first order; every other stage selects requirements-first. Freeze that content order for the current detail identity while state/actions stay current. A fresh mount or changed detail identity selects again. Closed status never proves acceptance.
- Source paths/line numbers below refer to the files actually read at this baseline. Recheck anchors before implementation if the shared checkout advances again.
- This document owns research only. No task-start command, implementation, tests, or application mutation was performed.

## Existing authority and stage matrix

`packages/core/collaboration/presentation.ts:8` is the authoritative derivation. Reuse it; do not introduce a second stage or permission model in Views.

Definitions used by the implementation:

- `writable`: `human_delivery_version === 1` AND non-null `write_context`.
- `creator` / `handler`: case-insensitive viewer identity equality with the respective account.
- `closed`: status category is `done` or `cancelled`.
- `managedBlocked`: `information_workflow.managed === true` AND category is `blocked`.
- Current and latest are separate facts: `delivery.current ?? null` versus `delivery.latest ?? null`.

Stage checks execute in this exact order (`presentation.ts:24`):

| Priority | Condition | Stage | Scheme A initial reading order after header/current-work guidance |
| --- | --- | --- | --- |
| 1 | Category `done` | `completed` | Requirements → retained result and any recorded decision → history → discussion |
| 2 | Category `cancelled` | `cancelled` | Requirements → retained result and any recorded decision → history → discussion |
| 3 | A current information request exists OR `managedBlocked` | `waiting_information` | Current information guidance/action remains prominent; requirements → retained delivery → history → discussion |
| 4 | Current submission evidence is `available` | `pending_acceptance` | Current delivery, basis and eligible review actions → requirements → history → discussion |
| 5 | Any other current submission exists OR category is `in_review` | `legacy_review` | Requirements → retained/legacy delivery and factual evidence warning → history → discussion |
| 6 | Otherwise | `working` | Requirements → latest retained delivery, if any → history → discussion |

The stage is a presentation fact, not authority to accept. In particular, the `pending_acceptance` stage check alone does **not** check viewer role, status category, lifecycle, or decision. Preserve `canAccept` for the acceptance action; do not expose it merely because the result is frontmost. For a pending-stage projection with no valid acceptance authority, retain factual guidance and the existing capability-filtered actions.

### Exact actions relevant to this redesign

All workflow actions below require `writable`; `discuss` requires only `capabilities.comment === true` (`presentation.ts:34-54`).

| Action/fact | Additional current conditions | Placement rule |
| --- | --- | --- |
| `canAccept` / acceptance `complete` | Creator AND handler; not closed; no current information request; category `in_review`; `complete === true`; current evidence available; current decision null; current lifecycle equals issue lifecycle (`:19`) | In `pending_acceptance`, the sole acceptance trigger belongs beside that exact current result. |
| `canSelfComplete` / self-completion `complete` | Creator AND handler; not closed; not managed-blocked; no request; no current submission; `complete === true`; for `in_review`, delivery support must explicitly report `current: null` (`:22`) | Keep the existing working/legacy workflow location and “Record result and complete” semantics. Never move it into a historical result as an acceptance action. |
| `return_acceptance` | Not closed; not managed-blocked; creator AND handler; no request; non-null current submission; `return_acceptance === true` (`:39`) | Move beside current delivery only in pending stage. Legacy-review return stays in the ordinary workflow. It does not share all `canAccept` conditions. |
| `submit_acceptance` | Not closed; not managed-blocked; handler; no request; capability true; current absent or evidence unavailable; excludes creator-with-no-current (`:40`) | Keep in ordinary workflow; preserve result/basis authoring and existing draft behavior. |
| `return_information` | Not closed; actual request exists; viewer is its recipient; capability true; absent information-workflow projection OR `actions.return.available === true` (`:35`) | Highest-priority action, including while a delivery is retained. Never replace it with acceptance. |
| `repair_information` | Not closed; managed-blocked; creator OR handler; edit capability true; `actions.repair.available === true` (`:37`) | Second-priority action. Retained result does not grant review controls. |
| `request_information` | Not closed; handler; capability true; absent information-workflow projection OR `actions.request.available === true` (`:42`) | In pending stage it may join the current-result review group, as Scheme A shows. Else keep existing placement and nested-request behavior. |
| `transfer` | Not closed; not managed-blocked; no current submission; capability true (`:43`) | Retain existing group/menu; never a bypass around a current submission. |
| `change_status` | Not closed; not managed-blocked; no request; no current submission; capability true (`:44`) | Preserve start-work and legacy correction paths. |
| `reopen` | Closed; creator; capability true (`:50`) | Remains ordinary workflow; reopening does not make the latest historical result current. |

Other actions remain unchanged: invite needs non-closed plus capability; edit/structure/iteration use their own capabilities; cancel needs non-closed creator; remove and leave use their capabilities. Workflow additionally requires source-structure data for source-structure/iteration actions, and participant removal has its dedicated creator/read/current-roster guard.

Primary-action precedence is exact (`presentation.ts:56`):

1. `return_information`.
2. `repair_information`.
3. `complete` for `canAccept` OR `canSelfComplete`.
4. Legacy review: return current result if allowed.
5. Legacy review with creator and no current result: change status if allowed.
6. Handler in backlog/todo: change status/start work if allowed.
7. Handler: submit result if allowed.
8. Discuss if allowed; otherwise none.

Do not simplify this to “initiator accepts, handler submits.” Initiator acceptance also requires current handler ownership, and information handling supersedes review.

## Current component and interaction boundaries

| File anchor | Existing responsibility | Implication |
| --- | --- | --- |
| `packages/views/collaboration/collaboration-detail.tsx:157` | Derives presentation for result preparation and composes scoped detail | Own reading order and section identities here. |
| `collaboration-detail.tsx:181` | One `CollaborationWorkflow`, keyed by stable viewer/server/issue identity, with `renderHeader(participants)` | Keep this one owner mounted at a stable position. |
| `collaboration-detail.tsx:199` | Supplies information discussion using Workflow callbacks; conversation is hosted in discussion | Preserve information placement, readiness and callback ownership. |
| `collaboration-detail.tsx:217` | Supplies already-loaded unresolved-discussion summary | Reuse summary; do not refetch or introduce an acceptance condition. |
| `collaboration-detail.tsx:233` | Requirements, restricted rich content and reference-file opener | Keep `description` anchor, full content and auxiliary opener. |
| `collaboration-detail.tsx:237` | Delivery navigation/restoration callbacks and auxiliary-close-before-focus | Preserve these when reordering content. |
| `packages/views/collaboration/workflow.tsx:69` | Derives stage and actions | Owns action selection/eligibility, not DeliveryPanel. |
| `workflow.tsx:99` | Pending drafts and the one human-action mutation | Must remain the only mutation/controller for relocated controls. |
| `workflow.tsx:116` | Intersects derived actions with current capability/data checks; picks one primary and at most two secondary controls | Partition existing authorized actions for placement; do not create a second allowed-actions list in Detail. |
| `workflow.tsx:147` | Unknown receipts/storage failures/mutations/uploads/removal lock controls | Result-local buttons inherit exactly this lock. |
| `workflow.tsx:175` | `select(action, opener)` records actual opener, restores retained form after discussion and clears only new-selection state | Relocated buttons must call this function with their actual element. |
| `workflow.tsx:197` | Feedback and original-key recovery | Keep independent from result/history visibility. |
| `workflow.tsx:299` | Single named Dialog, focus return, keep-mounted discussion visit | Remains owned by Workflow. |
| `workflow.tsx:331` | Frozen form baseline and original intent | Layout changes cannot retarget an open form. |
| `workflow.tsx:459` | Exact current-submission equality, stale-baseline checks and form readiness | No direct lifecycle mutation from the delivery card. |
| `workflow.tsx:679` | Completion-authorization disclosure and recovery | Keep mounted and discoverable after server-required refusal. |
| `packages/views/collaboration/delivery-panel.tsx:23` | Currently renders `current ?? latest` | Must distinguish these in heading/status; latest alone is never “本次待验收.” |
| `delivery-panel.tsx:25` | One lazy bounded history query | Preserve query ownership; do not mount two DeliveryPanels to obtain two layouts. |
| `delivery-panel.tsx:66` | Shared immutable submission record, reused inside decision dialogs | Keep action controls out of this reusable record; historical rows and dialog copies must not gain review buttons. |

## Recommended minimal composition interface

Use **already-rendered slots on the two existing owners**, following the existing `renderHeader`/`information` composition style. Avoid a new controller hook, Context provider, DOM portal target, or action registry.

Conceptual addition to `CollaborationWorkflow`:

```ts
renderLayout?: (slots: {
  workflow: ReactNode;
  deliveryActions: ReactNode | null;
}) => ReactNode;
```

`workflow` is the already-rendered existing workflow section, including its information slot, personal-work content and single Dialog. `deliveryActions` is an already-rendered, optional review group created inside Workflow with its labels, lock state, eligibility and `select` closures. It contains the existing `CollaborationNextStep` guidance and eligible review triggers for the pending result. Workflow also chooses the sole active feedback/recovery location described below. Neither slot grants authority or submits anything.

Workflow returns its existing participant-aware header, then either `renderLayout({ workflow, deliveryActions })` or its current default workflow node, then the existing removal confirmation. The embedded/source-workspace path does not supply the render prop and retains its existing layout and one-modal lifetime.

Detail supplies a stable callback layout containing the workflow node and its own auxiliary/requirements/delivery/discussion nodes. DeliveryPanel accepts one optional `actions?: ReactNode` slot directly below the **current** record, outside `CollaborationSubmissionRecord`; it must not render that slot beside a latest-only result or any historical row.

Placement rules:

- Only full-detail `pending_acceptance` with a current submission activates result-local review composition. Stage remains independent of the viewer's right to act.
- Populate review controls only from Workflow's existing `available` set: acceptance `complete` additionally uses `state.canAccept`; `return_acceptance` and `request_information` keep their independent current gates. `complete` with `canSelfComplete` never enters this group.
- In review mode, remove the relocated controls and guidance from the top workflow summary so every trigger appears once. Do not promote an unrelated secondary action to a new primary just because the acceptance button moved. Retain More and other actions in the workflow area.
- If there are no eligible review actions, show factual waiting/unavailable guidance only. Do not create an enabled or disabled fake acceptance button from the mockup.
- Keep discussion advisory near the review group, using the existing supplied summary. Keep its copy and partial/unavailable coverage semantics. The dialog retains its own advisory and close-before-navigation behavior.
- When its dialog is closed, place the sole feedback/recovery block outside disclosures near the current action: in the result footer while that review group is current, otherwise in the ordinary workflow action area. Recovery must remain reachable if the current result or review eligibility disappears; it cannot depend exclusively on `deliveryActions` being non-null.

Why this interface: Detail decides where content goes, Workflow renders and owns its own controls, DeliveryPanel merely receives a view slot. There is no bridge state, mutation duplication, portal readiness race, or exported `select` API. This is a bounded composition change, not a broad `Workflow` hook extraction.

Scheme A places requirements between current delivery and history. Select a second narrow, already-rendered layout slot on the **single DeliveryPanel owner**:

```ts
renderLayout?: (slots: {
  current: ReactNode;
  history: ReactNode;
}) => ReactNode;
```

Detail supplies the same keyed requirements node through this callback in **every** stage. On the first ready successful detail read, select `[current, requirements, history]` for pending acceptance and `[requirements, current, history]` otherwise, then freeze that order for this detail identity. The callback remains mounted regardless of subsequent stages. Keep `description` on requirements and `delivery` on the current/retained delivery section, and keep the exact `delivery-{submissionId}` record anchors within the one query owner's search root. The owner can use a neutral root for navigation queries; do not label a wrapper containing requirements as though it were only a delivered result. Standalone DeliveryPanel callers retain their current default layout without this callback.

This requires only composition props on the two existing owners. Do **not** also add an `afterCurrent` slot that moves requirements between unrelated parents, duplicate DeliveryPanels, split the history query into a new controller, or store rendered nodes in state. Discussion remains outside this reordered group at its existing stable position.

## Action-root refs and single feedback ownership

The selected slots can place `deliveryActions` outside the existing Workflow `section` DOM node. The existing fallback `section.current?.querySelector("[data-workflow-recovery]")` at `workflow.tsx:248` and `:306` will then miss a valid result-local recovery control. Keeping that lookup unchanged would strand keyboard focus when the original action is disabled by an unknown receipt.

Required ownership adjustment:

1. Workflow owns one explicit `recoveryControlRef` for the first active original-result recovery button. If multiple retained drafts exist, bind it to the first rendered recoverable request deterministically; do not assign the same ref to every mapped button.
2. Workflow owns a stable `actionRootRef` on an always-mounted, focusable neutral wrapper that contains the rendered layout and its exterior controls. Its scope covers both the ordinary workflow section and result-footer slot, without assigning a misleading Workflow region label to all reading content. Do not use the old narrower section as the only root once exterior controls can live outside it.
3. Dialog dismissal/final focus resolves: the actual original opener if still connected, within the active owner's action root, visible and enabled; otherwise the explicit active recovery control; otherwise the stable action-root fallback. Preserve the existing suppression while deliberately navigating to discussion or when the owner loses scope/access/visibility. Menu actions still return to the persistent More trigger. Removal confirmation uses the same explicit recovery/root fallback after its own original-opener checks.
4. The dialog itself remains portaled through the shared primitive and uses its own `dialog` ref for heading focus, dismissal-origin checks and form containment. Exterior controls belong to `actionRootRef`; dialog controls belong to `dialog.current`. Do not replace these scoped checks with a document-wide query or assume the portaled dialog is a DOM child of the exterior action root.
5. There is exactly **one mounted active feedback block**: inside the removal confirmation while it owns the action; otherwise inside the visible Workflow dialog; otherwise exterior near the current action. A keep-mounted dialog hidden for discussion keeps its form/draft but receives no second feedback instance. Only the active feedback location attaches `recoveryControlRef`; stale/hidden copies cannot overwrite it.
6. When a review footer is no longer eligible, move exterior feedback to the ordinary action area before returning focus. Recovery still queries the same pending draft key, even if ordinary action controls are disabled. Do not duplicate the mutation/controller or reconstruct its selection outside Workflow.

Compute action placement once from the current existing authorized set. A relocated primary/secondary trigger must be absent from the top action group and More; do not display two copies, promote a new unrelated primary, or duplicate `CollaborationNextStep` guidance. The detail layout callback itself always runs; current visibility changes its supplied action nodes, not the controller identity.

Embedded/source-workspace callers do not opt into either full-detail layout composition. Preserve their existing default rendering, forwarded dismissal/busy callbacks and single source-modal owner; the ref improvement must not add an exterior modal or change their original request behavior.

## Component identity and current reading position

- Never conditionally render two `CollaborationWorkflow` instances (“review” versus “working”). Keep the current `workflow:${identity}` key; do not include stage, current submission ID, revision, breakpoint, or callback identity in it.
- Keep the single DeliveryPanel and its history query mounted across refetch/stage changes. Never choose a layout by mounting separate full panels.
- Select a local presentation-order value only after the first ready successful detail projection. Do not initialize it from missing/pending data, and do not reset it for refetches, background stage transitions, action completion or breakpoint changes. Reset only at a fresh detail mount or changed server/viewer/issue detail identity. This is component-local presentation state, never a persistent store or server-state mirror.
- Use stable semantic keys for `current`, `requirements` and `history` under the same parent; discussion remains a stable sibling outside that group. The DOM order must match visual/keyboard order; CSS `order` alone is insufficient.
- Keep both full-detail layout callbacks mounted in every stage. Keep requirements inside the same DeliveryPanel callback. Do not conditionally switch between default and callback layouts after the first render, and do not remount any editor, comment composer, Q&A form or open Workflow form.
- Stage changes from polling are not navigation. The frozen order prevents background block reordering; do not add scroll-compensation machinery or call `focus()`/`scrollIntoView()` solely because the stage changes. Content, status labels, current-versus-latest facts and action permissions always refresh normally. A working-origin view can therefore gain eligible pending-review controls in its still-second delivery section; reopening the detail freshly selects pending-first order.
- Honor existing fresh `description`/submission/comment/information anchors, auxiliary-close-before-focus, and repeated opens. History traversal/scope resume restore their saved position rather than replaying anchors. Frozen reading order never suppresses an explicit requested anchor.
- If the reading anchor disappears after an applied action, retain focus according to the existing dialog-opener/recovery fallback. Do not auto-scroll to a new result or imply an unrequested navigation.
- Keep form baseline and selected submission frozen through the transition. Only the existing explicit “Use current version” control (`workflow.tsx:682`) adopts refreshed observations.
- An unknown receipt locks normal triggers but leaves recovery visible. After visiting discussion, original-key recovery must reveal the same retained form and issue GET against the same key, with no new completion POST (`workflow.test.tsx:813`).

Verify the selected freeze policy at real split-detail widths and the Electron scroll root. Ordinary content-height changes still use existing browser/native scrolling behavior; the policy specifically removes unsolicited structural reorder during a detail visit.

## Existing evidence and required regression additions

Existing canonical coverage to preserve:

- `packages/core/collaboration/presentation.test.ts:28`: self-completion; `:31`: handler start/submit; `:36`: exact acceptance/no transfer or status bypass; `:45`: information priority; `:52`: legacy non-inference; `:58`: authoritative empty review/self-completion; `:62`: reopened latest result remains historical; `:67`: read-only; `:70`, `:77`, `:84`, `:97`, `:112`: managed information/repair authority.
- `packages/views/collaboration/workflow.test.tsx:219` and `:240`: exact accept/return and actual result author; `:368`: self-completion; `:539`: stale revision; `:663`: formal information opens without sending; `:707`: More-trigger focus; `:751`: embedded one-modal; `:784` and `:813`: discussion visit and unknown acceptance recovery.
- `packages/views/collaboration/completion-authorization.test.tsx:126`, `:141`, `:192`, `:205`: lost completion, required authorization, zero-child non-inference, visible retained authorization recovery.
- `packages/views/collaboration/delivery-panel.test.tsx:54`, `:67`, `:108`: exact linked submission, current/history distinction and selected evidence, history failure without hiding current; `:129`, `:141`, `:152`: optional basis, legacy evidence, completed without recorded acceptance.
- `packages/views/collaboration/collaboration-detail.test.tsx:67`, `:106`, `:123`, `:146`, `:348`, `:368`, `:432`, `:481`: exact Q&A and geometry, description anchors, scope/history restoration, composer identity, participant placement.

Add scoped behavior coverage rather than repeating Core's entire authority matrix through DOM tests:

1. On first ready successful read, pending-stage current result precedes requirements; working, information-waiting, legacy, completed/cancelled and reopened latest-only states select requirements-first. Test selected representative initial DOM orders in both locales.
2. Authorized pending accept/return/request-information controls occur once beside current record, open the existing single Workflow dialog, and preserve exact submission IDs. No controls appear on historical rows or a latest-only result.
3. Non-creator/read-only pending detail still shows the current result first but does not gain acceptance authority.
4. Information request with retained current result keeps return/repair action precedence and suppresses acceptance; self-completion remains the existing authoring path.
5. Pending → completed, pending → information and working → pending retain the originally selected section order while current state/actions change immediately. No Workflow/form/history/discussion-draft remount; refetch does not steal focus. A fresh mount/changed issue selects its current stage, and pending/failed initial data does not prematurely lock an order.
6. Unknown acceptance after discussion remains recoverable outside the hidden dialog; GET uses original request ID and POST count stays one. Assert a single active feedback instance and recovery control ref, including when the result footer is outside the old section and when live permissions remove that footer. Final focus reaches the enabled actual opener, explicit recovery control or stable action root as applicable.
7. Browser: real pointer/keyboard opening and focus return from relocated controls; frozen order during stage refresh; explicit anchors and scope/history restoration still work; narrow/short/enlarged-text control reachability on Web and Desktop. Source bridge retains default layout and one modal.

Existing `collaboration-detail.test.tsx:222` hardcodes resources → requirements → delivery → discussion for its fixture. Preserve that expectation for working mode, add pending-specific coverage, and do not simply invert the old test globally.

## Spec conflict, routine decisions and blockers

**Known spec conflict to resolve in the implementation work package:** `.trellis/spec/views/frontend/collaboration-detail.md:158` requires a primary action before main content, and `:169` mandates unconditional requirements → delivered result/decision → discussion. The user-selected Scheme A intentionally changes both for pending acceptance. Update that paragraph in the same implementation change to describe initial stage-selected order frozen per detail identity, live capability-filtered current-result review actions, single feedback ownership and explicit recovery focus refs. Preserve the ordinary workflow action position for other live stages and keep recovery prominent. This research does not edit the spec.

**Routine choices, no further user decision required:** slot names; exact component-local wrapper; whether one presentation-only helper centralizes section order; token-based spacing; labels for current versus retained result; bounded regression fixtures. Use the approved single-column Scheme A, existing components and existing APIs.

**Implementation blockers only if discovered:** the composition cannot retain existing form/recovery identity; protected projection cannot identify the displayed current record; a new history count/version or public API is required to satisfy an expanded design; inaccessible recovery under a new disclosure. None has been demonstrated here. Do not invent new data or weaken authority to make the preview match.

**Scope boundary:** implementation is not authorized in this planning turn. No backend/schema/migration, new dependencies, workflow semantic changes, retrospective acceptance inference, or unrelated cleanup is required by the current plan.
