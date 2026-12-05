# Inbox snooze S117 selector repair

## Root cause and preserved evidence

The retained `repair/password-human/snooze-web.json` fails at the source
workspace identity assertion before the switch or wakeup assertions execute.
It searches for a button named `Inbox snooze source 59852906c7f7`. The current
shared sidebar deliberately exposes one button named `Switch workspace`, with
the active workspace name in its accessible description (`app-sidebar.tsx`).
The existing `workspace picker row` component tests explicitly assert that
contract and the absence of a separate button named after the workspace.

`e2e/inbox-snooze.spec.ts` now locates that actual picker, verifies visibility
and its exact source-workspace description, then clicks it. After selecting
the target, it also verifies the exact target description before retaining the
existing target inbox href and final URL checks. Both outbound and return
switches use this helper. All snooze, cross-device wakeup, event, persisted
notification and permission assertions are unchanged. No retry, timeout, skip
or product behavior was changed.

All private evidence paths in this note are relative to
`/Users/artisan/.multica/personal-work-20261202/`.

## Verification and coordination

- Scoped `git diff --check` passed.
- `pnpm exec playwright test e2e/inbox-snooze.spec.ts --list` collected the
  original six tests. Collection is not execution evidence.
- Existing picker contract tests passed: two cases (expanded/compact), with
  92 other cases unselected by the title filter. Log:
  `repair/password-human/snooze-picker-contract-r2.log`.
- This lane did not launch a browser/Electron client, restart the shared API,
  or rebuild shared artifacts. Parent owns the serial native/API slot.

Next directed command, after parent verifies and allocates the runtime slot:

```sh
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py snooze-s117-r2 e2e/inbox-snooze.spec.ts --grep "Web ordinary and group mentions"
```

After that succeeds, run all six cases with a fresh evidence label:

```sh
python3 /Users/artisan/.multica/personal-work-20261202/repair/password-human/run.py snooze-full-r2 e2e/inbox-snooze.spec.ts
```

S117 remains awaiting actual directed execution and S120 remains awaiting the
native case; neither is marked passed based on the selector edit or collection.

## Parent runtime verification

The directed S117 run `repair/password-human/snooze-directed-r2.json` passed 1/1 with zero skips or retries. The complete `snooze-full-r2.json` then passed all six cases, including native S120, with zero failures/skips/retries. Each run has separate runtime, API and summary records. The original `snooze-web` failure is retained.
