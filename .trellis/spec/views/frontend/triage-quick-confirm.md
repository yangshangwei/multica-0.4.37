# Triage quick confirmation

## Scope and trigger

Only the single-item `accept_and_execute` dialog uses this shared Web/Desktop
form. Ordinary acceptance, batch review and intake creation keep their existing
default rules. Mobile and backend offline admission are unchanged.

## Signatures

`createExecutorSelection(fields)` and
`transitionExecutorSelection(state, event, initialAssignee)` in
`packages/core/triage/executor-selection.ts` own one draft identity pair, source
and project epoch. `useTriageExecutionContext(wsId, fields, enabled)` composes
read-only Query data. The dialog submits the existing `TriageActionInput` with
an explicit `accept` or `accept_and_execute` action.

## Contracts

- Selection priority is explicit user selection/clear, initial AI candidate,
  then the current project's literal first configured squad if ready. No search
  for a second ready squad. Applied defaults do not change on background reorder.
- A project change resets only a derived default to the original baseline.
  Default application checks project ID and generation, including A → B → A.
- The dedicated executor picker offers agents/squads only. A human original
  candidate may be retained by plain acceptance or explicitly restored. Clear
  writes both identity fields as null. AI replacement shows a reassignment notice.
- Membership and required target queries must succeed without paused,
  placeholder or error state. Validate returned workspace/project identity and
  redact revoked cached details. Candidate group errors retain healthy rows.
- Assignment validity is separate from execution readiness. Offline/unbound
  valid AI can be selected and accepted without execution. Runtime/resource
  errors alone never invalidate that assignment.
- Squad checks target the leader. Do not use full-roster project configuration
  health as this flow's hard gate. Callable agents with hidden runtime details
  retain the server-reported online path; runtime ownership is not invocation.
- Opening, search, defaults and read retries perform no mutations or resource
  preparation. Default proposal checks do not require a selected target or a
  completed priority field.
- Scheduling retains status, priority, labels, dates and capability-gated
  iteration. Validation opens the disclosure and focuses the actual control.
  Submission disables real controls and closes portals. Dates are planning only.
- Two acceptance buttons share one synchronous lock. A complete uncertain
  request is frozen with its request ID and may only be replayed unchanged.
  Recognized preacceptance failure permits edits; changed intent gets a new ID.
- Keyed dialog sessions invalidate old completion/refresh callbacks. Original
  workspace mutation cache updates remain valid; stale UI side effects do not.
- Accepted/pending, accepted/queued and accepted/failed are distinct. Recovery
  uses the original action ID. A known execution-context conflict exposes the
  formal task for fresh confirmation, never a second acceptance or replacement.

## Validation and error matrix

| Condition | Result |
| --- | --- |
| Valid offline/unbound AI | Plain accept enabled; immediate submission blocked |
| Deleted/archived/denied assignment | Explicit replace, clear or valid member restore required |
| Failed resources, valid references | Plain accept remains possible |
| Required priority or invalid date order | No request; expand and focus scheduling field |
| Transport uncertainty | Lock draft/opposite action; replay frozen request |
| Accepted with no task after failed first start | Original-action recovery may create first task |
| Original action already has task | Recovery returns that task, never creates a second |
| Execution context changed | Retain accepted fact; open formal task to reconfirm |

## Good, base and bad cases

Good: an original human candidate is visibly replaced by a ready project default,
then accepted without executing if the user chooses the secondary action.
Base: ordinary acceptance preserves its existing no-default/no-execution behavior.
Bad: an offline default silently becomes the second project squad, or a failed
request is retried with a new request ID because the draft refreshed.

## Tests required

Pure precedence and project-generation matrices belong beside the core reducer.
Hook tests cover current query authority, independent proposal readiness and
hidden runtimes. Views tests mount the real picker for search, keyboard, focus,
clear/restore and payload wiring; do not mock away the entire field surface and
claim selection coverage. Submission tests cover frozen replay and stale session
callbacks. Real API and guarded native Electron journeys assert zero execution
on open/plain accept and one on enqueue/replay. Use only owned fake runtimes.
Acceptance evidence and limitations belong in the task report.

## Wrong versus correct

Wrong: derive `canAccept` from `canExecute`, or accept a retained membership role
after its Query fails. Correct: independently validate current references and
the required execution prerequisites, retaining a real plain-accept exit.
