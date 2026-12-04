export const DESKTOP_SKINS = ["graphite", "paper", "grove", "nord", "glass"] as const;
export type DesktopSkin = (typeof DESKTOP_SKINS)[number];
export type ColorMode = "light" | "dark" | "system";
export type ResolvedColorMode = "light" | "dark";
export interface AppearancePreferences {
  skin: DesktopSkin;
  colorMode: ColorMode;
}
export interface AppearanceSnapshot extends AppearancePreferences {
  resolvedTheme: ResolvedColorMode;
  revision: number;
  backgroundColor: string;
}
export const DEFAULT_APPEARANCE: AppearancePreferences = { skin: "graphite", colorMode: "system" };
export const APPEARANCE_CHANNELS = {
  get: "appearance:get",
  initialize: "appearance:initialize",
  set: "appearance:set",
  changed: "appearance:changed",
} as const;
export function isDesktopSkin(value: unknown): value is DesktopSkin {
  return DESKTOP_SKINS.some((skin) => skin === value);
}
export function isColorMode(value: unknown): value is ColorMode {
  return value === "light" || value === "dark" || value === "system";
}
export function parseAppearancePatch(value: unknown): Partial<AppearancePreferences> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const patch = value as Record<string, unknown>;
  if (Object.keys(patch).length === 0 || Object.keys(patch).some((key) => key !== "skin" && key !== "colorMode")) return null;
  if (("skin" in patch && !isDesktopSkin(patch.skin)) || ("colorMode" in patch && !isColorMode(patch.colorMode))) return null;
  return { ...("skin" in patch ? { skin: patch.skin as DesktopSkin } : {}), ...("colorMode" in patch ? { colorMode: patch.colorMode as ColorMode } : {}) };
}
// These opaque canvas values also cover Chromium before the first stylesheet paint.
// Keep in sync with packages/ui/styles/desktop-skins.css (covered by palette tests).
export const DESKTOP_CANVAS_COLORS: Record<DesktopSkin, Record<ResolvedColorMode, string>> = {
  graphite: { light: "#fafbfc", dark: "#1e2127" },
  paper: { light: "#faf7f0", dark: "#2a251f" },
  grove: { light: "#f5f8f2", dark: "#1b3328" },
  nord: { light: "#f8fafc", dark: "#26364a" },
  glass: { light: "#f9fafe", dark: "#222838" },
};
export interface AppearanceAPI {
  get(): AppearanceSnapshot;
  initialize(legacyColorMode: unknown): AppearanceSnapshot;
  set(patch: Partial<AppearancePreferences>): Promise<AppearanceSnapshot>;
  onChanged(callback: (snapshot: AppearanceSnapshot) => void): () => void;
}
