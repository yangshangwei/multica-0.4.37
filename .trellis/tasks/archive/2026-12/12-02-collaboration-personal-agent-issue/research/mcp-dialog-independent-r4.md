# Independent MCP dialog regression review — 2026-12-03

## Verdict

No actionable defect found. The one-line test correction follows the current
committed viewport-height contract and preserves all scroll/footer assertions.
No production source change is necessary for this failure.

Reviewed source and recorded execution only; no tests/builds/services were
started and no frozen or external source was modified. This report is the
reviewer's only write.

## Source contract and exact change

External UI commit `315ac130d965221adc2a64fb0f50533ce59e642a` deliberately changed
`McpServerDialog` from `max-h-[88vh]` to
`max-h-[calc(100dvh-2rem)]`, matching the shared `DialogContent` dynamic viewport
cap and one-rem gutters. The popup remains a flex column with hidden outer
overflow; its `min-h-0 flex-1 overflow-y-auto` form is the scrollable body, and
the footer is a nonshrinking sibling with the submit button bound by `form` ID.
The UI specification requires this fixed-header/action and scrolling-body
structure for long forms.

`packages/views/settings/components/mcp-tab.test.tsx` changes only the expected
max-height class from the old literal to the current exact literal. It retains:

- `flex` and `flex-col`, plus an explicit viewport cap;
- the body `overflow-y-auto` assertion;
- the assertion that the scrolling form does not contain the footer;
- footer `shrink-0`, border and background assertions;
- the submit button's binding to the actual scrolling form ID;
- closure and reopening followed by the same complete layout assertions.

This updates a stale expected value without weakening the test or reverting
the external UI work. It remains a structural component test: jsdom/class
assertions alone cannot prove rendered viewport geometry or native pointer
delivery, which retain their separate browser/Electron acceptance scope.

## Evidence

Private root: `/Users/artisan/.multica/personal-work-20261202/repair/`.

| Record | Independently inspected outcome |
| --- | --- |
| `make-check-final-r3.log` | Views failed this exact obsolete `max-h-[88vh]` assertion. Final run receipt records Make exit 2. |
| `mcp-dialog-r4-red.log` | Original targeted assertion fails against current source: 1 failed, 60 unselected by title filtering. Received classes show the new dynamic viewport cap. |
| `mcp-dialog-r4-green.log` | Both related complete test files pass: 80 tests, zero failures/skips. |
| `mcp-dialog-r4-lint.log` | No lint error; only the existing package-manager configuration warning. |

The final-r3 receipt binds unchanged HEAD `315ac130d` and lists only the main
session's `.trellis/spec/server/verification-environment.md` update between its
source snapshots. Thus this failure is a stale assertion in the current UI
contract, not new production drift during r3. The independent review does not
reinterpret that failed gate as passed; a new full gate remains required.

No test deletion, new skip, retry, timeout increase, swallowed error or production
behavior change is present in this repair. S040 and Windows verification limits
remain separate open findings.
