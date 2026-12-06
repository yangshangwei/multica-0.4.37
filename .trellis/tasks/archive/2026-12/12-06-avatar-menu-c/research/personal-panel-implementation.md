# Personal settings panel implementation

Date: 2026-12-06. Owner: native `personal_panel` implementer.

## Boundary and reuse

The existing AccountTab, KeyboardShortcutsTab and extracted PersonalPreferences
remain the content owners. The new `layout/personal-settings-panel.tsx` composes
them in a transient Sheet with an injected desktop Appearance section. The host
stays mounted while closed so an unresolved profile write does not disappear.
No route, workspace provider, durable store or endpoint was introduced.

The implementation gap was the lack of a profile leave contract: unmount used to
cancel the final debounce. AccountTab now registers a narrow save/discard guard;
the existing `useAutoSave.saveNow` still serializes all writes. Explicit close or
section change locks editing and awaits the latest draft, including returning to
the original value while another write is pending. Errors retain the editor and
expose retry or explicit discard. `cancelPending` clears only unissued debounce
and queue work; unmount now also cancels queued work instead of issuing it later.

After 10 seconds the Sheet offers continued waiting or an explicitly unconfirmed
close. A pending-operation set remains in the host. On reopen, profile editing is
blocked while the old write settles, then the existing getMe path reconciles the
authoritative profile before remounting the form. A failed reconciliation has a
retry action. A fresh read during an outstanding write is never treated as proof
of failure. Full route changes close the Sheet without adding a navigation guard.

`personal-settings-owner.ts` captures API instance, credential scope, viewer and
auth status. AccountTab and PersonalPreferences share it. Session replacement
keys away old form state and prevents queued writes, late setUser/toasts and
language refresh callbacks from acting on a new session, including same-user
login. The AvatarUploadControl change was separately approved by the parent:
an optional current-owner predicate plus mounted checks suppress stale upload
dispatch, completion, caller persistence and upload-error/success feedback.
Existing agent/squad callers retain their ordinary behavior.

## Files

- `packages/views/layout/personal-settings-panel.tsx` and its component tests.
- `packages/views/settings/components/account-tab.tsx` and existing tests.
- `packages/views/settings/components/use-auto-save.ts` and existing hook tests.
- `packages/views/settings/components/personal-settings-owner.ts` (also consumed
  by the personal-preferences implementer).
- `packages/views/common/avatar-upload-control.tsx` and existing tests (bounded
  scope extension approved by root).

Locale keys are owned by the menu integration agent. AppSidebar and desktop
layout are owned by that agent; this lane does not change those files.

## Verification

Focused command: `pnpm --filter @multica/views exec vitest run
settings/components/account-tab.test.tsx settings/components/use-auto-save.test.tsx
layout/personal-settings-panel.test.tsx common/avatar-upload-control.test.tsx
--maxWorkers=1`.

Final focused run (20:51:52 client session): **4 files, 38 tests
passed, no skips**. This includes real Base UI Sheet/Tabs and nested AvatarCrop
Dialog ownership. The avatar image encoder/crop geometry is mocked at its pure
boundary; canonical avatar-crop tests own the geometry itself.

Named regressions cover pending A→B→A, final keystroke flush, failed/invalid close,
explicit discard, disabled edits during close-save, unresolved-close/reopen/read
reconciliation, same-user replacement with queued saves, recording Escape before
outer Sheet dismissal, crop-dialog Escape before parent dismissal, busy avatar
upload dismissal rejection, and stale upload completion/error feedback.

The package-manager shim required network access to verify its pinned pnpm
release signature. The same requested commands were rerun with approved
escalation; no signature check was bypassed and no dependency was added.

Production Web, real Electron, geometry/zoom, native theme persistence and final
focus after native animation remain integration acceptance responsibilities.
Component results do not claim those have passed.

Final static checks: targeted ESLint over all nine owned product/test files passed with no errors or warnings. `pnpm --filter @multica/views typecheck` exited 0; log `/private/tmp/avatar-panel-typecheck.log`.
