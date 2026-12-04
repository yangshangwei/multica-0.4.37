import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ThemeProvider, type ThemeAdapter } from "@multica/ui/components/common/theme-provider";
import { toast } from "sonner";
import type { SupportedLocale } from "@multica/core/i18n";
import enSettings from "@multica/views/locales/en/settings.json";
import zhSettings from "@multica/views/locales/zh-Hans/settings.json";
import { isColorMode, type AppearanceSnapshot, type DesktopSkin } from "../../../shared/appearance";

interface DesktopAppearanceContextValue {
  skin: DesktopSkin;
  setSkin(skin: DesktopSkin): Promise<void>;
}
const DesktopAppearanceContext = createContext<DesktopAppearanceContextValue | null>(null);

export function applyDesktopAppearance(snapshot: AppearanceSnapshot) {
  const root = document.documentElement;
  const suppression = document.createElement("style");
  suppression.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.appendChild(suppression);
  root.dataset.desktopSkin = snapshot.skin;
  root.classList.toggle("dark", snapshot.resolvedTheme === "dark");
  root.classList.toggle("light", snapshot.resolvedTheme === "light");
  root.style.colorScheme = snapshot.resolvedTheme;
  root.style.backgroundColor = snapshot.backgroundColor;
  // Flush the new palette while transitions are suppressed, including skin-only
  // changes which never reach next-themes' resolved-mode effect.
  void window.getComputedStyle(root).backgroundColor;
  window.setTimeout(() => suppression.remove(), 0);
}

const messages = { en: enSettings.desktop.appearance, "zh-Hans": zhSettings.desktop.appearance };

export function DesktopAppearanceProvider({ children, locale }: { children: ReactNode; locale: SupportedLocale }) {
  const saveFailureMessage = messages[locale].mode_save_failed;
  const api = window.desktopAPI.appearance;
  const [snapshot, setSnapshot] = useState(() => api.get());
  const current = useRef(snapshot);
  const accept = useCallback((next: AppearanceSnapshot) => {
    // A completed invoke may arrive after a newer cross-window/system broadcast.
    if (next.revision < current.current.revision) return;
    current.current = next;
    applyDesktopAppearance(next);
    setSnapshot(next);
  }, []);
  useLayoutEffect(() => {
    const unsubscribe = api.onChanged(accept);
    // Close the gap between the initial synchronous read and subscription.
    accept(api.get());
    return unsubscribe;
  }, [accept, api]);
  const setSkin = useCallback(async (skin: DesktopSkin) => {
    accept(await api.set({ skin }));
  }, [accept, api]);
  const setTheme = useCallback<ThemeAdapter["setTheme"]>(async (input) => {
    const mode = typeof input === "function" ? input(current.current.colorMode) : input;
    if (!isColorMode(mode)) return false;
    try {
      accept(await api.set({ colorMode: mode }));
      return true;
    } catch {
      // The provider also covers commands and shared PreferencesTab outside the
      // appearance tab, so failed native writes need a central visible signal.
      toast.error(saveFailureMessage);
      return false;
    }
  }, [accept, api, saveFailureMessage]);
  const adapter = useMemo<ThemeAdapter>(() => ({
    theme: snapshot.colorMode,
    resolvedTheme: snapshot.resolvedTheme,
    systemTheme: snapshot.colorMode === "system" ? snapshot.resolvedTheme : undefined,
    setTheme,
  }), [snapshot.colorMode, snapshot.resolvedTheme, setTheme]);
  const value = useMemo(() => ({ skin: snapshot.skin, setSkin }), [snapshot.skin, setSkin]);
  return <DesktopAppearanceContext.Provider value={value}>
    <ThemeProvider adapter={adapter}>{children}</ThemeProvider>
  </DesktopAppearanceContext.Provider>;
}

export function useDesktopAppearance() {
  const value = useContext(DesktopAppearanceContext);
  if (!value) throw new Error("Desktop appearance provider is required");
  return value;
}
