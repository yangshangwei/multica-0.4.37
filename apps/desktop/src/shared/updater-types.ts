export interface UpdaterPreferences {
  automaticUpdates: boolean;
}

export type ManualUpdateCheckResult =
  | {
      ok: true;
      currentVersion: string;
      latestVersion: string;
      available: boolean;
    }
  | { ok: false; error: string };

/** Main-process snapshot, available even after the settings tab unmounts. */
export type UpdateStatus =
  | { status: "idle" | "checking" | "up-to-date" }
  | { status: "downloading"; version: string; percent?: number }
  | { status: "ready"; version: string }
  | { status: "error"; message: string };
