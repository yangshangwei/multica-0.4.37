import { ipcMain, nativeTheme, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from "electron";
import { APPEARANCE_CHANNELS, DESKTOP_CANVAS_COLORS, parseAppearancePatch, type AppearanceSnapshot } from "../shared/appearance";
import { appearancePreferencesPath, loadAppearancePreferenceStore } from "./appearance-preferences";

/** One authority for every renderer; exported for isolated native acceptance. */
export async function registerAppearanceController(userDataPath: string) {
  const store = await loadAppearancePreferenceStore(appearancePreferencesPath(userDataPath));
  const windows = new Set<BrowserWindow>();
  let revision = 0;
  nativeTheme.themeSource = store.get().colorMode;
  function getSnapshot(): AppearanceSnapshot {
    const preferences = store.get();
    const resolvedTheme = nativeTheme.shouldUseDarkColors ? "dark" : "light";
    return { ...preferences, resolvedTheme, revision, backgroundColor: DESKTOP_CANVAS_COLORS[preferences.skin][resolvedTheme] };
  }
  function publish() {
    revision += 1;
    const snapshot = getSnapshot();
    for (const window of windows) {
      if (window.isDestroyed()) continue;
      window.setBackgroundColor(snapshot.backgroundColor);
      window.webContents.send(APPEARANCE_CHANNELS.changed, snapshot);
    }
  }
  function trusted(event: IpcMainEvent | IpcMainInvokeEvent) {
    return event.senderFrame === event.sender.mainFrame && [...windows].some((window) => !window.isDestroyed() && window.webContents === event.sender);
  }
  const read = (event: IpcMainEvent) => { event.returnValue = trusted(event) ? getSnapshot() : null; };
  const initialize = async (event: IpcMainEvent, legacy: unknown) => {
    if (!trusted(event)) { event.returnValue = null; return; }
    try {
      await store.migrateLegacy(legacy);
      nativeTheme.themeSource = store.get().colorMode;
      publish();
    } catch { /* A readable default still allows boot; subsequent explicit saves report failures. */ }
    event.returnValue = getSnapshot();
  };
  ipcMain.on(APPEARANCE_CHANNELS.get, read);
  ipcMain.on(APPEARANCE_CHANNELS.initialize, initialize);
  ipcMain.handle(APPEARANCE_CHANNELS.set, async (event, value: unknown) => {
    const patch = parseAppearancePatch(value);
    if (!trusted(event) || !patch) throw new Error("Invalid appearance preference");
    await store.set(patch);
    nativeTheme.themeSource = store.get().colorMode;
    publish();
    return getSnapshot();
  });
  nativeTheme.on("updated", publish);
  return {
    getSnapshot,
    backgroundColor: () => getSnapshot().backgroundColor,
    attachWindow(window: BrowserWindow) {
      windows.add(window);
      window.setBackgroundColor(getSnapshot().backgroundColor);
      window.once("closed", () => windows.delete(window));
    },
    dispose() {
      ipcMain.removeListener(APPEARANCE_CHANNELS.get, read);
      ipcMain.removeListener(APPEARANCE_CHANNELS.initialize, initialize);
      ipcMain.removeHandler(APPEARANCE_CHANNELS.set);
      nativeTheme.removeListener("updated", publish);
      windows.clear();
    },
  };
}
