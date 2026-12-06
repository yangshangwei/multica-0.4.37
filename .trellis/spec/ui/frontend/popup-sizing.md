# Compiled popup maximization

Shared Dialog, Sheet and AlertDialog sizing uses
`[data-popup-size][data-maximized="true"]` in `packages/ui/styles/base.css`.
Maximized popups keep a 16px viewport gutter; restoring returns the original
component geometry. Retained hidden portals must remain hidden.

Tailwind's centered dialog utilities use independent `translate` with
`--tw-translate-x` and `--tw-translate-y`. The production CSS optimizer can fold
`translate: none` into `transform: none`, leaving those utilities active.
Reset both variables to `0px !important` inside the maximized selector as well
as resetting translate/transform. Do not change ordinary dialog centering or
add a per-form positioning workaround. Never override `display` here, because
Base UI owns retained portal visibility.

| State | Required geometry / visibility |
| --- | --- |
| Normal centered popup | Original centered size |
| Maximized, wide or narrow | x/y = 16px, width/height = viewport minus 32px |
| Restored | Original geometry again |
| Maximized but hidden | Remains invisible |

Run `node --test scripts/popup-maximize-css.test.mjs` for actual optimized
Vite/Tailwind CSS in Chromium, and the existing views
`common/popup-maximize.test.tsx` for component lifecycle behavior. jsdom or
source-string checks cannot prove compiled layout. The regression must fail
when the variable resets are removed: a 1280×900 viewport previously placed
the maximized popup at x=-608/y=-418.
