import type { DocsManifest, DocsSearchEntry } from "./types";

export interface DocsSearchOptions {
  limit?: number;
  matchesPinyin?: (text: string, query: string) => boolean;
}

export interface DocsSearchResult {
  entry: DocsSearchEntry;
  score: number;
  snippet: string | null;
  highlightQuery: string;
}

// Split mixed CJK + ASCII/symbol runs inside whitespace-separated terms so
// queries like "docker配置" still match sections containing both "docker" and "配置".
const TOKEN_SEGMENT = /[\u4e00-\u9fff\u3400-\u4dbf]+|[^\s\u4e00-\u9fff\u3400-\u4dbf]+/g;

export function tokenizeDocsQuery(rawQuery: string): string[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return [];

  const tokens: string[] = [];
  for (const word of trimmed.split(/\s+/)) {
    if (!word) continue;
    const parts = word.match(TOKEN_SEGMENT);
    if (parts && parts.length > 0) {
      for (const part of parts) {
        if (!tokens.includes(part)) tokens.push(part);
      }
    } else if (!tokens.includes(word)) {
      tokens.push(word);
    }
  }
  return tokens;
}

/**
 * Build lightweight title/description entries from a manifest when the server
 * does not yet expose `/api/docs/search-index` (404 on older deployments).
 */
export function manifestToSearchEntries(manifest?: DocsManifest): DocsSearchEntry[] {
  if (!manifest) return [];
  const entries: DocsSearchEntry[] = [];
  for (const group of manifest.groups) {
    for (const item of group.items) {
      entries.push({
        slug: item.slug,
        group: group.label,
        title: item.title,
        ...(item.description ? { description: item.description } : {}),
        section: null,
        anchor: null,
        depth: 1,
        content: "",
      });
    }
  }
  return entries;
}

/**
 * Search pre-built documentation entries entirely on the client.
 *
 * Every query token must match somewhere in the entry (title, section,
 * description, content, group, slug, or optional pinyin on title/section).
 * Matches in document titles and section headings rank ahead of body matches.
 */
export function searchDocsIndex(
  entries: DocsSearchEntry[],
  rawQuery: string,
  options: DocsSearchOptions = {},
): DocsSearchResult[] {
  const fullQuery = rawQuery.trim().toLowerCase();
  if (!fullQuery) return [];

  const tokens = tokenizeDocsQuery(rawQuery);
  if (tokens.length === 0) return [];

  const { limit, matchesPinyin } = options;
  const highlightQuery = tokens.join(" ");
  const results: DocsSearchResult[] = [];

  for (const entry of entries) {
    const titleLower = entry.title.toLowerCase();
    const sectionLower = entry.section?.toLowerCase() ?? "";
    const descriptionLower = entry.description?.toLowerCase() ?? "";
    const contentLower = entry.content.toLowerCase();
    const groupLower = entry.group?.toLowerCase() ?? "";
    const slugLower = entry.slug.toLowerCase();

    let score = 0;
    let matchedAllTokens = true;
    let firstContentMatchIndex = -1;
    let firstContentMatchLength = 0;

    for (const token of tokens) {
      let tokenScore = 0;

      if (titleLower.includes(token)) {
        tokenScore += titleLower === token ? 90 : titleLower.startsWith(token) ? 55 : 40;
      } else if (matchesPinyin && matchesPinyin(entry.title, token)) {
        tokenScore += 28;
      }

      if (sectionLower) {
        if (sectionLower.includes(token)) {
          tokenScore += sectionLower === token ? 80 : sectionLower.startsWith(token) ? 50 : 35;
        } else if (matchesPinyin && matchesPinyin(entry.section!, token)) {
          tokenScore += 24;
        }
      }

      if (descriptionLower.includes(token)) {
        tokenScore += 20;
      }

      const contentIdx = contentLower.indexOf(token);
      if (contentIdx !== -1) {
        const isCodeLike = /[_-]/.test(token);
        tokenScore += isCodeLike ? 22 : 12;
        if (firstContentMatchIndex === -1) {
          firstContentMatchIndex = contentIdx;
          firstContentMatchLength = token.length;
        }
      }

      if (groupLower.includes(token)) {
        tokenScore += 10;
      } else if (matchesPinyin && entry.group && matchesPinyin(entry.group, token)) {
        tokenScore += 8;
      }

      if (slugLower.includes(token)) {
        tokenScore += 14;
      }

      if (tokenScore === 0) {
        matchedAllTokens = false;
        break;
      }
      score += tokenScore;
    }

    if (!matchedAllTokens) continue;

    // Exact full-query phrase bonuses.
    if (titleLower === fullQuery) score += 200;
    else if (titleLower.includes(fullQuery)) score += titleLower.startsWith(fullQuery) ? 140 : 110;

    if (sectionLower) {
      if (sectionLower === fullQuery) score += 170;
      else if (sectionLower.includes(fullQuery)) score += sectionLower.startsWith(fullQuery) ? 120 : 90;
    }

    if (descriptionLower.includes(fullQuery)) score += 45;

    const fullContentIdx = contentLower.indexOf(fullQuery);
    if (fullContentIdx !== -1) {
      score += 35;
      firstContentMatchIndex = fullContentIdx;
      firstContentMatchLength = fullQuery.length;
    }

    if (slugLower.includes(fullQuery)) score += 35;

    // Prefer page-level intro slightly over subsections when score ties,
    // and H2 over H3.
    if (entry.depth === 1) score += 5;
    else if (entry.depth === 2) score += 2;

    const snippet = buildSnippet(entry, firstContentMatchIndex, firstContentMatchLength);
    results.push({ entry, score, snippet, highlightQuery });
  }

  results.sort((a, b) => b.score - a.score);
  return limit !== undefined && limit >= 0 ? results.slice(0, limit) : results;
}

const SNIPPET_BEFORE = 32;
const SNIPPET_MAX_LEN = 120;

function buildSnippet(
  entry: DocsSearchEntry,
  matchIndex: number,
  matchLength: number,
): string | null {
  const content = entry.content.trim();
  if (matchIndex >= 0 && content) {
    const start = Math.max(0, matchIndex - SNIPPET_BEFORE);
    const end = Math.min(content.length, Math.max(start + SNIPPET_MAX_LEN, matchIndex + matchLength + 48));
    const slice = content.slice(start, end).trim();
    const prefix = start > 0 ? "…" : "";
    const suffix = end < content.length ? "…" : "";
    return `${prefix}${slice}${suffix}`;
  }

  if (entry.description) {
    return entry.description;
  }

  if (content) {
    return content.length > SNIPPET_MAX_LEN
      ? `${content.slice(0, SNIPPET_MAX_LEN).trimEnd()}…`
      : content;
  }

  return null;
}
