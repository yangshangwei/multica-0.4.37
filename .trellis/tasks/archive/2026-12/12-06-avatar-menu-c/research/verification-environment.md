# Focused verification environment

Planning reference, 2026-12-06. No test environment was started and no product tests were run in this planning turn.

This compact research note records the relevant parts of `.trellis/spec/web/frontend/e2e-run-environment.md` (currently larger than the context injection byte limit). The full spec remains authoritative; read its relevant sections on demand rather than relying on silently truncated injection.

## Existing commands and evidence

- `playwright.config.ts` starts no server. Base URL resolves PLAYWRIGHT_BASE_URL, then FRONTEND_ORIGIN, then localhost:3000. The only project is chromium.
- Production Web is required: a task-owned environment can use `make up C=api,web ARGS="--web-mode production"`, `make status ARGS="--json"`, and `make env-exec ARGS="-- pnpm exec playwright test --workers=1 --retries=0"`. Establish actual environment ownership first and follow the current Makefile; never adopt/kill an unrelated listener from HTTP status alone.
- `e2e/sidebar-display-mode.spec.ts:12` reads COLLABORATION_E2E_API_URL and DATABASE_URL. Its native cases also require COLLABORATION_ELECTRON_RENDERER_URL; inspect `e2e/fixtures/collaboration-native.ts` for current launch/preload requirements.
- Sidebar E2E uses TestApiClient and test-created actors/workspaces. E2E_PASSWORD_AUTH chooses password fixtures where supported. Preserve existing setup/cleanup and never use a real user's account for destructive fixture cleanup.
- `e2e/desktop-appearance.spec.ts` and its native fixture provide production appearance-controller/persistence coverage beyond a renderer mock. Use or extend this fixture when verifying restart/System/save-failure semantics; a passing generic Electron renderer fixture alone does not prove native disk persistence.
- The existing sidebar test helpers assume Simple/Full radios are immediately visible after opening the avatar. C must update helpers to enter Sidebar settings, and Escape expectations must account for submenu-before-root dismissal. Preserve draft-node, persisted preferences, compact geometry and native zoom assertions.

## Required evidence

Record commit/working-tree identity, exact launch commands, owned environment URLs/ports, test command, test counts/skips and screenshot paths. Preserve distinctions between component tests, production browser, actual Electron, and packaged/OS-specific behaviors not exercised.

Run read-only `task.py validate` for planning manifest correctness. It is not product verification. During implementation run focused tests, then affected package lint/typecheck/tests and static analysis; classify unrelated existing failures explicitly. Do not create a new test suite just to mirror menu JSX; test observable selection, focus, scope and save behavior.
