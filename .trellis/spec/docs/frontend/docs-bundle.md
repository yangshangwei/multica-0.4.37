# In-App Docs Bundle — Mechanics and Content Rules

> Source of truth for how the in-app Chinese documentation bundle is built,
> what constrains page deletion, and the intranet content rules this fork
> follows. Captured from task `09-10-intranet-docs-trim` (2026-09-10).

---

## 1. Scope / Trigger

Read this before adding, removing, or editing any page under
`apps/docs/content/docs/*.zh.mdx`, before touching `meta.zh.json`, or before
changing product deep links into the docs.

## 2. Pipeline (signatures)

```
apps/docs/content/docs/*.zh.mdx + meta.zh.json
  --(node scripts/generate-docs-bundle.mjs)-->  server/internal/docs/content/
                                                    manifest.json, pages/*.json, assets/
  --(go:embed)-->                               API binary
  --(GET /api/docs/manifest, /api/docs/page?slug=..., /docs-asset/*)-->  reader
```

- The generator packs **Chinese pages only** (`*.zh.mdx`). Other-language
  `.mdx` files serve the public docs site and never enter the binary.
- The public site maintains English and Simplified Chinese only. Retired
  Japanese/Korean docs URLs redirect permanently to the English counterpart
  through `apps/docs/next.config.mjs`, with config-relative paths so the
  `/docs` basePath appears once. Retired source deletion does not remove
  Chinese embedded pages; preserve queries and verify redirects on a built
  server before publication.
- `server/internal/docs/content/` is **committed**: CI proves the embedded
  bytes have not drifted from the source. Always regenerate and commit after
  editing `.zh.mdx` or `meta.zh.json`.

## 3. Contracts

### Nav / access whitelist

- `meta.zh.json` `pages[]` is the access whitelist. `docs.Page(slug)` only
  resolves slugs present in the generated manifest; anything else 404s.
- `buildNav()` (in `apps/docs/lib/docs-bundle/parse-page.mjs`) validates
  **both directions** and throws:
  - meta lists a slug with no generated page → error;
  - a generated page missing from meta → error ("unreachable in the sidebar").
- Therefore: **removing a page = delete the `.zh.mdx` file AND its meta
  entry in the same change.** There is no include/exclude flag and we do not
  add one (single-deployment fork; a trim switch would be a compatibility
  layer).

### Product deep links

- Product code links into docs pages only through
  `DOCS_SLUGS` / `DOCS_ANCHORS` in `packages/core/docs/slugs.ts`.
- `apps/docs/lib/docs-bundle/docs-anchor-parity.test.ts` walks `DOCS_SLUGS`
  (so it shrinks automatically when entries are removed) and asserts the two
  anchors exist verbatim: heading `自定义运行时配置` on `daemon-runtimes`,
  heading `过滤事件` on `autopilots`. **Do not reword those headings.**
- A slug removed from `DOCS_SLUGS` requires removing every product usage in
  the same change (`pnpm typecheck` catches dangling references); UI copy in
  settings tabs etc. usually needs the link branch and its now-unused imports
  removed too.

### Cross-references

- In-page links use `/slug` or `/slug#anchor`. `resolveDocsHref` resolves any
  slug-shaped string to a docs route, so a link to a deleted page becomes a
  runtime 404 with **no build-time check**. After deleting pages, grep the
  remaining `.zh.mdx` sources and the regenerated bundle for the removed
  slugs.

## 4. Validation & Error Matrix

| Condition | Result |
|---|---|
| Page deleted but still in `meta.zh.json` | generator errors ("no page was generated for it") |
| Page kept but removed from meta | generator errors ("unreachable in the sidebar") |
| `DOCS_SLUGS` entry with no page | parity test fails |
| Renamed `自定义运行时配置` / `过滤事件` heading | parity test fails |
| In-page link to a removed slug | no check — runtime 404; grep manually |
| Bundle not regenerated after source edit | CI drift test fails |

## 5. Intranet Content Rules (this fork)

This deployment has **no public-internet access** (no multica.ai, github.com,
npmjs.com, GHCR, app stores, SaaS IM platforms). Rules for `.zh.mdx` content:

1. **No required public-internet dependency.** Installation, clone, image
   pull, and CLI download steps must use intranet placeholders such as
   `<内网镜像仓库>/multica.git` plus "由管理员提供" wording. Never invent a
   concrete intranet address.
2. **Reference links may stay** only when annotated as unreachable from the
   intranet ("内网不可达，仅作离线参考").
3. New pages that exist only to serve a public SaaS (cloud signup, SaaS bot
   integrations, community/maintainer pages) do not belong in this bundle;
   `vcs-integration` covers self-hosted Git instead.
4. When deleting pages, clean the now-unused locale keys and product links in
   the same change (e.g. `help.download_desktop`, `*.byo_docs_link` were
   removed with the bot doc pages).
5. **Reachability is not importer support.** `detectImportSource()` in
   `server/internal/handler/skill.go` recognizes GitHub, skills.sh, and ClawHub
   source formats; replacing one with an arbitrary intranet archive URL makes
   the documented command fail before downloading. For offline skill delivery,
   document local folder/archive import or `multica skill import --file`.
   `skill refresh` also requires a supported, reachable saved source.

### Content claims need source verification

Bundle parity proves that readers receive the source text, not that its claims
match the product. Before generalizing a behavior, follow the actual branch and
keep its prerequisites in the prose:

| Claim boundary | Implementation to check |
|---|---|
| Assignment/backlog versus comment mentions, `@all`, `/note`, and edits | `server/internal/service/issue_trigger.go`, `server/internal/handler/comment.go` |
| Offline display versus task recovery, preparation leases, and daemon restart | `server/cmd/server/runtime_sweeper.go`, `server/pkg/db/queries/runtime.sql`, `agent.sql` |
| Device, password, and legacy authentication; limiter failure behavior | `server/internal/handler/auth_device.go`, `server/internal/auth/password_config.go`, `password_limiter.go`, `server/cmd/server/router.go` |
| Managed workdirs versus `local_directory/in_place`; chat directory-lock exemption | `server/internal/daemon/execenv/execenv.go`, `server/internal/daemon/local_directory.go` |
| Human collaboration versus source-workspace membership; permanent shared-execution retirement | `server/internal/collaboration/access.go`, `packages/views/collaboration/workflow.tsx`, `server/internal/service/collaboration_retirement.go` |
| Comment saved versus each target admitted versus work delivered | `server/internal/handler/squad_briefing.go`, `server/cmd/multica/cmd_comment_trigger_outcomes.go` |
| Workspace MCP write-only configuration versus agent MCP and audited env reads | `server/internal/handler/workspace_mcp_api.go`, `agent.go`, `agent_env.go` |
| Approval decision versus execution report; knowledge confirmation versus runtime use | `server/internal/handler/agent_approval.go`, `server/internal/service/collaboration_knowledge_runtime.go` |
| Usage task/runtime counts versus failure-rate populations | `server/pkg/db/queries/task_usage.sql`, `packages/views/dashboard/components/dashboard-page.tsx` |

Update directly linked pages that repeat the same claim. For example, changing
the security page's directory-isolation description also requires checking the
project-resources page. Identify old screenshots explicitly and describe the
current entry point; an old screenshot's four choices must not override the
five choices in the current skill creation UI. Keep English and Chinese
`developers/conventions` aligned when correcting their shared contracts.

### Feature coverage audits

Inventory both workspace navigation (`app-sidebar.tsx`) and account-level
collaboration (`global-scope-navigation.tsx`), plus settings entries and gated
features. Record source evidence and the destination guide for each surface;
`feature-overview.zh.mdx` is the user-facing map, while audit evidence belongs
under `docs/audits/`. Verify visible labels against the locale files, not file
names: Chat selects a single agent even when the picker receives squad metadata.

A current-working-tree audit can include uncommitted implementation. Record that
baseline explicitly and never present it as proof that an installed desktop or
server already ships the feature. The Help menu's desktop version is independent
of the server-provided docs manifest version. Keep planned-only features out of
usage instructions. The example audit is
`docs/audits/2026-11-07-user-docs-coverage.zh-CN.md`.

## 6. Good/Base/Bad Cases

- **Good**: replace `git clone https://github.com/multica-ai/multica.git`
  with `git clone <内网镜像仓库>/multica.git` plus a note that the admin
  provides the address.
- **Base**: keep a tool vendor's docs URL as plain text with
  "内网不可达" annotation.
- **Bad**: keep an unannotated `curl … raw.githubusercontent.com` install
  command; delete a page from meta but leave the `.zh.mdx` (or vice versa);
  point a "查看文档" button at a removed slug.

## 7. Tests Required

- `node scripts/generate-docs-bundle.mjs` — structural two-way validation.
- `apps/docs` vitest (`docs-anchor-parity.test.ts`, bundle drift test).
- `go test ./internal/docs/...` (embed validation) and
  `go test ./internal/handler/ -run Docs` against a cloned template DB
  (handler fixtures need a migrated database; see project memory).
- Grep the regenerated bundle for removed slugs — zero matches expected.
- For a multi-page content audit, generate into a temporary output directory and
  compare all files byte-for-byte. Check Markdown links and image references
  against manifest pages/assets and generated TOC IDs, excluding code blocks.
  Record semantic review separately from these structural checks. Run
  `pnpm --filter @multica/docs typecheck` and `pnpm --filter @multica/docs build`
  to validate the docs package and actual MDX compilation; it has no standalone
  `lint` script.
- Handler docs tests require the package's migrated database fixture even though
  the endpoints themselves only read the bundle. Use an isolated clone and
  verify named tests actually ran. Current `TestMain` fails nonzero for an
  unreachable database; older candidates may print `Skipping tests` and exit
  successfully. A package exit status never substitutes for named-test evidence.

## Wrong vs Correct

### Wrong

```jsonc
// meta.zh.json entry removed, file left in place
// → generate-docs-bundle fails: "generated pages missing from meta"
```

### Correct

```
delete apps/docs/content/docs/<slug>.zh.mdx
remove "<slug>" from meta.zh.json pages[]
run node scripts/generate-docs-bundle.mjs
commit source + meta + regenerated server/internal/docs/content/ together
grep remaining .zh.mdx + bundle for "<slug>" → 0 hits
```


## 8. Mermaid diagrams in user guides

Author diagrams as ordinary fenced `mermaid` blocks, with `accTitle` and
`accDescr` plus adjacent prose that explains the decision or boundary. Keep
language exactly `mermaid`; lookalikes are code. Do not add JSX Mermaid imports
or expand the generator's closed JSX whitelist: the bundle preserves fences,
while the public MDX compiler uses `remarkMdxMermaid` from the existing
`fumadocs-core/mdx-plugins` and binds `Mermaid` at both page entry points.

The application reader dispatches fences through `DocsDiagram`, reusing the
near-viewport `LazyRichBlock`, editor `MermaidDiagram` and its viewer. Style only
the diagram wrapper; never attach editor prose styles to the whole article.
Preserve strict rendering and the empty iframe sandbox. The iframe document
must inherit the host's computed `color-scheme` in both inline and viewer
modes: Chromium otherwise paints a white canvas under transparent SVGs when
the parent is dark. Include `min-w-0` at the reader's outer flex boundary so
natural SVG widths scroll inside the diagram instead of widening the page.

Diagram shapes convey meaning. Use neutral theme tokens with readable node,
decision and cluster outlines; keep the outer card border quiet. Do not hardcode
colors or Mermaid init directives in content. Preserve real font stacks in SVG
and avoid shrinking a wide diagram until labels are illegible. Application
viewers retain zoom, source, export, Escape and focus return.

Validation must include Mermaid parsing and source preservation, both compiled
public routes and the real in-app renderer, light/dark and narrow layouts,
error/source fallback, and viewer keyboard/zoom behavior. Wait for the iframe's
SVG and fonts to paint before screenshots; `srcdoc` containing SVG is not proof
that pixels have appeared. Tall-diagram captures must fit inside their scrolling
ancestor or be captured in sections. The canonical wiring tests are
`docs-content.test.tsx` and `mermaid-fences.test.ts`; renderer/viewer behavior
stays in their existing suites.
