// Pure builder for the section-level search index emitted alongside the
// embedded docs bundle.
//
// Each documentation page is split into:
//   1. An intro entry (section: null, anchor: null, depth: 1) carrying the page
//      title, description, and any prose before the first H2/H3 heading.
//   2. One entry per H2/H3 heading (matching extractToc's exact github-slugger
//      id) carrying the cleaned text up to the next H2/H3 heading.
//
// Splitting by section ensures search hits point straight to the matching
// subsection (#anchor) and keep snippets scoped to that section rather than
// dumping unrelated text from elsewhere on the page.

import GithubSlugger from "github-slugger";

const FENCE_OPEN = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const CONTAINER_OPEN = /^[ \t]*:::[A-Za-z0-9_-]*(?:\{[^}]*\})?[ \t]*$/;
const CONTAINER_CLOSE = /^[ \t]*:::[ \t]*$/;
const LEAF_DIRECTIVE = /^[ \t]*::([A-Za-z0-9_-]+)(?:\{([^}]*)\})?[ \t]*$/;

/**
 * Split a rendered-ready docs markdown body (already passed through
 * `jsxToDirective`) into clean section chunks suitable for client search.
 */
export function extractPageSearchSections(body) {
  const slugger = new GithubSlugger();
  const sections = [];

  let current = {
    section: null,
    anchor: null,
    depth: 1,
    lines: [],
  };

  let fence = null;
  let fenceLang = "";
  let fenceLines = [];

  const flushFence = () => {
    if (fenceLang !== "mermaid" && fenceLines.length > 0) {
      current.lines.push(fenceLines.join(" "));
    }
    fence = null;
    fenceLang = "";
    fenceLines = [];
  };

  const pushCurrent = () => {
    sections.push({
      section: current.section,
      anchor: current.anchor,
      depth: current.depth,
      content: normalizeSearchText(current.lines.join("\n")),
    });
  };

  for (const rawLine of body.split(/\r?\n/)) {
    if (fence) {
      const close = new RegExp(`^[ \\t]*${escapeRegex(fence[0])}{${fence.length},}[ \\t]*$`);
      if (close.test(rawLine)) {
        flushFence();
      } else if (fenceLang !== "mermaid") {
        const trimmed = rawLine.trim();
        if (trimmed) fenceLines.push(trimmed);
      }
      continue;
    }

    const openingFence = FENCE_OPEN.exec(rawLine);
    if (openingFence) {
      fence = openingFence[1];
      fenceLang = openingFence[2].trim().toLowerCase().split(/\s+/)[0] ?? "";
      fenceLines = [];
      continue;
    }

    const heading = /^(#{2,3})\s+(.+?)\s*$/.exec(rawLine);
    if (heading) {
      pushCurrent();
      const title = stripInlineMarkdown(heading[2]);
      current = {
        section: title,
        anchor: slugger.slug(title),
        depth: heading[1].length,
        lines: [],
      };
      continue;
    }

    // Skip single H1 if present in body (page title already lives on entry.title).
    if (/^#\s+/.test(rawLine)) continue;

    // Strip directive wrappers while keeping callout prose and video titles.
    if (CONTAINER_OPEN.test(rawLine) || CONTAINER_CLOSE.test(rawLine)) {
      continue;
    }
    const leaf = LEAF_DIRECTIVE.exec(rawLine);
    if (leaf) {
      const titleMatch = /\btitle="([^"]*)"/.exec(leaf[2] ?? "");
      if (titleMatch?.[1]) {
        current.lines.push(titleMatch[1]);
      }
      continue;
    }

    // Skip markdown table divider rows like `| --- | :---: |`.
    if (/^[ \t]*\|?(?:[ \t]*:?-{2,}:?[ \t]*\|)+[ \t]*:?-{2,}:?[ \t]*\|?[ \t]*$/.test(rawLine)) {
      continue;
    }

    // Skip horizontal rules.
    if (/^[ \t]*(?:---+|\*\*\*+|___+)[ \t]*$/.test(rawLine)) {
      continue;
    }

    current.lines.push(rawLine);
  }

  if (fence) {
    flushFence();
  }
  pushCurrent();

  return sections;
}

/**
 * Build the full `{ entries }` search index in manifest navigation order.
 */
export function buildSearchIndex(nav, pages) {
  const entries = [];

  for (const group of nav.groups) {
    for (const item of group.items) {
      const page = pages.get(item.slug);
      if (!page) {
        throw new Error(`Cannot build search index: missing page "${item.slug}"`);
      }
      const sections = extractPageSearchSections(page.body);
      for (const sec of sections) {
        const entry = {
          slug: item.slug,
          group: group.label ?? null,
          title: page.title,
          section: sec.section,
          anchor: sec.anchor,
          depth: sec.depth,
          content: sec.content,
        };
        if (sec.depth === 1 && page.description) {
          entry.description = page.description;
        }
        entries.push(entry);
      }
    }
  }

  return { entries };
}

function normalizeSearchText(raw) {
  return raw
    // Images: keep alt text if non-empty, drop image URL.
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => (alt ? ` ${alt} ` : " "))
    // Markdown links: keep visible label, drop URL.
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    // Strip blockquote and list markers at line start.
    .replace(/^[ \t]*(?:>+[ \t]*)+/gm, "")
    .replace(/^[ \t]*(?:[-*+]|\d+\.)[ \t]+/gm, "")
    // Table pipes separate cells cleanly.
    .replace(/\|/g, " ")
    // Unwrap inline code, bold, italic, strikethrough.
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, "$1$2")
    .replace(/~~([^~]+)~~/g, "$1")
    // Collapse whitespace.
    .replace(/\s+/g, " ")
    .trim();
}

function stripInlineMarkdown(text) {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
