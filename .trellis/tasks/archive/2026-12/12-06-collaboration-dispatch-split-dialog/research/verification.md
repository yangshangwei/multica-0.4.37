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
