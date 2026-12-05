# Participants A delivery

Approved plan implemented in order T1 → T2 → T3. Final product and independent review pass; no publication, deployment, push or merge performed.

## Delivered behavior

The sole participant entry follows the handler in the shared detail header. Desktop uses a 400px anchored popup; narrow windows use a bottom Sheet. A stable narrow row and fixed minimum trigger height prevent loaded avatars/count from moving content. One lazy protected Query supplies real rows and labelled last-confirmed counts, including unavailable accounts. Roles, self, external identity and availability remain factual.

Workflow keeps sole ownership of invitation, temporary removal confirmation, submission lock, frozen request and recovery. Cancelling removal preserves the real SourceAction form DOM/input and outer dialog. Only a validated participant_removed receipt closes a submitted confirmation; unknown removal recovery GETs the original request without another POST. Source-workspace access can remain independently authorized.

## Verification results

| Gate | Final result |
| --- | --- |
| Core canonical suites | PASS64/64,6files |
| Shared Views regression incl popup/locale/comment/navigation | PASS219/219,8files |
| Core/Views/Web/Desktop typechecks | PASS |
| Scoped ESLint and strict E2E TypeScript | PASS |
| Production Web and Desktop builds | PASS |
| Static design detector | PASS, no findings |
| New real Web journeys | PASS3/3 |
| Expanded real Web visual/layout matrix | PASS12/12;1360/390/320 × en/zh-Hans × light/dark |
| Both requirements and formal result opening/closing displacement | 0px in every cell |
| Actual Electron automated acceptance | PASS1/1,Paper4locale/theme cells,200%,keyboard,motion/isolation |
| Legacy Web/account Desktop | PASS2/2 each |
| S3 governance and Electron drawer | PASS1/1 each |
| Affected four-role workflow + retained states | PASS2/2 |
| Server canonical independent-membership/removal/history/recovery | PASS4tests (pure1 + isolatedDB3) |
| Native macOS OS-coordinate entry/close/menu | PASS, independent CUA observations |
| Optional native-window hold coordinator | FAIL840s release timeout; not a product failure and never counted as PASS |

Full17AC mapping: sibling acceptance task `research/final-check.md`. Raw logs, screenshots, request facts and geometry: `artifacts/qa/participants-a-20261205/`. Earlier failures are preserved with their fixes and later passing proofs. No relevant final runtime test was skipped for a missing password/native gate.

## Changed-file ownership

- `.trellis/spec/core/frontend/collaboration-workbench.md`
- `.trellis/spec/views/frontend/collaboration-detail.md`
- `packages/core/collaboration/action.ts`
- `packages/core/collaboration/operation.ts`
- `packages/core/collaboration/operation.test.ts`
- `packages/views/collaboration/participants.tsx`
- `packages/views/collaboration/workflow.tsx`
- `packages/views/collaboration/collaboration-detail.tsx`
- `packages/views/collaboration/workflow.test.tsx`
- `packages/views/collaboration/collaboration-detail.test.tsx`
- `packages/views/collaboration/run-navigation.test.tsx`
- `packages/views/locales/en/collaboration.json`
- `packages/views/locales/zh-Hans/collaboration.json`
- `e2e/fixtures/collaboration-business-scenarios.ts`
- `e2e/fixtures/collaboration-native.ts`
- `e2e/collaboration-drawer-pointer.spec.ts`
- `e2e/fixtures/collaboration-participants.ts`
- `e2e/collaboration-participants.spec.ts`
- `e2e/collaboration-participants-native.spec.ts`
- `e2e/collaboration-account-desktop.spec.ts`: only22added participant-open boundary assertions; unrelated seed correction retained and excluded from task commit.

## Remaining limits

- Electron evidence uses macOS with actual renderer/preload and controlled Main, not installed production Main/updater or Windows/Linux.
- Narrow input is Chromium touch emulation; list scrolling proves reachable layout, not physical-device swipes.
- Shared backdrop opacity fades remain100ms/150ms under reduced motion; task content animation/Sheet movement is disabled.
- GET-only removal keeps an unresolved intent if the original request never reaches the server; no new resend/discard flow was added.
- The optional hold timed out after direct OS observations. Its ready screenshot exists; no post-release final screenshot is claimed. CUA Escape had no confirmed transition and is not counted; automated keyboard coverage passed.
- Full repository `make check` and unrelated suites were not rerun; selected broad regression covers the affected feature and consumers. No new dependencies, backend protocol, permission grades or production Server edits.

## Final UI

- `artifacts/qa/participants-a-20261205/final/web-desktop-zh-light.png`
- `artifacts/qa/participants-a-20261205/final/web-narrow-zh-light.png`
- `artifacts/qa/participants-a-20261205/final/electron-desktop-zh-dark.png`
- `artifacts/qa/participants-a-20261205/final/electron-200-percent.png`

The final visual verdict is96/pass in `.omx/state/participants-a/ralph-progress.json`. These are real application captures, not the concept HTML.

## Repository delivery

Work commit: `0a2dc92e58377e795cdaa5f35f43628e7c88fdf8` on `codex/collaboration-participants-a`. Only20task-owned files/hunks staged. Other-task fixture seed change in the same E2E file remains unstaged, as do unrelated Core/comment/server/E2E work and original untracked artifacts.

Task-owned APIs, Web and renderer preview listeners are stopped. Synthetic isolated databases and private fixtures remain for reproducibility; existing user previews were not stopped.
