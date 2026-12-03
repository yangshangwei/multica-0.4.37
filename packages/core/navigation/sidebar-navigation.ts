/** Stable menu identities, independent of routes, labels and workspace data. */
export const SIDEBAR_ENTRY_IDS = [
  "chat", "myIssues", "issues", "projects", "agents", "collaboration",
  "iterations", "triage", "squads", "autopilots", "skills", "mcp",
  "runtimes", "marketplace", "usage",
] as const;

export type SidebarEntryId = (typeof SIDEBAR_ENTRY_IDS)[number];
export type SidebarNavigationMode = "simple" | "full";
export interface SidebarNavigationPreferences {
  mode: SidebarNavigationMode;
  pinnedEntryIds: readonly SidebarEntryId[];
}

export const DEFAULT_SIDEBAR_NAVIGATION: SidebarNavigationPreferences = {
  mode: "full",
  pinnedEntryIds: ["chat", "myIssues", "projects", "agents", "collaboration"],
};

function isSidebarEntryId(value: unknown): value is SidebarEntryId {
  return SIDEBAR_ENTRY_IDS.some((id) => id === value);
}

export function normalizeSidebarNavigation(value: unknown): SidebarNavigationPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_SIDEBAR_NAVIGATION;
  const mode = "mode" in value && value.mode === "simple" ? "simple" : "full";
  if (!("pinnedEntryIds" in value) || !Array.isArray(value.pinnedEntryIds)) {
    return mode === "full" ? DEFAULT_SIDEBAR_NAVIGATION : { mode, pinnedEntryIds: DEFAULT_SIDEBAR_NAVIGATION.pinnedEntryIds };
  }
  const pinnedEntryIds = [...new Set(value.pinnedEntryIds.filter(isSidebarEntryId))];
  if (!pinnedEntryIds.includes("myIssues")) pinnedEntryIds.push("myIssues");
  return { mode, pinnedEntryIds };
}

/** Empty base URL is a valid same-origin Web server; session/workspace are not owners. */
export function sidebarNavigationOwner(baseUrl: string | null | undefined, userId: string | null | undefined): string | null {
  return typeof baseUrl === "string" && userId?.trim() ? JSON.stringify([baseUrl, userId]) : null;
}
