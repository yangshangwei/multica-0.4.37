---
name: multica-working-on-issues
description: "Use for Multica issue work: human collaboration authority and delivery, project knowledge, triage, PR linking and close intent, linked-PR state, metadata, comment revisions, status side effects, and sub-issue staging."
user-invocable: false
allowed-tools: Bash(multica *), Bash(git *), Bash(gh *)
---

# Working on Multica issues

Product contracts the runtime brief does not fully encode: PR linking vs close intent, linked-PR state, metadata keys, triage admission, status side effects, and sub-issue enqueue behavior.

For building mention links, load `multica-mentioning` instead — not this skill.

Every contract below is traced to source in `references/working-on-issues-source-map.md`. Read the [completion and batch contract](references/working-on-issues-source-map.md#completion-authority-and-partial-batch-outcomes): enforce needs exact human authorization; unknown never retries, skip is unsupported, and batch success is per item. The source map also documents the explicit ordinary completion CLI flow; hints never authorize. Before report snapshot capture, reads, or withdrawal, read [Frozen report snapshots](references/report-snapshots.md): Reporter is GET-only; human writes require explicit original intent. `multica issue budget` is for people only, a workspace owner or admin using their own credentials: the command and the server (403 `budget_forbidden`) refuse agent and task credentials, reads included, so never call it from a task ([why](references/report-snapshots.md#issue-budget-commands-are-for-people-only)).

## Collaboration tasks require their own workflow

Before collaboration delivery, files, recovery or knowledge proposals, read `references/collaboration-workflow.md` (human responsibility, exact-request recovery, retained history; shared AI execution is removed and old credentials cannot fall back to ordinary/human paths). For converted issues, read [Conversion](references/collaboration-workflow.md#conversion): recheck current classification before ordinary writes or execution. For personal development issues, use ordinary issue commands and read [Personal development](references/collaboration-workflow.md#personal-development) before copying handoff materials, choosing a target project, or recovering requests. For server-side knowledge adoption on project acceptance, read [Managed knowledge](references/collaboration-workflow.md#managed-knowledge).

## Triage admission precedes formal issue work

An issue's `admission_status` is separate from its workflow `status`. Only
`not_required` and `accepted` permit formal work. `pending`, `rejected` and
`duplicate` do not; treat unknown admission values as blocked too. Ordinary
issue creation keeps its existing behavior. Explicit manual/CSV triage intake
creates a pending issue, with project/assignee stored only as candidates.

Triage is enabled by default when a workspace has no saved settings. Existing
saved choices, including disabled, are preserved; a human owner/admin can turn
it off in workspace settings. Ordinary issues do not enter triage automatically.

Agents with existing Contributor creation authority may explicitly submit to
`POST /api/triage/items` in an enabled workspace. This does not grant review
authority: accepting, rejecting, marking duplicate, snoozing, reopening, batch
review and CSV import require a human workspace member. Settings require a
human owner/admin. Agent autonomy, task-token owner identity and a human PAT
carrying an agent actor cannot substitute for that human decision.

There is no `multica triage` CLI command. Do not use `issue status`, assignment,
metadata, `--no-start`, lifecycle handoff or execution retries to make pending
work formal. Protected writes return HTTP 409 with `triage_review_required`,
an explanation and issue reference. Report that the issue requires human review
in the workspace's triage view. Safe content/comment access remains subject to
the caller's existing permissions, and a mention made while pending is not
dispatchable later merely because the issue was accepted.

Plain **accept** never starts an agent, even when it saves an agent/squad assignee
and a `todo` status. **Accept and execute** is a distinct human action, checked
against the real assignee and invocation permissions. If admission commits but
execution fails, the issue remains accepted. Only the original human authorizer
may retry that execution action with current permission and unchanged execution
context; the retry returns the same stored task when one already exists. A
changed assignee, squad leader, runtime, project resources or execution content
requires a fresh explicit run decision, not a retry under the old authorization.

Reading or archiving a triage notification does not review the issue. Closing
triage does not erase review history or request identities. Deleted intake/action
results cannot be recreated by replaying their request IDs; a consumed CSV row
likewise retains its original result identity.

Personal Inbox snooze postpones the member's reminder group while updates remain recorded; eligible direct mentions, assignments or execution failures can remind them sooner. It does not admit an issue, change status or pause execution. Personal Inbox pins belong to that member's issue notification group (or individual notification without an issue), survive new notifications, archive/restore and snooze/reminder transitions, and change only Inbox placement — never read state, issue status or another member's Inbox.

## Iteration fields require a confirmed operation

Ordinary issue update and batch-update, including the public Plugin PATCH,
preserve existing iteration membership when iteration fields are omitted. New
issues without these fields are unassociated. While the release gate is closed,
explicit `current_iteration_id` (including null) returns HTTP 428
`iteration_confirmation_required`. Client-written `iteration_rollover_count`
and explicit generic batch/Plugin iteration writes always return 428. Do not
hide these fields in metadata or change the rollover count yourself.

When the release gate and workspace settings both allow assignment, HTTP
`POST /api/issues` accepts a nonnull `current_iteration_id` only with the target's
`expected_iteration_revision`; explicit null creates an unassociated issue.
Creating a done issue into an active period also requires `allow_completed=true`.
This boolean is accepted only with a nonnull target; planned periods and
cancelled issues remain ineligible. It adds no execution beyond the ordinary
issue-creation assignment behavior.
The issue and participation commit together. Ordinary creation retains its
existing active-duplicate 409 behavior; it does not accept a new iteration
operation `request_id`. Normal assigned-agent creation still enqueues once.

Individual `PUT /api/issues/{id}` accepts a membership-only body containing
`current_iteration_id`, the issue's `expected_revision`, optional
`iteration_reason`, and optional boolean `allow_completed`. An actual leave or
switch requires a nonempty reason. A done issue needs `allow_completed=true`
to join an active period; planned periods reject new terminal members. Combining
this body with title, status, assignee or other ordinary edits returns 400; use
separate confirmed writes. Membership changes do not start or stop execution.
Observer agents cannot arrange iterations. I1 remains under implementation;
these server contracts do not imply that its lifecycle UI is released.

Iteration discovery and settings are workspace-scoped. Missing settings default
to enabled, while existing saved choices are preserved. A human owner/admin can
disable iterations through the existing preview-and-confirm flow. Capability
describes implemented support; `atomic_handoff=false` means end-and-start is unavailable.
Enabling settings requires a human owner/admin, a request ID, the current settings
revision and explicit confirmation of the shared planning timezone. It does not
create or start a period. Never treat settings enable as permission to perform
unavailable lifecycle operations.

When available, current human workspace members can create/edit periods and
confirm start, move, end, cancellation and unused-plan deletion through the
workspace iteration APIs. Preview the complete operation, then submit its
unchanged draft and `preview_hash` with one stable `request_id`. A changed
preview/revision needs a new confirmation. Machine issue-assignment authority
does not grant period maintenance authority. When `atomic_handoff=true`, the
same preview protocol can end the current period and start one explicitly chosen
planned period atomically. End/cancel/handoff moves must cover every remaining
nonterminal task; completed and cancelled tasks are released without rollover.
Only human owners/admins may disable the entire workspace, in one confirmed
operation covering all active/planned periods. Never split a too-large operation
into partially completed chunks or turn a management action into execution.

An unknown network result retains the original request ID and exact payload.
Read its operation result or retry that same request; a lookup404 does not
authorize generating a new identity. Successful replay never adds another
snapshot, rollover or notification. Closed snapshots remain immutable after
task changes or deletion. Overdue periods only send authorized in-app reminders;
they never automatically end or start another period.

Triage's optional `iteration_assignment` capability permits human acceptance
with `fields.current_iteration_id`. Acceptance, final project/assignee fields
and membership commit together; a target conflict leaves the item pending.
Plain accept still does not execute; accept-and-execute keeps its single-run
retry contract. No CSV iteration assignment is supported.

Use the workspace period list/detail/issues/events APIs for history. Cursors
belong to one workspace/filter/version; restart paging after `cursor_stale`.
Closed scope and statistics are frozen, while the events endpoint can include
later metadata corrections. Do not recompute historical metrics from live tasks.

For an already submitted iteration operation whose response was lost,
`GET /api/workspaces/{workspace_id}/iteration-operations/{request_id}` reads only
the current authorized actor's persisted result. It needs no payload hash and
can return a deleted object's result. A 404 does not prove the original request
failed: retain the original request ID and intent when reconciling. Removed
members cannot read the protected result.

## PR linking and close intent are two distinct contracts

The GitHub webhook scans different PR fields for linking and close intent.

**Linking** scans the PR **title, body, OR branch** for a routable issue key
(`PREFIX-NUMBER`, e.g. `MUL-2759`). Each match writes an issue ↔ PR link row.
This is the link that `multica issue pull-requests` reads back — but see the
reference-only rule below: a key that appears **only** as a bare mention in the
body is linked yet hidden from that list.

```text
MUL-2759: add built-in issue working skill        # title prefix → links, shown
agent/matt/mul-2759-working-on-issues             # branch ref   → links, shown
```

**Close intent** is stricter and is a separate scan over **title or body only —
never the branch**. It fires only for a key placed immediately after a closing
keyword (`Closes` / `Fixes` / `Resolves`, optional `:` then whitespace). That
adjacency is what sets the link row's close-intent flag, the gate that
auto-advances the issue to `done` when the PR merges.

```text
Closes MUL-2759                                    # links AND records close intent
Fixes MUL-2759
Resolves MUL-2759
Fix login MUL-2759                                 # links only — keyword not adjacent
```

A bare title prefix or branch reference links the PR without closing the issue
on merge; only close intent can advance it to `done`.

**Reference-only links (hidden from the PR list).** A key that appears **only**
as a bare mention in the body — no closing keyword, and not in the title or
branch — still writes a link row, but the row is flagged `reference_only` and
**excluded from `multica issue pull-requests`** (and the issue's right-side PR
list in the UI). This keeps passing mentions like `Related MUL-2759` or
`Follow up in MUL-2759` from surfacing an unrelated PR as if it were working on
that issue. To make a PR show up for an issue, put the key in the title, the
branch, or after a closing keyword in the body — not as a loose body reference.

```text
Closes MUL-2759 in the body                        # links and shown
Related to MUL-2759 in the body (no title/branch)  # links but reference_only → hidden
```

### Default for code-changing issue work

When an issue run changes code in a checked-out GitHub repo, the default handoff
is to open or update a PR before posting the final Multica issue comment, unless
the user explicitly asked for a local-only change or no PR. This is a default, not
an unconditional command: if no code changed, say no PR is needed; if PR creation
is blocked by auth, failing tests, or missing remote state, report that blocker
instead of pretending the run is complete.

Use a routable issue key in the PR title, body, or branch so the webhook can link
the PR back to the issue. If the PR should close the issue on merge, put the key
immediately after a closing keyword in the title or body, for example:

```text
MUL-2759: fix login redirect        # links only
Closes MUL-2759                     # links and records close intent
```

In the final issue comment, include the PR URL when a PR exists. If the task did
not produce a PR because no code changed or the user asked not to create one, say
that explicitly.

## Reading a linked PR's real state

When a step depends on PR state, query Multica's link table — do not infer it
from branch names, GitHub search, memory, or `pr_url` metadata (which can be
stale).

```bash
multica issue pull-requests <issue-id> --output json
```

Returns `{"pull_requests": [...]}`. Each element exposes:

- `number`, `html_url`, `title`
- `state` — the PR lifecycle as a **single enum**, one of `merged`, `closed`,
  `draft`, `open`. There is no separate `draft` or `merged` boolean in the
  response; the server folds them into `state` (merged wins, then closed, then
  draft, else open).
- `merged_at` — non-null once merged; a second confirmation of `state: merged`.
- `provider` — `github`, `forgejo`, `gitea`, or `gitlab`.
- `mergeable_state` — mirrors GitHub (`clean` / `dirty` surfaced; other values
  round-trip as unknown; retained for compatibility).
- GitHub API snapshot fields: `snapshot_available`, `mergeable`,
  `merge_state_status`, `checks_rollup`, `checks_total`, `checks_passed`,
  `checks_failed`, `checks_running`, `failed_check_names`,
  `snapshot_fetched_at`, and `snapshot_stale`. `snapshot_available == true`
  means the feature is enabled and the snapshot matches the PR's current head.
  Only then does `checks_rollup == null` mean "no checks"; false means the
  snapshot feature is disabled, has not fetched yet, or only has an old head.
- `checks_conclusion` — coarse CI compatibility status: `passed`, `failed`,
  `pending`, or `null`. GitHub derives it from the current API snapshot;
  Forgejo/Gitea/GitLab derive it from webhook commit statuses. Backed by the
  provider-appropriate check counts.

So "is it merged?" is `state == "merged"` (or `merged_at != null`); "is it still
a draft?" is `state == "draft"`; coarse CI status is `checks_conclusion`.

If the command returns no linked PRs after a PR was opened, the link scanner did
not observe a routable issue key in the PR title/body/branch — or the only match
was a bare body mention, which links as `reference_only` and is hidden from this
list (see the reference-only rule above).

## Recoverable delegation comments

For attachment-free ordinary delegation, retain one canonical nonzero UUID with `issue comment add <issue-id> --idempotency-key <key>`; this is separate from collaboration `--request-id`.
Inspect `trigger_outcomes` and matching `delegation_receipt`: `recorded` retains explicit agent/squad target/task identities, never completion or an implicit follow-up guarantee. Offline runtimes may queue work to wait; unbound/unusable runtimes are refused. `runtime_observation` is historical, not current availability. Recover with `multica issue comment receipt <issue-id> <key>` under the same actor/originator and current authority; recovery never recomputes that observation.
Unknown or missing receipts never permit reposting or a new key; older servers may ignore the key. Attachments, unkeyed creates and edits remain immediate-only. See `multica-mentioning` for the complete receipt contract.

## Editing an existing comment

Use `multica issue comment update --help` for the command's input flags and
side effects. It takes a **comment ID**, not an issue ID, and requires the
positive `revision` from a fresh, full read:

```bash
multica issue comment list <issue-id> --thread <comment-id> --full --output json
multica issue comment update <comment-id> --content-file comment.md --expected-revision <revision>
```

Read the complete body before replacing it; do not edit from a `--summary`
preview. Authors may edit their own comments; agent authors require a verified task credential, never agent/task header hints. Managing another author's comment requires a human JWT/session or personal access token and a current workspace owner/admin role; task and Cloud credentials cannot borrow that role for edits, attachment replacement or deletion.
A revision conflict returns an error without retrying: read the newest body and merge your change before using its revision. Merely resending with the newer number would overwrite another editor's work.

Changing a dispatch-eligible comment cancels its old in-flight runs and
re-evaluates triggers under the editor's current invocation permissions. Use
`--output json`; match every intended target's type/UUID in `trigger_outcomes`.
`queued`/`coalesced`/`deferred` confirm admission, not completion; blocked, missing or
unknown receipts leave delegation unconfirmed. The CLI warns without failing a
saved write. Do not blindly repost; comment reads cannot recover that receipt.
Existing attachments stay; attach new files with `issue comment add --attachment`.

## Metadata: durable custom state

Metadata is a free-form KV bag of durable issue state. Reading metadata is safe.
Writing a metadata key is a state mutation and should be tied to an explicit
task requirement to record that state for later readers or runs. Keys are
whatever your workflow needs — the platform curates no vocabulary; pick short
snake_case names and reuse them consistently within your workspace.

Never store secrets, tokens, or API keys in metadata.
Not metadata: logs or summaries; runtime bookkeeping such as timestamps,
attempt counts, or agent IDs; or other single-run details such as
files touched and investigation notes — those belong in the result comment.

```bash
multica issue metadata set <issue-id> --key <key> --value <value>
multica issue metadata delete <issue-id> --key <stale-key>
```

`--value` is JSON-parsed by default (bool/number are sniffed); pass `--type
string|number|bool` to force a type.

## Custom properties: typed workflow state

Workspaces may define custom issue properties (Severity, Environment, QA
Status, Reviewer, ...). Properties are the typed, user-visible sibling of
metadata: values are validated against the definition (select options, date
format, http(s) URL, member reference), visible in the issue sidebar, and
addressed by name.

- Read what exists before writing: `multica property list` shows the catalog;
  `multica issue property list <issue-id>` shows values set on the issue.
- Set values by property name and option name — the CLI translates to ids:

```bash
multica issue property set <issue-id> --name Environment --value staging
multica issue property set <issue-id> --name Platforms --value "iOS,Android"
multica issue property set <issue-id> --name Reviewer --value Bohan
multica issue property unset <issue-id> --name Environment
```

- A validation error lists the legal options — fix the value and retry.
- `actor` / `multi_actor` properties (Reviewer, Escalation contact, ...) hold
  workspace members only. `--value` takes a member name, email, UUID, short id,
  or an explicit `member:<uuid>`; `multi_actor` takes a comma-separated list
  (duplicates dropped, order kept, max 20).
- Definitions may include an optional catalog icon for visual identification;
  it does not change the property's type or value validation.
- Agents cannot create or edit property definitions (owner/admin humans only).
  If a needed property does not exist, propose it in a comment instead.
- Property vs metadata: if the value is workflow state a human should see and
  filter by, and a definition exists, prefer the property. Metadata stays the
  free-form bag for durable custom issue state.

## Delivery verification target

Only for a QA or code review run with this runtime heading. Check the assigned resource, commit and tree against the actual checkout. Keep the pinned worktree unchanged. If you cannot verify the version or coverage, report the gap without claiming a pass. Never infer a target from quoted comments.
Post one explicit result comment on the current issue. Describe coverage against each requirement, cite raw results or findings, then end the comment with exactly one matching block below. Keep the JSON on a single line. Replace all sample values with your own observations and the full lowercase commit ID. No blocks on progress updates or ordinary runs.

QA must report the actual command and counts, with the exit code in prose. Use `fail` on failure. A pass requires at least one passing test, no skipped or failed tests and complete coverage of the required checks.
```multica-delivery
{"commit":"<commit>","verdict":"pass","command":"go test -count=1 ./retry","passed":2,"failed":0,"skipped":0}
```

Reviewers use `fail` with stable open IDs in `must_fix` and give locations and reproductions in prose. Only list prior IDs actually verified fixed in `resolved`. Use empty arrays if none. A revision change alone never resolves a finding.
```multica-delivery
{"commit":"<commit>","verdict":"pass","must_fix":[],"resolved":["F1"]}
```

## Status changes have server side effects

A status change is not cosmetic — the server enqueues or skips agent work based
on it. The contracts below apply to formal issues after the triage admission
boundary above; a pending issue cannot be admitted by changing its status.

A workspace may define custom statuses beyond the seven built-ins; when any
exist, the runtime brief's Available Commands section lists this workspace's
catalog. A custom status inherits its category's behavior in full, and each
built-in key below is also the name of its category — so read these bullets as
category rules. Two writes are literal-key exceptions, not category rules: the
failed-task rollback below writes the literal `todo` key, and a merged PR with
close intent writes the literal `done` key.

- **`backlog`** parks an agent-assigned issue: the assignee is set but no task
  fires. Moving `backlog → todo` (or any non-done/non-cancelled status) enqueues
  the assigned agent then.
- **`in_progress` / `in_review`** are explicit status writes. Follow the
  runtime workflow within your role and current permissions. Start work on
  the requested deliverable in `in_progress`, record blockers as `blocked`
  and move to `in_review` only when the whole deliverable awaits acceptance.
  Keep partial work in progress. Pure discussion or advice changes no status.
  Decide by what the issue asks for, not the trigger, lifecycle or assignee.
  In a gated project, submit only the verified candidate. Stale CI refreshes once on submission or acceptance. Follow the refusal’s recovery action. Recheck any changed head and never self-accept.
  Squad leaders: dispatching members is not delivery — a dispatch turn
  leaves the parent `in_progress`, and it moves to `in_review` only when a
  later re-trigger confirms the overall goal is met.
- **`in_review`** records delivery awaiting acceptance; moving to it is an
  explicit mutation. A child in `in_review` still awaits acceptance and does not close the stage.
- **`done`** is confirmed by a human or existing integration; status-only CLI done/custom writes first read the non-authorizing hint (`evaluation_key:null`) and only the actual PUT decides success.
- A merged PR with close intent (`Closes MUL-XXXX`) can advance the issue to `done`;
  child `done`/`cancelled` transitions notify the parent only when the stage closes.
- **`cancelled`** is a terminal, user-driven decision to close the issue. Like
  `done`, it starts no new work on the closed issue; a child may close its parent's
  stage. It does **not** stop tasks already in flight (MUL-4465); cancel the running task itself.
- **Failed issue-triggered tasks** may roll an issue from `in_progress` back to
  `todo` when no active task / retry remains — that is the main server-owned
  status write on the agent-run path.

## Claim ownership without duplicating a run

Assigning an active issue to an agent normally starts a run. When the work is
already underway and the write only records ownership or progress, pass
`--no-start` on every command in that flow — suppressing the assignment alone
does not suppress a later status update:

```bash
multica issue assign <issue-id> --to-id <agent-id> --no-start
multica issue update <issue-id> --assignee-id <agent-id> --no-start
multica issue status <issue-id> in_progress --no-start
```

Before self-assigning, check the target issue's comment history for an existing
claim and any `## Active sibling runs` block (its `run-messages` commands show
work in flight). The server also suppresses a trusted self-assignment when the
exact target `(issue, agent)` pair already has a non-terminal task, but it
deliberately keeps same-agent handoffs to a fresh issue starting runs: cross-issue
serial chains and cross-issue handoff batches rely on that. A triage batch's
ordinary acceptance remains non-executing.

## Sub-issues: `todo` starts work now, `backlog` parks it

On a formal agent-assigned issue, create status decides whether the assignee fires
immediately. A non-backlog status (e.g. `todo`) enqueues the agent at create
time; `backlog` sets the assignee without triggering.

Parallel children — all start now:

```bash
multica issue create --title "..." --parent <issue-id> --assignee <agent> --status todo
```

Strictly serial children — park later steps, promote one at a time:

```bash
multica issue create --title "Step 2: ..." --parent <issue-id> --assignee <agent> --status backlog
multica issue status <child-id> todo   # promote when the previous step is truly done
```

Creating every serial step as `todo` enqueues the whole chain at once.

### Stages: order sub-issues into barrier groups

`--stage <N>` (N ≥ 1) groups sub-issues under the same parent into ordered
stages. The parent assignee is woken **once, when a whole stage finishes** —
i.e. every sub-issue in the lowest unfinished stage has reached a terminal
status (`done`/`cancelled`). Delivery at `in_review` leaves that barrier open.
A completion that does not close a stage is silent
(no comment, no wake). A sibling set with **no** stages is one implicit stage,
so the parent is woken once when the *last* sub-issue finishes — not on every
child.

Human completion/cancellation of a collaboration child uses this same barrier
after commit. Its ordinary agent/squad parent can wake; a collaboration parent
retains its human lifecycle and never starts shared AI. The wake carries only the shared child's identifier
and title, without granting the parent agent access to its private content.
Advancement is agent-driven: the server only detects the closed barrier and
wakes the parent assignee, who then decides whether to promote the next stage's
`backlog` sub-issues to `todo`.

```bash
# Stage 1 runs now; later stages parked until promoted
multica issue create --title "Research A" --parent <id> --assignee <agent> --stage 1 --status todo
multica issue create --title "Research B" --parent <id> --assignee <agent> --stage 1 --status todo
multica issue create --title "Build"      --parent <id> --assignee <agent> --stage 2 --status backlog
multica issue create --title "Ship"       --parent <id> --assignee <agent> --stage 3 --status backlog
```

When both Stage 1 sub-issues finish you (the parent assignee) are woken with a
"Stage 1 complete" comment. Inspect the layout, then promote the next stage:

```bash
multica issue children <parent-id>             # sub-issues grouped by stage
multica issue status <stage-2-child-id> todo   # promote when its deps are met
```

`issue children --output json` reports per-stage `done` counts. A workspace may
define custom statuses beyond the 7 built-ins; a custom status counts as done
here when its category is `done` or `cancelled`, which is what `status_category`
on each child carries. Read `status_category` rather than matching `status`
against the built-in names.

Read each sub-issue's description before promoting and only promote items whose
stated dependencies are met; if a description conflicts with the parent's
breakdown, leave it `backlog` and comment to confirm first.

## Incorrect → correct

PR title (link the issue):

```text
Fix login redirect                  # incorrect — no issue key, won't link
MUL-2759: fix login redirect        # correct — links the PR
```

Serial / phased sub-issues (don't start the whole chain at once):

```bash
# incorrect — all fire immediately, no ordering
multica issue create --title "Step 2" --parent <issue-id> --assignee <agent> --status todo
multica issue create --title "Step 3" --parent <issue-id> --assignee <agent> --status todo

# correct — stage them; Stage 1 runs, later stages park and are promoted as
# each stage's barrier closes
multica issue create --title "Step 1" --parent <issue-id> --assignee <agent> --stage 1 --status todo
multica issue create --title "Step 2" --parent <issue-id> --assignee <agent> --stage 2 --status backlog
multica issue create --title "Step 3" --parent <issue-id> --assignee <agent> --stage 3 --status backlog
```

## References

`references/working-on-issues-source-map.md` maps triage/retry, PR links and close
intent, backlog enqueue, child-done/stage barriers, collaboration parent wakeup,
and issue/metadata CLI contracts to source. Re-derive before relying on exact lines.
