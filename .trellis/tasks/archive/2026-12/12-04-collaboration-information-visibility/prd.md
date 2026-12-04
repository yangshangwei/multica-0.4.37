# Collaboration information visibility

## Goal

Participants can read an information request and its corresponding response directly in the collaboration task, and open the exact exchange from its notification without searching activity history.

## Approval and background

- The user reported that yanfa1 and 11052 miss information requests/replies because notification content is not prominent and responses are found through activity history.
- After reviewing three UI alternatives, the user explicitly selected **task-top question/answer card + notification direct reply detail** and instructed implementation on 2026-12-04. This is the approved scope and execution authorization; the discussion-thread alternative is excluded.
- Approved visual reference: `/Users/artisan/.codex/visualizations/2026/12/04/01a23efc-49c7-7b11-ba2a-01387241a1a0/information-flow-designs.html`.
- The existing main detail explains whose turn it is; current request content lives in the details drawer and returned notes in activity/history. Formal request/return actions and explicit notification read/archive operations already exist.

## Requirements

### R1 — Task-top exchange

Display the active information request prominently with its real requester, recipient, content and available time. When there is no active request, retain the latest relevant returned exchange with its original question and actual response. Never match separate rounds by timestamp, text similarity or participant alone. Current and historical content must be distinguishable.

### R2 — Clear next action

Recipients can reach the existing formal information-return action from the card; eligible current handlers can reach the existing request-information action to ask again. Reuse existing authority, status restoration, draft, dismissal and original-operation recovery. Reading does not complete an action and ordinary comments do not return information.

### R3 — Useful, precise notifications

Information-request and information-return notifications show a bounded content preview where authorized. Opening a notification reveals its exact request/return exchange at the task top, including after subsequent rounds. Preserve current explicit read/archive behavior, same-issue drafts, repeated navigation and Back/Forward restoration.

### R4 — Honest and safe presentation

Use existing semantic styling and English/Simplified Chinese translations in shared Web/Desktop views. Preserve long rich text safely; provide loading/error/retry states and factual unavailable/legacy states. Do not leak private previews after access denial, treat unknown data as empty, invent names/content, or label a reply as read/resolved without evidence.

## Acceptance criteria

- AC1: For a yanfa1 → 11052 request, 11052 sees the exact question on the main task without opening an auxiliary drawer and can open the formal return form.
- AC2: After 11052 returns “只需要支持数字就可以了。”, yanfa1 sees the original question and response together, with truthful participants and current next-step guidance.
- AC3: After a later request/return round, opening the earlier notification still shows the earlier linked pair; opening the task normally shows current/latest information.
- AC4: Notification previews contain authorized request/response text; click selects the exact content without automatically marking read or returning/completing work.
- AC5: Same-task notification changes preserve drafts; repeated fresh links focus the target; history/scope returns restore scroll instead of replaying anchors.
- AC6: Missing linkage, old responses, malformed payloads, failed reads and revoked permissions remain safe and factual.
- AC7: Shared components work in both locales, narrow layouts and the existing Web/Desktop navigation contracts; focused automated checks and a visual check cover the approved behavior.

## Out of scope

- Discussion-thread redesign, a new personal information queue, reminders/escalation, or mandatory acknowledgment.
- Changing existing information handoff business transitions, status restoration, ordinary comments or acceptance/completion rules.
- A separate mobile UI, publishing a release, or production deployment.
- Unrelated dirty workspace changes and broad refactors.

## Planning status

Product decisions are resolved by the approved UI combination. Technical research is confirming the smallest existing data and navigation extension; no additional product choice is pending.
