# Visual review — avatar menu C

## Compared artifacts

Reference: `design/option-c.jpg`, comparing identity/header, theme row, sidebar/preferences/shortcuts/help/logout hierarchy only. Reference task background, window decorations and sample avatar are illustrative. Native source captures: `artifacts/qa/avatar-menu-c-20261206/native-visual-r1/avatar-menu-c-Desktop-avat-8ee3f-les-themes-and-window-sizes-chromium`. Production Web captures: `artifacts/qa/avatar-menu-c-20261206/web-visual-r2/avatar-menu-c-Web-avatar-m-8b499-les-themes-and-window-sizes-chromium`.

Inspected individually with the image viewer: native en light compact menu, zh dark wide menu, en light and zh dark native-200 preferences, en dark and zh light short menus, en dark compact preferences, zh light native-200 menu, en dark rail menu, zh light rail preferences; all five skin menus (graphite light, paper dark, grove light, nord dark, glass light) and grove dark/glass light/paper dark preference panels. Web samples: en light compact menu, zh dark wide menu, en dark short preferences, zh light short menu.

## Observed result before revision

- Identity and all six visual rows are in the approved order. There is no duplicate Profile row or workspace management entry.
- Menu actions remain within the viewport in sampled 390×500, 390×844 and 200% native images; no visible horizontal clipping or lost footer action.
- Panel heading, close control and section directory remain visible and readable at native 200%. Lower preference controls continue in the intended scroll region; their partial visibility at the bottom of an initial capture is expected scrolling, not clipped/unreachable content.
- All five native skin samples preserve readable labels, discernible selected theme/tab states and consistent contrast between surfaces. This is visual inspection, not measured contrast-ratio certification.
- Long test names ellipsize without covering the arrow. Password-created test actors have no email, so these captures do not prove the populated email second line. Existing component test covers a populated identity; a separately labeled controlled visual fixture is requested.
- Concrete defect: Chinese 跟随系统 wraps into two lines even on wide screens. This creates an unnecessarily tall theme segment and weakens the compact reference rhythm.

## Revision gate

Before changing code, persisted a strict `revise` / score 88 verdict in `visual-verdict-native-r1.json`, current `visual-verdict-native.json`, and `.omx/state/avatar-menu-c/ralph-progress.json` (threshold 90). Root authorized only a `whitespace-nowrap` class on theme radio items. Mode controls and persistence logic are unchanged. A production rebuild and refreshed 320/390px/native-200 evidence are required before a passing visual verdict; existing images cannot prove the fix.

## Accepted differences

The implementation follows existing design tokens, so radii, font scale, separators and skin colors differ from the enlarged concept drawing. The supplied long synthetic account name truncates; the reference's short name does not. Web omits desktop Appearance, as approved. Panels reuse existing settings typography and rows; the reference did not prescribe a panel mockup.

## Web final-r5 review

Evidence: `artifacts/qa/avatar-menu-c-20261206/final-r5/avatar-menu-c-Web-avatar-m-8b499-les-themes-and-window-sizes-chromium`. Individually inspected zh light compact, en dark compact, zh dark wide, en light short, zh dark short, en light wide, zh light rail menus, zh dark compact preferences and en light wide preferences. Chinese System is now single-line and fully visible; long identity/email remain on separate rows with independent ellipsis. All six actions remain in the captured viewport, including 390×500. No horizontal crop or unreadable selected state was observed.

The `visual-scope.json` explicitly identifies email as an exact GET /api/me display-only response override for the synthetic actor; screenshots prove presentation, not persisted email or email editing. Web visual score 92/pass is saved separately in `visual-verdict-web.json`. Narrow equal-width Chinese System padding is a minor polish observation, not a clipped or missing label. Current native proof and final submenu runtime verification remain pending; the earlier native-r1 verdict is preserved rather than overwritten by Web evidence.

## Web final-r6 measured correction

The final-r5 visual-only pass is superseded by measured browser text geometry: Chinese System text left inset is -1.328125px, exceeding its own radio item. Root-provided evidence `/private/tmp/avatar-menu-c-web-final-r6.json` fails the >=2px text inset assertion. Persisted revise86 verdict before the next edit; root authorized only theme radio class sizing. The existing E2E `verifyThemeText` is the canonical failing regression, so no CSS-class-mirroring unit test is added.

Theme radio content-width fix: only class changed to `min-w-max flex-none whitespace-nowrap`, overriding equal-flex/min-width defaults via existing cn/tailwind-merge. Menu unit suite passed 11/11, zero skips (`/private/tmp/avatar-menu-content-width-tests.log`), including the independent checker's new regressions; source ESLint exited 0. These checks do not prove CSS geometry; root will rerun the browser/native measurements after build.

## Native final-r7 review

Evidence directory: `artifacts/qa/avatar-menu-c-20261206/native-final-r7/avatar-menu-c-Desktop-avat-8ee3f-les-themes-and-window-sizes-chromium`. Inspected 13 current samples: zh dark and en light 320 menus, zh light 200 menu, en dark short menu, zh dark wide menu, both-language 200 preferences, paper dark/grove light/glass dark/nord light/graphite dark skin menus, and en dark 320 preferences. The test report `/private/tmp/avatar-menu-c-native-final-r7.json` confirms the visual/focus matrix passed (66.719s). Its genuine GET /api/me reads a seeded synthetic email from the isolated test DB; this proves presentation, not a product email-editing feature.

The theme text defect is resolved: Chinese System is single-line with visible spacing and the recorded real DOMRange assertions pass. Long name/email remain separate, the six actions fit even at320, and all five native skins remain readable. Requested390/short/native200 panel headings, selected sections and close controls are visible. Native visual verdict92/pass covers these approved sizes.

Additional320 stress finding, reported to root before any edit: `Desktop-en-dark-compact320-preferences.png` shows Profile clipped on the left and Appearance partly clipped on the right of the tab strip. The full-width centered list can overflow negatively inside its scroll wrapper. Recommended bounded improvement: content-sized, start-aligned tab list so the full strip can scroll; requested390 and native200 screenshots do not show this issue. No product code modified in this review turn.

Root included the additional320 case in final acceptance and authorized the independent checker to fix it. Dedicated `visual-verdict-panel320-r7.json` records revise85 before modification; state now marks overall visual acceptance pending while retaining the separate native menu pass92.

## Final-r9 combined verdict — PASS 95

Reviewed 14 final-r9 screenshots individually (not all generated screenshots):

- Desktop: `Desktop-en-dark-compact320-preferences.png`, `Desktop-en-light-compact320-preferences.png`, `Desktop-zh-Hans-dark-compact320-preferences.png`, `Desktop-zh-Hans-light-compact320-preferences.png`, `Desktop-zh-Hans-light-zoom200-menu.png`.
- Web: `Web-en-dark-compact320-preferences.png`, `Web-zh-Hans-light-compact320-preferences.png`, `Web-en-light-compact-menu.png`, `Web-zh-Hans-dark-short-menu.png`.
- Current native skin menus: `Desktop-paper-dark-menu.png`, `Desktop-grove-light-menu.png`, `Desktop-nord-dark-menu.png`, `Desktop-glass-light-menu.png`, `Desktop-graphite-dark-menu.png`.

Directories are under `artifacts/qa/avatar-menu-c-20261206/final-r9/avatar-menu-c-{Desktop-avat-8ee3f,Web-avatar-m-8b499}-les-themes-and-window-sizes-chromium`. Earlier reviews additionally inspected both-language native200 preference panels, wide/rail/390 menu/panel cases; final automated matrix reruns all locales/themes/sizes. No claim is made that every emitted image received individual manual review.

Confirmed correction: Chinese theme label remains single-line with room within its own radio item. The 320px English Desktop strip now scrolls horizontally with reachable endpoints. The selected-Preferences capture can show a partial Profile label because the prior last-tab visit left the scrollport toward the right; this is reachable scrolling, unlike the previous negative centered overflow. The actual final-r9 attachment `Desktop-en-dark-compact320-tab-2` records Profile item20..81.21875/text29..72.21875 within clip1..320; `tab-3` records Appearance item220.25..319.8125/text229.25..310.8125, fully in the same clip. Selected Preferences is also fully within the viewport, and each tested tab is clicked and becomes selected.

Result provenance: read `/private/tmp/avatar-menu-c-final-r9.json` directly. Unified results16 expected/passed,0 unexpected,0 skipped,0 flaky,325.865452s. Web visual matrix passed44.435s; Desktop visual matrix passed68.673s. Those runtime tests supply text-bound/44px/focus/reachability coverage in addition to this visual inspection. Synthetic email is seeded in the isolated owned actor DB and read through genuine `/api/me`; this does not claim an email-editing feature or personal account use.

Final strict combined verdict is `visual-verdict.json` (score95/pass), also written to current native/Web verdict files; historical revision files remain intact. State marks visual acceptance passed. Existing shell/background, concept scale, token differences and truncation of deliberate long identity are accepted. Native harness covers built renderer/preload/appearance authority, not installed full-Main packaging, other operating systems or spoken assistive-technology testing.
