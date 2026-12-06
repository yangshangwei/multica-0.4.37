# Verification — design A

## Product checks

- Baseline conversion form: 14 tests passed before edits.
- Final Views conversion form + locale parity: 82 tests across 2 files passed (16 conversion scenarios, 66 parity cases).
- Core conversion and schema contracts: 20 tests across 2 files passed.
- Complete Views TypeScript check passed after final edits.
- Scoped ESLint and `git diff --check` passed after final edits.
- Independent trellis-check review: no actionable defects, no fixes required.
- Impeccable final detector: zero findings (`impeccable-final.json`).

## Actual component browser checks

Rendered `CollaborationConversionEntry` with real account picker, Query/auth/i18n/navigation providers and optimized Vite/Tailwind project CSS. Only transport is a deterministic in-memory fixture; unexpected routes throw. No production task was created or dispatched by the checks.

Five variants: zh 1280×900, zh touch 390×844, en touch 320×568, en dark 1280×900, and zh long title/nonempty comments 1024×768. Each passed no page/dialog horizontal overflow, footer inside viewport and no page errors. Coarse footer controls measured at least 44px. Prepared footer is 65px on desktop and 101px on narrow viewports. See `browser-verification.json`.

Verified real recipient selection, optional dates reaching the conversion payload, preparation without dispatch, explicit consent before dispatch, one commit request, success state, retained dialog hidden on close, stale consent removal and authority-loss title removal. Additional 320px checks passed optional-date layout, date-order feedback/correction, focus containment and Escape dismissal.

The first visual pass scored 86 and identified excessive English prepared-footer height and missing recipient context beside narrow consent. Both were corrected together. Final visual verdict: 94/pass; project token colors intentionally replace prototype demo colors.

## Reproduction and evidence

Local fixture: `.omx/qa/collaboration-conversion-a/` (`main.tsx`, `fixture.ts`, `vite.config.mjs`, `index.html`, `capture.mjs`). A source copy is retained in `research/browser-fixture/`; copy those files into the local fixture directory to preserve relative project imports.

Build from repository root:

```sh
pnpm exec vite build --config .omx/qa/collaboration-conversion-a/vite.config.mjs
python3 -m http.server 18750 --bind 127.0.0.1 --directory output/playwright/collaboration-conversion-a/preview
CONVERSION_QA_URL=http://127.0.0.1:18750 node .omx/qa/collaboration-conversion-a/capture.mjs
```

Screenshots and build logs: `output/playwright/collaboration-conversion-a/`. Main screenshots: `zh-desktop.png`, `zh-desktop-confirm.png`, `zh-narrow-confirm.png`, `en-small-confirm.png`, `en-dark.png`, `zh-long.png`.

Limits: this proves the compiled shared component using mocked HTTP responses. No real backend conversion E2E or native Electron binary test was run. The full app build and unrelated packages were not rerun; the standalone bundle emits existing shared CSS/custom-highlight and large-chunk warnings. No dependency, protocol or backend changes were introduced.

## Follow-up: status labels follow locale

The user reported server-seeded English labels in the acceptance status selector.
Reuse the existing `useCollaborationLabels().status(key, name)` resolver: built-in
keys follow the UI locale while custom keys preserve catalog names. No extra API
request or new translation keys. The fixture now supplies English `To Do` and
`Backlog` in both locales, rather than translating its own response.

Validation: 18 conversion-form tests passed, including two real-i18n cases that
check both locales, custom names and the raw submitted status key. Scoped ESLint,
Views typecheck and independent read-only review passed. The optimized preview
was rebuilt; Chromium verified Chinese `待办 / 待规划` and English `Todo / Backlog`,
with selected value `backlog` unchanged and zero page errors.

## Follow-up: priority colors and icons

Completed without creating a new Trellis task, as requested. The conversion
priority field now uses the shared Select, canonical priority order, glyphs and
badge backgrounds. Labels follow the current locale. Warning, info and urgent
text use existing foreground tokens; no global token or dependency changed.
The popup closes during writes and when the retained parent dialog closes;
reopening preserves the draft choice without reopening the popup.

Final verification on 2026-12-06:

- 87 tests passed across conversion-form (20), shared Select (1), and locale
  parity (66). Scoped ESLint, complete Views typecheck and diff whitespace
  checks passed. Independent review found no remaining actionable defects.
- Optimized component preview rebuilt with project CSS. Chromium verified
  Chinese desktop 1280×900, English dark 1280×900, English 320×568 and Chinese
  390×844. Each retained a 44px priority trigger, visible footer, in-viewport
  menu, untruncated selected label, and no horizontal overflow.
- Every option has its priority glyph. Measured badge text contrast ranges
  from 5.08:1 to 7.06:1 across those captures. Keyboard selection, Escape,
  closing the parent with its popup open, reopening with the saved selection,
  required-priority blocking and one submitted `urgent` payload all passed.
- Browser evidence is under `output/playwright/conversion-priority-20261206/`;
  `verification.json` contains the measurements. The isolated local fixture
  and runner are under `.omx/qa/conversion-priority-20261206/`.

Limits: browser verification uses the real shared component with fixture HTTP
responses. No real backend or native Electron end-to-end run was performed.
The preview build retains existing CSS/chunk-size warnings. Other concurrent
workspace changes and archived-file deletions are outside this commit.
