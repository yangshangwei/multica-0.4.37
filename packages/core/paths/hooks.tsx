"use client";

import { createContext, use, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Workspace } from "../types";
import { workspaceListOptions } from "../workspace/queries";
import { paths, type WorkspacePaths } from "./paths";

/**
 * Context for the current workspace slug (read from URL by the platform layer).
 *
 * apps/web populates this from Next.js `params.workspaceSlug` in
 * [workspaceSlug]/layout.tsx. apps/desktop populates it from react-router's
 * `useParams()` in the workspace route layout.
 *
 * packages/core/ cannot import next/navigation or react-router-dom directly,
 * so the slug arrives via this Context — mirroring how WorkspaceIdProvider
 * already works for workspace IDs.
 */
const WorkspaceSlugContext = createContext<string | null>(null);
const WorkspaceScopeContext = createContext<{ id: string; slug: string } | null>(null);

/** Explicit workspace context for a workspace-owned panel rendered under /account. */
export function WorkspaceScopeProvider({
  scope,
  children,
}: {
  scope: { id: string; slug: string };
  children: ReactNode;
}) {
  return (
    <WorkspaceScopeContext.Provider value={scope}>
      <WorkspaceSlugContext.Provider value={scope.slug}>
        {children}
      </WorkspaceSlugContext.Provider>
    </WorkspaceScopeContext.Provider>
  );
}

export function useWorkspaceScope() {
  return use(WorkspaceScopeContext);
}

export function WorkspaceSlugProvider({
  slug,
  children,
}: {
  slug: string | null;
  children: ReactNode;
}) {
  return (
    <WorkspaceSlugContext.Provider value={slug}>
      {children}
    </WorkspaceSlugContext.Provider>
  );
}

/** Current workspace slug from URL, or null outside workspace-scoped routes. */
export function useWorkspaceSlug(): string | null {
  return use(WorkspaceSlugContext);
}

/** Same as useWorkspaceSlug, but throws if called outside a workspace route. */
export function useRequiredWorkspaceSlug(): string {
  const slug = useWorkspaceSlug();
  if (!slug) {
    throw new Error(
      "useRequiredWorkspaceSlug called outside a workspace-scoped route",
    );
  }
  return slug;
}

/**
 * The currently-selected workspace, derived from URL slug + React Query list.
 * Returns null if slug is missing or doesn't match any workspace in the list.
 */
export function useCurrentWorkspace(): Workspace | null {
  const scope = useWorkspaceScope();
  const slug = useWorkspaceSlug();
  const { data: list = [] } = useQuery(workspaceListOptions());
  if (scope) return list.find((w) => w.id === scope.id) ?? null;
  if (!slug) return null;
  return list.find((w) => w.slug === slug) ?? null;
}

/**
 * Path builder bound to the current workspace. Throws if called outside a
 * workspace route — for cross-workspace links use paths.workspace(slug) directly.
 */
export function useWorkspacePaths(): WorkspacePaths {
  const slug = useRequiredWorkspaceSlug();
  return paths.workspace(slug);
}

/** Help content can use a workspace route or the workspace-independent account route. */
export function useHelpPaths(): Pick<WorkspacePaths, "docs" | "docsPage" | "changelog"> {
  const slug = useWorkspaceSlug();
  if (slug) return paths.workspace(slug);

  return {
    docs: () => paths.account({ help: "docs" }),
    docsPage: (page, anchor) => paths.account({ help: "docs", helpPage: page, helpAnchor: anchor }),
    changelog: (selection) => paths.account({
      help: "changelog",
      helpVersion: selection?.version,
      helpReleaseId: selection?.releaseId,
    }),
  };
}
