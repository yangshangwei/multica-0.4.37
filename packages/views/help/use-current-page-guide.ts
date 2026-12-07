"use client";

import { useStore } from "zustand";
import { useFeatureEnabled } from "@multica/core/config";
import { BILLING_WORKSPACE_SUBSCRIPTIONS_FLAG, PLUGINS_V1_FLAG } from "@multica/core/feature-flags";
import { useWorkspaceSlug } from "@multica/core/paths";
import { myIssuesViewStore } from "@multica/core/issues/stores/my-issues-view-store";
import { useIssuesScope } from "@multica/core/issues/stores/issues-scope-store";
import { useNavigation } from "../navigation";
import { resolveSettingsGuideTab, type SettingsGuideTab } from "../settings/components/settings-nav";
import { resolvePageGuideContext } from "./page-guide-context";

export function useCurrentPageGuide(settingsTabs?: readonly SettingsGuideTab[]) {
  const navigation = useNavigation();
  const workspaceSlug = useWorkspaceSlug();
  const myIssuesScope = useStore(myIssuesViewStore, (state) => state.scope);
  const issuesScope = useIssuesScope("issues");
  const plugins = useFeatureEnabled(PLUGINS_V1_FLAG, false);
  const billing = useFeatureEnabled(BILLING_WORKSPACE_SUBSCRIPTIONS_FLAG, false);
  const settings = resolveSettingsGuideTab(navigation.searchParams.get("tab"), {
    [PLUGINS_V1_FLAG]: plugins,
    [BILLING_WORKSPACE_SUBSCRIPTIONS_FLAG]: billing,
  }, settingsTabs);
  return resolvePageGuideContext({
    pathname: navigation.pathname, searchParams: navigation.searchParams, hash: navigation.hash,
    workspaceSlug, myIssuesScope, issuesScope, settings,
  });
}
