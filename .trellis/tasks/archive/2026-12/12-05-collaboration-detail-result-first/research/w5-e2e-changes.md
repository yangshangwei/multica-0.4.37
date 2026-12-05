# W5 E2E adaptation handoff

Date: 2026-12-06 (Asia/Shanghai). Prepared by the bounded acceptance-tests implementer. This receipt describes test changes and static verification, not product acceptance.

## Owned changes

- `e2e/collaboration-detail-journey.spec.ts`: retain the two existing complete Web/Electron journeys; add current/retained identity and background-versus-fresh reading order; unique result-local review controls and modal opener focus; actual acceptance response loss; explicit historical row expansion and repeated exact submission deep links; current source/parent and scope-scroll checks remain.
- `e2e/fixtures/collaboration-detail-journey.ts`: support ordinary Workflow and relocated result controls without duplicate triggers; distinguish primary judgment-basis headings; search current/history records without portal copies; use real historical author/time/decision summaries; extend original-key response-loss recovery to exact acceptance and require sole recovery focus after Escape.
- Capture measures requested viewport, actual CSS viewport, browser zoom, native content size, PNG dimensions, pre/post geometry, real detail-container width and optional coarse-pointer button dimensions. It accepts actual 200% pixel/CSS ratio without mislabelling device-scale or pinch emulation.

## Bounded capture/interaction coverage prepared

- Pending exact result and review actions at 1440, 900 and 390, both English and Chinese.
- Light mode matrix and representative dark mode in both languages, changed through existing command palette actions.
- Actual 200% Web browser zoom via an isolated full Chromium default profile Settings page; actual Electron `webContents.setZoomFactor(2)`. Existing journey contexts stay authenticated and observe the changed zoom. The test opens/cancels the exact acceptance dialog by keyboard and verifies opener return at 200%, then resets to 100%.
- 390 coarse pointer capture checks every review button width/height at least44px and asserts pointer state before and after screenshot.
- Synthetic long bilingual actor names, seven original result paragraphs, multi-paragraph basis, Markdown table/code, and unbroken long URL. Earlier submission capture explicitly expands its real metadata row; full record content and exact identity assertions remain.
- Saved620px and existing independent scope-navigation620/800px guards stay intact. Repeated fresh submission navigation is exercised before scope restoration.

## Static evidence

1. `pnpm exec tsc --noEmit --skipLibCheck --strict --target ESNext --module ESNext --moduleResolution bundler --jsx react-jsx --esModuleInterop --resolveJsonModule e2e/collaboration-detail-journey.spec.ts e2e/fixtures/collaboration-detail-journey.ts` — exit0. Log `w5-e2e-types.log`.
2. `pnpm exec playwright test e2e/collaboration-detail-journey.spec.ts e2e/global-scope-navigation.spec.ts --list` — exit0, four cases in two files. Log `w5-e2e-list.log`.
3. `git diff --check -- e2e/collaboration-detail-journey.spec.ts e2e/fixtures/collaboration-detail-journey.ts` — exit0.

No product server/build/browser journey has been run by this agent. Main owns production build/provenance and real test execution. Native390 dimensions, theme controls, zoom propagation without reload, asynchronous focus, and screenshot target containment must still pass against the candidate runtime. A failed assertion should preserve evidence and be diagnosed, never relaxed to claim success.

## Added read-state coverage before candidate freeze

- Second formal submission uploads two real tiny text files through the existing result-form picker. Actual schema-validated IDs are asserted in the submitted payload, immutable submission, original delivery confirmation and exact acceptance confirmation. The evidence records real uploader/draft/intended-issue identity and truthful filenames.
- A controlled browser-only GET failure at the exact evidence metadata endpoint returns503 while the actual formal result stays readable. The existing Refresh performs a real read and restores both real filenames; screenshots show failure and restored evidence.
- A second browser-only metadata transformation parses the real response and omits one known file, preserving the other. Chinese UI must show the actual remaining file and factual missing-evidence notice. No nonexistent IDs or invented file bodies are introduced.
- A schema-valid simulated legacy issue read retains the real pending submission identity but makes its result/basis unavailable. The Chinese page must choose requirements-first and render unavailable labels with no acceptance trigger.
- A schema-valid simulated completed issue read retains the real completed result but removes its decision in the browser response only. English and Chinese must say no initiator acceptance is recorded and must not display an Accepted label on that record.
- Every interception is removed in finally; the current real issue/submission is reloaded and compared before continuing. Recorded scope is `controlled_browser_read_fault` or `simulated_read_projection`, explicitly distinct from backend behavior. These are production UI error/projection acceptance tests, not claims that the server naturally produced those states.

Final strict TypeScript check and Playwright collection both exit0; four expected existing cases remain. Candidate source frozen after the main-session handoff. Runtime proof is still pending and belongs to main.

## Run02 harness correction

Run02 reached pending captures in both clients and exposed a test-only setup mistake: account pages do not mount the workspace Search dialog used by the borrowed theme helper. The corrected helper rehydrates Web's production shared next-themes provider from its actual `theme` localStorage preference, and invokes native `desktopAPI.appearance.set({colorMode})` followed by `get()`/returned snapshot checks. Both paths require the real provider-applied html class. The harness never mutates document classes or CSS.

Unknown-response focus receipts now preserve pre-settlement and post-assertion focus. The valid source-comment opener remains the expected first target; exact acceptance still requires the original-result recovery control. This avoids labelling the transient body focus before popup exit completion as the final focus outcome.

Strict standalone E2E TypeScript and diff checks passed (exit0), `w5-theme-harness-types.log`. Production files were untouched; source frozen for the next browser run.

## Run04 bounded harness corrections

- Native partial-metadata route recorded actual200 and two actual file IDs with one supplied ID, but Chromium reported status0 and the UI displayed a read error with both cached files. This was not accepted as a successful partial projection. The synthetic replacement now removes original wire compression/length/transfer headers and explicitly preserves CORS with the exact validated task client Origin; other safe headers are retained. Status200 and the actual one-file warning assertions remain required. The same bounded serialization helper prepares the other two simulated read projections.
- At390, Participants opens a modal Sheet and removes background controls/headings from the accessibility tree. The refresh helper now reads only its owned trigger with includeHidden, then uses the real panel Close button and waits for the original trigger focus before asserting the underlying title. It never force-clicks hidden content.
- Separate result and basis captures, and long-basis first/final paragraph captures, preserve the existing viewport containment requirement instead of squeezing a whole tall record into one screenshot.

Strict standalone TypeScript and diff-check exit0, evidence `w5-run04-harness-types.log`. These are test harness fixes; production behavior is not altered. Code frozen for the next run; actual native partial-read success is still unclaimed until it passes.

## Run05 fixture transport root cause and correction

The bounded independent Electron probe established that the existing native fixture's session webRequest hook makes every CDP route.fulfill response observable as status0 (including literal200/503, header sanitization and prefetched bodies). This is a fixture/interception limitation, not evidence the production partial-metadata behavior is wrong. Do not treat status0 as200 or remove the warning assertion. Header copying was an earlier hypothesis, not the established cause.

Native controlled reads now use a per-journey task-owned HTTP server bound to127.0.0.1 on an allocated ephemeral port. Only explicitly intercepted GETs redirect to opaque response-map paths using route.continue. The server returns real200/503 with exact validated client origin and credential CORS, supports OPTIONS, and never logs authentication headers. Payloads are schema-validated projections of actual authenticated fixture reads taken before interception. All owned sessions close before the server closes; Web continues to use literal browser interception. Evidence labels the native transport controlled_loopback_http_read. The production native hook is unchanged.

The wide-shell620px restoration helper now establishes actual1440×900 at100% before setting its saved position; the independent global navigation suite owns narrow navigation. Restricted long-reference capture verifies the entire original paragraph and absent executable link rather than looking for a sanitized-away anchor.

Strict TypeScript and diff check exit0 (`w5-native-read-transport-types.log`). Candidate harness frozen for real replay. Actual native transformed-read status/UI success remains required.

## Run06 navigation preconditions

Run06 Web's failed snapshot was the default workspace Issues board, not the previously assumed source-detail route: the newly added locale/projection reloads intentionally reset the Web adapter's in-memory last-workspace route. The restoration helper now explicitly visits the known source detail and returns to the account detail before saving620px and exercising scope navigation; exact source title and returned offset assertions are retained.

Native passed the real HTTP partial metadata and simulated legacy states, then exposed the source-open helper's old wide-sidebar assumption after a390px capture: selecting a workspace closes the mobile Sheet, so the next sidebar link detached. Both source-open paths now establish actual1440×900 at100% before their existing source-ID assertions and real navigation controls. Narrow navigation remains independently exercised in global-scope-navigation; these changes do not claim narrow source-entry coverage.

Strict TypeScript and diff-check exit0, `w5-run06-navigation-types.log`; frozen before run07.
