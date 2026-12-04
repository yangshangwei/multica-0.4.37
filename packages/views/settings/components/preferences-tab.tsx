"use client";

import { useMemo, useRef, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@multica/ui/components/ui/select";
import { Switch } from "@multica/ui/components/ui/switch";
import { useTheme } from "@multica/ui/components/common/theme-provider";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@multica/core/i18n";
import { useLocaleAdapter } from "@multica/core/i18n/react";
import { useAuthStore } from "@multica/core/auth";
import { useCommentComposerStore } from "@multica/core/issues/stores";
import {
  MANUAL_CREATE_FIELDS,
  QUICK_CREATE_FIELDS,
  useIssueCreateSettingsStore,
} from "@multica/core/issues/stores/issue-create-settings-store";
import { useChatStore } from "@multica/core/chat";
import { api } from "@multica/core/api";
import { browserTimezone, timezoneOptions } from "../../common/timezone-select";
import { useT } from "../../i18n";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsTab,
} from "./settings-layout";

export function PreferencesTab() {
  const { theme, setTheme } = useTheme();
  const { t, i18n } = useT("settings");
  const localeAdapter = useLocaleAdapter();
  const user = useAuthStore((s) => s.user);

  // i18next.language can be a region-tagged BCP-47 string (e.g. "en-US",
  // "zh-Hans-CN") returned by intl-localematcher. Normalize to a supported
  // locale before comparing — otherwise the radio shows neither option active.
  const currentLocale: SupportedLocale = SUPPORTED_LOCALES.includes(
    i18n.language as SupportedLocale,
  )
    ? (i18n.language as SupportedLocale)
    : DEFAULT_LOCALE;

  const themeOptions = [
    { value: "light" as const, label: t(($) => $.preferences.theme.light) },
    { value: "dark" as const, label: t(($) => $.preferences.theme.dark) },
    { value: "system" as const, label: t(($) => $.preferences.theme.system) },
  ];

  const languageOptions: { value: SupportedLocale; label: string }[] = [
    { value: "en", label: t(($) => $.preferences.language.english) },
    { value: "zh-Hans", label: t(($) => $.preferences.language.chinese) },
  ];

  // Persist locally → sync to user.language → reload. Reload (vs in-place
  // changeLanguage) avoids hydration mismatch and is the i18next-recommended
  // pattern for App Router.
  //
  // If the cross-device sync (PATCH /api/me) fails, the local cookie is
  // already written so the new locale will take effect after reload — but
  // the user's other devices won't see the change. Surface that explicitly
  // via a toast and delay the reload long enough for the toast to be read,
  // otherwise the failure would be invisible.
  const handleLanguageChange = async (next: SupportedLocale) => {
    if (next === currentLocale) return;
    localeAdapter.persist(next);

    let syncFailed = false;
    if (user) {
      try {
        await api.updateMe({ language: next });
      } catch {
        syncFailed = true;
      }
    }

    if (syncFailed) {
      toast.warning(t(($) => $.preferences.language.sync_failed));
      // Give the toast 2.5s of visible time before navigating away.
      setTimeout(() => window.location.reload(), 2500);
      return;
    }
    toast.success(t(($) => $.auto_save.toast_saved), {
      id: "settings-auto-save",
    });
    // Keep the confirmation visible before the locale reload replaces the UI.
    setTimeout(() => window.location.reload(), 900);
  };

  return (
    <SettingsTab title={t(($) => $.page.tabs.preferences)}>
      <SettingsSection title={t(($) => $.preferences.general_title)}>
        <SettingsCard>
          <SettingsRow
            label={t(($) => $.preferences.theme.title)}
            size="select"
          >
            <Select
              items={themeOptions}
              value={theme}
              onValueChange={async (next) => {
                if (!next || next === theme) return;
                const saved = await setTheme(next as (typeof themeOptions)[number]["value"]);
                if (saved === false) return;
                toast.success(t(($) => $.auto_save.toast_saved), {
                  id: "settings-auto-save",
                });
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full"
                aria-label={t(($) => $.preferences.theme.title)}
              >
                <SelectValue>
                  {themeOptions.find((option) => option.value === theme)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {themeOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <SettingsRow
            label={t(($) => $.preferences.language.title)}
            size="select"
          >
            <Select
              items={languageOptions}
              value={currentLocale}
              onValueChange={(next) => {
                if (next) void handleLanguageChange(next as SupportedLocale);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full"
                aria-label={t(($) => $.preferences.language.title)}
              >
                <SelectValue>
                  {languageOptions.find((option) => option.value === currentLocale)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {languageOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <TimezoneRow />

          <StickyCommentBarRow />
        </SettingsCard>
      </SettingsSection>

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

function StickyCommentBarRow() {
  const { t } = useT("settings");
  const sticky = useCommentComposerStore((s) => s.sticky);
  const toggleSticky = useCommentComposerStore((s) => s.toggleSticky);

  return (
    <SettingsRow
      label={t(($) => $.preferences.sticky_comment_bar.title)}
      description={t(($) => $.preferences.sticky_comment_bar.hint)}
    >
      <Switch
        checked={sticky}
        onCheckedChange={() => {
          toggleSticky();
          toast.success(t(($) => $.auto_save.toast_saved), {
            id: "settings-auto-save",
          });
        }}
        aria-label={t(($) => $.preferences.sticky_comment_bar.title)}
      />
    </SettingsRow>
  );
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

// Base UI rejects "" as a SelectItem value, so route the "no preference"
// state through this sentinel and translate at the wire boundary.
const BROWSER_TZ_VALUE = "__browser__";

function TimezoneRow() {
  const { t } = useT("settings");
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const stored = user?.timezone ?? null;
  const browser = browserTimezone();
  const value = stored ?? BROWSER_TZ_VALUE;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // Full IANA list (from timezoneOptions in common/timezone-select) so a
  // user needing a non-curated zone isn't stuck with ~18 common ones.
  // Memoized — timezoneOptions enumerates ~600 IANA zones per call.
  const options = useMemo(
    () => timezoneOptions(stored ?? browser),
    [stored, browser],
  );

  const handleChange = async (next: string) => {
    if (!user || next === value || savingRef.current) return;
    const payload = next === BROWSER_TZ_VALUE ? "" : next;
    savingRef.current = true;
    setSaving(true);
    try {
      const updated = await api.updateMe({ timezone: payload });
      setUser(updated);
      toast.success(t(($) => $.auto_save.toast_saved), {
        id: "settings-auto-save",
      });
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : t(($) => $.preferences.timezone.sync_failed),
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const formatTZLabel = (tz: string) => {
    if (tz === BROWSER_TZ_VALUE) {
      return `${browser}${t(($) => $.preferences.timezone.browser_suffix)}`;
    }
    return tz;
  };

  return (
    <SettingsRow
      label={t(($) => $.preferences.timezone.title)}
      description={t(($) => $.preferences.timezone.hint)}
      size="select-wide"
    >
      <Select
        items={[
          { value: BROWSER_TZ_VALUE, label: formatTZLabel(BROWSER_TZ_VALUE) },
          ...options.map((timezone) => ({
            value: timezone,
            label: formatTZLabel(timezone),
          })),
        ]}
        value={value}
        disabled={saving || !user}
        onValueChange={(next) => {
          if (next) void handleChange(next);
        }}
      >
        <SelectTrigger
          size="sm"
          className="w-full font-mono text-caption"
          aria-label={t(($) => $.preferences.timezone.title)}
          aria-busy={saving}
        >
          <SelectValue>{formatTZLabel(value)}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end" className="max-h-72">
          <SelectItem value={BROWSER_TZ_VALUE} className="font-mono text-caption">
            {formatTZLabel(BROWSER_TZ_VALUE)}
          </SelectItem>
          {options.map((timezone) => (
            <SelectItem key={timezone} value={timezone} className="font-mono text-caption">
              {formatTZLabel(timezone)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {saving && (
        <p role="status" className="mt-1 text-caption text-muted-foreground">
          {t(($) => $.auto_save.saving)}
        </p>
      )}
    </SettingsRow>
  );
}
