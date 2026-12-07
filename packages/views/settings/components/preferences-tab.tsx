"use client";

import type { SettingsIntroductionProps } from "./settings-layout";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCurrentWorkspace } from "@multica/core/paths";
import { iterationCapabilitiesOptions } from "@multica/core/iterations";
import { triageSettingsOptions } from "@multica/core/triage";
import { Button } from "@multica/ui/components/ui/button";
import { SidebarNavigationModeControl } from "../../layout/sidebar-navigation-mode-control";
import { SidebarNavigationEditor } from "../../layout/sidebar-navigation-editor";
import { SIDEBAR_NAVIGATION_ENTRIES, sidebarEntryAvailability } from "../../layout/sidebar-navigation-model";
import { useSidebarNavigationPreferences } from "../../layout/use-sidebar-navigation-preferences";
import { toast } from "sonner";
import { Switch } from "@multica/ui/components/ui/switch";
import {
  MANUAL_CREATE_FIELDS,
  QUICK_CREATE_FIELDS,
  useIssueCreateSettingsStore,
} from "@multica/core/issues/stores/issue-create-settings-store";
import { useChatStore } from "@multica/core/chat";
import { useT } from "../../i18n";
import { PersonalPreferences } from "./personal-preferences";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsTab,
} from "./settings-layout";

export function PreferencesTab({ introduction }: SettingsIntroductionProps = {}) {
  const { t } = useT("settings");
  return (
    <SettingsTab introduction={introduction} title={t(($) => $.page.tabs.preferences)}>
      <PersonalPreferences />
      <NavigationPreferencesSection />
      <IssueCreateFieldsSections />
      <FloatingChatSection />
    </SettingsTab>
  );
}

function NavigationPreferencesSection() {
  const { t } = useT("settings");
  const { t: layoutT } = useT("layout");
  const preferences = useSidebarNavigationPreferences();
  const workspace = useCurrentWorkspace();
  const [editorOpen, setEditorOpen] = useState(false);
  // Editing the directory only observes existing capability snapshots.
  const { data: iteration } = useQuery({ ...iterationCapabilitiesOptions(workspace?.id ?? ""), enabled: false });
  const { data: triage } = useQuery({ ...triageSettingsOptions(workspace?.id ?? ""), enabled: false });
  const capabilities = {
    hasWorkspace: !!workspace,
    iterationEnabled: iteration ? iteration.supported === true && iteration.manual === true && iteration.enabled === true : undefined,
    triageEnabled: triage?.enabled,
  };
  const entries = Object.values(SIDEBAR_NAVIGATION_ENTRIES).map((entry) => ({
    id: entry.id,
    label: layoutT(($) => $.nav[entry.labelKey]),
    availability: sidebarEntryAvailability(entry.id, capabilities),
  }));
  return <SettingsSection title={t(($) => $.preferences.navigation.title)} description={t(($) => $.preferences.navigation.hint)}>
    <SettingsCard>
      <SettingsRow label={layoutT(($) => $.navigation.mode)}>
        <SidebarNavigationModeControl mode={preferences.mode} disabled={!preferences.ready} onModeChange={(mode) => { setEditorOpen(false); preferences.setMode(mode); }} />
      </SettingsRow>
      <SettingsRow label={layoutT(($) => $.navigation.favorites)}>
        <SidebarNavigationEditor open={editorOpen} onOpenChange={setEditorOpen} entries={entries} pinnedEntryIds={preferences.pinnedEntryIds} onPinnedEntryIdsChange={preferences.setPinnedEntryIds} onReset={preferences.resetPinnedEntryIds} disabled={!preferences.ready} trigger={<Button variant="outline" disabled={!preferences.ready} className="max-lg:min-h-11 [@media(any-pointer:coarse)]:min-h-11">{layoutT(($) => $.navigation.edit)}</Button>} />
      </SettingsRow>
    </SettingsCard>
  </SettingsSection>;
}

/**
 * Create-issue field visibility — the two sections that used to be the
 * standalone "Issue" tab. One group per create mode (agent quick create /
 * manual create), each a switch list of the fields that mode keeps on its
 * dialog toolbar. Persisted client-side per workspace; a field toggled off
 * stays reachable from the dialog's ⋯ overflow and re-surfaces automatically
 * while it holds a value, so hiding is never destructive.
 */
function IssueCreateFieldsSections() {
  const { t } = useT("settings");
  const quickFields = useIssueCreateSettingsStore((s) => s.quickCreateFields);
  const setQuickVisible = useIssueCreateSettingsStore((s) => s.setQuickCreateFieldVisible);
  const manualFields = useIssueCreateSettingsStore((s) => s.manualCreateFields);
  const setManualVisible = useIssueCreateSettingsStore((s) => s.setManualCreateFieldVisible);

  const savedToast = () =>
    toast.success(t(($) => $.auto_save.toast_saved), { id: "settings-auto-save" });

  return (
    <>
      <SettingsSection
        title={t(($) => $.issue.quick_create_title)}
        description={t(($) => $.issue.quick_create_description)}
      >
        <SettingsCard>
          {QUICK_CREATE_FIELDS.map((field) => (
            <SettingsRow key={field} label={t(($) => $.issue.fields[field])}>
              <Switch
                checked={quickFields.includes(field)}
                onCheckedChange={(checked) => {
                  setQuickVisible(field, checked);
                  savedToast();
                }}
                aria-label={t(($) => $.issue.fields[field])}
              />
            </SettingsRow>
          ))}
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title={t(($) => $.issue.manual_create_title)}
        description={t(($) => $.issue.manual_create_description)}
      >
        <SettingsCard>
          {MANUAL_CREATE_FIELDS.map((field) => (
            <SettingsRow key={field} label={t(($) => $.issue.fields[field])}>
              <Switch
                checked={manualFields.includes(field)}
                onCheckedChange={(checked) => {
                  setManualVisible(field, checked);
                  savedToast();
                }}
                aria-label={t(($) => $.issue.fields[field])}
              />
            </SettingsRow>
          ))}
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

/**
 * Floating chat window toggle — the section that used to be the standalone
 * "Chat" tab. When off, the FAB / overlay never mount and Chat is reachable
 * only from its dedicated tab. The preference is a persisted client setting
 * (`floatingChatEnabled`), so it applies immediately without a round-trip.
 */
function FloatingChatSection() {
  const { t } = useT("settings");
  const enabled = useChatStore((s) => s.floatingChatEnabled);
  const setEnabled = useChatStore((s) => s.setFloatingChatEnabled);

  return (
    <SettingsSection title={t(($) => $.chat.floating_title)}>
      <SettingsCard>
        <SettingsRow
          label={t(($) => $.chat.floating_label)}
          description={t(($) => $.chat.floating_hint)}
        >
          <Switch
            checked={enabled}
            onCheckedChange={(checked) => {
              setEnabled(checked);
              toast.success(t(($) => $.auto_save.toast_saved), {
                id: "settings-auto-save",
              });
            }}
            aria-label={t(($) => $.chat.floating_label)}
          />
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
  );
}
