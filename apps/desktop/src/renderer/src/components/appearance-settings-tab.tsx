import type { SettingsIntroductionProps } from "@multica/views/settings";
import { useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@multica/ui/components/common/theme-provider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@multica/ui/components/ui/select";
import {
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsTab,
} from "@multica/views/settings";
import { useT } from "@multica/views/i18n";
import { useDesktopAppearance } from "../platform/desktop-appearance-provider";
import { DESKTOP_SKINS, type DesktopSkin } from "../../../shared/appearance";

/** Abstract previews inherit the same palette as the real desktop surfaces. */
function SkinPreview({ skin, dark }: { skin: DesktopSkin; dark: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-skin-preview={skin}
      className={`block aspect-[16/10] overflow-hidden rounded-[var(--radius)] bg-[var(--page-canvas)] ${dark ? "dark" : ""}`}
      style={skin === "glass" ? {
        background: "radial-gradient(ellipse at 0% 40%, var(--skin-glass-blue), transparent 65%), radial-gradient(ellipse at 22% 95%, var(--skin-glass-pink), transparent 62%), var(--skin-glass-base)",
      } : undefined}
    >
      <span
        className="flex h-1/6 items-center gap-1 border-b border-[var(--surface-border)] bg-[var(--app-shell)] px-2"
        style={skin === "glass" ? { backgroundColor: "var(--skin-glass-shell)" } : undefined}
      >
        <span className="h-1 w-1/4 rounded-full bg-[var(--muted-foreground)]" />
        <span className="h-1 w-1/6 rounded-full bg-[var(--surface-selected)]" />
      </span>
      <span className="flex h-5/6">
        <span
          className="flex w-1/4 flex-col gap-2 bg-[var(--sidebar)] px-2 py-3"
          style={skin === "glass" ? { backgroundColor: "var(--skin-glass-shell)" } : undefined}
        >
          <span className="h-1 w-full rounded-full bg-[var(--muted-foreground)]" />
          <span className="h-2 w-full rounded-[var(--radius)] bg-[var(--brand)]" />
          <span className="h-1 w-3/4 rounded-full bg-[var(--muted-foreground)]" />
        </span>
        <span className="flex flex-1 flex-col gap-2 bg-[var(--page-canvas)] p-3">
          <span className="mb-1 h-1.5 w-1/2 rounded-full bg-[var(--foreground)]" />
          <span className="h-3 w-full rounded-[var(--radius)] bg-[var(--surface-selected)]" />
          <span className="h-1 w-4/5 rounded-full bg-[var(--muted-foreground)]" />
          <span className="h-1 w-3/5 rounded-full bg-[var(--muted-foreground)]" />
        </span>
      </span>
    </span>
  );
}

export function AppearanceSettingsTab({ introduction }: SettingsIntroductionProps = {}) {
  const { t } = useT("settings");
  const { skin, setSkin } = useDesktopAppearance();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const id = useId();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const selectSkin = async (next: DesktopSkin) => {
    if (savingRef.current || next === skin) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await setSkin(next);
      toast.success(t(($) => $.auto_save.toast_saved), { id: "desktop-appearance-saved" });
    } catch {
      setSaveFailed(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const modeOptions = [
    { value: "light", label: t(($) => $.preferences.theme.light) },
    { value: "dark", label: t(($) => $.preferences.theme.dark) },
    { value: "system", label: t(($) => $.preferences.theme.system) },
  ];

  return (
    <SettingsTab introduction={introduction}
      title={t(($) => $.desktop.tabs.appearance)}
      description={t(($) => $.desktop.appearance.description)}
    >
      <SettingsSection>
        <SettingsCard>
          <SettingsRow
            label={t(($) => $.desktop.appearance.mode)}
            description={t(($) => $.desktop.appearance.mode_hint)}
            size="select"
          >
            <Select
              items={modeOptions}
              value={theme ?? "system"}
              onValueChange={(next) => {
                if (next && next !== theme) void setTheme(next);
              }}
            >
              <SelectTrigger size="sm" className="w-full" aria-label={t(($) => $.desktop.appearance.mode)}>
                <SelectValue>{modeOptions.find((option) => option.value === (theme ?? "system"))?.label}</SelectValue>
              </SelectTrigger>
              <SelectContent align="end">
                {modeOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
        </SettingsCard>
      </SettingsSection>

      <fieldset className="min-w-0" aria-describedby={`${id}-skin-hint`} aria-busy={saving}>
        <legend className="text-body font-semibold">{t(($) => $.desktop.appearance.skin)}</legend>
        <p id={`${id}-skin-hint`} className="mt-1 text-caption leading-5 text-muted-foreground">
          {t(($) => $.desktop.appearance.skin_hint)}
        </p>
        <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
          {DESKTOP_SKINS.map((option) => (
            <label
              key={option}
              data-selected={skin === option}
              className="relative min-w-0 cursor-pointer rounded-lg border border-surface-border p-2.5 hover:bg-surface-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring data-[selected=true]:border-brand data-[selected=true]:bg-surface-selected"
            >
              <SkinPreview skin={option} dark={resolvedTheme === "dark"} />
              <span className="mt-2 flex items-center gap-2">
                <input
                  type="radio"
                  name={`${id}-skin`}
                  value={option}
                  checked={skin === option}
                  aria-labelledby={`${id}-${option}-name`}
                  aria-describedby={`${id}-${option}-description`}
                  aria-disabled={saving}
                  className="size-4 shrink-0 accent-brand"
                  onClick={(event) => { if (savingRef.current) event.preventDefault(); }}
                  onChange={() => void selectSkin(option)}
                />
                <span id={`${id}-${option}-name`} className="min-w-0 flex-1 break-words text-body font-medium">
                  {t(($) => $.desktop.appearance.skins[option].name)}
                </span>
                {skin === option && <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />}
              </span>
              <span id={`${id}-${option}-description`} className="mt-1 block text-caption leading-5 text-muted-foreground">
                {t(($) => $.desktop.appearance.skins[option].description)}
              </span>
            </label>
          ))}
        </div>
        <p role="status" className="mt-3 min-h-5 text-caption text-muted-foreground">
          {saving ? t(($) => $.auto_save.saving) : saveFailed ? t(($) => $.desktop.appearance.save_failed) : ""}
        </p>
      </fieldset>

      <p className="max-w-2xl text-caption leading-5 text-muted-foreground">
        {t(($) => $.desktop.appearance.glass_hint)}
      </p>
    </SettingsTab>
  );
}
