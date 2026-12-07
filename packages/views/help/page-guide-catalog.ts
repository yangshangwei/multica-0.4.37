import { DOCS_SLUGS, type DocsSlug } from "@multica/core/docs";
import { paths } from "@multica/core/paths";

export const PAGE_GUIDE_IDS = [
  "chat", "inbox", "my-issues", "issues", "projects", "iterations", "triage",
  "agents", "squads", "autopilots", "skills", "mcp", "runtimes", "marketplace",
  "usage", "settings", "collaboration", "collaboration-notifications",
] as const;
export type GuideId = (typeof PAGE_GUIDE_IDS)[number];

/** Content identity only; opening state belongs to the entry that owns it. */
export interface PageGuideContext {
  id: GuideId;
  variant?: string;
  docsHref?: string;
  label?: string;
}

const DOCS: Partial<Record<GuideId, DocsSlug>> = {
  issues: DOCS_SLUGS.issues,
  "my-issues": DOCS_SLUGS.issues,
  projects: DOCS_SLUGS.projects,
  iterations: DOCS_SLUGS.iterations,
  triage: DOCS_SLUGS.triage,
  agents: DOCS_SLUGS.agents,
  squads: DOCS_SLUGS.squads,
  autopilots: DOCS_SLUGS.autopilots,
  skills: DOCS_SLUGS.skills,
  mcp: DOCS_SLUGS.mcp,
  runtimes: DOCS_SLUGS.daemonRuntimes,
  usage: DOCS_SLUGS.usage,
};

export function pageGuideDocsHref(id: GuideId, workspaceSlug: string | null): string | undefined {
  const slug = DOCS[id];
  return slug && workspaceSlug ? paths.workspace(workspaceSlug).docsPage(slug) : undefined;
}

export function pageGuideContextKey(context: PageGuideContext): string {
  return JSON.stringify([context.id, context.variant ?? "", context.docsHref ?? "", context.label ?? ""]);
}
