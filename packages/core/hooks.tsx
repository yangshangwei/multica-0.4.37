"use client";

import { useCurrentWorkspace, useWorkspaceScope } from "./paths/hooks";

/** Workspace identity from an explicit panel scope or the existing route provider. */
export function useOptionalWorkspaceId(): string | undefined {
  const scope = useWorkspaceScope();
  const ws = useCurrentWorkspace();
  return scope?.id ?? ws?.id;
}

export function useWorkspaceId(): string {
  const id = useOptionalWorkspaceId();
  if (!id) throw new Error("useWorkspaceId: no workspace selected — ensure component renders inside a workspace route");
  return id;
}
