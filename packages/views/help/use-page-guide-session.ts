"use client";

import { useMemo } from "react";
import { useModalStore } from "@multica/core/modals";
import { useWorkspaceSlug } from "@multica/core/paths";
import { currentPath, useOptionalNavigation } from "../navigation";
import { usePersonalSettingsOwner } from "../settings/components/personal-settings-owner";
import { pageGuideContextKey, type PageGuideContext } from "./page-guide-catalog";

/** Only identity/navigation changes retire a guide; Query refetches do not. */
export function usePageGuideSession(context: PageGuideContext | null) {
  const owner = usePersonalSettingsOwner();
  const navigation = useOptionalNavigation();
  const workspaceSlug = useWorkspaceSlug();
  const path = navigation ? currentPath(navigation) : "";
  const navigationKey = navigation?.navigationKey;
  const viewInstanceKey = navigation?.viewInstanceKey;
  const contextKey = context ? pageGuideContextKey(context) : "";
  const modal = useModalStore((state) => state.modal);
  const creation = useModalStore((state) => state.workspaceIssueCreation);
  const identity = useMemo(() => ({ owner, workspaceSlug, path, navigationKey, viewInstanceKey, contextKey }),
    [owner, workspaceSlug, path, navigationKey, viewInstanceKey, contextKey]);
  return { identity, blocked: modal !== null || creation !== null || owner.status !== "authenticated" };
}
