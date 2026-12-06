# D3/D4 implementation evidence

Date: 2026-12-06. Scope: shared executor picker, quick-confirm form, field locking and bilingual copy. No commits.

## Files changed

- `packages/views/triage/triage-executor-picker.tsx`: real PropertyPicker with project/workspace groups, independent loading/error/retry, name and pinyin search, explicit clear, AI-only candidate rows, selectable legal offline/unbound targets, disabled unauthorized rows and locked popup. Uses the existing UI ActorAvatar with authorized D2 data rather than ambient actor-name lookups.
- `packages/views/triage/triage-execute-form.tsx`: visible execution selector, project/priority/acceptance-state context, default-source and human-to-AI reassignment copy, explicit invalid-assignment removal and valid-member restore, read-only execution summary, controlled scheduling disclosure, scoped one-shot validation focus and gated iteration.
- `packages/views/triage/triage-fields.tsx`: default-on project/assignee visibility switches, disabled propagation and controlled popup closing; old fields and default behavior remain.
- `packages/views/iterations/iteration-assignment.tsx`: optional disabled input forwarded to IterationSelect/custom trigger, closes custom popup and refuses selection while disabled.
- `packages/views/locales/{en,zh-Hans}/triage.json`: quick-confirm, acceptance-only, immediate-submit timing, uncertain-request and accurate execution-outcome text.
- `packages/views/triage/triage-executor-picker.test.tsx`: real picker tests.
- `packages/views/triage/triage-execute-form.test.tsx`: real shared scheduling/form tests.

## Verification actually run

- Before field implementation: `pnpm --filter @multica/views test triage/triage-execute-form.test.tsx` failed on existing visible project/assignee and enabled controls. Evidence: `views-fields-red.log` (2 failed tests).
- Initial picker test failed because the new module did not yet exist. Evidence: `views-picker-red.log`; this is an expected import-stage red, not a behavioral product test.
- Final `pnpm --filter @multica/views test triage/triage-execute-form.test.tsx triage/triage-executor-picker.test.tsx`: **14/14 passed**, 2 files, exit 0. Evidence: `views-components.log`.
- `pnpm --filter @multica/views typecheck`: passed, exit 0. Evidence: `views-typecheck.log`. Complete typed label/capability/iteration fixtures replaced partial data after the initial typecheck failure.
- `pnpm --filter @multica/views exec eslint triage/triage-executor-picker.tsx triage/triage-execute-form.tsx triage/triage-fields.tsx triage/triage-executor-picker.test.tsx triage/triage-execute-form.test.tsx iterations/iteration-assignment.tsx`: passed, exit 0, no lint findings. Evidence: `views-lint.log`.

The targeted suites cover actual PropertyPicker/PickerItem, fields and controls, not mocked field components: EN/ZH, pinyin keyboard selection of an offline agent, squad selection, complete explicit identity clearing, denied rows, group retry with healthy rows still usable, Escape/focus restoration, popup close + disabled trigger, hidden duplicate fields, retained dates/labels/iteration, explicit member restore, invalid selection removal and auto-expansion/focus for priority/start/due date. A focus request is consumed once, allowing the user to collapse scheduling afterwards.

## Boundaries / remaining integration verification

- No API, store, backend eligibility, database, dependency or global AssigneePicker behavior changed.
- No real agent CLI started by this lane.
- Production compiled CSS, 320px overflow, actual native Desktop and real acceptance/queue/retry counts are not proven by these component tests. Those remain root/D6 checks.
- Form `focusField` supports priority/start_date/due_date; root owns mapping server/normal validation to this prop and preserving request identity.
- D2 owns scope and authorization redaction. This UI only renders the authorized candidate/member/context model; it does not manufacture permissions from names or cached avatars.
- Seeded Query fixtures use infinite gcTime until test cleanup because scheduling starts unmounted; gcTime zero removed the seed before the real LabelPicker mounted and caused a test-only Add label result. Product behavior was unchanged for that correction.
