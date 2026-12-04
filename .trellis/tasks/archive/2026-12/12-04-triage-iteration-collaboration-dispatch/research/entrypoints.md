# Entry points and existing capabilities

> 2026-12-04 最终复核说明：本文保留源码调查和当时建议。D1/D2、首期终态执行历史支持、请求唯一范围、kind 与 wire 字段，以任务当前 `prd.md`、`design.md`、`api-contract.md` 和 `api-wire-contract.md` 为准；旧建议不构成未决需求或实施指令。

Date: 2026-12-04. Read-only research against the current worktree; no product tests executed.

## Confirmed surface gaps

| Surface | Evidence | Implication |
| --- | --- | --- |
| Triage actions | `server/internal/handler/triage_actions.go:107`; `packages/views/triage/triage-page.tsx:764` | Existing accept / accept-and-execute cannot be relabeled as collaboration conversion |
| Ordinary issue menu | `packages/views/issues/actions/issue-actions-menu-items.tsx:175` | Already-collaboration issues get collaboration navigation; the ordinary branch has no conversion |
| Ordinary assignee selection | `packages/views/issues/actions/issue-actions-menu-items.tsx:244` | Member/Agent/squad selection is not a collaboration recipient grant |
| Iteration creation | `packages/views/iterations/iteration-page.tsx:97` | Current create action opens the ordinary issue modal with workspace, iteration and iteration revision |
| Collaboration creation | `packages/views/collaboration/creation-form.tsx:29`, `:94`, `:384` | Existing shared entry/panel supports source selection and form iteration fields, but entry props do not accept iteration-prefill context |
| Source navigation | `.trellis/spec/server/collaboration-source-editing.md:45` | Every source detail must classify collaboration identity before mounting ordinary detail hooks |

## Reuse plan (proposal)

1. Put conversion API parsing, request/recovery state and Query invalidation in `packages/core/collaboration/`.
2. Keep the conversion form in shared `packages/views/collaboration/`; mount it from triage, ordinary task actions/detail and iteration task surfaces.
3. Extend the existing collaboration creation entry with typed initial source/iteration context for the iteration-page new-task action. Do not add a second creator.
4. Preserve existing drafts. An iteration prefill must never silently overwrite a retained request, change its source, replace user-edited fields or switch an unresolved request to a different iteration.
5. After confirmed conversion, invalidate source issue list/detail, triage if applicable, iteration projections and account collaboration queries. Reclassify the same task URL through the existing source bridge. No optimistic conversion or navigation before the committed result.
6. Existing collaboration tasks continue through transfer and dedicated iteration changes. Avoid offering conversion again or trying ordinary batch move.

## Compatibility and client ownership

- `human_delivery_version: 1` establishes human collaboration, not support for this new conversion. Add a separate explicit version/capability for conversion before showing an actionable entry.
- API contracts must be schema-validated. Malformed capabilities/receipts remain unavailable; they must not cause generic PATCH fallback.
- Query keys and retained intent include Server, viewer, source workspace and issue identity. Preserve existing epoch fences and original-key GET recovery.
- Use `NavigationAdapter`, shared UI components and semantic styles. No new Next.js APIs in views, no server data in Zustand, no new dependency required.
- Mobile has no new UI in the proposed first delivery; server refusal and compatibility still apply to old/mobile clients.

## Suggested verification ownership

- Backend service/handler: all admission, role, execution and transaction matrices; exact retry / lost-response / concurrent writer behavior.
- Core: schema drift, recovery identity, access epochs, prefill/draft preservation and cache reclassification.
- Views: one happy path per entry, cancellation, visible blocker, already-collaboration transfer routing, accessible form behavior.
- Production Web plus actual Electron: same original URL/number, recipient workbench, source visibility, iteration count and formal delivery closure.
- Do not duplicate the complete backend permission matrix through every DOM entry.

## Commands verified as present

- `@multica/core` and `@multica/views` each expose `lint`, `typecheck`, `test` (`vitest run`).
- Root package exposes `pnpm lint`, `pnpm typecheck`, `pnpm test` (excluding mobile).
- `make check` is the repository-owned isolated verification entry. Its private environment and database requirements are described in `.trellis/spec/server/verification-environment.md` and `.trellis/spec/web/frontend/e2e-run-environment.md`.

These are planned verification commands, not passing-test evidence.
