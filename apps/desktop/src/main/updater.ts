import { autoUpdater, type UpdateDownloadedEvent } from "electron-updater";
import { app, type BrowserWindow, ipcMain } from "electron";
import type {
  ManualUpdateCheckResult,
  UpdaterPreferences,
  UpdateStatus,
} from "../shared/updater-types";
import {
  DEFAULT_UPDATER_PREFERENCES,
  loadUpdaterPreferences,
  saveUpdaterPreferences,
  updaterPreferencesPath,
} from "./updater-preferences";

// Silent background updates: electron-updater downloads on its own as soon
// as `update-available` fires; we only surface UI when the package is fully
// downloaded and ready to install on next quit.
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

// Windows arm64 ships its own update metadata channel because
// electron-builder's `latest.yml` is not arch-suffixed on Windows — both
// arches would otherwise collide on the same file in the GitHub Release.
// See scripts/package.mjs (builderArgsForTarget) for the publish-side half
// of this pact. Pin the channel here so arm64 clients fetch
// `latest-arm64.yml` instead of the x64 metadata.
if (process.platform === "win32" && process.arch === "arm64") {
  autoUpdater.channel = "latest-arm64";
  // Channel selection enables downgrades; architecture feeds must not.
  autoUpdater.allowDowngrade = false;
}

interface ChannelConfigurableUpdater {
  channel: string | null;
  allowDowngrade: boolean;
}

export function configureWindowsIa32UpdateChannel(
  updater: ChannelConfigurableUpdater,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): void {
  if (platform !== "win32" || arch !== "ia32") return;

  // Keep 32-bit clients off the established Windows x64 latest.yml feed.
  // Setting a channel enables downgrades in electron-updater; selecting an
  // architecture must retain the usual monotonic version checks.
  updater.channel = "latest-ia32";
  updater.allowDowngrade = false;
}

configureWindowsIa32UpdateChannel(autoUpdater);

export function configureMacX64UpdateChannel(
  updater: ChannelConfigurableUpdater,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): void {
  if (platform !== "darwin" || arch !== "x64") return;

  // AppUpdater.channel enables allowDowngrade as a side effect. This channel
  // isolates a CPU architecture, not a release train, so preserve normal
  // monotonic version behavior after selecting the architecture feed.
  updater.channel = "latest-x64";
  updater.allowDowngrade = false;
}

// electron-builder does not architecture-suffix macOS update metadata.
// package.mjs publishes macOS x64 as `latest-x64-mac.yml`; the established
// arm64 feed and runtime path remain unchanged.
configureMacX64UpdateChannel(autoUpdater);

const STARTUP_CHECK_DELAY_MS = 5_000;
const PERIODIC_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

type RendererChannel =
  | "updater:status"
  | "updater:update-available"
  | "updater:download-progress"
  | "updater:update-downloaded";

function isDestroyedObjectError(err: unknown): boolean {
  return err instanceof Error && err.message.includes("Object has been destroyed");
}

function sendToLiveRenderer(
  win: BrowserWindow | null,
  channel: RendererChannel,
  payload: unknown,
): void {
  if (!win || win.isDestroyed()) return;

  try {
    const { webContents } = win;
    if (webContents.isDestroyed()) return;
    webContents.send(channel, payload);
  } catch (err) {
    if (isDestroyedObjectError(err)) return;
    throw err;
  }
}

export interface AutoUpdaterOptions {
  // Read the current config before every check so first-time setup applies
  // without restarting. An undefined result blocks checks until setup succeeds.
  getUpdateUrl?: () => string | undefined;
}

export function setupAutoUpdater(
  getMainWindow: () => BrowserWindow | null,
  options: AutoUpdaterOptions = {},
): void {
  const initialUpdateUrl = options.getUpdateUrl?.();
  let status: UpdateStatus = { status: "idle" };
  let statusUpdateUrl = initialUpdateUrl;
  const currentStatus = (): UpdateStatus =>
    statusUpdateUrl === options.getUpdateUrl?.() ? status : { status: "idle" };
  const publish = (next: UpdateStatus) => {
    status = next;
    statusUpdateUrl = options.getUpdateUrl?.();
    sendToLiveRenderer(getMainWindow(), "updater:status", next);
  };
  ipcMain.handle("updater:get-status", currentStatus);
  if (initialUpdateUrl) {
    // Generic feeds retain the architecture-specific channel chosen above.
    autoUpdater.setFeedURL({ provider: "generic", url: initialUpdateUrl });
  }
  // Single-flight guard around checkForUpdates(). With autoDownload=true the
  // startup, periodic, and manual triggers can all kick off downloads, and
  // overlapping calls have caused duplicate download warnings in the past
  // (see electronjs.org/docs/latest/api/auto-updater). Coalesce concurrent
  // callers onto the same in-flight promise.
  let inFlightCheck: Promise<unknown> | null = null;
  let inFlightUpdateUrl = initialUpdateUrl;
  let inFlightDownload: { updateUrl: string | undefined; promise: Promise<unknown> } | null = null;
  function checkForUpdatesOnce(
    updateUrl: string | undefined,
    shouldCheck: () => boolean = () => true,
  ): Promise<unknown> {
    if (!shouldCheck()) return Promise.resolve(null);
    if (inFlightCheck) {
      if (inFlightUpdateUrl === updateUrl) return inFlightCheck;
      return inFlightCheck.catch(() => {}).then(() => checkForUpdatesOnce(updateUrl, shouldCheck));
    }
    // electron-updater also coalesces downloads. Finish the old source before
    // changing its provider so a new-source check cannot reuse an old download.
    if (inFlightDownload && inFlightDownload.updateUrl !== updateUrl) {
      return inFlightDownload.promise.then(() => checkForUpdatesOnce(updateUrl, shouldCheck));
    }
    if (updateUrl) autoUpdater.setFeedURL({ provider: "generic", url: updateUrl });
    inFlightUpdateUrl = updateUrl;
    const p = autoUpdater
      .checkForUpdates()
      .then((result) => {
        // checkForUpdates resolves as soon as metadata is fetched; the actual
        // download (when autoDownload=true) is exposed on result.downloadPromise.
        // Without a handler a download failure becomes an unhandled rejection
        // in the main process — Node may terminate it on future versions.
        const downloadPromise = (result as { downloadPromise?: Promise<unknown> } | null)?.downloadPromise;
        if (downloadPromise) {
          const download = {
            updateUrl,
            promise: downloadPromise.catch((err) => {
              if (updateUrl === options.getUpdateUrl?.() && currentStatus().status === "downloading") {
                publish({ status: "error", message: err instanceof Error ? err.message : String(err) });
              }
              console.error("Failed to download update:", err);
            }).finally(() => {
              if (inFlightDownload === download) inFlightDownload = null;
            }),
          };
          inFlightDownload = download;
        }
        return result;
      })
      .finally(() => {
        if (inFlightCheck === p) inFlightCheck = null;
      });
    inFlightCheck = p;
    return p;
  }

  const preferencesFilePath = updaterPreferencesPath(app.getPath("userData"));
  let automaticUpdatesEnabled =
    DEFAULT_UPDATER_PREFERENCES.automaticUpdates;
  let startupCheckElapsed = false;
  let startupTimer: ReturnType<typeof setTimeout> | null = null;
  let periodicTimer: ReturnType<typeof setInterval> | null = null;
  const preferencesReady = loadUpdaterPreferences(preferencesFilePath).then(
    (preferences) => {
      automaticUpdatesEnabled = preferences.automaticUpdates;
      return preferences;
    },
  );

  const runAutomaticCheck = (errorMessage: string): void => {
    void preferencesReady
      .then(() => {
        if (!automaticUpdatesEnabled) return;
        const updateUrl = options.getUpdateUrl?.();
        if (options.getUpdateUrl && !updateUrl) return;
        return checkForUpdatesOnce(updateUrl, () =>
          automaticUpdatesEnabled && options.getUpdateUrl?.() === updateUrl,
        );
      })
      .catch((err) => {
        console.error(errorMessage, err);
      });
  };

  // Arm the startup + periodic background checks. Idempotent: an already-armed
  // timer is left in place so re-enabling never stacks duplicate schedules.
  const scheduleBackgroundChecks = (): void => {
    if (startupTimer === null && !startupCheckElapsed) {
      // Initial check shortly after startup so we don't block boot.
      startupTimer = setTimeout(() => {
        startupTimer = null;
        startupCheckElapsed = true;
        runAutomaticCheck("Failed to check for updates:");
      }, STARTUP_CHECK_DELAY_MS);
    }
    if (periodicTimer === null) {
      // Background poll so long-running sessions still pick up new releases
      // without requiring the user to restart the app.
      periodicTimer = setInterval(() => {
        runAutomaticCheck("Periodic update check failed:");
      }, PERIODIC_CHECK_INTERVAL_MS);
    }
  };

  // Tear down the scheduled checks outright when automatic updates are turned
  // off. Relying only on an in-callback preference guard leaves the timers
  // running and lets a tick that races the preference flip still fire a check;
  // clearing them makes "disabled" mean no future background work, full stop.
  const cancelBackgroundChecks = (): void => {
    if (startupTimer !== null) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
    if (periodicTimer !== null) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
  };

  // electron-updater events carry no feed URL. A new provider is selected only
  // after the previous check and download settle, so its events belong to the
  // source actually used for the check, even if the configured server changed.
  const isCurrentFeed = () => inFlightUpdateUrl === options.getUpdateUrl?.();
  autoUpdater.on("checking-for-update", () => {
    if (!isCurrentFeed()) return;
    if (!["ready", "downloading"].includes(currentStatus().status)) publish({ status: "checking" });
  });
  autoUpdater.on("update-not-available", () => {
    if (!isCurrentFeed()) return;
    if (!["ready", "downloading"].includes(currentStatus().status)) publish({ status: "up-to-date" });
  });
  autoUpdater.on("update-available", (info) => {
    if (!isCurrentFeed()) return;
    const previous = currentStatus();
    if (previous.status !== "ready" || previous.version !== info.version) {
      publish({ status: "downloading", version: info.version });
    }
    sendToLiveRenderer(getMainWindow(), "updater:update-available", {
      version: info.version,
      releaseNotes: info.releaseNotes,
    });
  });

  autoUpdater.on("download-progress", (progress) => {
    if (!isCurrentFeed()) return;
    const previous = currentStatus();
    if (previous.status === "downloading" && Number.isFinite(progress.percent)) {
      const percent = Math.max(0, Math.min(100, Math.floor(progress.percent)));
      if (previous.percent !== percent) publish({ ...previous, percent });
    }
    sendToLiveRenderer(getMainWindow(), "updater:download-progress", {
      percent: progress.percent,
    });
  });

  autoUpdater.on("update-downloaded", (info: UpdateDownloadedEvent) => {
    if (!isCurrentFeed()) return;
    publish({ status: "ready", version: info.version });
    sendToLiveRenderer(getMainWindow(), "updater:update-downloaded", {
      version: info.version,
      releaseNotes: info.releaseNotes,
    });
  });

  autoUpdater.on("update-cancelled", () => {
    if (isCurrentFeed()) publish({ status: "idle" });
  });
  autoUpdater.on("error", (err) => {
    if (!isCurrentFeed()) return;
    if (currentStatus().status !== "ready") publish({ status: "error", message: err.message });
    console.error("Auto-updater error:", err);
  });

  // Retained for IPC back-compat with older renderer bundles. With
  // autoDownload=true the renderer no longer triggers this path.
  ipcMain.handle("updater:download", () => {
    if (!isCurrentFeed()) return;
    return autoUpdater.downloadUpdate();
  });

  ipcMain.handle("updater:install", () => {
    if (isCurrentFeed() && currentStatus().status === "ready") autoUpdater.quitAndInstall(false, true);
  });

  ipcMain.handle(
    "updater:get-preferences",
    async (): Promise<UpdaterPreferences> => {
      await preferencesReady;
      return { automaticUpdates: automaticUpdatesEnabled };
    },
  );

  ipcMain.handle(
    "updater:set-automatic-updates",
    async (_event, enabled: unknown): Promise<UpdaterPreferences> => {
      if (typeof enabled !== "boolean") {
        throw new TypeError("automaticUpdates must be a boolean");
      }

      await preferencesReady;
      const wasEnabled = automaticUpdatesEnabled;
      const preferences = { automaticUpdates: enabled };
      await saveUpdaterPreferences(preferencesFilePath, preferences);
      automaticUpdatesEnabled = enabled;

      if (!enabled) {
        cancelBackgroundChecks();
      } else if (!wasEnabled) {
        // If the startup check has already passed while the preference was off,
        // enabling it should take effect now instead of waiting up to one hour.
        if (startupCheckElapsed) {
          runAutomaticCheck("Failed to check for updates:");
        }
        scheduleBackgroundChecks();
      }

      return preferences;
    },
  );

  ipcMain.handle("updater:check", async (): Promise<ManualUpdateCheckResult> => {
    const updateUrl = options.getUpdateUrl?.();
    try {
      if (options.getUpdateUrl && !updateUrl) {
        throw new Error("Configure a server before checking for updates");
      }
      const result = (await checkForUpdatesOnce(updateUrl, () => options.getUpdateUrl?.() === updateUrl)) as
        | { updateInfo: { version: string }; isUpdateAvailable?: boolean }
        | null;
      if (updateUrl !== options.getUpdateUrl?.()) return { ok: false, error: "Update source changed" };
      const currentVersion = app.getVersion();
      const previous = currentStatus();
      if (!result && previous.status !== "ready" && previous.status !== "downloading") {
        publish({ status: "up-to-date" });
      }
      // Trust electron-updater's own decision rather than re-deriving it from
      // a version-string compare. The two diverge for pre-release channels,
      // staged rollouts, downgrades, and minimum-system-version gates — in
      // those cases updateInfo.version differs from app.getVersion() but no
      // `update-available` event fires, so showing "available" here would
      // promise a download prompt that never appears.
      return {
        ok: true,
        currentVersion,
        latestVersion: result?.updateInfo.version ?? currentVersion,
        available: result?.isUpdateAvailable ?? false,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const previous = currentStatus();
      if (updateUrl === options.getUpdateUrl?.() && previous.status !== "ready" && (previous.status !== "error" || previous.message !== message)) {
        publish({ status: "error", message });
      }
      return { ok: false, error: message };
    }
  });

  // Initial check shortly after startup so we don't block boot, plus a
  // background poll for long-running sessions. Both are torn down when the
  // user disables automatic updates and re-armed when they turn them back on.
  scheduleBackgroundChecks();
}
