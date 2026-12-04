import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { DEFAULT_APPEARANCE, isColorMode, parseAppearancePatch, type AppearancePreferences } from "../shared/appearance";

export const appearancePreferencesPath = (userDataPath: string) => join(userDataPath, "appearance-preferences.json");

export async function saveAppearancePreferences(filePath: string, preferences: AppearancePreferences): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(`${filePath}.tmp`, JSON.stringify(preferences, null, 2), "utf8");
  await rename(`${filePath}.tmp`, filePath);
}

/** Merge at execution time; failed writes never publish a new preference. */
export async function loadAppearancePreferenceStore(filePath: string) {
  let committed = { ...DEFAULT_APPEARANCE };
  let initialized = false;
  try {
    const parsed = parseAppearancePatch(JSON.parse(await readFile(filePath, "utf8")));
    if (parsed?.skin && parsed.colorMode) {
      committed = { skin: parsed.skin, colorMode: parsed.colorMode };
      initialized = true;
    }
  } catch { /* Missing/corrupt preferences use the default and can be repaired on save. */ }
  let pending = Promise.resolve();
  function enqueue(patch: Partial<AppearancePreferences>, migrate: boolean) {
    const save = pending.then(async () => {
      if (migrate && initialized) return;
      const next = { ...committed, ...patch };
      if (initialized && next.skin === committed.skin && next.colorMode === committed.colorMode) return;
      await saveAppearancePreferences(filePath, next);
      committed = next;
      initialized = true;
    });
    pending = save.catch(() => {});
    return save.then(() => ({ ...committed }));
  }
  return {
    get: (): AppearancePreferences => ({ ...committed }),
    set: (patch: Partial<AppearancePreferences>) => enqueue(patch, false),
    migrateLegacy: (legacy: unknown) => enqueue(isColorMode(legacy) ? { colorMode: legacy } : {}, true),
  };
}
