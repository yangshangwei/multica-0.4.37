export { useNavigationStore } from "./store";
export { navigationScope, resolveScopePath, useScopeHistoryStore } from "./scope-history";
export type { NavigationScope } from "./scope-history";
export { createSidebarPreferencesStore, useSidebarPreferences } from "./sidebar-preferences";
export type { SidebarGroup } from "./sidebar-preferences";

export { SIDEBAR_ENTRY_IDS, DEFAULT_SIDEBAR_NAVIGATION, normalizeSidebarNavigation, sidebarNavigationOwner } from "./sidebar-navigation";
export type { SidebarEntryId, SidebarNavigationMode, SidebarNavigationPreferences } from "./sidebar-navigation";
