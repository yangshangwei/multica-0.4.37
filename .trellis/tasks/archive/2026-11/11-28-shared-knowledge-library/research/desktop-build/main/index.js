//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
//#endregion
let electron = require("electron");
let os = require("os");
let path = require("path");
let url = require("url");
let _electron_toolkit_utils = require("@electron-toolkit/utils");
let fix_path = require("fix-path");
fix_path = __toESM(fix_path);
let electron_updater = require("electron-updater");
let node_fs_promises = require("node:fs/promises");
let node_path = require("node:path");
let child_process = require("child_process");
let node_crypto = require("node:crypto");
let fs_promises = require("fs/promises");
let fs = require("fs");
let crypto = require("crypto");
let stream_promises = require("stream/promises");
let stream = require("stream");
let node_async_hooks = require("node:async_hooks");
let node_fs = require("node:fs");
let node_child_process = require("node:child_process");
let node_util = require("node:util");
//#region ../../packages/core/collaboration/notification-view.ts
var COLLABORATION_NOTIFICATION_VIEWS = [
	"unread",
	"all",
	"archived"
];
function isCollaborationNotificationView(value) {
	return COLLABORATION_NOTIFICATION_VIEWS.some((view) => view === value);
}
//#endregion
//#region ../../packages/core/paths/account.ts
var uuid$1 = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function memoryVersion(value) {
	return /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}
function parseAccountPath(path) {
	if (!/^\/account(?:[?#]|$)/.test(path)) return null;
	const url = new URL(path, "https://account.invalid");
	if (url.pathname !== "/account" || url.origin !== "https://account.invalid") return null;
	const { searchParams: query } = url;
	if ([...query.keys()].some((key) => ![
		"view",
		"issue",
		"administration",
		"filter",
		"notification"
	].includes(key) || query.getAll(key).length !== 1)) return null;
	const view = query.get("view") ?? "current";
	if (view !== "current" && view !== "participating" && view !== "notifications") return null;
	if (view !== "notifications" && (query.has("filter") || query.has("notification"))) return null;
	const notificationView = query.get("filter") ?? "unread";
	if (!isCollaborationNotificationView(notificationView)) return null;
	const notificationId = query.get("notification");
	if (notificationId !== null && !uuid$1.test(notificationId)) return null;
	const issueId = query.get("issue");
	if (issueId !== null && !uuid$1.test(issueId)) return null;
	if (query.has("administration")) {
		if (query.get("administration") !== "collaboration" || view !== "current" || url.hash) return null;
		return {
			view,
			administration: true,
			issueId: issueId?.toLowerCase() ?? null,
			commentId: null
		};
	}
	const target = {
		issueId: issueId?.toLowerCase() ?? null,
		commentId: null
	};
	const destination = view === "notifications" ? {
		view,
		notificationView,
		notificationId: notificationId?.toLowerCase() ?? null,
		...target
	} : {
		view,
		...target
	};
	if (url.hash === "#description" || url.hash === "#memory") return issueId ? {
		...destination,
		anchor: url.hash === "#memory" ? "memory" : "description"
	} : null;
	if (url.hash.startsWith("#memory-v")) {
		const version = url.hash.slice(9);
		return issueId && memoryVersion(version) ? {
			...destination,
			memoryVersion: version
		} : null;
	}
	if (url.hash.startsWith("#run-")) {
		const runId = url.hash.slice(5);
		return issueId && uuid$1.test(runId) ? {
			...destination,
			runId: runId.toLowerCase()
		} : null;
	}
	if (url.hash.startsWith("#delivery-")) {
		const submissionId = url.hash.slice(10);
		return issueId && uuid$1.test(submissionId) ? {
			...destination,
			submissionId: submissionId.toLowerCase()
		} : null;
	}
	const commentId = url.hash ? url.hash.slice(9) : null;
	if (url.hash && (!issueId || !url.hash.startsWith("#comment-") || !uuid$1.test(commentId ?? ""))) return null;
	return {
		...destination,
		commentId: commentId?.toLowerCase() ?? null
	};
}
function accountPath(input = {}) {
	if ([
		input.runId,
		input.submissionId,
		input.commentId,
		input.anchor,
		input.memoryVersion
	].filter(Boolean).length > 1) throw new TypeError("Invalid account destination");
	const query = new URLSearchParams({ view: input.view ?? "current" });
	if (input.view === "notifications") {
		query.set("filter", input.notificationView ?? "unread");
		if (input.notificationId) query.set("notification", input.notificationId.toLowerCase());
	}
	if (input.administration) query.set("administration", "collaboration");
	if (input.issueId) query.set("issue", input.issueId.toLowerCase());
	const path = `/account?${query}${input.submissionId ? `#delivery-${input.submissionId.toLowerCase()}` : input.runId ? `#run-${input.runId.toLowerCase()}` : input.commentId ? `#comment-${input.commentId.toLowerCase()}` : input.memoryVersion ? `#memory-v${input.memoryVersion}` : input.anchor ? `#${input.anchor}` : ""}`;
	if (!parseAccountPath(path)) throw new TypeError("Invalid account destination");
	return path;
}
//#endregion
//#region src/shared/account-navigation.ts
/** Main/preload boundaries accept only canonical account routes. */
function parseDesktopAccountPath(value) {
	if (typeof value !== "string" || value.length > 2048) return null;
	const destination = parseAccountPath(value);
	return destination ? accountPath(destination) : null;
}
function parseAccountDeepLink(value) {
	try {
		const url = new URL(value);
		if (url.protocol !== "multica:" || url.hostname !== "account" || url.username || url.password || url.port || url.pathname !== "" && url.pathname !== "/") return null;
		return parseDesktopAccountPath(`/account${url.search}${url.hash}`);
	} catch {
		return null;
	}
}
//#endregion
//#region src/main/updater-preferences.ts
var DEFAULT_UPDATER_PREFERENCES = { automaticUpdates: true };
function updaterPreferencesPath(userDataPath) {
	return (0, node_path.join)(userDataPath, "updater-preferences.json");
}
function parseUpdaterPreferences(value) {
	const candidate = value;
	if (typeof value === "object" && value !== null && typeof candidate?.automaticUpdates === "boolean") return { automaticUpdates: candidate.automaticUpdates };
	return { ...DEFAULT_UPDATER_PREFERENCES };
}
async function loadUpdaterPreferences(filePath) {
	try {
		return parseUpdaterPreferences(JSON.parse(await (0, node_fs_promises.readFile)(filePath, "utf-8")));
	} catch {
		return { ...DEFAULT_UPDATER_PREFERENCES };
	}
}
async function saveUpdaterPreferences(filePath, preferences) {
	await (0, node_fs_promises.mkdir)((0, node_path.dirname)(filePath), { recursive: true });
	const temporaryPath = `${filePath}.tmp`;
	await (0, node_fs_promises.writeFile)(temporaryPath, JSON.stringify(preferences, null, 2), "utf-8");
	await (0, node_fs_promises.rename)(temporaryPath, filePath);
}
//#endregion
//#region src/main/updater.ts
electron_updater.autoUpdater.autoDownload = true;
electron_updater.autoUpdater.autoInstallOnAppQuit = true;
if (process.platform === "win32" && process.arch === "arm64") {
	electron_updater.autoUpdater.channel = "latest-arm64";
	electron_updater.autoUpdater.allowDowngrade = false;
}
function configureWindowsIa32UpdateChannel(updater, platform = process.platform, arch = process.arch) {
	if (platform !== "win32" || arch !== "ia32") return;
	updater.channel = "latest-ia32";
	updater.allowDowngrade = false;
}
configureWindowsIa32UpdateChannel(electron_updater.autoUpdater);
function configureMacX64UpdateChannel(updater, platform = process.platform, arch = process.arch) {
	if (platform !== "darwin" || arch !== "x64") return;
	updater.channel = "latest-x64";
	updater.allowDowngrade = false;
}
configureMacX64UpdateChannel(electron_updater.autoUpdater);
var STARTUP_CHECK_DELAY_MS = 5e3;
var PERIODIC_CHECK_INTERVAL_MS = 3600 * 1e3;
function isDestroyedObjectError(err) {
	return err instanceof Error && err.message.includes("Object has been destroyed");
}
function sendToLiveRenderer(win, channel, payload) {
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
var inFlightCheck = null;
var inFlightUpdateUrl;
var inFlightDownload = null;
function checkForUpdatesOnce(updateUrl, shouldCheck = () => true) {
	if (!shouldCheck()) return Promise.resolve(null);
	if (inFlightCheck) {
		if (inFlightUpdateUrl === updateUrl) return inFlightCheck;
		return inFlightCheck.catch(() => {}).then(() => checkForUpdatesOnce(updateUrl, shouldCheck));
	}
	if (inFlightDownload && inFlightDownload.updateUrl !== updateUrl) return inFlightDownload.promise.then(() => checkForUpdatesOnce(updateUrl, shouldCheck));
	if (updateUrl) electron_updater.autoUpdater.setFeedURL({
		provider: "generic",
		url: updateUrl
	});
	inFlightUpdateUrl = updateUrl;
	const p = electron_updater.autoUpdater.checkForUpdates().then((result) => {
		const downloadPromise = result?.downloadPromise;
		if (downloadPromise) {
			const download = {
				updateUrl,
				promise: downloadPromise.catch((err) => {
					console.error("Failed to download update:", err);
				}).finally(() => {
					if (inFlightDownload === download) inFlightDownload = null;
				})
			};
			inFlightDownload = download;
		}
		return result;
	}).finally(() => {
		if (inFlightCheck === p) inFlightCheck = null;
	});
	inFlightCheck = p;
	return p;
}
function setupAutoUpdater(getMainWindow, options = {}) {
	const initialUpdateUrl = options.getUpdateUrl?.();
	if (initialUpdateUrl) electron_updater.autoUpdater.setFeedURL({
		provider: "generic",
		url: initialUpdateUrl
	});
	const preferencesFilePath = updaterPreferencesPath(electron.app.getPath("userData"));
	let automaticUpdatesEnabled = DEFAULT_UPDATER_PREFERENCES.automaticUpdates;
	let startupCheckElapsed = false;
	let startupTimer = null;
	let periodicTimer = null;
	const preferencesReady = loadUpdaterPreferences(preferencesFilePath).then((preferences) => {
		automaticUpdatesEnabled = preferences.automaticUpdates;
		return preferences;
	});
	const runAutomaticCheck = (errorMessage) => {
		preferencesReady.then(() => {
			if (!automaticUpdatesEnabled) return;
			const updateUrl = options.getUpdateUrl?.();
			if (options.getUpdateUrl && !updateUrl) return;
			return checkForUpdatesOnce(updateUrl, () => automaticUpdatesEnabled && options.getUpdateUrl?.() === updateUrl);
		}).catch((err) => {
			console.error(errorMessage, err);
		});
	};
	const scheduleBackgroundChecks = () => {
		if (startupTimer === null && !startupCheckElapsed) startupTimer = setTimeout(() => {
			startupTimer = null;
			startupCheckElapsed = true;
			runAutomaticCheck("Failed to check for updates:");
		}, STARTUP_CHECK_DELAY_MS);
		if (periodicTimer === null) periodicTimer = setInterval(() => {
			runAutomaticCheck("Periodic update check failed:");
		}, PERIODIC_CHECK_INTERVAL_MS);
	};
	const cancelBackgroundChecks = () => {
		if (startupTimer !== null) {
			clearTimeout(startupTimer);
			startupTimer = null;
		}
		if (periodicTimer !== null) {
			clearInterval(periodicTimer);
			periodicTimer = null;
		}
	};
	electron_updater.autoUpdater.on("update-available", (info) => {
		sendToLiveRenderer(getMainWindow(), "updater:update-available", {
			version: info.version,
			releaseNotes: info.releaseNotes
		});
	});
	electron_updater.autoUpdater.on("download-progress", (progress) => {
		sendToLiveRenderer(getMainWindow(), "updater:download-progress", { percent: progress.percent });
	});
	electron_updater.autoUpdater.on("update-downloaded", (info) => {
		sendToLiveRenderer(getMainWindow(), "updater:update-downloaded", {
			version: info.version,
			releaseNotes: info.releaseNotes
		});
	});
	electron_updater.autoUpdater.on("error", (err) => {
		console.error("Auto-updater error:", err);
	});
	electron.ipcMain.handle("updater:download", () => {
		return electron_updater.autoUpdater.downloadUpdate();
	});
	electron.ipcMain.handle("updater:install", () => {
		electron_updater.autoUpdater.quitAndInstall(false, true);
	});
	electron.ipcMain.handle("updater:get-preferences", async () => {
		await preferencesReady;
		return { automaticUpdates: automaticUpdatesEnabled };
	});
	electron.ipcMain.handle("updater:set-automatic-updates", async (_event, enabled) => {
		if (typeof enabled !== "boolean") throw new TypeError("automaticUpdates must be a boolean");
		await preferencesReady;
		const wasEnabled = automaticUpdatesEnabled;
		const preferences = { automaticUpdates: enabled };
		await saveUpdaterPreferences(preferencesFilePath, preferences);
		automaticUpdatesEnabled = enabled;
		if (!enabled) cancelBackgroundChecks();
		else if (!wasEnabled) {
			if (startupCheckElapsed) runAutomaticCheck("Failed to check for updates:");
			scheduleBackgroundChecks();
		}
		return preferences;
	});
	electron.ipcMain.handle("updater:check", async () => {
		try {
			const updateUrl = options.getUpdateUrl?.();
			if (options.getUpdateUrl && !updateUrl) throw new Error("Configure a server before checking for updates");
			const result = await checkForUpdatesOnce(updateUrl);
			const currentVersion = electron.app.getVersion();
			return {
				ok: true,
				currentVersion,
				latestVersion: result?.updateInfo.version ?? currentVersion,
				available: result?.isUpdateAvailable ?? false
			};
		} catch (err) {
			return {
				ok: false,
				error: err instanceof Error ? err.message : String(err)
			};
		}
	});
	scheduleBackgroundChecks();
}
//#endregion
//#region src/main/daemon-diagnostics.ts
/** Internal source error. Only the explicit projection below crosses IPC. */
var DaemonDiagnosticError = class extends Error {
	constructor(code, stage, fields) {
		super(code);
		this.code = code;
		this.stage = stage;
		this.fields = fields;
		this.name = "DaemonDiagnosticError";
	}
};
function daemonDiagnostic(error, stage) {
	const httpStatus = error && typeof error === "object" && "status" in error && typeof error.status === "number" && Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : void 0;
	if (error instanceof DaemonDiagnosticError) return {
		code: error.code,
		stage: error.stage,
		occurredAt: Date.now(),
		...error.fields ? { fields: [...error.fields] } : {}
	};
	return {
		code: httpStatus ? "request_failed" : "operation_failed",
		stage,
		occurredAt: Date.now(),
		...httpStatus ? { httpStatus } : {}
	};
}
//#endregion
//#region src/shared/daemon-types.ts
/**
* Whether a raw daemon `/health` `status` value means a live daemon is on the
* port — either fully "running" (ready) or still "starting" (port bound,
* preflight in progress). Mirrors the Go `daemonAlive()` in
* server/cmd/multica/cmd_daemon.go so the Desktop lifecycle agrees with the
* CLI: a "starting" daemon is already there and must not be spawned over (the
* CLI rejects that as "already running"). This is liveness, not readiness —
* version-restart decisions still gate on the stricter "running".
*/
function daemonStatusAlive(status) {
	return status === "running" || status === "starting";
}
//#endregion
//#region src/main/cli-release-asset.ts
var RELEASE_ARCHIVE_PREFIX = "multica-cli-";
function platformArchiveDescriptor(platform = process.platform, arch = process.arch) {
	const osMap = {
		darwin: "darwin",
		linux: "linux",
		win32: "windows"
	};
	const archMap = {
		x64: "amd64",
		arm64: "arm64",
		ia32: "386"
	};
	const os = osMap[platform];
	const mappedArch = archMap[arch];
	if (!os || !mappedArch || arch === "ia32" && platform !== "win32") throw new Error(`unsupported platform for CLI auto-install: ${platform}/${arch}`);
	return {
		os,
		arch: mappedArch,
		ext: platform === "win32" ? "zip" : "tar.gz"
	};
}
function selectPlatformReleaseAssetName(assetNames, platform = process.platform, arch = process.arch) {
	const { os, arch: mappedArch, ext } = platformArchiveDescriptor(platform, arch);
	const names = [...assetNames];
	const suffix = `-${os}-${mappedArch}.${ext}`;
	const matches = names.filter((name) => name.startsWith(RELEASE_ARCHIVE_PREFIX) && name.endsWith(suffix));
	if (matches.length === 1) return matches[0];
	if (matches.length > 1) throw new Error(`multiple release assets matched current platform ${suffix}: ${matches.join(", ")}`);
	const legacyName = `multica_${os}_${mappedArch}.${ext}`;
	if (names.includes(legacyName)) return legacyName;
	throw new Error(`no release asset found for current platform: ${suffix}`);
}
//#endregion
//#region src/main/cli-bootstrap.ts
var GITHUB_LATEST_BASE = "https://github.com/multica-ai/multica/releases/latest/download";
function binaryName() {
	return process.platform === "win32" ? "multica.exe" : "multica";
}
function managedCliPath() {
	return (0, path.join)(electron.app.getPath("userData"), "bin", binaryName());
}
function run$1(cmd, args, cwd) {
	return new Promise((resolve, reject) => {
		(0, child_process.execFile)(cmd, args, { cwd }, (err) => err ? reject(err) : resolve());
	});
}
async function downloadToFile(url, dest) {
	const res = await fetch(url, { redirect: "follow" });
	if (!res.ok || !res.body) throw new Error(`download failed: ${res.status} ${res.statusText}`);
	await (0, fs_promises.mkdir)((0, path.dirname)(dest), { recursive: true });
	await (0, stream_promises.pipeline)(stream.Readable.fromWeb(res.body), (0, fs.createWriteStream)(dest));
}
async function fetchChecksums() {
	const url = `${GITHUB_LATEST_BASE}/checksums.txt`;
	const res = await fetch(url, { redirect: "follow" });
	if (!res.ok) throw new Error(`checksums.txt fetch failed: ${res.status} ${res.statusText}`);
	const text = await res.text();
	const map = /* @__PURE__ */ new Map();
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (!line) continue;
		const match = line.match(/^([a-f0-9]{64})\s+\*?(\S+)$/i);
		if (match) map.set(match[2], match[1].toLowerCase());
	}
	return map;
}
async function sha256OfFile(path$9) {
	const hash = (0, crypto.createHash)("sha256");
	await (0, stream_promises.pipeline)((0, fs.createReadStream)(path$9), hash);
	return hash.digest("hex");
}
async function verifyChecksum(archivePath, assetName, expected) {
	const actual = await sha256OfFile(archivePath);
	if (actual.toLowerCase() !== expected) throw new Error(`checksum mismatch for ${assetName}: expected ${expected}, got ${actual}`);
}
async function extractArchive(archive, dest) {
	await (0, fs_promises.mkdir)(dest, { recursive: true });
	await run$1("tar", [
		"-xf",
		archive,
		"-C",
		dest
	]);
}
async function installFresh() {
	let failureCode = "cli_download_failed";
	try {
		const target = managedCliPath();
		const checksums = await fetchChecksums();
		failureCode = "cli_unavailable";
		const assetName = selectPlatformReleaseAssetName(checksums.keys());
		failureCode = "cli_checksum_failed";
		const expectedChecksum = checksums.get(assetName);
		if (!expectedChecksum) throw new Error(`no checksum for ${assetName} in checksums.txt — refusing to install unverified binary`);
		const url = `${GITHUB_LATEST_BASE}/${assetName}`;
		const workDir = (0, path.join)((0, os.tmpdir)(), `multica-cli-${Date.now()}`);
		failureCode = "cli_install_failed";
		await (0, fs_promises.mkdir)(workDir, { recursive: true });
		try {
			const archivePath = (0, path.join)(workDir, assetName);
			console.log(`[cli-bootstrap] downloading ${url}`);
			failureCode = "cli_download_failed";
			await downloadToFile(url, archivePath);
			console.log(`[cli-bootstrap] verifying ${assetName} against checksums.txt`);
			failureCode = "cli_checksum_failed";
			await verifyChecksum(archivePath, assetName, expectedChecksum);
			console.log(`[cli-bootstrap] extracting ${assetName}`);
			failureCode = "cli_extract_failed";
			await extractArchive(archivePath, workDir);
			const extractedBin = (0, path.join)(workDir, binaryName());
			if (!(0, fs.existsSync)(extractedBin)) throw new Error(`archive ${assetName} did not contain ${binaryName()} at its root`);
			failureCode = "cli_install_failed";
			await (0, fs_promises.mkdir)((0, path.dirname)(target), { recursive: true });
			await (0, fs_promises.rm)(target, { force: true }).catch(() => {});
			await (0, fs_promises.rename)(extractedBin, target);
			await (0, fs_promises.chmod)(target, 493);
			if (process.platform === "darwin") await run$1("codesign", [
				"-s",
				"-",
				"--force",
				target
			]).catch((err) => {
				console.warn("[cli-bootstrap] ad-hoc codesign failed:", err);
			});
			console.log(`[cli-bootstrap] installed CLI at ${target}`);
			return target;
		} finally {
			await (0, fs_promises.rm)(workDir, {
				recursive: true,
				force: true
			}).catch(() => {});
		}
	} catch {
		throw new DaemonDiagnosticError(failureCode, "cli_setup");
	}
}
/**
* Returns the path to a usable `multica` binary. If one is already present at
* the managed userData location, returns it immediately. Otherwise downloads
* the latest release asset for the current platform and installs it.
*/
async function ensureManagedCli(options = {}) {
	const target = managedCliPath();
	if ((0, fs.existsSync)(target) && !options.forceInstall) return target;
	return installFresh();
}
//#endregion
//#region src/main/version-decision.ts
/**
* Decides what the daemon-manager should do given the currently-resolved
* bundled CLI version and the latest /health payload.
*
*   not_running: no daemon is up, nothing to do
*   ok:          versions match, OR either side is unknown (fail safe)
*   defer:       versions differ but the daemon is busy — wait for drain
*   restart:     versions differ and the daemon is idle — safe to restart
*
* Pure function: no I/O, no side effects, no module state.
*/
function decideVersionAction(bundled, running) {
	if (!running || running.status !== "running") return "not_running";
	const runningVersion = running.cli_version;
	if (!bundled || !runningVersion) return "ok";
	if (runningVersion === bundled) return "ok";
	if ((running.active_task_count ?? 0) > 0) return "defer";
	return "restart";
}
//#endregion
//#region src/main/daemon-profile.ts
var DEFAULT_HEALTH_PORT = 19514;
/**
* Desktop owns only `~/.multica/profiles/desktop-<host>/`. The default profile
* at `~/.multica/` — config, daemon log, and health port 19514 — belongs to the
* user's terminal CLI and must never be read, written, probed, or passed to the
* bundled CLI.
*
* Callers signal "target API URL not known yet" with `null`, never with an
* empty name, so there is no value that can quietly resolve to the default
* profile. This guard is the backstop for that. See #6399.
*/
function assertResolvedProfile(profile) {
	if (!profile) throw new Error("daemon profile is unresolved — refusing to fall back to the default CLI profile");
}
function deriveProfileName(targetUrl) {
	try {
		return `desktop-${new URL(targetUrl).host.replace(/:/g, "-").toLowerCase()}`;
	} catch {
		return "desktop";
	}
}
/**
* Port 19514 itself is the default profile's, so an unresolved profile must
* never produce one: probing it would report the user's own CLI daemon as
* Desktop's, and lifecycle commands would act on it.
*/
function healthPortForProfile(profile) {
	assertResolvedProfile(profile);
	let sum = 0;
	for (const b of Buffer.from(profile, "utf-8")) sum += b;
	return DEFAULT_HEALTH_PORT + 1 + sum % 1e3;
}
function profileDir(profile) {
	assertResolvedProfile(profile);
	return (0, path.join)((0, os.homedir)(), ".multica", "profiles", profile);
}
function profileConfigPath(profile) {
	return (0, path.join)(profileDir(profile), "config.json");
}
function profileLogPath(profile) {
	return (0, path.join)(profileDir(profile), "daemon.log");
}
function profilePidPath(profile) {
	return (0, path.join)(profileDir(profile), "daemon.pid");
}
function profileUserIdPath(profile) {
	return (0, path.join)(profileDir(profile), ".desktop-user-id");
}
/**
* CLI args selecting the Desktop-owned profile. An unresolved profile must
* never produce an empty arg list: the bundled CLI would then act on the
* user's default profile at `~/.multica/config.json`.
*/
function profileArgs(profile) {
	assertResolvedProfile(profile);
	return ["--profile", profile];
}
var RECOVERY_BACKOFF_MS = [
	15e3,
	3e4,
	12e4,
	6e5
];
var RECOVERY_ATTEMPT_WINDOW_MS = 30 * 6e4;
var RECOVERY_PID_RECHECK_MS = 3e4;
/**
* Pure policy for deciding when the Desktop should confirm and recover a lost
* daemon. Side effects stay in daemon-manager; this class owns consecutive
* misses, sustained-health forgiveness, PID deferrals, backoff, and budget.
*/
var DaemonRecoveryPolicy = class {
	consecutiveStopped = 0;
	runningSince = null;
	failureCount = 0;
	nextAttemptAt = 0;
	pidDeferrals = 0;
	attemptTimestamps = [];
	paused = false;
	get isPaused() {
		return this.paused;
	}
	observe(observation) {
		this.pruneAttemptBudget(observation.now);
		if (observation.state === "running") {
			this.consecutiveStopped = 0;
			if (this.runningSince === null) this.runningSince = observation.now;
			if (observation.now - this.runningSince >= 6e4) {
				this.failureCount = 0;
				this.nextAttemptAt = 0;
				this.pidDeferrals = 0;
				this.paused = false;
			}
			return "none";
		}
		this.runningSince = null;
		if (!(observation.desiredRunning && !observation.externalDaemonObserved && !observation.lifecycleBusy && observation.state === "stopped")) {
			this.consecutiveStopped = 0;
			return "none";
		}
		if (this.paused) return "pause";
		this.consecutiveStopped += 1;
		if (this.consecutiveStopped < 3) return "none";
		this.consecutiveStopped = 0;
		if (observation.now < this.nextAttemptAt) return "none";
		if (this.attemptTimestamps.length >= 5) {
			this.paused = true;
			return "pause";
		}
		return "confirm";
	}
	recordRecoveryAttempt(now) {
		this.pruneAttemptBudget(now);
		this.attemptTimestamps.push(now);
		const delay = RECOVERY_BACKOFF_MS[Math.min(this.failureCount, RECOVERY_BACKOFF_MS.length - 1)];
		this.failureCount += 1;
		this.nextAttemptAt = now + delay;
		this.pidDeferrals = 0;
	}
	/** Returns true once a stale/reused PID must stop blocking recovery. */
	recordPidDeferral(now) {
		this.pidDeferrals += 1;
		this.nextAttemptAt = now + RECOVERY_PID_RECHECK_MS;
		if (this.pidDeferrals < 3) return false;
		this.pidDeferrals = 0;
		return true;
	}
	recordPidAbsent() {
		this.pidDeferrals = 0;
	}
	reset() {
		this.consecutiveStopped = 0;
		this.runningSince = null;
		this.failureCount = 0;
		this.nextAttemptAt = 0;
		this.pidDeferrals = 0;
		this.attemptTimestamps = [];
		this.paused = false;
	}
	pruneAttemptBudget(now) {
		const cutoff = now - RECOVERY_ATTEMPT_WINDOW_MS;
		this.attemptTimestamps = this.attemptTimestamps.filter((attemptedAt) => attemptedAt > cutoff);
	}
};
/**
* Runs one recovery attempt with a fresh intent check after every await. This
* is the race-sensitive orchestration boundary: profile switches and member
* Stop actions can supersede background work while its health/PID/start calls
* are in flight, and a successful late start is rolled back before release.
*/
async function runDaemonRecoveryAttempt(dependencies) {
	if (!dependencies.startAllowed()) return { kind: "superseded" };
	if (await dependencies.confirmAlive()) return { kind: "alive" };
	if (!dependencies.startAllowed()) return { kind: "superseded" };
	if (!await dependencies.pidConfirmedAbsent()) {
		if (!dependencies.recordPidDeferral()) return { kind: "pid_deferred" };
		dependencies.onPidFallback();
	} else dependencies.recordPidAbsent();
	if (!dependencies.startAllowed()) return { kind: "superseded" };
	const result = await dependencies.start();
	if (!dependencies.desiredRunning()) {
		if (result.success) await dependencies.stop();
		return { kind: "cancelled" };
	}
	return result.success ? { kind: "started" } : {
		kind: "start_failed",
		error: result.error
	};
}
/**
* Named Desktop profiles and their derived ports are the ownership boundary;
* recovery does not require a prior successful health observation. A known
* foreign-OS daemon and profile/target changes remain explicit exclusions.
*/
function recoveryStartAllowed(input) {
	return Boolean(input.desiredRunning && !input.externalDaemonObserved && input.current && input.current.name === input.expected.name && input.current.port === input.expected.port);
}
var OPERATION_BUSY = {
	success: false,
	error: "Another daemon operation is in progress",
	operationBusy: true
};
/**
* Serializes lifecycle work. One-shot member/login intents use runForeground:
* they wait for already-running background maintenance instead of disappearing.
* Only work driven by a recurring poll uses runBackground, whose busy result is
* intentionally dropped because the next poll safely retries it. Calling
* runForeground from inside either gated mode throws before it can self-wait.
*/
var DaemonOperationGate = class {
	busy = false;
	foregroundQueued = 0;
	completion = Promise.resolve();
	activeOperation = null;
	operationContext = new node_async_hooks.AsyncLocalStorage();
	get inProgress() {
		return this.busy || this.foregroundQueued > 0;
	}
	async runForeground(fn) {
		const currentOperation = this.operationContext.getStore();
		if (currentOperation !== void 0 && currentOperation === this.activeOperation) throw new Error("DaemonOperationGate.runForeground cannot be called from inside a gated operation");
		const previous = this.completion;
		let release = () => {};
		const current = new Promise((resolve) => {
			release = resolve;
		});
		this.foregroundQueued += 1;
		this.completion = previous.then(() => current, () => current);
		await previous;
		this.foregroundQueued -= 1;
		try {
			return await this.execute(fn);
		} finally {
			release();
		}
	}
	runBackground(fn) {
		if (this.inProgress) return Promise.resolve(OPERATION_BUSY);
		const operation = this.execute(fn);
		this.completion = operation.then(() => void 0, () => void 0);
		return operation;
	}
	async execute(fn) {
		const operation = Symbol("daemon-operation");
		this.busy = true;
		this.activeOperation = operation;
		try {
			return await this.operationContext.run(operation, fn);
		} finally {
			this.busy = false;
			if (this.activeOperation === operation) this.activeOperation = null;
		}
	}
};
function parseDaemonPid(raw) {
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const pid = Number(trimmed);
	return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}
/** Conservative process-liveness check: only ESRCH proves the PID is absent. */
function daemonProcessExists(pid, signalProbe = process.kill) {
	try {
		signalProbe(pid, 0);
		return true;
	} catch (err) {
		return !(err && typeof err === "object" && "code" in err && err.code === "ESRCH");
	}
}
//#endregion
//#region src/main/daemon-os.ts
/**
* Detecting a daemon the desktop app can't manage.
*
* The app reads daemon liveness over HTTP at 127.0.0.1:{port}/health, but it
* starts/stops the daemon by shelling out to the bundled native CLI, which acts
* on the *host* OS process namespace. On Windows with the daemon running inside
* WSL2, /health is reachable via localhost forwarding (so status looks fine) but
* the daemon's process lives in a separate Linux namespace the Windows CLI can't
* touch — so auto-start / auto-stop silently do nothing (#3916).
*
* The reliable, low-false-positive signal is the daemon's own OS (reported as
* `os` on /health, = runtime.GOOS) vs the desktop host OS. They only disagree
* when the daemon runs in a foreign environment we can't drive. This module is
* the single source of truth for that comparison so it stays unit-tested — the
* cost of a false positive is hiding a working toggle from a native user, so the
* logic must fail safe (treat unknown / matching as manageable).
*/
/**
* Normalize a Node `process.platform` value to the daemon's `runtime.GOOS`
* vocabulary so the two are directly comparable. Only `win32` -> `windows`
* actually differs across the platforms we ship (darwin/linux already match);
* any other value passes through unchanged.
*/
function normalizeHostOS(platform) {
	return platform === "win32" ? "windows" : platform;
}
/**
* Whether a running daemon is in an environment the desktop app can't control.
*
* Returns true ONLY when the daemon reports a concrete OS that differs from the
* host's. Fails safe to false when:
*   - `daemonOS` is missing/empty (older daemon that predates the `os` field, or
*     a malformed response) — we can't prove it's foreign, so keep toggles live.
*   - the OSes match — a normally-managed native daemon.
*
* Callers must only invoke this for a daemon that is actually running; a stopped
* daemon has no OS to compare and its toggles must stay enabled.
*/
function isDaemonExternallyManaged(daemonOS, hostOS) {
	if (typeof daemonOS !== "string" || daemonOS.length === 0) return false;
	return daemonOS !== hostOS;
}
/**
* Boundary preflight for daemon lifecycle ops (stop / restart): resolve the
* daemon's CURRENT OS via `readDaemonOS` and return true when it's running
* somewhere the app can't drive.
*
* `readDaemonOS` is a live `/health` read performed at the call site — never a
* cached poll value. That is the whole point: a stale "manageable" cache would
* let a lifecycle op shell out to a native CLI that can't reach a WSL2 daemon
* (the PID lives in another namespace), which is exactly the bug. Taking the
* reader as a parameter keeps this unit-testable without the electron-coupled
* daemon-manager module, and lets the test prove the live value — not a cache —
* drives the decision. See #3916.
*/
async function daemonLifecycleUnreachable(readDaemonOS, hostOS) {
	return isDaemonExternallyManaged(await readDaemonOS(), hostOS);
}
//#endregion
//#region src/main/daemon-auth-probe.ts
/**
* Whether an error represents a genuine auth rejection (HTTP 401) as opposed to
* a transient failure (5xx, network, local I/O). Used by the re-authenticate
* flow so that only a real 401 — the session token itself is dead — forces a
* full re-login; transient failures keep the user signed in to retry.
*
* `mintPat` attaches the response status to the error it throws, so a 401
* surfaces here as `{ status: 401 }`. Everything else (no status, 5xx, a thrown
* fetch, a file-write error) is treated as non-auth.
*/
function isAuthStatusError(err) {
	return typeof err === "object" && err !== null && err.status === 401;
}
function classifyAuthProbe(outcome) {
	if (outcome.noToken) return "auth_expired";
	if (outcome.networkError) return "unknown";
	if (outcome.status === 401) return "auth_expired";
	if (outcome.status !== void 0 && outcome.status >= 200 && outcome.status < 300) return "ok";
	return "unknown";
}
//#endregion
//#region src/main/daemon-quit.ts
function createDaemonQuitHandler(deps) {
	let state = "idle";
	async function cleanup() {
		try {
			deps.stopBackgroundActivity();
			await deps.runExclusive(async () => {
				if ((await deps.loadPrefs()).autoStop) {
					const result = await deps.stopDaemon();
					if (!result.success) deps.warn("[daemon] quit cleanup failed:", result.error ?? "unknown error");
				}
			});
		} catch (error) {
			deps.warn("[daemon] quit cleanup failed:", error);
		} finally {
			state = "ready";
			deps.quit();
		}
	}
	return (event) => {
		if (state === "ready") return;
		event.preventDefault();
		if (state === "pending") return;
		state = "pending";
		cleanup();
	};
}
//#endregion
//#region src/main/managed-process.ts
var execute = (0, node_util.promisify)(node_child_process.execFile);
var identity;
var digest = (value) => (0, node_crypto.createHash)("sha256").update(value).digest("hex");
var WINDOWS_IDENTITY_MARKER = "MULTICA_IDENTITY:";
var WINDOWS_IDENTITY_COMMAND = `$o=Get-CimInstance Win32_OperatingSystem;$h=(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography').MachineGuid;'${WINDOWS_IDENTITY_MARKER}'+(@{host=$h;boot=$o.LastBootUpTime.ToUniversalTime().ToString('o')}|ConvertTo-Json -Compress)`;
async function run(file, args, options) {
	try {
		return (await execute(file, args, options)).stdout;
	} catch {
		throw new Error("OS boot identity unavailable");
	}
}
/** Parses the Windows identity command output; errors never echo stdout. */
function parseWindowsIdentity(stdout) {
	const lines = stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith(WINDOWS_IDENTITY_MARKER));
	let value;
	try {
		value = lines.length === 1 ? JSON.parse(lines[0].slice(17)) : void 0;
	} catch {
		value = void 0;
	}
	if (!value || typeof value !== "object" || !("host" in value) || !("boot" in value) || typeof value.host !== "string" || typeof value.boot !== "string" || !value.host || !value.boot) throw new Error("OS boot identity unavailable");
	return {
		hostId: digest(`windows-host:${value.host.toLowerCase()}`),
		bootId: digest(`windows-boot:${value.boot}`)
	};
}
/** Local lock provenance only; host/boot identifiers are hashed and never reported. */
function managementProcessIdentity() {
	identity ??= readManagementProcessIdentity().catch((error) => {
		identity = void 0;
		throw error;
	});
	return identity;
}
async function readManagementProcessIdentity() {
	if (process.platform === "darwin") {
		const [platform, boot] = await Promise.all([run("/usr/sbin/ioreg", [
			"-rd1",
			"-c",
			"IOPlatformExpertDevice"
		], {
			timeout: 5e3,
			maxBuffer: 256 * 1024
		}), run("/usr/sbin/sysctl", ["-n", "kern.bootsessionuuid"], { timeout: 5e3 })]);
		const host = platform.match(/"IOPlatformUUID"\s*=\s*"([0-9a-f-]+)"/i)?.[1];
		if (!host || !/^[0-9a-f-]{36}$/i.test(boot.trim())) throw new Error("OS boot identity unavailable");
		return {
			hostId: digest(`darwin-host:${host.toLowerCase()}`),
			bootId: digest(`darwin-boot:${boot.trim().toLowerCase()}`)
		};
	}
	if (process.platform === "linux") {
		const [host, boot, namespace] = await Promise.all([
			(0, node_fs_promises.readFile)("/etc/machine-id", "utf8"),
			(0, node_fs_promises.readFile)("/proc/sys/kernel/random/boot_id", "utf8"),
			(0, node_fs_promises.readlink)("/proc/self/ns/pid")
		]);
		return {
			hostId: digest(`linux-host:${host.trim().toLowerCase()}\0${namespace}`),
			bootId: digest(`linux-boot:${boot.trim().toLowerCase()}`)
		};
	}
	if (process.platform === "win32") return parseWindowsIdentity(await run((0, node_path.join)(process.env.SystemRoot ?? "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe"), [
		"-NoProfile",
		"-NonInteractive",
		"-Command",
		WINDOWS_IDENTITY_COMMAND
	], { timeout: 1e4 }));
	throw new Error("Managed locking is unavailable on this OS");
}
//#endregion
//#region src/main/managed-lock.ts
var MAX_TICKET = 9223372036854775807n;
function ownerIsDead(pid) {
	try {
		process.kill(pid, 0);
		return false;
	} catch (error) {
		return error.code === "ESRCH";
	}
}
async function publish(path, value) {
	const temporary = `${path}.${(0, node_crypto.randomUUID)()}.tmp`;
	const file = await (0, node_fs_promises.open)(temporary, "wx", 384);
	try {
		await file.writeFile(JSON.stringify(value));
		await file.sync();
	} finally {
		await file.close();
	}
	try {
		const deadline = performance.now() + 1e3;
		for (;;) try {
			await (0, node_fs_promises.rename)(temporary, path);
			break;
		} catch (error) {
			const code = error.code;
			const remaining = deadline - performance.now();
			if (process.platform !== "win32" || ![
				"EPERM",
				"EACCES",
				"EBUSY"
			].includes(code ?? "") || remaining <= 0) throw error;
			await new Promise((resolve) => setTimeout(resolve, Math.min(10, remaining)));
		}
	} catch (error) {
		await (0, node_fs_promises.unlink)(temporary);
		throw error;
	}
}
async function tickets(directory) {
	const deadline = performance.now() + 1e3;
	for (;;) try {
		return await scanTickets(directory);
	} catch (error) {
		const code = error.code;
		const remaining = deadline - performance.now();
		if (process.platform !== "win32" || ![
			"EPERM",
			"EACCES",
			"EBUSY"
		].includes(code ?? "") || remaining <= 0) throw error;
		await new Promise((resolve) => setTimeout(resolve, Math.min(10, remaining)));
	}
}
async function scanTickets(directory) {
	const result = [];
	const current = await managementProcessIdentity();
	for (const name of await (0, node_fs_promises.readdir)(directory)) {
		if (!/^[0-9a-f-]{36}\.json$/.test(name)) continue;
		const path = (0, node_path.join)(directory, name);
		let value;
		try {
			const info = await (0, node_fs_promises.lstat)(path);
			if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 || process.platform !== "win32" && (info.mode & 63) !== 0 || process.getuid && info.uid !== process.getuid()) throw new Error("Invalid installation lock record");
			value = JSON.parse(await (0, node_fs_promises.readFile)(path, "utf8"));
		} catch (error) {
			if (error.code === "ENOENT") continue;
			throw error;
		}
		if (value.version !== 1 || !Number.isSafeInteger(value.pid) || value.pid <= 0 || value.pid > 4294967295 || !/^[0-9a-f]{64}$/.test(value.host_id) || !/^[0-9a-f]{64}$/.test(value.boot_id) || name !== `${value.owner_nonce}.json` || !(value.ticket === null || typeof value.ticket === "string" && /^[1-9][0-9]*$/.test(value.ticket) && BigInt(value.ticket) <= MAX_TICKET)) throw new Error("Invalid installation lock owner");
		if (value.host_id === current.hostId && (value.boot_id !== current.bootId || ownerIsDead(value.pid))) {
			await (0, node_fs_promises.unlink)(path).catch((error) => {
				if (error.code !== "ENOENT") throw error;
			});
			continue;
		}
		result.push(value);
	}
	return result;
}
/** Lamport tickets serialize Node/Go peers and survive process death without TTL stealing. */
async function withManagementFileLock(parent, operation, timeoutMs = 5e3) {
	const directory = (0, node_path.join)(parent, ".installation-locks");
	await (0, node_fs_promises.mkdir)(directory, { mode: 448 }).catch((error) => {
		if (error.code !== "EEXIST") throw error;
	});
	const info = await (0, node_fs_promises.lstat)(directory);
	if (!info.isDirectory() || info.isSymbolicLink() || process.platform !== "win32" && (info.mode & 63) !== 0 || process.getuid && info.uid !== process.getuid()) throw new Error("Invalid installation lock directory");
	const current = await managementProcessIdentity();
	const owner = {
		version: 1,
		pid: process.pid,
		owner_nonce: (0, node_crypto.randomUUID)(),
		host_id: current.hostId,
		boot_id: current.bootId,
		ticket: null
	};
	const path = (0, node_path.join)(directory, `${owner.owner_nonce}.json`);
	await publish(path, owner);
	try {
		let maximum = 0n;
		for (const other of await tickets(directory)) if (other.ticket !== null && BigInt(other.ticket) > maximum) maximum = BigInt(other.ticket);
		if (maximum === MAX_TICKET) throw new Error("Installation lock ticket exhausted");
		owner.ticket = String(maximum + 1n);
		await publish(path, owner);
		const deadline = Date.now() + timeoutMs;
		for (;;) {
			if (!(await tickets(directory)).some((other) => other.owner_nonce !== owner.owner_nonce && (other.ticket === null || BigInt(other.ticket) < BigInt(owner.ticket) || other.ticket === owner.ticket && other.owner_nonce < owner.owner_nonce))) return await operation();
			if (Date.now() >= deadline) throw new Error("Installation identity has a live lock owner");
			await new Promise((resolve) => setTimeout(resolve, 25));
		}
	} finally {
		await (0, node_fs_promises.unlink)(path).catch((error) => {
			if (error.code !== "ENOENT") throw error;
		});
	}
}
//#endregion
//#region src/main/managed-installation.ts
var UUID$1 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var DECIMAL = /^[1-9][0-9]*$/;
var PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
var FILE_KEYS = [
	"version",
	"deployment_id",
	"daemon_namespace_id",
	"installation_id",
	"key_version",
	"public_key",
	"private_key_seed"
];
var PAYLOAD_KEYS = [
	"protocol_version",
	"purpose",
	"challenge_id",
	"deployment_id",
	"organization_id",
	"user_id",
	"auth_version",
	"installation_id",
	"workspace_id",
	"daemon_id",
	"public_key_fingerprint",
	"expected_binding_epoch",
	"nonce",
	"expires_at",
	"method",
	"path",
	"body_sha256"
];
function decimal(value) {
	return typeof value === "string" && DECIMAL.test(value) && BigInt(value) <= 9223372036854775807n;
}
function uuid(value) {
	return typeof value === "string" && UUID$1.test(value);
}
function decode(value, limit) {
	if (typeof value !== "string" || value.length > limit * 2 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid management base64url value");
	const bytes = Buffer.from(value, "base64url");
	if (bytes.length > limit || bytes.toString("base64url") !== value) throw new Error("Noncanonical management base64url value");
	return bytes;
}
function canonicalObject(bytes, keys) {
	const text = bytes.toString("utf8");
	let value;
	try {
		value = JSON.parse(text);
	} catch {
		throw new Error("Invalid management JSON envelope");
	}
	if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).join(",") !== keys.join(",") || JSON.stringify(value) !== text) throw new Error("Invalid management JSON envelope");
	return value;
}
function privateKey(seed) {
	const bytes = decode(seed, 32);
	if (bytes.length !== 32) throw new Error("Invalid installation private key");
	return (0, node_crypto.createPrivateKey)({
		key: Buffer.concat([PKCS8_PREFIX, bytes]),
		format: "der",
		type: "pkcs8"
	});
}
function publicKey(seed) {
	return (0, node_crypto.createPublicKey)(privateKey(seed)).export({
		format: "der",
		type: "spki"
	}).subarray(-32).toString("base64url");
}
function parseStored(bytes, deploymentId) {
	const value = canonicalObject(Buffer.from(bytes.toString("utf8").trim()), FILE_KEYS);
	if (value.version !== 1 || value.deployment_id !== deploymentId || !uuid(value.deployment_id) || !uuid(value.daemon_namespace_id) || !(value.installation_id === null || uuid(value.installation_id)) || !(value.key_version === null || decimal(value.key_version)) || value.installation_id === null !== (value.key_version === null) || typeof value.public_key !== "string" || typeof value.private_key_seed !== "string" || decode(value.public_key, 32).length !== 32 || publicKey(value.private_key_seed) !== value.public_key) throw new Error("Invalid persisted installation identity");
	return value;
}
function checkOwnerAndMode(info, privateMode) {
	if (process.platform !== "win32" && privateMode && (info.mode & 63) !== 0) throw new Error("Management identity permissions must be private");
	if (process.getuid && info.uid !== process.getuid()) throw new Error("Management identity belongs to another OS user");
}
async function ensureDirectory(path, privateMode) {
	await (0, node_fs_promises.mkdir)(path, { mode: 448 }).catch((error) => {
		if (error.code !== "EEXIST") throw error;
	});
	const info = await (0, node_fs_promises.lstat)(path);
	if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Management identity path must be a real directory");
	checkOwnerAndMode(info, privateMode);
}
async function readManagementPrivateFile(path, maximumBytes) {
	let info;
	try {
		info = await (0, node_fs_promises.lstat)(path);
	} catch (error) {
		if (error.code === "ENOENT") return null;
		throw error;
	}
	if (!info.isFile() || info.isSymbolicLink()) throw new Error("Management identity must be a regular file");
	const file = await (0, node_fs_promises.open)(path, node_fs.constants.O_RDONLY | (node_fs.constants.O_NOFOLLOW ?? 0));
	try {
		const opened = await file.stat();
		checkOwnerAndMode(opened, true);
		if (!opened.isFile() || opened.size > maximumBytes || opened.ino !== info.ino) throw new Error("Management identity file changed while reading");
		const bytes = await file.readFile();
		if (bytes.length > maximumBytes) throw new Error("Management file exceeds its size limit");
		return bytes;
	} finally {
		await file.close();
	}
}
async function readStored(path, deploymentId) {
	const bytes = await readManagementPrivateFile(path, 4096);
	return bytes === null ? null : parseStored(bytes, deploymentId);
}
async function writeStored(path, value) {
	const temporary = `${path}.${(0, node_crypto.randomBytes)(12).toString("hex")}.tmp`;
	const file = await (0, node_fs_promises.open)(temporary, node_fs.constants.O_WRONLY | node_fs.constants.O_CREAT | node_fs.constants.O_EXCL, 384);
	try {
		await file.writeFile(`${JSON.stringify(value)}\n`);
		await file.sync();
	} catch (error) {
		await file.close();
		await (0, node_fs_promises.unlink)(temporary);
		throw error;
	}
	await file.close();
	try {
		await (0, node_fs_promises.rename)(temporary, path);
	} catch (error) {
		await (0, node_fs_promises.unlink)(temporary);
		throw error;
	}
	if (process.platform !== "win32") {
		const directory = await (0, node_fs_promises.open)((0, node_path.dirname)(path), node_fs.constants.O_RDONLY);
		try {
			await directory.sync();
		} finally {
			await directory.close();
		}
	}
}
async function withIdentityLock(directory, operation) {
	return withManagementFileLock(directory, operation);
}
/** Main-process-only owner. Private fields are not serialized into IPC/log data. */
var ManagedInstallation = class {
	#record;
	#directory;
	constructor(record, directory) {
		this.#record = record;
		this.#directory = directory;
	}
	get publicInfo() {
		return {
			deploymentId: this.#record.deployment_id,
			daemonNamespaceId: this.#record.daemon_namespace_id,
			installationId: this.#record.installation_id,
			keyVersion: this.#record.key_version,
			publicKey: this.#record.public_key,
			fingerprint: (0, node_crypto.createHash)("sha256").update(decode(this.#record.public_key, 32)).digest("hex")
		};
	}
	managedDaemonId(userId) {
		if (!uuid(userId)) throw new Error("Invalid managed daemon user");
		const bytes = (0, node_crypto.createHash)("sha256").update(`multica-managed-daemon-v1\0${this.#record.daemon_namespace_id}\0${userId}`).digest().subarray(0, 16);
		bytes[6] = bytes[6] & 15 | 128;
		bytes[8] = bytes[8] & 63 | 128;
		const hex = bytes.toString("hex");
		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}
	async saveEnrollment(installationId, keyVersion) {
		if (!uuid(installationId) || !decimal(keyVersion)) throw new Error("Invalid enrollment result");
		await withIdentityLock(this.#directory, async () => {
			const path = (0, node_path.join)(this.#directory, "installation.json");
			const current = await readStored(path, this.#record.deployment_id);
			if (!current || current.public_key !== this.#record.public_key || current.installation_id !== null && current.installation_id !== installationId) throw new Error("Installation identity changed before enrollment was saved");
			if (current.key_version !== null && BigInt(keyVersion) < BigInt(current.key_version)) throw new Error("Installation key version regressed");
			const next = {
				...current,
				installation_id: installationId,
				key_version: keyVersion
			};
			await writeStored(path, next);
			this.#record = next;
		});
	}
	signHeartbeat(input) {
		if (!this.#record.installation_id || !uuid(input.userId) || !uuid(input.bootId) || !decimal(input.authVersion) || !decimal(input.sequence) || !decimal(input.reportedAt) || input.desktopVersion.length > 128 || ![
			"macos",
			"windows",
			"linux",
			"unknown"
		].includes(input.os)) throw new Error("Invalid desktop heartbeat scope");
		const path = `/api/installations/${this.#record.installation_id}/heartbeat`;
		const bytes = Buffer.from(JSON.stringify({
			protocol_version: "1",
			purpose: "heartbeat",
			deployment_id: this.#record.deployment_id,
			installation_id: this.#record.installation_id,
			user_id: input.userId,
			auth_version: input.authVersion,
			boot_id: input.bootId,
			sequence: input.sequence,
			reported_at: input.reportedAt,
			desktop_version: input.desktopVersion,
			os: input.os,
			method: "POST",
			path
		}));
		return {
			signature_payload: bytes.toString("base64url"),
			signature: (0, node_crypto.sign)(null, bytes, privateKey(this.#record.private_key_seed)).toString("base64url")
		};
	}
	signChallenge(response, expected, nowSeconds = Math.floor(Date.now() / 1e3)) {
		const stage = expected.purpose === "enroll" ? "registration" : "binding";
		const invalid = () => new DaemonDiagnosticError("challenge_invalid", stage);
		let original;
		let body;
		let payload;
		let bodyObject;
		try {
			original = decode(response.signature_payload, 32768);
			body = decode(response.body_payload, 65536);
			payload = canonicalObject(original, PAYLOAD_KEYS);
			bodyObject = canonicalObject(body, expected.purpose === "enroll" ? [
				"public_key",
				"desktop_version",
				"os"
			] : [
				"installation_id",
				"workspace_id",
				"daemon_id",
				"public_key",
				"expected_binding_epoch"
			]);
			if (payload.protocol_version !== "1" || !uuid(payload.challenge_id) || !uuid(payload.organization_id) || !uuid(payload.user_id) || !decimal(payload.auth_version) || !decimal(payload.expires_at) || decode(payload.nonce, 32).length !== 32) throw invalid();
		} catch {
			throw invalid();
		}
		if (payload.body_sha256 !== (0, node_crypto.createHash)("sha256").update(body).digest("hex") || response.body_payload !== expected.bodyPayload || payload.challenge_id !== response.challenge_id || payload.nonce !== response.nonce || payload.deployment_id !== response.deployment_id || payload.expires_at !== response.expires_at) throw invalid();
		if (expected.purpose === "enroll" && (typeof bodyObject.desktop_version !== "string" || bodyObject.desktop_version.length > 128 || ![
			"macos",
			"windows",
			"linux",
			"unknown"
		].includes(String(bodyObject.os)))) throw invalid();
		const fields = /* @__PURE__ */ new Set();
		const check = (matches, field) => {
			if (!matches) fields.add(field);
		};
		const purposePath = expected.purpose === "enroll" ? "/api/installations/enroll" : expected.purpose === "renew" ? "/api/daemon/installation-bindings/renew" : "/api/daemon/installation-bindings";
		check(payload.purpose === expected.purpose && payload.method === "POST" && expected.method === "POST" && payload.path === purposePath && expected.path === purposePath, "request");
		check(payload.deployment_id === this.#record.deployment_id && payload.deployment_id === expected.deploymentId, "deployment");
		check(expected.organizationId === void 0 || payload.organization_id === expected.organizationId, "organization");
		check(payload.user_id === expected.userId, "account");
		check(payload.auth_version === expected.authVersion, "auth_version");
		check(payload.installation_id === expected.installationId, "installation");
		check(payload.workspace_id === expected.workspaceId, "workspace");
		check(payload.daemon_id === expected.daemonId, "daemon");
		check(payload.expected_binding_epoch === expected.expectedBindingEpoch, "binding_epoch");
		check(payload.public_key_fingerprint === this.publicInfo.fingerprint && bodyObject.public_key === this.#record.public_key, "key");
		if (expected.purpose === "enroll") {
			check(expected.installationId === null, "installation");
			check(expected.workspaceId === null, "workspace");
			check(expected.daemonId === null, "daemon");
			check(expected.expectedBindingEpoch === null, "binding_epoch");
		} else {
			check(bodyObject.installation_id === expected.installationId && uuid(expected.installationId) && expected.installationId === this.#record.installation_id, "installation");
			check(bodyObject.workspace_id === expected.workspaceId && uuid(expected.workspaceId), "workspace");
			check(bodyObject.daemon_id === expected.daemonId && uuid(expected.daemonId) && expected.daemonId === this.managedDaemonId(expected.userId), "daemon");
			check(bodyObject.expected_binding_epoch === expected.expectedBindingEpoch && (expected.expectedBindingEpoch === null || decimal(expected.expectedBindingEpoch)) && (expected.purpose !== "renew" || expected.expectedBindingEpoch !== null), "binding_epoch");
		}
		if (fields.size) throw new DaemonDiagnosticError("challenge_scope_mismatch", stage, [...fields]);
		const expiry = BigInt(payload.expires_at);
		if (expiry <= BigInt(nowSeconds)) throw new DaemonDiagnosticError("challenge_expired", stage);
		if (expiry > BigInt(nowSeconds + 300)) throw new DaemonDiagnosticError("challenge_time_window", stage);
		return {
			challenge_id: response.challenge_id,
			signature_payload: response.signature_payload,
			body_payload: response.body_payload,
			signature: (0, node_crypto.sign)(null, original, privateKey(this.#record.private_key_seed)).toString("base64url")
		};
	}
};
async function loadManagedInstallation(homeDirectory, deploymentId) {
	if (!uuid(deploymentId)) throw new Error("Invalid management deployment ID");
	const root = (0, node_path.join)(homeDirectory, ".multica");
	await ensureDirectory(root, false);
	await ensureDirectory((0, node_path.join)(root, "management"), true);
	const directory = (0, node_path.join)(root, "management", deploymentId);
	await ensureDirectory(directory, true);
	return withIdentityLock(directory, async () => {
		const path = (0, node_path.join)(directory, "installation.json");
		let record = await readStored(path, deploymentId);
		if (!record) {
			const seed = (0, node_crypto.randomBytes)(32).toString("base64url");
			record = {
				version: 1,
				deployment_id: deploymentId,
				daemon_namespace_id: (0, node_crypto.randomUUID)(),
				installation_id: null,
				key_version: null,
				public_key: publicKey(seed),
				private_key_seed: seed
			};
			await writeStored(path, record);
		}
		return new ManagedInstallation(record, directory);
	});
}
//#endregion
//#region src/main/managed-control.ts
var MANAGEMENT_NONCE = "X-Multica-Management-Nonce";
var MANAGEMENT_TIME = "X-Multica-Management-Time";
var MANAGEMENT_AUTH = "X-Multica-Management-Auth";
function mac(secret, domain, method, path, headers, status, body) {
	const key = Buffer.from(secret, "base64url");
	if (key.length !== 32 || key.toString("base64url") !== secret) throw new Error("Invalid local management key");
	const fields = [
		domain,
		method,
		path,
		headers.get(MANAGEMENT_NONCE),
		headers.get(MANAGEMENT_TIME)
	];
	if (status !== null) fields.push(String(status));
	fields.push((0, node_crypto.createHash)("sha256").update(body).digest("hex"));
	return (0, node_crypto.createHmac)("sha256", key).update(fields.join("\n")).digest("hex");
}
function managementRequestHeaders(secret, method, path, body) {
	const headers = new Headers({
		"Content-Type": "application/json",
		[MANAGEMENT_NONCE]: (0, node_crypto.randomBytes)(32).toString("base64url"),
		[MANAGEMENT_TIME]: String(Math.floor(Date.now() / 1e3))
	});
	headers.set(MANAGEMENT_AUTH, mac(secret, "multica-management-request-v1", method, path, headers, null, Buffer.from(body)));
	return headers;
}
function managementResponseMAC(secret, method, path, requestHeaders, status, body) {
	return mac(secret, "multica-management-response-v1", method, path, requestHeaders, status, body);
}
var ManagementControlError = class extends Error {
	constructor(status) {
		super(status === 409 ? "Managed daemon is busy or its scope changed" : `Authenticated management request failed (${status})`);
		this.status = status;
	}
};
var UntrustedManagementPeerError = class extends Error {
	constructor() {
		super("Local daemon did not prove management ownership");
	}
};
/** The per-boot key never traverses HTTP; both directions authenticate exact bytes. */
var ManagedControlConnection = class {
	#secret;
	#port;
	#signal;
	constructor(port, secret, signal) {
		if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid local management port");
		this.#port = port;
		this.#secret = secret;
		this.#signal = signal;
	}
	async request(method, path, body = "") {
		const headers = managementRequestHeaders(this.#secret, method, path, body);
		const response = await fetch(`http://127.0.0.1:${this.#port}${path}`, {
			method,
			headers,
			body: method === "GET" ? void 0 : body,
			credentials: "omit",
			redirect: "error",
			signal: AbortSignal.any([this.#signal, AbortSignal.timeout(method === "GET" ? 2e3 : 3e4)])
		});
		const reader = response.body?.getReader();
		if (!reader) throw new UntrustedManagementPeerError();
		const parts = [];
		let length = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.byteLength;
			if (length > 256 * 1024) {
				await reader.cancel();
				throw new UntrustedManagementPeerError();
			}
			parts.push(Buffer.from(value));
		}
		const raw = Buffer.concat(parts);
		const expected = Buffer.from(managementResponseMAC(this.#secret, method, path, headers, response.status, raw), "ascii");
		const actual = Buffer.from(response.headers.get("X-Multica-Management-Response") ?? "", "ascii");
		if (actual.length !== expected.length || !(0, node_crypto.timingSafeEqual)(actual, expected)) throw new UntrustedManagementPeerError();
		this.#signal.throwIfAborted();
		if (!response.ok) throw new ManagementControlError(response.status);
		try {
			return JSON.parse(raw.toString("utf8"));
		} catch {
			throw new Error("Invalid authenticated management response");
		}
	}
};
//#endregion
//#region src/shared/managed-installation.ts
/** Reads only the session's scope version; this never authenticates a JWT. */
function managementAuthVersion(token, userId) {
	try {
		const parts = token.split(".");
		if (parts.length !== 3 || !parts[1]) return null;
		const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
		const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
		let versionSource;
		const claims = JSON.parse(new TextDecoder().decode(bytes), (key, value, context) => {
			if (key === "auth_version") versionSource = context?.source;
			return value;
		});
		if (!claims || typeof claims !== "object" || !("sub" in claims) || claims.sub !== userId || !("auth_version" in claims)) return null;
		if (versionSource === void 0 && typeof claims.auth_version === "number" && Number.isSafeInteger(claims.auth_version)) versionSource = String(claims.auth_version);
		if (!versionSource || !/^[1-9][0-9]*$/.test(versionSource) || BigInt(versionSource) > 9223372036854775807n) return null;
		return versionSource;
	} catch {
		return null;
	}
}
//#endregion
//#region src/main/managed-session.ts
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var MAX_HANDOFF_BYTES = 256 * 1024;
function object(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid management response");
	return value;
}
function challenge(value, stage) {
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new DaemonDiagnosticError("challenge_invalid", stage);
	const record = value;
	for (const key of [
		"challenge_id",
		"nonce",
		"deployment_id",
		"expires_at",
		"signature_payload",
		"body_payload"
	]) if (typeof record[key] !== "string") throw new DaemonDiagnosticError("challenge_invalid", stage);
	return record;
}
async function boundedJSON(response) {
	const reader = response.body?.getReader();
	if (!reader) throw new Error("Management response has no body");
	const parts = [];
	let length = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		length += value.byteLength;
		if (length > MAX_HANDOFF_BYTES) {
			await reader.cancel();
			throw new Error("Management response exceeds its size limit");
		}
		parts.push(Buffer.from(value));
	}
	try {
		return JSON.parse(Buffer.concat(parts).toString("utf8"));
	} catch {
		throw new Error("Invalid management response JSON");
	}
}
async function requestJSON(baseUrl, path, token, signal, body, metadataProof) {
	const response = await fetch(`${baseUrl}${path}`, {
		method: body === void 0 ? "GET" : "POST",
		credentials: "omit",
		redirect: "error",
		signal: AbortSignal.any([signal, AbortSignal.timeout(15e3)]),
		headers: {
			"Content-Type": "application/json",
			"X-Client-Platform": "desktop",
			...token ? { Authorization: `Bearer ${token}` } : {},
			...metadataProof ? { "X-Installation-Proof": metadataProof } : {}
		},
		body: body === void 0 ? void 0 : JSON.stringify(body)
	});
	if (!response.ok) throw Object.assign(/* @__PURE__ */ new Error(`Management request failed (${response.status})`), { status: response.status });
	try {
		return await boundedJSON(response);
	} catch (error) {
		if (path === "/api/installations/challenges") {
			const purpose = body && typeof body === "object" && "purpose" in body ? body.purpose : void 0;
			throw new DaemonDiagnosticError("challenge_invalid", purpose === "bind" || purpose === "renew" ? "binding" : "registration");
		}
		throw error;
	}
}
function parseBindingHint(value, daemonId) {
	const binding = object(value);
	if (typeof binding.binding_id !== "string" || !UUID.test(binding.binding_id) || typeof binding.workspace_id !== "string" || !UUID.test(binding.workspace_id) || binding.daemon_id !== daemonId || typeof binding.binding_epoch !== "string" || !/^[1-9][0-9]*$/.test(binding.binding_epoch) || BigInt(binding.binding_epoch) > 9223372036854775807n || typeof binding.auth_version !== "string" || !/^[1-9][0-9]*$/.test(binding.auth_version) || BigInt(binding.auth_version) > 9223372036854775807n) throw new Error("Enrollment binding hint belongs to another scope");
	return {
		workspaceId: binding.workspace_id,
		hint: {
			epoch: binding.binding_epoch,
			authVersion: binding.auth_version
		}
	};
}
var ManagedInstallationSession = class {
	#options;
	#identity;
	#organizationId;
	#authVersion;
	#controller;
	#timer = null;
	#bootId = (0, node_crypto.randomUUID)();
	#sequence = 0n;
	#heartbeatStarted = false;
	#metadataProof;
	#bindingEpochHints;
	#bindingHintsTruncated;
	#pendingHandoff = null;
	constructor(options, identity, organizationId, authVersion, controller, metadataProof = null, bindingEpochHints = null, bindingHintsTruncated = false) {
		this.#options = options;
		this.#identity = identity;
		this.#organizationId = organizationId;
		this.#authVersion = authVersion;
		this.#controller = controller;
		this.#metadataProof = metadataProof;
		this.#bindingEpochHints = bindingEpochHints;
		this.#bindingHintsTruncated = bindingHintsTruncated;
	}
	get metadataProof() {
		if (!this.#metadataProof || this.#controller.signal.aborted) return null;
		return {
			serverUrl: this.#options.apiBaseUrl,
			userId: this.userId,
			authVersion: this.authVersion,
			proof: this.#metadataProof
		};
	}
	get profile() {
		return this.#options.profile;
	}
	get serverUrl() {
		return this.#options.apiBaseUrl;
	}
	get deploymentId() {
		return this.#identity.publicInfo.deploymentId;
	}
	get userId() {
		return this.#options.userId;
	}
	get authVersion() {
		return this.#authVersion;
	}
	get installationId() {
		return this.#identity.publicInfo.installationId;
	}
	get managedDaemonId() {
		return this.#identity.managedDaemonId(this.userId);
	}
	dispose() {
		this.#controller.abort();
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#metadataProof = null;
		this.#pendingHandoff = null;
		this.#options.onMetadataProof?.(null);
		this.#options.userToken = "";
		this.#options.daemonToken = "";
	}
	async #storedBindings() {
		const profileHash = (0, node_crypto.createHash)("sha256").update(this.#options.profile).digest("hex");
		const raw = await readManagementPrivateFile((0, node_path.join)(this.#options.homeDirectory, ".multica/management", this.deploymentId, "credentials", this.userId, `${profileHash}.json`), MAX_HANDOFF_BYTES);
		if (raw === null) return /* @__PURE__ */ new Map();
		let stored;
		try {
			stored = object(JSON.parse(raw.toString("utf8")));
		} catch {
			throw new Error("Invalid managed credential metadata");
		}
		if (stored.version !== "1" || stored.server_url !== this.#options.apiBaseUrl || stored.deployment_id !== this.deploymentId || stored.user_id !== this.userId || stored.profile !== this.#options.profile || stored.installation_id !== this.installationId || stored.managed_daemon_id !== this.managedDaemonId || !Array.isArray(stored.bindings)) throw new Error("Managed credential metadata belongs to another scope");
		const result = /* @__PURE__ */ new Map();
		for (const value of stored.bindings) {
			const binding = object(value);
			const credential = object(binding.credential);
			if (typeof binding.workspace_id !== "string" || !UUID.test(binding.workspace_id) || typeof credential.binding_epoch !== "string" || !/^[1-9][0-9]*$/.test(credential.binding_epoch) || result.has(binding.workspace_id)) throw new Error("Invalid managed workspace binding metadata");
			if (typeof credential.daemon_token !== "string" || !credential.daemon_token.startsWith("mdt_")) throw new Error("Invalid protected managed credential");
			result.set(binding.workspace_id, {
				epoch: credential.binding_epoch,
				tokenFingerprint: (0, node_crypto.createHash)("sha256").update(credential.daemon_token).digest("hex"),
				reusable: stored.auth_version === this.authVersion && credential.auth_version === this.authVersion && credential.principal_user_id === this.userId && typeof credential.expires_at === "string" && Date.parse(credential.expires_at) > Date.now() + 6e4
			});
		}
		return result;
	}
	async acknowledgeHandoff(value) {
		const pending = this.#pendingHandoff;
		if (!pending || pending.value !== value) return;
		const stored = await this.#storedBindings();
		let complete = true;
		for (const [workspace, priorFingerprint] of pending.fingerprints) {
			const current = stored.get(workspace);
			if (!current?.reusable || current.tokenFingerprint === priorFingerprint) {
				complete = false;
				continue;
			}
			this.#bindingEpochHints?.set(workspace, {
				epoch: current.epoch,
				authVersion: this.authVersion
			});
		}
		if (complete) this.#pendingHandoff = null;
	}
	async createHandoff(knownWorkspaceIds) {
		if (this.#pendingHandoff) {
			await this.acknowledgeHandoff(this.#pendingHandoff.value);
			if (this.#pendingHandoff && this.#pendingHandoff.expiresAt > Date.now() + 1e3) return this.#pendingHandoff.value;
			this.#pendingHandoff = null;
		}
		const options = this.#options;
		const workspaces = await requestJSON(options.apiBaseUrl, "/api/workspaces", options.userToken, this.#controller.signal);
		if (!Array.isArray(workspaces) || workspaces.length > 100) throw new Error("Invalid managed workspace list");
		const stored = await this.#storedBindings();
		const bindings = [];
		const fingerprints = /* @__PURE__ */ new Map();
		const seen = /* @__PURE__ */ new Set();
		for (const value of workspaces) {
			const workspace = object(value);
			if (typeof workspace.id !== "string" || !UUID.test(workspace.id) || seen.has(workspace.id)) throw new Error("Invalid managed workspace identity");
			seen.add(workspace.id);
			const local = stored.get(workspace.id);
			let hint = this.#bindingEpochHints?.get(workspace.id);
			if (!hint && this.#bindingHintsTruncated) {
				if (!this.#metadataProof) throw new Error("Incomplete enrollment binding hints require an installation metadata proof");
				const query = new URLSearchParams({
					workspace_id: workspace.id,
					daemon_id: this.managedDaemonId
				});
				const result = object(await requestJSON(options.apiBaseUrl, `/api/installations/${this.installationId}/binding?${query}`, options.userToken, this.#controller.signal, void 0, this.#metadataProof));
				if (!("binding" in result)) throw new Error("Invalid targeted installation binding response");
				if (result.binding !== null) {
					const resolved = parseBindingHint(result.binding, this.managedDaemonId);
					if (resolved.workspaceId !== workspace.id) throw new Error("Targeted installation binding belongs to another workspace");
					hint = resolved.hint;
					this.#bindingEpochHints?.set(workspace.id, hint);
				}
			}
			const matchesHint = this.#bindingEpochHints === null || hint?.epoch === local?.epoch && hint?.authVersion === this.authVersion;
			if (local?.reusable && matchesHint && (!knownWorkspaceIds || knownWorkspaceIds.has(workspace.id))) continue;
			const epoch = this.#bindingEpochHints === null ? local?.epoch ?? null : hint?.epoch ?? null;
			const body = {
				installation_id: this.installationId,
				workspace_id: workspace.id,
				daemon_id: this.managedDaemonId,
				public_key: this.#identity.publicInfo.publicKey,
				expected_binding_epoch: epoch
			};
			const response = challenge(await requestJSON(options.apiBaseUrl, "/api/installations/challenges", options.userToken, this.#controller.signal, {
				purpose: "bind",
				...body
			}), "binding");
			this.#controller.signal.throwIfAborted();
			const proof = this.#identity.signChallenge(response, {
				purpose: "bind",
				deploymentId: this.deploymentId,
				organizationId: this.#organizationId,
				userId: this.userId,
				authVersion: this.authVersion,
				installationId: this.installationId,
				workspaceId: workspace.id,
				daemonId: this.managedDaemonId,
				expectedBindingEpoch: epoch,
				method: "POST",
				path: "/api/daemon/installation-bindings",
				bodyPayload: Buffer.from(JSON.stringify(body)).toString("base64url")
			});
			bindings.push({
				workspace_id: workspace.id,
				challenge: response,
				proof
			});
			fingerprints.set(workspace.id, local?.tokenFingerprint ?? null);
		}
		const handoff = {
			version: "1",
			server_url: options.apiBaseUrl,
			deployment_id: this.deploymentId,
			organization_id: this.#organizationId,
			user_id: this.userId,
			auth_version: this.authVersion,
			installation_id: this.installationId,
			managed_daemon_id: this.managedDaemonId,
			bindings
		};
		const serialized = JSON.stringify(handoff);
		if (Buffer.byteLength(serialized) > MAX_HANDOFF_BYTES) throw new Error("Managed handoff exceeds its size limit");
		if (bindings.length > 0) this.#pendingHandoff = {
			value: serialized,
			fingerprints,
			expiresAt: Math.min(...bindings.map((binding) => Number(binding.challenge.expires_at) * 1e3))
		};
		return serialized;
	}
	async connectRunningDaemon(port) {
		const raw = await readManagementPrivateFile((0, node_path.join)(this.#options.homeDirectory, ".multica/profiles", this.#options.profile, "management-control.json"), 4096);
		if (raw === null) return null;
		let control;
		try {
			control = object(JSON.parse(raw.toString("utf8")));
		} catch {
			throw new Error("Invalid local management credential");
		}
		if (control.version !== "1" || typeof control.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(control.token) || !Number.isInteger(control.pid)) throw new Error("Invalid local management credential");
		const connection = new ManagedControlConnection(port, control.token, this.#controller.signal);
		let scope;
		try {
			scope = object(await connection.request("GET", "/management/session"));
		} catch (error) {
			if (error instanceof UntrustedManagementPeerError) return null;
			throw error;
		}
		if (scope.capability_version !== "1" || scope.ready !== true || scope.deployment_id !== this.deploymentId || scope.organization_id !== this.#organizationId || typeof scope.user_id !== "string" || !UUID.test(scope.user_id) || typeof scope.auth_version !== "string" || !/^[1-9][0-9]*$/.test(scope.auth_version) || scope.installation_id !== this.installationId || scope.managed_daemon_id !== this.#identity.managedDaemonId(scope.user_id) || scope.profile !== this.#options.profile || typeof scope.active_task_count !== "number" || !Number.isSafeInteger(scope.active_task_count) || scope.active_task_count < 0 || scope.drain_intent_id !== void 0 && scope.drain_intent_id !== null && (typeof scope.drain_intent_id !== "string" || !UUID.test(scope.drain_intent_id)) || !Array.isArray(scope.workspace_ids) || scope.workspace_ids.some((id) => typeof id !== "string" || !UUID.test(id))) throw new Error("Running daemon does not match the private installation scope");
		return {
			connection,
			scope
		};
	}
	matchesDaemonScope(scope) {
		return scope.user_id === this.userId && scope.auth_version === this.authVersion && scope.managed_daemon_id === this.managedDaemonId;
	}
	async handoffToRunningDaemon(port) {
		const owned = await this.connectRunningDaemon(port);
		if (!owned || !this.matchesDaemonScope(owned.scope)) return false;
		const handoff = await this.createHandoff(new Set(owned.scope.workspace_ids));
		if (JSON.parse(handoff).bindings.length === 0) return true;
		if (owned.scope.active_task_count !== 0) return false;
		try {
			return object(await owned.connection.request("POST", "/management/handoff", handoff)).accepted === true;
		} catch (error) {
			if (error instanceof ManagementControlError && error.status === 409) return false;
			throw error;
		}
	}
	async reportHeartbeat() {
		this.#controller.signal.throwIfAborted();
		this.#sequence += 1n;
		const proof = this.#identity.signHeartbeat({
			userId: this.userId,
			authVersion: this.authVersion,
			bootId: this.#bootId,
			sequence: String(this.#sequence),
			reportedAt: String(Math.floor(Date.now() / 1e3)),
			desktopVersion: this.#options.desktopVersion,
			os: this.#options.os
		});
		const result = object(await requestJSON(this.#options.apiBaseUrl, `/api/installations/${this.installationId}/heartbeat`, this.#options.userToken, this.#controller.signal, proof));
		this.#controller.signal.throwIfAborted();
		if (typeof result.accepted !== "boolean" || typeof result.server_time !== "string" || !Number.isFinite(Date.parse(result.server_time)) || typeof result.next_report_after !== "number" || !Number.isFinite(result.next_report_after) || result.next_report_after <= 0) throw new Error("Invalid desktop heartbeat response");
		if (result.accepted === true && typeof result.metadata_proof === "string" && result.metadata_proof.startsWith("mip_") && result.metadata_proof.length <= 16384) {
			this.#metadataProof = result.metadata_proof;
			this.#options.onMetadataProof?.(this.metadataProof);
		}
		this.#options.onHeartbeat?.();
	}
	startHeartbeat(onUnavailable = () => void 0) {
		if (this.#heartbeatStarted || this.#controller.signal.aborted) return;
		this.#heartbeatStarted = true;
		const tick = async () => {
			if (this.#controller.signal.aborted) return;
			try {
				await this.reportHeartbeat();
			} catch {
				if (!this.#controller.signal.aborted) onUnavailable();
			}
			if (!this.#controller.signal.aborted) this.#timer = setTimeout(tick, 6e4 * (.8 + Math.random() * .4));
		};
		tick();
	}
};
async function prepareManagedInstallationSession(options) {
	const base = new URL(options.apiBaseUrl);
	if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash || !options.profile || /[/\\]/.test(options.profile)) throw new Error("Invalid managed Desktop configuration");
	const normalized = {
		...options,
		apiBaseUrl: base.toString().replace(/\/+$/, "")
	};
	const controller = new AbortController();
	try {
		const config = object(await requestJSON(normalized.apiBaseUrl, "/api/config", "", controller.signal));
		if (config.auth_mode !== "password" || typeof config.deployment_id !== "string" || !UUID.test(config.deployment_id) || config.managed_installation_supported !== true) {
			if (options.previousDeploymentId) throw new Error("Managed installation is unavailable; profile cannot downgrade to legacy");
			return null;
		}
		const authVersion = managementAuthVersion(options.userToken, options.userId);
		if (!authVersion) {
			if (options.previousDeploymentId) throw new Error("Managed installation requires a complete password JWT");
			return null;
		}
		const [human, daemon] = await Promise.all([requestJSON(normalized.apiBaseUrl, "/api/me", options.userToken, controller.signal), requestJSON(normalized.apiBaseUrl, "/api/me", options.daemonToken, controller.signal)]);
		if (object(human).id !== options.userId || object(daemon).id !== options.userId || object(human).requires_account_setup === true || object(human).requires_password_change === true) throw new Error("Desktop and daemon require the same complete password identity");
		const identity = await loadManagedInstallation(options.homeDirectory, config.deployment_id);
		const body = {
			public_key: identity.publicInfo.publicKey,
			desktop_version: options.desktopVersion,
			os: options.os
		};
		const response = challenge(await requestJSON(normalized.apiBaseUrl, "/api/installations/challenges", options.userToken, controller.signal, {
			purpose: "enroll",
			...body,
			expected_binding_epoch: null
		}), "registration");
		const proof = identity.signChallenge(response, {
			purpose: "enroll",
			deploymentId: config.deployment_id,
			userId: options.userId,
			authVersion,
			installationId: null,
			workspaceId: null,
			daemonId: null,
			expectedBindingEpoch: null,
			method: "POST",
			path: "/api/installations/enroll",
			bodyPayload: Buffer.from(JSON.stringify(body)).toString("base64url")
		});
		const payload = object(JSON.parse(Buffer.from(response.signature_payload, "base64url").toString("utf8")));
		const enrolled = object(await requestJSON(normalized.apiBaseUrl, "/api/installations/enroll", options.userToken, controller.signal, proof));
		if (typeof enrolled.installation_id !== "string" || typeof enrolled.key_version !== "string") throw new Error("Invalid managed enrollment response");
		await identity.saveEnrollment(enrolled.installation_id, enrolled.key_version);
		if (enrolled.bindings_truncated !== void 0 && typeof enrolled.bindings_truncated !== "boolean") throw new Error("Invalid enrollment binding truncation flag");
		if (enrolled.bindings_truncated === true && !Array.isArray(enrolled.bindings)) throw new Error("Truncated enrollment omitted its binding list");
		let hints = null;
		if (enrolled.bindings !== void 0) {
			if (!Array.isArray(enrolled.bindings) || enrolled.bindings.length > 100) throw new Error("Invalid enrollment binding hints");
			hints = /* @__PURE__ */ new Map();
			for (const value of enrolled.bindings) {
				const binding = parseBindingHint(value, identity.managedDaemonId(options.userId));
				if (hints.has(binding.workspaceId)) throw new Error("Duplicate enrollment binding hint");
				hints.set(binding.workspaceId, binding.hint);
			}
		}
		const metadataProof = typeof enrolled.metadata_proof === "string" && enrolled.metadata_proof.startsWith("mip_") && enrolled.metadata_proof.length <= 16384 ? enrolled.metadata_proof : null;
		return new ManagedInstallationSession(normalized, identity, String(payload.organization_id), authVersion, controller, metadataProof, hints, enrolled.bindings_truncated === true);
	} catch (error) {
		controller.abort();
		throw error;
	}
}
//#endregion
//#region src/main/managed-transition.ts
/** Pause new claims immediately; finish a switch only after the old process exits. */
async function transitionManagedDaemon(options) {
	const { session, recovery } = options;
	const pending = (reason = "switching") => ({
		accepted: false,
		reason
	});
	const prepareHandoff = async (knownWorkspaceIds) => {
		try {
			return await session.createHandoff(knownWorkspaceIds);
		} catch (error) {
			if (options.isCurrent()) try {
				options.onHandoffError?.(error);
			} catch {}
			throw error;
		}
	};
	const startCurrent = async () => {
		if (!options.isCurrent()) return pending();
		const handoff = await prepareHandoff();
		if (!options.isCurrent()) return pending();
		const result = await options.start(handoff);
		if (!options.isCurrent()) return pending();
		if (!result.success) return pending();
		await session.acknowledgeHandoff?.(handoff);
		recovery.stopRequested = false;
		delete recovery.intentId;
		return { accepted: true };
	};
	if (!options.isCurrent()) return pending();
	try {
		if (await options.isStopped()) return await startCurrent();
		const owned = await session.connectRunningDaemon(options.port);
		if (!options.isCurrent()) return pending();
		if (!owned) return pending("unassociated");
		if (session.matchesDaemonScope(owned.scope) && !owned.scope.drain_intent_id && !recovery.stopRequested) {
			const handoff = await prepareHandoff(new Set(owned.scope.workspace_ids));
			if (!options.isCurrent()) return pending();
			const parsed = JSON.parse(handoff);
			if (!parsed || typeof parsed !== "object" || !("bindings" in parsed) || !Array.isArray(parsed.bindings)) throw new Error("Invalid prepared management handoff");
			if (parsed.bindings.length === 0) return { accepted: true };
			if (owned.scope.active_task_count !== 0) return pending("busy");
			const response = await owned.connection.request("POST", "/management/handoff", handoff);
			if (!options.isCurrent()) return pending();
			if (!response || typeof response !== "object" || !("accepted" in response) || response.accepted !== true) return pending();
			await session.acknowledgeHandoff?.(handoff);
			return { accepted: true };
		}
		await prepareHandoff();
		if (!options.isCurrent()) return pending();
		recovery.intentId ??= (0, node_crypto.randomUUID)();
		const body = JSON.stringify({
			intent_id: recovery.intentId,
			expected_intent_id: owned.scope.drain_intent_id ?? null
		});
		recovery.stopRequested = true;
		try {
			const response = await owned.connection.request("POST", "/shutdown", body);
			if (!response || typeof response !== "object" || !("accepted" in response) || response.accepted !== true || !("intent_id" in response) || response.intent_id !== recovery.intentId) return pending();
		} catch (error) {
			if (error instanceof ManagementControlError) return pending(error.status === 409 ? "busy" : "switching");
		}
		if (!options.isCurrent()) return pending();
		if (!await options.waitForStop()) return pending(owned.scope.active_task_count > 0 ? "busy" : "switching");
		return await startCurrent();
	} catch (error) {
		return pending(error instanceof ManagementControlError && error.status === 409 ? "busy" : "switching");
	}
}
//#endregion
//#region src/main/daemon-manager.ts
var POLL_INTERVAL_MS = 5e3;
function prefsPath() {
	return (0, path.join)(electron.app.getPath("home"), ".multica", "desktop_prefs.json");
}
var LOG_TAIL_RETRY_MS = 2e3;
var LOG_TAIL_MAX_RETRIES = 5;
var AUTH_PROBE_GRACE_MS = 1e4;
var DAEMON_START_EXEC_TIMEOUT_MS = 6e4;
var HEALTH_PROBE_TIMEOUT_MS = 2e3;
var RECOVERY_HEALTH_PROBE_TIMEOUT_MS = 1e4;
var DEFAULT_PREFS = {
	autoStart: true,
	autoStop: false
};
var statusPollTimer = null;
var logTailWatcher = null;
var currentState = "installing_cli";
var latestStatus = { state: "installing_cli" };
var getMainWindow = () => null;
var statusPollInProgress = false;
var cachedCliBinary = void 0;
var cliResolvePromise = null;
var cachedCliBinaryVersion = void 0;
var pendingVersionRestart = false;
var targetApiBaseUrl = null;
var activeProfile = null;
var desiredDaemonRunning = false;
var daemonQuitting = false;
var externalDaemonObserved = false;
var recoveryPolicy = new DaemonRecoveryPolicy();
var lifecycleOperations = new DaemonOperationGate();
var startingSince = null;
var authProbeDone = false;
var authExpired = false;
var configWriteChain = Promise.resolve();
var managedSession = null;
var managedPreparation = null;
var managedGeneration = 0;
var managedSetupError = null;
var cliDiagnostic;
var connectionDiagnostic;
var connectionAttempt = 0;
var diagnosticUserId = null;
function publishConnectionDiagnostic(diagnostic) {
	connectionDiagnostic = diagnostic;
	sendStatus(latestStatus);
}
var pendingManagedScopeRefresh = false;
var managedScopeRefreshInProgress = false;
var managedPendingReason = null;
var managedRetryAfter = 0;
var managedTransitionRecoveries = /* @__PURE__ */ new Map();
function publishInstallationMetadata(value) {
	for (const window of electron.BrowserWindow.getAllWindows()) if (!window.isDestroyed()) window.webContents.send("daemon:installation-metadata", value);
}
function resetManagedSession(clearDiagnostics = true) {
	if (clearDiagnostics) {
		connectionAttempt += 1;
		diagnosticUserId = null;
		publishConnectionDiagnostic(void 0);
	}
	managedGeneration += 1;
	managedSession?.dispose();
	managedSession = null;
	managedPreparation = null;
	managedSetupError = null;
	pendingManagedScopeRefresh = false;
	managedPendingReason = null;
	managedRetryAfter = 0;
	publishInstallationMetadata(null);
}
async function reconcileManagedSession(active, session) {
	if (managedScopeRefreshInProgress) return {
		accepted: false,
		reason: "switching"
	};
	managedScopeRefreshInProgress = true;
	const diagnosticAttempt = connectionAttempt;
	try {
		const key = `${active.name}:${active.port}`;
		const recovery = managedTransitionRecoveries.get(key) ?? { stopRequested: false };
		managedTransitionRecoveries.set(key, recovery);
		const isStopped = async () => !daemonStatusAlive((await fetchHealthAtPort(active.port))?.status) && await daemonPidIsConfirmedAbsent(active.name, true);
		const isCurrent = () => session === managedSession && managedTransitionRecoveries.get(key) === recovery && activeProfile?.name === active.name && desiredDaemonRunning && !daemonQuitting && !serverSwitchBlocked();
		const result = await transitionManagedDaemon({
			session,
			port: active.port,
			recovery,
			isStopped,
			isCurrent,
			onHandoffError: (error) => {
				if (diagnosticAttempt === connectionAttempt && isCurrent()) publishConnectionDiagnostic(daemonDiagnostic(error, "binding"));
			},
			waitForStop: async () => {
				for (let attempt = 0; attempt < 30; attempt += 1) {
					if (await isStopped()) return true;
					await new Promise((resolve) => setTimeout(resolve, 250));
				}
				return false;
			},
			start: (handoff) => startDaemon(void 0, handoff, isCurrent)
		});
		if (session === managedSession) {
			if (diagnosticAttempt === connectionAttempt && result.accepted && (connectionDiagnostic?.stage === "binding" || connectionDiagnostic?.stage === "restart")) publishConnectionDiagnostic(void 0);
			pendingManagedScopeRefresh = !result.accepted;
			managedPendingReason = result.accepted ? null : result.reason;
			managedRetryAfter = Date.now() + 15e3;
			scheduleStatusRefresh();
		}
		return result;
	} catch (error) {
		if (diagnosticAttempt === connectionAttempt && session === managedSession && activeProfile?.name === active.name && !serverSwitchBlocked() && !daemonQuitting) publishConnectionDiagnostic(daemonDiagnostic(error, "binding"));
		throw error;
	} finally {
		managedScopeRefreshInProgress = false;
	}
}
async function refreshManagedScopes() {
	const session = managedSession;
	const active = activeProfile;
	if (!session || !active) return {
		managed: false,
		accepted: false
	};
	pendingManagedScopeRefresh = true;
	if (managedScopeRefreshInProgress || lifecycleOperations.inProgress || serverSwitchBlocked()) return {
		managed: true,
		accepted: false
	};
	const result = await lifecycleOperations.runBackground(() => reconcileManagedSession(active, session));
	return {
		managed: true,
		accepted: "accepted" in result && result.accepted === true
	};
}
async function configureManagedSession(token, userId, daemonToken, active, previousDeploymentId) {
	resetManagedSession(false);
	if (!targetApiBaseUrl) return;
	const attempt = connectionAttempt;
	const generation = managedGeneration;
	pendingManagedScopeRefresh = true;
	managedPendingReason = "switching";
	const target = targetApiBaseUrl;
	const pending = prepareManagedInstallationSession({
		homeDirectory: electron.app.getPath("home"),
		profile: active.name,
		apiBaseUrl: target,
		userToken: token,
		daemonToken,
		userId,
		desktopVersion: electron.app.getVersion(),
		os: process.platform === "darwin" ? "macos" : normalizeHostOS(process.platform),
		previousDeploymentId,
		onMetadataProof: (value) => {
			if (generation === managedGeneration && activeProfile?.name === active.name && targetApiBaseUrl === target) publishInstallationMetadata(value);
		},
		onHeartbeat: () => {
			if (generation === managedGeneration && pendingManagedScopeRefresh) refreshManagedScopes();
		}
	});
	managedPreparation = pending;
	try {
		const session = await pending;
		if (generation !== managedGeneration || attempt !== connectionAttempt || activeProfile?.name !== active.name || targetApiBaseUrl !== target) {
			session?.dispose();
			return;
		}
		managedSession = session;
		if (!session) {
			pendingManagedScopeRefresh = false;
			managedPendingReason = null;
		}
		publishInstallationMetadata(session?.metadataProof ?? null);
		session?.startHeartbeat();
	} catch (error) {
		if (generation === managedGeneration && attempt === connectionAttempt && targetApiBaseUrl === target) {
			console.error("[daemon] managed installation setup failed:", error);
			managedSetupError = daemonDiagnostic(error, "registration");
			publishConnectionDiagnostic(managedSetupError);
		}
		throw error;
	} finally {
		if (managedPreparation === pending) managedPreparation = null;
	}
}
async function readProfileUserId(profile) {
	try {
		return (await (0, fs_promises.readFile)(profileUserIdPath(profile), "utf-8")).trim() || null;
	} catch {
		return null;
	}
}
async function writeProfileUserId(profile, userId) {
	await (0, fs_promises.mkdir)(profileDir(profile), { recursive: true });
	await (0, fs_promises.writeFile)(profileUserIdPath(profile), userId, "utf-8");
}
async function removeProfileUserId(profile, strict = false) {
	try {
		await (0, fs_promises.rm)(profileUserIdPath(profile));
	} catch (error) {
		if (strict && !(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
	}
}
function normalizeUrl(u) {
	if (!u) return "";
	try {
		const parsed = new URL(u);
		return `${parsed.protocol}//${parsed.host}`.toLowerCase();
	} catch {
		return u.replace(/\/+$/, "").toLowerCase();
	}
}
function urlsMatch(a, b) {
	const na = normalizeUrl(a);
	const nb = normalizeUrl(b);
	return na.length > 0 && na === nb;
}
function withDiagnostics(status) {
	const diagnostics = cliDiagnostic || connectionDiagnostic ? {
		...cliDiagnostic ? { cli: cliDiagnostic } : {},
		...connectionDiagnostic ? { connection: connectionDiagnostic } : {}
	} : void 0;
	return {
		...status,
		diagnostics
	};
}
function sendStatus(status) {
	latestStatus = status;
	getMainWindow()?.webContents.send("daemon:status", withDiagnostics(status));
}
async function fetchHealthAtPort(port, timeoutMs = HEALTH_PROBE_TIMEOUT_MS) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: controller.signal });
		if (!res.ok) return null;
		return await res.json();
	} catch {
		return null;
	} finally {
		clearTimeout(timeout);
	}
}
/**
* Validates the daemon profile's token against the backend to find out whether
* a stuck start is an auth problem. Hits the same endpoint `multica auth status`
* uses (GET /api/me) with the exact token the daemon loads from config.json, so
* the verdict matches what the daemon itself would get from the server.
*
* Only the HTTP status is inspected (never the body) so a future change to the
* /api/me response shape can't break this — a 401 means the token is rejected,
* a 2xx means it's fine, and a thrown request means the network is the problem,
* not auth. See classifyAuthProbe for the full rule set.
*/
async function probeTokenValidity(profile, cachedToken) {
	const target = targetApiBaseUrl;
	if (!target) return "unknown";
	let token = cachedToken;
	if (token === void 0) {
		const cfg = await readProfileConfig(profile);
		token = typeof cfg.token === "string" ? cfg.token : "";
	}
	if (!token) return classifyAuthProbe({ noToken: true });
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 4e3);
	try {
		return classifyAuthProbe({ status: (await fetch(`${target.replace(/\/+$/, "")}/api/me`, {
			headers: { Authorization: `Bearer ${token}` },
			credentials: "omit",
			redirect: "error",
			signal: controller.signal
		})).status });
	} catch {
		return classifyAuthProbe({ networkError: true });
	} finally {
		clearTimeout(timeout);
	}
}
async function readProfileConfig(profile, strict = false) {
	try {
		const raw = await (0, fs_promises.readFile)(profileConfigPath(profile), "utf-8");
		const parsed = JSON.parse(raw);
		if (strict && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) throw new Error("Invalid daemon profile configuration");
		return parsed && typeof parsed === "object" ? parsed : {};
	} catch (error) {
		if (strict && !(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
		return {};
	}
}
async function writeProfileConfig(profile, cfg) {
	const op = async () => {
		await (0, fs_promises.mkdir)(profileDir(profile), { recursive: true });
		const path$5 = profileConfigPath(profile);
		const temporary = `${path$5}.${(0, node_crypto.randomUUID)()}.tmp`;
		const file = await (0, fs_promises.open)(temporary, "wx", 384);
		try {
			try {
				await file.writeFile(JSON.stringify(cfg, null, 2), "utf-8");
				await file.sync();
			} finally {
				await file.close();
			}
			await (0, fs_promises.rename)(temporary, path$5);
		} finally {
			await (0, fs_promises.rm)(temporary, { force: true });
		}
	};
	const next = configWriteChain.catch(() => {}).then(op);
	configWriteChain = next.catch(() => {});
	return next;
}
/**
* Returns the Desktop-owned profile for the current target API URL. Creates
* the profile's config.json on demand with `server_url` pinned to the target.
*
* Returns `null` until the renderer reports its `apiUrl`. There is no profile
* to act on in that window, and callers must do nothing rather than reach for
* the user's default CLI profile at `~/.multica/` — neither its files nor its
* health port.
*/
async function resolveActiveProfile() {
	const target = targetApiBaseUrl;
	if (!target) return null;
	const name = deriveProfileName(target);
	const cfg = await readProfileConfig(name);
	if (cfg.server_url !== target) {
		cfg.server_url = target;
		await writeProfileConfig(name, cfg);
		console.log(`[daemon] initialized profile "${name}" → ${target}`);
	}
	return {
		name,
		port: healthPortForProfile(name)
	};
}
async function ensureActiveProfile() {
	if (activeProfile) return activeProfile;
	activeProfile = await resolveActiveProfile();
	return activeProfile;
}
function invalidateActiveProfile() {
	activeProfile = null;
	latestStatus = { state: currentState === "installing_cli" || currentState === "cli_not_found" ? currentState : "stopped" };
	externalDaemonObserved = false;
	recoveryPolicy.reset();
}
function setDesiredDaemonRunning(desired, explicit = false) {
	if ((daemonQuitting || serverSwitchBlocked()) && desired) return;
	if (desiredDaemonRunning === desired && !explicit) return;
	desiredDaemonRunning = desired;
	recoveryPolicy.reset();
}
function observeDaemonBoundary(status) {
	if (status.state !== "running") return;
	externalDaemonObserved = status.externallyManaged === true;
	if (externalDaemonObserved) recoveryPolicy.reset();
}
async function fetchHealth() {
	const generation = managedGeneration;
	const target = targetApiBaseUrl;
	const status = await readHealthStatus();
	if (generation === managedGeneration && target === targetApiBaseUrl) latestStatus = status;
	return withDiagnostics(latestStatus);
}
async function readHealthStatus() {
	if (currentState === "installing_cli" || currentState === "cli_not_found") return { state: currentState };
	const generation = managedGeneration;
	const target = targetApiBaseUrl;
	const active = await ensureActiveProfile();
	if (generation !== managedGeneration || target !== targetApiBaseUrl) return latestStatus;
	if (!active) return { state: "stopped" };
	const data = await fetchHealthAtPort(active.port);
	if (generation !== managedGeneration || target !== targetApiBaseUrl || activeProfile?.name !== active.name) return latestStatus;
	if (!data || data.status !== "running") {
		if (currentState === "starting" && !authExpired && !authProbeDone && startingSince !== null && Date.now() - startingSince >= AUTH_PROBE_GRACE_MS) {
			const generation = managedGeneration;
			const attempt = startingSince;
			const target = targetApiBaseUrl;
			authProbeDone = true;
			const result = await probeTokenValidity(active.name);
			if (generation !== managedGeneration || attempt !== startingSince || activeProfile?.name !== active.name || target !== targetApiBaseUrl || serverSwitchBlocked() || daemonQuitting) return { state: currentState };
			if (result === "auth_expired") authExpired = true;
		}
		if (authExpired) return {
			state: "auth_expired",
			profile: active.name
		};
		if (data?.status === "starting") return {
			state: "starting",
			profile: active.name
		};
		return {
			state: currentState === "starting" ? "starting" : recoveryPolicy.isPaused ? "recovery_paused" : "stopped",
			profile: active.name
		};
	}
	authExpired = false;
	startingSince = null;
	const externallyManaged = isDaemonExternallyManaged(data.os, normalizeHostOS(process.platform));
	if (targetApiBaseUrl && data.server_url && !urlsMatch(data.server_url, targetApiBaseUrl)) {
		invalidateActiveProfile();
		return { state: "stopped" };
	}
	return {
		state: pendingManagedScopeRefresh && managedPendingReason ? "starting" : "running",
		managementPendingReason: managedPendingReason ?? void 0,
		pid: data.pid,
		uptime: data.uptime,
		daemonId: data.daemon_id,
		deviceName: data.device_name,
		agents: data.agents ?? [],
		workspaceCount: Array.isArray(data.workspaces) ? data.workspaces.length : 0,
		profile: active.name,
		serverUrl: data.server_url,
		externallyManaged
	};
}
function findCliOnPath() {
	const candidates = process.platform === "win32" ? ["multica.exe"] : ["multica"];
	const paths = (process.env["PATH"] ?? "").split(process.platform === "win32" ? ";" : ":");
	if (process.platform === "darwin") paths.push("/opt/homebrew/bin", "/usr/local/bin");
	for (const name of candidates) for (const dir of paths) {
		const full = (0, path.join)(dir, name);
		if ((0, fs.existsSync)(full)) return full;
	}
	return null;
}
/**
* Returns the path to the CLI binary bundled inside the Desktop app.
*
* - Dev (`electron-vite dev`): `app.getAppPath()` → `apps/desktop`, resolving
*   to `apps/desktop/resources/bin/multica`. `bundle-cli.mjs` populates this
*   before dev starts, so iterating on Go changes is "make build → restart".
* - Packaged: `app.getAppPath()` → `<Multica.app>/Contents/Resources/app.asar`.
*   electron-builder's `asarUnpack: resources/**` extracts the binary to
*   `app.asar.unpacked/`, so we swap the path segment to execute it.
*/
function bundledCliPath() {
	const binName = process.platform === "win32" ? "multica.exe" : "multica";
	return (0, path.join)(electron.app.getAppPath(), "resources", "bin", binName).replace("app.asar", "app.asar.unpacked");
}
async function probeCliBinary(bin, source) {
	try {
		const stdout = await new Promise((resolve, reject) => {
			(0, child_process.execFile)(bin, [
				"version",
				"--output",
				"json"
			], { timeout: 5e3 }, (err, out) => {
				if (err) reject(err);
				else resolve(out);
			});
		});
		const parsed = JSON.parse(stdout);
		if (typeof parsed.version === "string" && parsed.version.length > 0) return parsed.version;
		console.warn(`[daemon] ignoring ${source} CLI at ${bin}: version output was missing or invalid`);
		return null;
	} catch (err) {
		console.warn(`[daemon] ignoring ${source} CLI at ${bin}:`, err);
		return null;
	}
}
/**
* Returns a usable `multica` binary path. Priority:
*   1. Cached result from a previous successful resolve.
*   2. Bundled binary shipped with the Desktop app (`bundle-cli.mjs`).
*   3. Managed binary already installed in userData (`managedCliPath`).
*   4. Download + install latest release into userData.
*   5. `multica` on PATH (dev convenience / user-installed via brew).
* Returns `null` only when all of the above fail.
*
* Bundled is preferred so Desktop iterates in lockstep with Go changes in
* the same repo — avoids the 404 / stale-API problem when the Desktop's
* TS side is ahead of the last published CLI release.
*
* This function is idempotent and safe to call concurrently — in-flight
* installs are de-duplicated via `cliResolvePromise`.
*/
async function resolveCliBinary() {
	if (cachedCliBinary !== void 0) return cachedCliBinary;
	if (cliResolvePromise) return cliResolvePromise;
	cliResolvePromise = (async () => {
		let failure = daemonDiagnostic(new DaemonDiagnosticError("cli_validation_failed", "cli_setup"), "cli_setup");
		const bundled = bundledCliPath();
		if ((0, fs.existsSync)(bundled)) {
			const version = await probeCliBinary(bundled, "bundled");
			if (version) {
				console.log(`[daemon] using bundled CLI at ${bundled}`);
				cliDiagnostic = void 0;
				cachedCliBinary = bundled;
				cachedCliBinaryVersion = version;
				return bundled;
			}
		}
		const managed = managedCliPath();
		if ((0, fs.existsSync)(managed)) {
			const version = await probeCliBinary(managed, "managed");
			if (version) {
				cliDiagnostic = void 0;
				cachedCliBinary = managed;
				cachedCliBinaryVersion = version;
				return managed;
			}
		}
		try {
			const installed = await ensureManagedCli({ forceInstall: (0, fs.existsSync)(managed) });
			const version = await probeCliBinary(installed, "managed");
			if (version) {
				cliDiagnostic = void 0;
				cachedCliBinary = installed;
				cachedCliBinaryVersion = version;
				return installed;
			}
			console.warn(`[daemon] managed CLI at ${installed} failed validation after install`);
		} catch (err) {
			failure = err instanceof DaemonDiagnosticError ? daemonDiagnostic(err, "cli_setup") : daemonDiagnostic(new DaemonDiagnosticError("cli_unavailable", "cli_setup"), "cli_setup");
			console.warn("[daemon] CLI auto-install failed, falling back to PATH:", err);
		}
		const onPath = findCliOnPath();
		if (onPath) {
			const version = await probeCliBinary(onPath, "path");
			if (version) {
				cliDiagnostic = void 0;
				cachedCliBinary = onPath;
				cachedCliBinaryVersion = version;
				return onPath;
			}
		}
		cliDiagnostic = failure;
		cachedCliBinary = null;
		cachedCliBinaryVersion = null;
		return null;
	})();
	try {
		return await cliResolvePromise;
	} finally {
		cliResolvePromise = null;
	}
}
/**
* Reads the version of the currently resolved CLI binary. Cached for the
* process lifetime — the bundled binary doesn't change after bundle time.
* Returns null on any failure (unknown `go` at bundle time, broken binary,
* wrong-arch bundled binary, etc.) so callers can fail open.
*/
async function getCliBinaryVersion() {
	if (cachedCliBinaryVersion !== void 0) return cachedCliBinaryVersion;
	const bin = await resolveCliBinary();
	if (!bin) {
		cachedCliBinaryVersion = null;
		return null;
	}
	cachedCliBinaryVersion = await probeCliBinary(bin, "path");
	return cachedCliBinaryVersion;
}
/**
* Compares the running daemon's `cli_version` against the CLI binary we
* would use to spawn a new one, and restarts only when safe. The decision
* logic itself is in `version-decision.ts` (pure, unit-tested); this
* wrapper handles the async plumbing and side effects.
*
* Restart is only fired when ALL of:
*   - a daemon is actually running on the active profile's port
*   - both sides report a version and the strings differ
*   - `active_task_count` is 0 (no in-flight agent work would be killed)
*
* On a confirmed mismatch while the daemon is busy, `pendingVersionRestart`
* is set; the poll loop retries this function on each 5s tick and will fire
* the restart as soon as the daemon drains.
*/
async function ensureRunningDaemonVersionMatches() {
	const active = await ensureActiveProfile();
	if (!active) return "not_running";
	const running = await fetchHealthAtPort(active.port);
	if (isDaemonExternallyManaged(running?.os, normalizeHostOS(process.platform))) {
		pendingVersionRestart = false;
		return "ok";
	}
	const bundled = await getCliBinaryVersion();
	switch (decideVersionAction(bundled, running)) {
		case "not_running":
			pendingVersionRestart = false;
			return "not_running";
		case "ok":
			pendingVersionRestart = false;
			return "ok";
		case "defer":
			if (!pendingVersionRestart) {
				const activeTasks = running?.active_task_count ?? 0;
				console.log(`[daemon] CLI version mismatch (bundled=${bundled} running=${running?.cli_version}); deferring restart until ${activeTasks} active task(s) finish`);
			}
			pendingVersionRestart = true;
			return "deferred";
		case "restart":
			console.log(`[daemon] CLI version mismatch (bundled=${bundled} running=${running?.cli_version}) — restarting daemon`);
			pendingVersionRestart = false;
			await restartDaemon();
			return "restarted";
	}
}
/**
* Exchange the user's JWT for a long-lived PAT via POST /api/tokens. The
* daemon needs a PAT (or `mul_` / `mdt_` token) because JWTs expire in 30
* days and signatures are tied to a specific backend instance.
*/
async function mintPat(jwt) {
	if (!targetApiBaseUrl) throw new Error("mint PAT: target API URL not set");
	const url = `${targetApiBaseUrl.replace(/\/+$/, "")}/api/tokens`;
	const res = await fetch(url, {
		method: "POST",
		credentials: "omit",
		redirect: "error",
		signal: AbortSignal.timeout(15e3),
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${jwt}`
		},
		body: JSON.stringify({ name: "Multica Desktop" })
	});
	if (!res.ok) {
		const body = await res.text().catch(() => "");
		throw Object.assign(/* @__PURE__ */ new Error(`mint PAT failed: ${res.status} ${res.statusText} ${body}`), { status: res.status });
	}
	const data = await res.json();
	if (typeof data.token !== "string" || !data.token.startsWith("mul_")) throw new Error("mint PAT: response missing token");
	return data.token;
}
/**
* Ensure the active profile's config.json has a usable token for the daemon.
*
* - Input from the renderer is the user's JWT (from localStorage) plus the
*   current user's id, so we can detect session changes.
* - If the profile already has a cached PAT (`mul_...`) AND the sidecar user
*   id matches the caller, reuse it unless the server explicitly rejects it.
*   Network/5xx failures cannot prove revocation and must not rotate it.
* - On user mismatch (or first run) call POST /api/tokens with the JWT to
*   mint a fresh PAT, overwriting any stale cached PAT. This is the critical
*   path: without it, a previous user's PAT would be used by a new session.
* - If the caller happens to pass a PAT directly, write it through.
* - Reports credential changes to the caller; the IPC boundary owns the gated
*   restart so internal callers such as reauthenticate never re-enter it.
*/
async function syncToken(tokenFromRenderer, userId, forceRefresh = false) {
	if (diagnosticUserId !== null && diagnosticUserId !== userId) resetManagedSession();
	diagnosticUserId = userId;
	const attempt = ++connectionAttempt;
	let stage = "credentials";
	try {
		const active = await ensureActiveProfile();
		if (!active) throw new Error("daemon profile is not resolved yet; token sync skipped");
		const target = targetApiBaseUrl;
		let generation = managedGeneration;
		const assertCurrent = () => {
			if (attempt !== connectionAttempt || generation !== managedGeneration || target !== targetApiBaseUrl || activeProfile?.name !== active.name || serverSwitchBlocked() || daemonQuitting) throw new Error("Daemon credential sync was superseded");
		};
		const config = await readProfileConfig(active.name);
		const previousToken = config.token;
		const previousUserId = await readProfileUserId(active.name);
		assertCurrent();
		const userChanged = Boolean(previousUserId) && previousUserId !== userId;
		let reuseCachedPat = !userChanged && previousUserId === userId && typeof config.token === "string" && config.token.startsWith("mul_") && !forceRefresh && !tokenFromRenderer.startsWith("mul_");
		if (reuseCachedPat) {
			reuseCachedPat = await probeTokenValidity(active.name, config.token) !== "auth_expired";
			assertCurrent();
		}
		let finalToken;
		if (tokenFromRenderer.startsWith("mul_")) finalToken = tokenFromRenderer;
		else if (reuseCachedPat) finalToken = config.token;
		else try {
			finalToken = await mintPat(tokenFromRenderer);
			console.log(`[daemon] minted PAT for profile "${active.name}" (user_changed=${userChanged})`);
		} catch (err) {
			console.error("[daemon] failed to mint PAT:", err);
			throw err;
		}
		assertCurrent();
		config.token = finalToken;
		if (target) config.server_url = target;
		await writeProfileConfig(active.name, config);
		assertCurrent();
		await writeProfileUserId(active.name, userId);
		assertCurrent();
		const previousDeploymentId = typeof config.management_deployment_id === "string" ? config.management_deployment_id : void 0;
		stage = "registration";
		try {
			const preparation = configureManagedSession(tokenFromRenderer, userId, finalToken, active, previousDeploymentId);
			generation = managedGeneration;
			await preparation;
		} catch (error) {
			assertCurrent();
			if (reuseCachedPat && isAuthStatusError(error)) {
				stage = "credentials";
				finalToken = await mintPat(tokenFromRenderer);
				assertCurrent();
				config.token = finalToken;
				await writeProfileConfig(active.name, config);
				assertCurrent();
				stage = "registration";
				const preparation = configureManagedSession(tokenFromRenderer, userId, finalToken, active, previousDeploymentId);
				generation = managedGeneration;
				await preparation;
			} else throw error;
		}
		assertCurrent();
		if (connectionDiagnostic?.stage === "credentials" || connectionDiagnostic?.stage === "registration") publishConnectionDiagnostic(void 0);
		return {
			active,
			userChanged,
			tokenChanged: previousToken !== finalToken,
			assertCurrent
		};
	} catch (error) {
		if (attempt === connectionAttempt && !serverSwitchBlocked() && !daemonQuitting) publishConnectionDiagnostic(stage === "registration" && managedSetupError ? managedSetupError : daemonDiagnostic(error, stage));
		throw error;
	}
}
async function restartDaemonAfterCredentialChange(active, assertCurrent) {
	const existing = await fetchHealthAtPort(active.port);
	assertCurrent();
	if (managedSession) {
		setDesiredDaemonRunning(true);
		const session = managedSession;
		await lifecycleOperations.runForeground(() => {
			assertCurrent();
			return reconcileManagedSession(active, session);
		});
		return;
	}
	if (daemonStatusAlive(existing?.status)) {
		console.log("[daemon] credentials changed — restarting daemon with new credentials");
		const restarted = await lifecycleOperations.runForeground(() => {
			assertCurrent();
			return restartDaemon(assertCurrent);
		});
		if (!restarted.success) console.warn(`[daemon] restart after credential change failed: ${restarted.error ?? "unknown error"}`);
	}
	assertCurrent();
}
async function loadPrefs() {
	const path$6 = prefsPath();
	try {
		const raw = await (0, fs_promises.readFile)(path$6, "utf-8");
		const parsed = JSON.parse(raw);
		return {
			...DEFAULT_PREFS,
			...parsed
		};
	} catch {
		return { ...DEFAULT_PREFS };
	}
}
async function savePrefs(prefs) {
	const path$7 = prefsPath();
	await (0, fs_promises.mkdir)((0, path.join)(electron.app.getPath("home"), ".multica"), { recursive: true });
	await (0, fs_promises.writeFile)(path$7, JSON.stringify(prefs, null, 2), "utf-8");
}
async function clearToken(strict = false) {
	resetManagedSession();
	const active = await ensureActiveProfile();
	if (!active) return;
	const config = await readProfileConfig(active.name, strict);
	if ("token" in config) {
		delete config.token;
		await writeProfileConfig(active.name, config);
	}
	await removeProfileUserId(active.name, strict);
}
/**
* Mint a fresh PAT from the current session before replacing cached credentials,
* then restart the daemon so it loads the new credential. A failed mint leaves
* the existing profile and running process intact.
*
* Failures are classified rather than collapsed: a 401 from the mint means the
* session token itself is dead (`session_invalid` → the renderer drives a full
* re-login); anything else — mint 5xx, a network blip, a config write error, a
* restart hiccup — is `transient`, leaving the user signed in so they can retry.
* This mirrors the conservative classification the startup probe already uses.
*/
async function reauthenticate(token, userId) {
	const syncing = syncToken(token, userId, true);
	const attempt = connectionAttempt;
	const isCurrent = () => attempt === connectionAttempt && !serverSwitchBlocked() && !daemonQuitting;
	let stage = "credentials";
	try {
		const { assertCurrent } = await syncing;
		assertCurrent();
		stage = "restart";
		const restart = await restartDaemon(assertCurrent);
		assertCurrent();
		if (!restart.success) {
			const diagnostic = restart.diagnostic ?? daemonDiagnostic(void 0, "restart");
			if (isCurrent()) publishConnectionDiagnostic(diagnostic);
			return {
				ok: false,
				reason: "transient",
				diagnostic
			};
		}
		if (isCurrent()) publishConnectionDiagnostic(void 0);
		return { ok: true };
	} catch (err) {
		if (!isCurrent()) return {
			ok: false,
			reason: "transient"
		};
		if (isAuthStatusError(err)) return {
			ok: false,
			reason: "session_invalid"
		};
		const diagnostic = stage === "credentials" && connectionDiagnostic ? connectionDiagnostic : daemonDiagnostic(err, stage);
		publishConnectionDiagnostic(diagnostic);
		return {
			ok: false,
			reason: "transient",
			diagnostic
		};
	}
}
function successfulRuntimeProbe(providers, daemonRunning) {
	const providerSummary = {};
	for (const rawProvider of providers) {
		const provider = rawProvider.trim().toLowerCase();
		if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(provider)) continue;
		providerSummary[provider] = (providerSummary[provider] ?? 0) + 1;
	}
	const runtimeCount = Object.values(providerSummary).reduce((sum, count) => sum + count, 0);
	return {
		probeResult: "success",
		runtimeCount,
		providerSummary,
		onlineCount: daemonRunning ? runtimeCount : 0,
		offlineCount: daemonRunning ? 0 : runtimeCount
	};
}
async function probeLocalRuntimes() {
	const health = await fetchHealth();
	if (health.state === "running") return successfulRuntimeProbe(health.agents ?? [], true);
	const bin = await resolveCliBinary();
	if (!bin) return { probeResult: "error" };
	const active = await ensureActiveProfile();
	if (!active) return { probeResult: "error" };
	return new Promise((resolve) => {
		(0, child_process.execFile)(bin, [
			"daemon",
			"probe-runtimes",
			...profileArgs(active.name)
		], {
			timeout: 15e3,
			env: desktopSpawnEnv(),
			maxBuffer: 64 * 1024
		}, (error, stdout) => {
			if (error) {
				resolve({ probeResult: "error" });
				return;
			}
			try {
				const parsed = JSON.parse(stdout);
				if (parsed.probe_result !== "success" || typeof parsed.runtime_count !== "number" || !parsed.provider_summary || typeof parsed.provider_summary !== "object" || Array.isArray(parsed.provider_summary)) {
					resolve({ probeResult: "error" });
					return;
				}
				const providers = [];
				for (const [provider, count] of Object.entries(parsed.provider_summary)) {
					if (!Number.isInteger(count) || count < 0 || count > 1e3) {
						resolve({ probeResult: "error" });
						return;
					}
					providers.push(...Array(count).fill(provider));
				}
				const probe = successfulRuntimeProbe(providers, false);
				resolve(probe.runtimeCount === parsed.runtime_count ? probe : { probeResult: "error" });
			} catch {
				resolve({ probeResult: "error" });
			}
		});
	});
}
function desktopSpawnEnv() {
	const env = {
		...process.env,
		MULTICA_LAUNCHED_BY: "desktop"
	};
	delete env.MULTICA_SERVER_URL;
	return env;
}
function scheduleStatusRefresh() {
	setTimeout(() => void pollOnce(), 0);
}
async function startDaemon(recoveryProfile, preparedHandoff, managedStartupGuard) {
	if (daemonQuitting || serverSwitchBlocked()) return {
		success: false,
		error: "Desktop is quitting or switching servers"
	};
	const bin = await resolveCliBinary();
	if (!bin) return {
		success: false,
		error: "multica CLI is not installed"
	};
	const active = await ensureActiveProfile();
	if (!active) return {
		success: false,
		error: "Waiting for the service address"
	};
	if (recoveryProfile && !recoveryStartAllowed({
		desiredRunning: desiredDaemonRunning,
		externalDaemonObserved,
		expected: recoveryProfile,
		current: active
	})) return {
		success: false,
		error: "Daemon recovery was superseded"
	};
	try {
		if (managedPreparation) await managedPreparation;
	} catch {
		return {
			success: false,
			error: managedSetupError?.code ?? "Managed installation setup failed",
			diagnostic: managedSetupError ?? void 0
		};
	}
	if (managedSetupError) return {
		success: false,
		error: managedSetupError.code,
		diagnostic: managedSetupError
	};
	const startupSession = managedSession;
	const startupGeneration = managedGeneration;
	const startupDiagnosticAttempt = connectionAttempt;
	const existing = await fetchHealthAtPort(active.port);
	if (daemonQuitting || serverSwitchBlocked()) return {
		success: false,
		error: "Desktop is quitting or switching servers"
	};
	if (daemonStatusAlive(existing?.status)) {
		externalDaemonObserved = isDaemonExternallyManaged(existing?.os, normalizeHostOS(process.platform));
		if (managedSession) {
			const result = await reconcileManagedSession(active, managedSession);
			scheduleStatusRefresh();
			return result.accepted ? { success: true } : {
				success: false,
				error: `Managed daemon transition pending (${result.reason ?? "switching"})`
			};
		}
		scheduleStatusRefresh();
		return { success: true };
	}
	if (recoveryProfile && !recoveryStartAllowed({
		desiredRunning: desiredDaemonRunning,
		externalDaemonObserved,
		expected: recoveryProfile,
		current: active
	})) return {
		success: false,
		error: "Daemon recovery was superseded"
	};
	try {
		if (await managedProfileRequiresConfirmedExit(active.name) && !await daemonPidIsConfirmedAbsent(active.name, true)) {
			managedPendingReason = "switching";
			pendingManagedScopeRefresh = managedSession !== null;
			return {
				success: false,
				error: "Managed daemon process exit is not confirmed; startup remains pending"
			};
		}
	} catch {
		return {
			success: false,
			error: "Managed daemon process evidence is unavailable; startup remains pending"
		};
	}
	let handoff = preparedHandoff ?? null;
	if (managedSession && handoff === null) try {
		handoff = await managedSession.createHandoff();
	} catch (error) {
		const diagnostic = daemonDiagnostic(error, "binding");
		if (startupDiagnosticAttempt === connectionAttempt && startupGeneration === managedGeneration && startupSession === managedSession) publishConnectionDiagnostic(diagnostic);
		return {
			success: false,
			error: "Managed installation proof could not be prepared",
			diagnostic
		};
	}
	if (recoveryProfile) recoveryPolicy.recordRecoveryAttempt(Date.now());
	currentState = "starting";
	startingSince = Date.now();
	const startupStartedAt = startingSince;
	const startupTarget = targetApiBaseUrl;
	const isCurrentStart = () => startupStartedAt === startingSince && startupTarget === targetApiBaseUrl && startupGeneration === managedGeneration && startupSession === managedSession && activeProfile?.name === active.name && !serverSwitchBlocked() && !daemonQuitting && (!managedStartupGuard || managedStartupGuard());
	authProbeDone = false;
	authExpired = false;
	sendStatus({ state: "starting" });
	const args = [
		"daemon",
		"start",
		...profileArgs(active.name),
		...handoff ? ["--managed-handoff-stdin"] : []
	];
	return new Promise((resolve) => {
		if (startupGeneration !== managedGeneration || startupSession !== managedSession || managedStartupGuard && !managedStartupGuard() || activeProfile?.name !== active.name) {
			resolve({
				success: false,
				error: "Managed startup was superseded"
			});
			return;
		}
		if (daemonQuitting) {
			resolve({
				success: false,
				error: "Desktop is quitting"
			});
			return;
		}
		const child = (0, child_process.execFile)(bin, args, {
			timeout: DAEMON_START_EXEC_TIMEOUT_MS,
			env: desktopSpawnEnv()
		}, async (err) => {
			if (err) {
				if (isCurrentStart() && !authExpired) {
					authProbeDone = true;
					const result = await probeTokenValidity(active.name);
					if (isCurrentStart()) authExpired = result === "auth_expired";
				}
				if (isCurrentStart()) {
					currentState = authExpired ? "auth_expired" : "stopped";
					sendStatus({
						state: currentState,
						profile: active.name
					});
				}
				resolve({
					success: false,
					error: err.message
				});
				return;
			}
			if (isCurrentStart()) {
				if (startupDiagnosticAttempt === connectionAttempt && (connectionDiagnostic?.stage === "binding" || connectionDiagnostic?.stage === "restart")) publishConnectionDiagnostic(void 0);
				scheduleStatusRefresh();
			}
			resolve({ success: true });
		});
		if (handoff) {
			child.stdin?.on("error", () => void 0);
			child.stdin?.end(handoff);
		}
	});
}
/**
* Fresh boundary preflight for stop/restart: read the active profile's CURRENT
* /health and decide whether the daemon runs somewhere the app can't drive
* (WSL2 etc.). Done per call rather than off the poll cache, so a lifecycle op
* never shells out to a CLI that can't reach the daemon's process — even on
* paths that didn't just poll (e.g. credential rotation in syncToken, which
* calls restartDaemon directly). See #3916.
*/
async function lifecycleBlockedByForeignDaemon() {
	const active = await ensureActiveProfile();
	if (!active) return false;
	return daemonLifecycleUnreachable(async () => (await fetchHealthAtPort(active.port))?.os, normalizeHostOS(process.platform));
}
async function stopDaemon(assertCurrent) {
	if (await lifecycleBlockedByForeignDaemon()) return { success: true };
	const bin = await resolveCliBinary();
	if (!bin) return {
		success: false,
		error: "multica CLI is not installed"
	};
	const active = await ensureActiveProfile();
	if (!active) return { success: true };
	assertCurrent?.();
	currentState = "stopping";
	authExpired = false;
	startingSince = null;
	sendStatus({ state: "stopping" });
	const args = [
		"daemon",
		"stop",
		...profileArgs(active.name)
	];
	return new Promise((resolve) => {
		(0, child_process.execFile)(bin, args, {
			timeout: 15e3,
			env: desktopSpawnEnv()
		}, (err) => {
			if (err) {
				pollOnce();
				resolve({
					success: false,
					error: err.message
				});
				return;
			}
			resolve({ success: true });
			currentState = "stopped";
			sendStatus({ state: "stopped" });
		});
	});
}
async function restartDaemon(assertCurrent) {
	assertCurrent?.();
	const generation = managedGeneration;
	const diagnosticAttempt = connectionAttempt;
	const target = targetApiBaseUrl;
	const profile = activeProfile;
	const startupGuard = assertCurrent ? () => generation === managedGeneration && target === targetApiBaseUrl && profile === activeProfile : void 0;
	if (daemonQuitting || serverSwitchBlocked()) return {
		success: false,
		error: "Desktop is quitting or switching servers"
	};
	if (await lifecycleBlockedByForeignDaemon()) return { success: true };
	assertCurrent?.();
	try {
		if (managedPreparation) await managedPreparation;
	} catch {
		return {
			success: false,
			error: managedSetupError?.code ?? "Managed setup is unavailable",
			diagnostic: managedSetupError ?? void 0
		};
	}
	if (managedSetupError) return {
		success: false,
		error: managedSetupError.code,
		diagnostic: managedSetupError
	};
	if (managedSession) {
		const active = await ensureActiveProfile();
		if (!active) return {
			success: false,
			error: "Managed profile is unavailable"
		};
		const config = await readProfileConfig(active.name);
		if (daemonStatusAlive((await fetchHealthAtPort(active.port))?.status) && typeof config.management_deployment_id !== "string") return {
			success: false,
			error: "Existing legacy daemon has no authenticated management control; it remains unassociated"
		};
		try {
			await managedSession.createHandoff();
		} catch (error) {
			const diagnostic = daemonDiagnostic(error, "binding");
			if (diagnosticAttempt === connectionAttempt && generation === managedGeneration && target === targetApiBaseUrl) publishConnectionDiagnostic(diagnostic);
			return {
				success: false,
				error: "Managed restart proof could not be prepared",
				diagnostic
			};
		}
	}
	assertCurrent?.();
	const stopResult = await stopDaemon(assertCurrent);
	assertCurrent?.();
	if (!stopResult.success) return stopResult;
	return startDaemon(void 0, void 0, startupGuard);
}
async function managedProfileRequiresConfirmedExit(profile) {
	const config = await readProfileConfig(profile, true);
	if (managedSession || managedPreparation || "management_deployment_id" in config || [...managedTransitionRecoveries.keys()].some((key) => key.startsWith(`${profile}:`))) return true;
	return await readManagementPrivateFile((0, path.join)(profileDir(profile), "management-control.json"), 4096) !== null;
}
async function daemonPidIsConfirmedAbsent(profile, managed = false) {
	try {
		let raw = null;
		try {
			raw = await (0, fs_promises.readFile)(profilePidPath(profile), "utf-8");
		} catch (error) {
			if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
		}
		if (raw !== null) {
			const pid = parseDaemonPid(raw);
			if (pid === null || daemonProcessExists(pid)) return false;
		}
		if (managed) {
			const control = await readManagementPrivateFile((0, path.join)(profileDir(profile), "management-control.json"), 4096);
			if (control !== null) {
				const value = JSON.parse(control.toString("utf8"));
				if (!value || typeof value !== "object" || !("version" in value) || value.version !== "1" || !("pid" in value) || typeof value.pid !== "number" || !Number.isSafeInteger(value.pid) || value.pid <= 0 || value.pid > 4294967295 || daemonProcessExists(value.pid)) return false;
			}
		}
		return true;
	} catch (err) {
		console.warn("[daemon] recovery deferred: unable to verify daemon PID:", err);
		return false;
	}
}
async function attemptDaemonRecovery(active) {
	let managed;
	try {
		managed = await managedProfileRequiresConfirmedExit(active.name);
	} catch {
		return;
	}
	const startAllowed = () => recoveryStartAllowed({
		desiredRunning: desiredDaemonRunning,
		externalDaemonObserved,
		expected: active,
		current: activeProfile
	});
	const outcome = await runDaemonRecoveryAttempt({
		startAllowed,
		confirmAlive: async () => {
			const health = await fetchHealthAtPort(active.port, RECOVERY_HEALTH_PROBE_TIMEOUT_MS);
			if (!daemonStatusAlive(health?.status)) return false;
			externalDaemonObserved = isDaemonExternallyManaged(health?.os, normalizeHostOS(process.platform));
			recoveryPolicy.observe({
				desiredRunning: desiredDaemonRunning,
				externalDaemonObserved,
				lifecycleBusy: lifecycleOperations.inProgress,
				state: health?.status === "running" ? "running" : "starting",
				now: Date.now()
			});
			scheduleStatusRefresh();
			return true;
		},
		pidConfirmedAbsent: () => daemonPidIsConfirmedAbsent(active.name, managed),
		recordPidDeferral: () => {
			const fallback = recoveryPolicy.recordPidDeferral(Date.now());
			return !managed && fallback;
		},
		recordPidAbsent: () => recoveryPolicy.recordPidAbsent(),
		onPidFallback: () => console.warn("[daemon] daemon PID stayed unverifiable; proceeding through CLI safety checks"),
		start: () => {
			if (managed && managedSession) return reconcileManagedSession(active, managedSession).then((result) => ({ success: result.accepted }));
			return startDaemon(active);
		},
		desiredRunning: () => desiredDaemonRunning,
		stop: () => stopDaemon()
	});
	if (outcome.kind === "alive") console.log("[daemon] recovery cancelled: longer health probe succeeded");
	else if (outcome.kind === "pid_deferred") console.warn("[daemon] recovery deferred: daemon PID is still alive or could not be verified");
	else if (outcome.kind === "start_failed") console.warn(`[daemon] recovery failed: ${outcome.error ?? "unknown error"}`);
}
function recoveryDecision(status) {
	return recoveryPolicy.observe({
		desiredRunning: desiredDaemonRunning,
		externalDaemonObserved,
		lifecycleBusy: lifecycleOperations.inProgress,
		state: status.state,
		now: Date.now()
	});
}
async function pollOnce() {
	if (daemonQuitting || statusPollInProgress) return;
	statusPollInProgress = true;
	try {
		const status = await fetchHealth();
		if (daemonQuitting) return;
		currentState = status.state;
		observeDaemonBoundary(status);
		const decision = recoveryDecision(status);
		sendStatus(decision === "pause" ? {
			...status,
			state: "recovery_paused"
		} : status);
		if (decision === "confirm") {
			const active = await ensureActiveProfile();
			if (active) lifecycleOperations.runBackground(() => attemptDaemonRecovery(active)).catch((err) => {
				console.warn("[daemon] background recovery failed:", err);
			});
		}
		if (pendingManagedScopeRefresh && managedSession && desiredDaemonRunning && Date.now() >= managedRetryAfter) refreshManagedScopes();
		if (pendingVersionRestart && status.state === "running") lifecycleOperations.runBackground(() => ensureRunningDaemonVersionMatches()).catch((err) => {
			console.warn("[daemon] deferred version restart failed:", err);
		});
	} finally {
		statusPollInProgress = false;
	}
}
function startPolling() {
	if (daemonQuitting || statusPollTimer) return;
	pollOnce();
	statusPollTimer = setInterval(() => void pollOnce(), POLL_INTERVAL_MS);
}
/**
* Ensures the CLI binary is available, then transitions into the normal
* stopped/running state machine. Called once at startup and again on
* user-triggered `daemon:retry-install`.
*/
async function bootstrapCli() {
	if (!await resolveCliBinary()) {
		cliDiagnostic ??= daemonDiagnostic(new DaemonDiagnosticError("cli_unavailable", "cli_setup"), "cli_setup");
		currentState = "cli_not_found";
		sendStatus({ state: "cli_not_found" });
		return;
	}
	cliDiagnostic = void 0;
	currentState = "stopped";
	sendStatus({ state: "stopped" });
	startPolling();
}
function stopPolling() {
	if (statusPollTimer) {
		clearInterval(statusPollTimer);
		statusPollTimer = null;
	}
}
var LOG_TAIL_INITIAL_WINDOW_BYTES = 32 * 1024;
var LOG_TAIL_INITIAL_LINES = 200;
var LOG_TAIL_POLL_MS = 500;
async function readLogRange(path$8, startAt, length) {
	const handle = await (0, fs_promises.open)(path$8, "r");
	try {
		const buffer = Buffer.alloc(length);
		const { bytesRead } = await handle.read(buffer, 0, length, startAt);
		return buffer.subarray(0, bytesRead).toString("utf-8");
	} finally {
		await handle.close();
	}
}
function sendLines(win, text) {
	const lines = text.split("\n").filter((line) => line.length > 0);
	for (const line of lines) win.webContents.send("daemon:log-line", line);
}
function startLogTail(win, retryCount = 0) {
	stopLogTail();
	ensureActiveProfile().then(async (active) => {
		const logPath = active ? profileLogPath(active.name) : null;
		if (!logPath || !(0, fs.existsSync)(logPath)) {
			if (retryCount < LOG_TAIL_MAX_RETRIES) setTimeout(() => startLogTail(win, retryCount + 1), LOG_TAIL_RETRY_MS);
			return;
		}
		let position = 0;
		try {
			const initialStats = await (0, fs_promises.stat)(logPath);
			const windowBytes = Math.min(initialStats.size, LOG_TAIL_INITIAL_WINDOW_BYTES);
			const startAt = initialStats.size - windowBytes;
			if (windowBytes > 0) {
				const lines = (await readLogRange(logPath, startAt, windowBytes)).split("\n").filter((line) => line.length > 0).slice(-LOG_TAIL_INITIAL_LINES);
				for (const line of lines) win.webContents.send("daemon:log-line", line);
			}
			position = initialStats.size;
		} catch (err) {
			console.warn("[daemon] log tail initial read failed:", err);
			return;
		}
		const listener = (curr) => {
			const target = getMainWindow();
			if (!target) return;
			if (curr.size < position) position = 0;
			if (curr.size === position) return;
			const from = position;
			const length = curr.size - from;
			position = curr.size;
			readLogRange(logPath, from, length).then((text) => sendLines(target, text)).catch((err) => {
				console.warn("[daemon] log tail read failed:", err);
			});
		};
		(0, fs.watchFile)(logPath, { interval: LOG_TAIL_POLL_MS }, listener);
		logTailWatcher = {
			path: logPath,
			listener
		};
	});
}
function stopLogTail() {
	if (logTailWatcher) {
		(0, fs.unwatchFile)(logTailWatcher.path, logTailWatcher.listener);
		logTailWatcher = null;
	}
}
var serverSwitchBlocked = () => false;
var pendingCredentialOperations = /* @__PURE__ */ new Set();
/** Drain already-authorized writes before clearing the old profile. */
async function resetDaemonForServerSwitch() {
	setDesiredDaemonRunning(false, true);
	await Promise.allSettled([...pendingCredentialOperations]);
	await lifecycleOperations.runForeground(async () => {
		const active = await ensureActiveProfile();
		if (!active) return;
		if (await lifecycleBlockedByForeignDaemon()) throw new Error("Stop the externally managed daemon before switching servers");
		if (!daemonStatusAlive((await fetchHealthAtPort(active.port))?.status) && await daemonPidIsConfirmedAbsent(active.name, await managedProfileRequiresConfirmedExit(active.name))) {
			await clearToken(true);
			return;
		}
		const stopped = await stopDaemon();
		if (!stopped.success) throw new Error(stopped.error || "Could not stop the previous server daemon");
		await clearToken(true);
	});
}
function setupDaemonManager(windowGetter, isServerSwitchBlocked = () => false) {
	serverSwitchBlocked = isServerSwitchBlocked;
	getMainWindow = windowGetter;
	electron.ipcMain.handle("daemon:set-target-api-url", async (_e, url) => {
		if (serverSwitchBlocked()) throw new Error("Server switch in progress");
		const normalized = url || null;
		if (targetApiBaseUrl !== normalized) {
			console.log(`[daemon] target API URL set to ${normalized ?? "(none)"}`);
			setDesiredDaemonRunning(false);
			targetApiBaseUrl = normalized;
			invalidateActiveProfile();
			resetManagedSession();
			await pollOnce();
		}
	});
	electron.ipcMain.handle("daemon:start", () => {
		if (serverSwitchBlocked()) throw new Error("Server switch in progress");
		externalDaemonObserved = false;
		setDesiredDaemonRunning(true, true);
		return lifecycleOperations.runForeground(() => startDaemon());
	});
	electron.ipcMain.handle("daemon:stop", () => {
		pendingManagedScopeRefresh = false;
		managedPendingReason = null;
		managedTransitionRecoveries.clear();
		setDesiredDaemonRunning(false, true);
		return lifecycleOperations.runForeground(() => stopDaemon());
	});
	electron.ipcMain.handle("daemon:restart", () => {
		if (serverSwitchBlocked()) throw new Error("Server switch in progress");
		externalDaemonObserved = false;
		setDesiredDaemonRunning(true, true);
		return lifecycleOperations.runForeground(() => restartDaemon());
	});
	electron.ipcMain.handle("daemon:get-status", () => fetchHealth());
	electron.ipcMain.handle("daemon:get-installation-metadata", () => managedSession?.metadataProof ?? null);
	electron.ipcMain.handle("daemon:end-installation-session", () => resetManagedSession());
	electron.ipcMain.handle("daemon:refresh-managed-workspaces", () => {
		setDesiredDaemonRunning(true);
		return refreshManagedScopes();
	});
	electron.ipcMain.handle("daemon:probe-runtimes", () => probeLocalRuntimes());
	electron.ipcMain.handle("daemon:get-host-name", () => (0, os.hostname)());
	electron.ipcMain.handle("daemon:sync-token", async (_event, token, userId) => {
		if (serverSwitchBlocked()) throw new Error("Server switch in progress");
		const operation = (async () => {
			const result = await syncToken(token, userId);
			if ((result.userChanged || result.tokenChanged || managedSession !== null) && !serverSwitchBlocked()) await restartDaemonAfterCredentialChange(result.active, result.assertCurrent);
			result.assertCurrent();
		})();
		pendingCredentialOperations.add(operation);
		try {
			await operation;
		} finally {
			pendingCredentialOperations.delete(operation);
		}
	});
	electron.ipcMain.handle("daemon:clear-token", () => {
		setDesiredDaemonRunning(false, true);
		return clearToken();
	});
	electron.ipcMain.handle("daemon:reauthenticate", async (_event, token, userId) => {
		if (serverSwitchBlocked()) throw new Error("Server switch in progress");
		const generation = managedGeneration;
		const target = targetApiBaseUrl;
		const profile = activeProfile;
		setDesiredDaemonRunning(true, true);
		return lifecycleOperations.runForeground(() => {
			if (generation !== managedGeneration || target !== targetApiBaseUrl || profile !== activeProfile || serverSwitchBlocked() || daemonQuitting) return Promise.resolve({
				ok: false,
				reason: "transient"
			});
			return reauthenticate(token, userId);
		});
	});
	electron.ipcMain.handle("daemon:get-cli-path", () => resolveCliBinary());
	electron.ipcMain.handle("daemon:retry-install", async () => {
		cachedCliBinary = void 0;
		cliResolvePromise = null;
		cachedCliBinaryVersion = void 0;
		await lifecycleOperations.runForeground(() => bootstrapCli());
	});
	electron.ipcMain.handle("daemon:get-prefs", () => loadPrefs());
	electron.ipcMain.handle("daemon:set-prefs", (_event, prefs) => loadPrefs().then((cur) => {
		const merged = {
			...cur,
			...prefs
		};
		return savePrefs(merged).then(() => merged);
	}));
	electron.ipcMain.handle("daemon:auto-start", async () => {
		const prefs = await loadPrefs();
		setDesiredDaemonRunning(prefs.autoStart);
		if (!prefs.autoStart) return;
		await lifecycleOperations.runForeground(async () => {
			if (!await resolveCliBinary()) return;
			const health = await fetchHealth();
			observeDaemonBoundary(health);
			if (health.state === "running") {
				await ensureRunningDaemonVersionMatches();
				return;
			}
			await startDaemon();
		});
	});
	electron.ipcMain.on("daemon:start-log-stream", () => {
		const win = getMainWindow();
		if (win) startLogTail(win);
	});
	electron.ipcMain.on("daemon:stop-log-stream", () => {
		stopLogTail();
	});
	electron.ipcMain.handle("daemon:open-log-file", async () => {
		const active = await ensureActiveProfile();
		const logPath = active ? profileLogPath(active.name) : null;
		if (!logPath || !(0, fs.existsSync)(logPath)) return {
			success: false,
			error: "Log file not found yet"
		};
		const error = await electron.shell.openPath(logPath);
		return error === "" ? { success: true } : {
			success: false,
			error
		};
	});
	currentState = "installing_cli";
	sendStatus({ state: "installing_cli" });
	lifecycleOperations.runBackground(() => bootstrapCli());
	electron.app.on("before-quit", createDaemonQuitHandler({
		stopBackgroundActivity: () => {
			daemonQuitting = true;
			setDesiredDaemonRunning(false);
			stopPolling();
			stopLogTail();
		},
		runExclusive: (operation) => lifecycleOperations.runForeground(operation),
		loadPrefs,
		stopDaemon,
		quit: () => electron.app.quit(),
		warn: (message, error) => console.warn(message, error)
	}));
}
//#endregion
//#region src/main/local-directory.ts
async function validateLocalDirectory(path$2) {
	if (!path$2 || !(0, path.isAbsolute)(path$2)) return {
		ok: false,
		reason: "not_absolute"
	};
	try {
		if (!(await (0, fs_promises.stat)(path$2)).isDirectory()) return {
			ok: false,
			reason: "not_a_directory"
		};
	} catch (err) {
		if (err.code === "ENOENT") return {
			ok: false,
			reason: "not_found"
		};
		return {
			ok: false,
			reason: "error",
			error: errorMessage$1(err)
		};
	}
	try {
		await (0, fs_promises.access)(path$2, fs.constants.R_OK);
	} catch {
		return {
			ok: false,
			reason: "not_readable"
		};
	}
	try {
		await (0, fs_promises.access)(path$2, fs.constants.W_OK);
	} catch {
		return {
			ok: false,
			reason: "not_writable"
		};
	}
	return {
		ok: true,
		is_git_repo: await isInsideGitWorkTree(path$2)
	};
}
/**
* Walks up from `path` looking for a `.git` entry, mirroring how git itself
* resolves a working tree — so a subdirectory of a repo reports true, matching
* what the daemon does with `rev-parse --show-toplevel` at task time.
*
* `.git` is accepted as either a directory (ordinary clone) or a file (a linked
* worktree, where it holds a gitdir pointer). Any error means "can't tell",
* which is reported as not-a-repo: this only drives a UI hint, and the daemon
* re-checks authoritatively before running anything.
*/
async function isInsideGitWorkTree(path$3) {
	let current = path$3;
	for (;;) {
		try {
			await (0, fs_promises.stat)((0, path.join)(current, ".git"));
			return true;
		} catch {}
		const parent = (0, path.dirname)(current);
		if (parent === current) return false;
		current = parent;
	}
}
function errorMessage$1(err) {
	return err instanceof Error ? err.message : String(err);
}
function setupLocalDirectory(windowGetter) {
	electron.ipcMain.handle("local-directory:pick", async (event, defaultPath) => {
		const win = electron.BrowserWindow.fromWebContents(event.sender) ?? windowGetter();
		if (!win) return {
			ok: false,
			reason: "no_window"
		};
		try {
			const result = await electron.dialog.showOpenDialog(win, {
				properties: ["openDirectory", "createDirectory"],
				...defaultPath ? { defaultPath } : {}
			});
			if (result.canceled || result.filePaths.length === 0) return {
				ok: false,
				reason: "cancelled"
			};
			const picked = result.filePaths[0];
			if (!picked) return {
				ok: false,
				reason: "cancelled"
			};
			return {
				ok: true,
				path: picked,
				basename: (0, path.basename)(picked)
			};
		} catch (err) {
			return {
				ok: false,
				reason: "error",
				error: errorMessage$1(err)
			};
		}
	});
	electron.ipcMain.handle("local-directory:validate", (_event, path$4) => validateLocalDirectory(path$4));
}
//#endregion
//#region src/main/external-url.ts
function isSafeExternalHttpUrl(url) {
	return getHttpProtocol(url) !== null;
}
function openExternalSafely(url) {
	if (getHttpProtocol(url) === null) {
		console.warn(`[security] blocked openExternal: ${describeScheme(url)}`);
		return;
	}
	return electron.shell.openExternal(url);
}
function downloadURLSafely(win, url) {
	if (getHttpProtocol(url) === null) {
		console.warn(`[security] blocked downloadURL: ${describeScheme(url)}`);
		return;
	}
	win.webContents.downloadURL(url);
}
function getHttpProtocol(url) {
	try {
		const { protocol } = new URL(url);
		if (protocol === "http:" || protocol === "https:") return protocol;
		return null;
	} catch {
		return null;
	}
}
function describeScheme(url) {
	try {
		return `scheme=${new URL(url).protocol}`;
	} catch {
		return "invalid URL";
	}
}
//#endregion
//#region src/main/context-menu.ts
function installContextMenu(webContents) {
	webContents.on("context-menu", (_event, params) => {
		const { editFlags, selectionText, isEditable, linkURL } = params;
		const hasSelection = selectionText.trim().length > 0;
		const linkIsHttpUrl = !!linkURL && isSafeExternalHttpUrl(linkURL);
		const labels = pickLabels();
		const menu = new electron.Menu();
		if (isEditable && editFlags.canCut) menu.append(new electron.MenuItem({ role: "cut" }));
		if (hasSelection && editFlags.canCopy) menu.append(new electron.MenuItem({ role: "copy" }));
		if (isEditable && editFlags.canPaste) menu.append(new electron.MenuItem({ role: "paste" }));
		if (isEditable && editFlags.canSelectAll) {
			if (menu.items.length > 0) menu.append(new electron.MenuItem({ type: "separator" }));
			menu.append(new electron.MenuItem({ role: "selectAll" }));
		}
		if (linkIsHttpUrl) {
			if (menu.items.length > 0) menu.append(new electron.MenuItem({ type: "separator" }));
			menu.append(new electron.MenuItem({
				label: labels.openLink,
				click: () => {
					openExternalSafely(linkURL);
				}
			}));
			menu.append(new electron.MenuItem({
				label: labels.copyLinkAddress,
				click: () => {
					electron.clipboard.writeText(linkURL);
				}
			}));
		}
		if (menu.items.length === 0) return;
		const window = electron.BrowserWindow.fromWebContents(webContents) ?? void 0;
		menu.popup({ window });
	});
}
var labelsByLocale = {
	en: {
		openLink: "Open Link in Browser",
		copyLinkAddress: "Copy Link Address"
	},
	"zh-Hans": {
		openLink: "在浏览器中打开链接",
		copyLinkAddress: "复制链接地址"
	}
};
function pickLabels() {
	if ((electron.app.getPreferredSystemLanguages()[0]?.toLowerCase() ?? "").startsWith("zh")) return labelsByLocale["zh-Hans"];
	return labelsByLocale.en;
}
//#endregion
//#region src/main/keyboard-shortcuts.ts
var ZOOM_STEP = .5;
var ZOOM_MIN = -3;
var ZOOM_MAX = 4.5;
function handleAppShortcut(input, webContents, platform = process.platform) {
	if (input.type !== "keyDown") return false;
	const primary = platform === "darwin" ? input.meta : input.control;
	const noSecondaryModifiers = !(platform === "darwin" ? input.control : input.meta) && !input.alt;
	if (primary && input.key.toLowerCase() === "r" || input.key === "F5") return true;
	if (!primary || !noSecondaryModifiers) return false;
	if (input.key === "=" && !input.shift || input.key === "+" && input.shift) {
		const next = Math.min(webContents.getZoomLevel() + ZOOM_STEP, ZOOM_MAX);
		webContents.setZoomLevel(next);
		return true;
	}
	if (input.key === "-" && !input.shift || input.key === "_" && input.shift) {
		const next = Math.max(webContents.getZoomLevel() - ZOOM_STEP, ZOOM_MIN);
		webContents.setZoomLevel(next);
		return true;
	}
	if (input.key === "0" && !input.shift) {
		webContents.setZoomLevel(0);
		return true;
	}
	if (input.key === "," && !input.shift) {
		if (input.isAutoRepeat) return true;
		return "open-settings";
	}
	if (input.key.toLowerCase() === "w" && !input.shift) {
		if (input.isAutoRepeat) return true;
		return "close-tab";
	}
	return false;
}
//#endregion
//#region src/shared/navigation-gestures.ts
var NAVIGATION_GESTURE_CHANNEL = "navigation:gesture";
function navigationGestureFromSwipe(direction) {
	if (direction === "right") return "back";
	if (direction === "left") return "forward";
	return null;
}
//#endregion
//#region src/main/navigation-gestures.ts
function installNavigationGestures(win, platform = process.platform) {
	if (platform !== "darwin") return;
	win.on("swipe", (_event, direction) => {
		const gesture = navigationGestureFromSwipe(direction);
		if (!gesture) return;
		win.webContents.send(NAVIGATION_GESTURE_CHANNEL, gesture);
	});
}
//#endregion
//#region src/main/navigation-guard.ts
/**
* Report whether `url` is the trusted renderer document itself.
*
* `trustedURL` is whatever the caller is about to load: the dev server origin in
* development, the packaged renderer's file URL in production. Deriving trust
* from the same value we load keeps this from drifting out of sync.
*/
function isTrustedRendererURL(url, trustedURL) {
	let target;
	let trusted;
	try {
		target = new URL(url);
		trusted = new URL(trustedURL);
	} catch {
		return false;
	}
	if (trusted.protocol === "file:") return target.protocol === "file:" && target.pathname === trusted.pathname;
	return target.protocol !== "file:" && target.origin === trusted.origin;
}
/**
* Describe a blocked navigation for the log.
*
* Origin only, never the path: a blocked URL is attacker- or agent-controlled
* and its path may spell out a local filesystem layout. Scheme and host are
* enough to diagnose what was blocked.
*/
function describeBlockedNavigation(url) {
	try {
		const { protocol, host } = new URL(url);
		return host ? `${protocol}//${host}` : protocol;
	} catch {
		return "invalid URL";
	}
}
/** Install the guard. Call before loading the window so the first load is covered. */
function installNavigationGuard(window, trustedURL) {
	window.webContents.on("will-navigate", (event, url) => {
		if (isTrustedRendererURL(url, trustedURL)) return;
		event.preventDefault();
		console.warn(`[security] blocked will-navigate to a non-renderer origin: ${describeBlockedNavigation(url)}`);
	});
}
//#endregion
//#region src/main/renderer-web-preferences.ts
/**
* WebPreferences shared by every renderer window — the tabbed main window and
* the dedicated issue windows.
*
* Extracted from index.ts so the security-relevant flags are pinned by a unit
* test beside this file: a silent regression here re-opens the renderer attack
* surface, and the entry module cannot be imported in tests (it registers app
* lifecycle handlers on import).
*
* `preloadPath` is injected rather than derived from `__dirname` here to keep
* this a pure function — the bundled main process resolves it relative to its
* own output directory at the call sites.
*/
function createRendererWebPreferences(preloadPath, systemLocale, additionalArguments = []) {
	return {
		preload: preloadPath,
		sandbox: true,
		webSecurity: false,
		plugins: true,
		additionalArguments: [`--multica-locale=${systemLocale}`, ...additionalArguments]
	};
}
//#endregion
//#region src/main/renderer-file-access.ts
var sessions = /* @__PURE__ */ new WeakMap();
function isLiveMainFrame(request, renderers) {
	try {
		const contents = request.webContentsId === void 0 ? void 0 : renderers.get(request.webContentsId);
		const frame = request.frame;
		return !!contents && !contents.isDestroyed() && !!frame && !frame.detached && frame === contents.mainFrame;
	} catch {
		return false;
	}
}
/**
* The sole onBeforeRequest owner for renderer sessions. Electron keeps only the
* last listener for each webRequest event, so install once per session, not once
* per window. onBeforeSendHeaders and download handlers remain independent.
*
* With webSecurity disabled, the HTML iframe sandbox alone does not block local
* files. Only registered live main frames may request file resources; every
* subframe stays denied even after leaving srcdoc, or when reusing cached files.
* Pair this with the main-frame navigation guard before loading any renderer.
*/
function installRendererFileAccess(window) {
	const contents = window.webContents;
	const session = contents.session;
	let renderers = sessions.get(session);
	if (!renderers) {
		renderers = /* @__PURE__ */ new Map();
		const registeredRenderers = renderers;
		session.webRequest.onBeforeRequest({ urls: ["file://*/*"] }, (request, callback) => {
			callback({ cancel: !isLiveMainFrame(request, registeredRenderers) });
		});
		sessions.set(session, renderers);
	}
	if (renderers.has(contents.id)) return;
	const id = contents.id;
	renderers.set(id, contents);
	contents.once("destroyed", () => renderers.delete(id));
}
//#endregion
//#region src/main/app-version.ts
/**
* Resolve the running app version. In packaged builds this is the value
* `electron-builder` baked into package.json via `extraMetadata.version`
* (driven by `git describe` — see `apps/desktop/scripts/package.mjs`), so
* `app.getVersion()` matches the GitHub Release tag exactly.
*
* In dev (`pnpm dev:desktop`) `app.getVersion()` only sees the static
* `apps/desktop/package.json` value, which is "0.1.0" and never bumped —
* the Settings → Updates panel and any other UI surfacing the version
* would mislead developers into thinking they're running ancient builds.
* Fall back to `git describe --tags --always --dirty` (same source the
* packager uses) so dev shows e.g. `0.2.19-14-gabcdef-dirty`. If git is
* unavailable for whatever reason, we just return the package.json value.
*/
function getAppVersion() {
	if (electron.app.isPackaged) return electron.app.getVersion();
	try {
		const raw = (0, node_child_process.execFileSync)("git", [
			"describe",
			"--tags",
			"--match",
			"v[0-9]*",
			"--always",
			"--dirty"
		], {
			cwd: electron.app.getAppPath(),
			encoding: "utf-8",
			stdio: [
				"ignore",
				"pipe",
				"ignore"
			]
		}).trim();
		if (!raw) return electron.app.getVersion();
		return raw.replace(/^v/, "");
	} catch {
		return electron.app.getVersion();
	}
}
//#endregion
//#region src/shared/runtime-config.ts
var LOCAL_DEV_RUNTIME_CONFIG = Object.freeze({
	schemaVersion: 1,
	apiUrl: "http://localhost:8080",
	wsUrl: "ws://localhost:8080/ws",
	appUrl: "http://localhost:3000"
});
function runtimeConfigFromDevEnv(env) {
	const apiUrl = normalizeHttpUrl(env.apiUrl || LOCAL_DEV_RUNTIME_CONFIG.apiUrl, "VITE_API_URL");
	return {
		schemaVersion: 1,
		apiUrl,
		wsUrl: env.wsUrl ? normalizeWsUrl(env.wsUrl, "VITE_WS_URL") : deriveWsUrl(apiUrl),
		appUrl: env.appUrl ? normalizeHttpUrl(env.appUrl, "VITE_APP_URL") : deriveDevAppUrl(apiUrl)
	};
}
function parseRuntimeConfig(raw) {
	let parsed;
	try {
		parsed = JSON.parse(raw);
	} catch (err) {
		throw new Error(`Invalid desktop runtime config JSON: ${err instanceof Error ? err.message : "parse failed"}`);
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid desktop runtime config: expected a JSON object");
	const obj = parsed;
	if (obj.schemaVersion !== 1) throw new Error("Unsupported desktop runtime config schemaVersion: expected 1");
	const apiUrl = requiredString(obj.apiUrl, "apiUrl");
	const appUrl = optionalString(obj.appUrl, "appUrl");
	const wsUrl = optionalString(obj.wsUrl, "wsUrl");
	const updateUrl = optionalString(obj.updateUrl, "updateUrl");
	const normalizedApiUrl = normalizeHttpUrl(apiUrl, "apiUrl");
	return {
		schemaVersion: 1,
		apiUrl: normalizedApiUrl,
		wsUrl: wsUrl ? normalizeWsUrl(wsUrl, "wsUrl") : deriveWsUrl(normalizedApiUrl),
		appUrl: appUrl ? normalizeHttpUrl(appUrl, "appUrl") : deriveAppUrl(normalizedApiUrl),
		updateUrl: updateUrl ? normalizeHttpUrl(updateUrl, "updateUrl") : deriveUpdateUrl(normalizedApiUrl)
	};
}
function mergeRuntimeConfigInput(current, input) {
	const preserved = {};
	if (current?.updateUrl && current.updateUrl !== deriveUpdateUrl(current.apiUrl)) preserved.updateUrl = current.updateUrl;
	return {
		schemaVersion: 1,
		...preserved,
		...input
	};
}
function deriveUpdateUrl(apiUrl) {
	const url = new URL(apiUrl);
	url.protocol = "http:";
	url.port = "18080";
	url.pathname = "/desktop";
	url.search = "";
	url.hash = "";
	return url.toString();
}
function deriveWsUrl(apiUrl) {
	const url = new URL(apiUrl);
	if (url.protocol === "https:") url.protocol = "wss:";
	else if (url.protocol === "http:") url.protocol = "ws:";
	else throw new Error("apiUrl must use http or https");
	url.pathname = joinPath(url.pathname, "/ws");
	url.search = "";
	url.hash = "";
	return trimTrailingSlash(url.toString());
}
function deriveAppUrl(apiUrl) {
	const url = new URL(apiUrl);
	url.pathname = "";
	url.search = "";
	url.hash = "";
	if (url.hostname.startsWith("api.") && url.hostname.split(".").length >= 3) url.hostname = url.hostname.slice(4);
	return trimTrailingSlash(url.toString());
}
function deriveDevAppUrl(apiUrl) {
	const url = new URL(apiUrl);
	if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return LOCAL_DEV_RUNTIME_CONFIG.appUrl;
	return deriveAppUrl(apiUrl);
}
function requiredString(value, field) {
	if (typeof value !== "string" || value.trim().length === 0) throw new Error(`Invalid desktop runtime config: ${field} must be a non-empty string`);
	return value;
}
function optionalString(value, field) {
	if (value === void 0) return void 0;
	if (typeof value !== "string" || value.trim().length === 0) throw new Error(`Invalid desktop runtime config: ${field} must be a non-empty string when set`);
	return value;
}
function normalizeHttpUrl(value, field) {
	let url;
	try {
		url = new URL(value.trim());
	} catch {
		throw new Error(`Invalid desktop runtime config: ${field} must be a valid URL`);
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`Invalid desktop runtime config: ${field} must use http or https`);
	if (url.username || url.password) throw new Error(`Invalid desktop runtime config: ${field} must not contain credentials`);
	url.search = "";
	url.hash = "";
	return trimTrailingSlash(url.toString());
}
function normalizeWsUrl(value, field) {
	let url;
	try {
		url = new URL(value.trim());
	} catch {
		throw new Error(`Invalid desktop runtime config: ${field} must be a valid URL`);
	}
	if (url.protocol !== "ws:" && url.protocol !== "wss:") throw new Error(`Invalid desktop runtime config: ${field} must use ws or wss`);
	url.search = "";
	url.hash = "";
	return trimTrailingSlash(url.toString());
}
function joinPath(base, suffix) {
	return `${base.endsWith("/") ? base.slice(0, -1) : base}${suffix}`;
}
function trimTrailingSlash(value) {
	return value.replace(/\/+$/, "");
}
//#endregion
//#region src/main/runtime-config-loader.ts
async function loadRuntimeConfig(options) {
	if (options.isDev) try {
		return {
			ok: true,
			source: "dev",
			config: runtimeConfigFromDevEnv(options.env)
		};
	} catch (err) {
		return {
			ok: false,
			error: { message: errorMessage(err) }
		};
	}
	const configPath = options.configPath ?? desktopConfigPath();
	try {
		const raw = await (0, fs_promises.readFile)(configPath, "utf-8");
		const config = parseRuntimeConfig(raw);
		const stored = JSON.parse(raw);
		if (stored.updateUrl === void 0) try {
			await writeRuntimeConfig({
				...stored,
				updateUrl: config.updateUrl
			}, configPath);
		} catch (error) {
			console.warn(`Could not persist updateUrl in ${configPath}:`, error);
		}
		return {
			ok: true,
			source: "configured",
			config
		};
	} catch (err) {
		if (isMissingFileError(err)) return {
			ok: false,
			needsSetup: true,
			error: { message: "Runtime config is not configured" }
		};
		return {
			ok: false,
			error: { message: `Invalid ${configPath}: ${errorMessage(err)}` }
		};
	}
}
async function saveRuntimeConfig(config, configPath = desktopConfigPath()) {
	const normalized = parseRuntimeConfig(JSON.stringify(config));
	await writeRuntimeConfig(normalized, configPath);
	return normalized;
}
async function writeRuntimeConfig(config, configPath) {
	await (0, fs_promises.mkdir)((0, path.dirname)(configPath), { recursive: true });
	const tempPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
	try {
		await (0, fs_promises.writeFile)(tempPath, `${JSON.stringify(config, null, 2)}\n`, {
			encoding: "utf-8",
			mode: 384
		});
		await (0, fs_promises.rename)(tempPath, configPath);
	} catch (error) {
		try {
			await (0, fs_promises.unlink)(tempPath);
		} catch {}
		throw error;
	}
}
function desktopConfigPath() {
	return (0, path.join)(electron.app.getPath("home"), ".multica", "desktop.json");
}
function isMissingFileError(err) {
	return Boolean(err && typeof err === "object" && "code" in err && err.code === "ENOENT");
}
function errorMessage(err) {
	return err instanceof Error ? err.message : String(err);
}
var PACKAGED_ACCEPTANCE_HOME_ENV = "MULTICA_PACKAGED_ACCEPTANCE_HOME";
/**
* Selects a task-owned home for a packaged acceptance run.
*
* Production keeps Electron's normal home and userData paths. The override is
* deliberately opt-in and requires the explicit acceptance marker so a random
* environment variable cannot silently redirect an installed client.
*/
function configurePackagedAcceptanceHome(options) {
	const env = options.env ?? process.env;
	const rawHome = env[PACKAGED_ACCEPTANCE_HOME_ENV]?.trim();
	if (!rawHome) return null;
	if (options.isDev || env["MULTICA_PACKAGED_ACCEPTANCE"] !== "1" || !(0, node_path.isAbsolute)(rawHome)) throw new Error(`${PACKAGED_ACCEPTANCE_HOME_ENV} requires packaged acceptance mode and an absolute path`);
	const home = (0, node_path.resolve)(rawHome);
	options.setPath("home", home);
	options.setPath("userData", (0, node_path.join)(home, ".config", "Multica"));
	return home;
}
//#endregion
//#region src/main/runtime-config-editor.ts
/** Opening the editor does not validate, save, or mutate a server/session. */
function openRuntimeConfigEditorFromWindow({ sourceWindow, mainWindow, issueWindows, openMainEditor }) {
	if (!sourceWindow || sourceWindow.isDestroyed()) return { ok: false };
	if (sourceWindow !== mainWindow && !issueWindows.has(sourceWindow)) return { ok: false };
	openMainEditor();
	return { ok: true };
}
//#endregion
//#region src/shared/device-identity.ts
/** Mirrors the server's accepted device_id shape (32-64 lowercase hex). */
var DEVICE_ID_PATTERN = /^[0-9a-f]{32,64}$/;
function isValidDeviceId(value) {
	return typeof value === "string" && DEVICE_ID_PATTERN.test(value);
}
//#endregion
//#region src/main/device-identity.ts
var DEVICE_ID_BYTES = 16;
function generateDeviceId() {
	return (0, crypto.randomBytes)(DEVICE_ID_BYTES).toString("hex");
}
/**
* The label other members see in the assignee picker and on comments. User plus
* machine, because on an intranet that is what tells two clients apart.
*/
function formatDeviceName(user, host) {
	const cleanUser = user.trim();
	const cleanHost = host.trim().replace(/\.local\.?$/i, "");
	if (cleanUser && cleanHost) return `${cleanUser}@${cleanHost}`;
	return cleanUser || cleanHost || "multica-desktop";
}
function systemDeviceName() {
	let user = "";
	try {
		user = (0, os.userInfo)().username;
	} catch {}
	return formatDeviceName(user, (0, os.hostname)());
}
/** Parses a stored identity, returning null for anything unusable. */
function parseDeviceIdentity(raw, fallbackName) {
	let data;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!data || typeof data !== "object") return null;
	const { deviceId, deviceName } = data;
	if (!isValidDeviceId(deviceId)) return null;
	return {
		deviceId,
		deviceName: typeof deviceName === "string" && deviceName.trim() ? deviceName.trim() : fallbackName
	};
}
function deviceIdentityFilePath() {
	return (0, path.join)(electron.app.getPath("userData"), "device-identity.json");
}
/**
* Reads this installation's identity, creating it on first boot.
*
* A missing or corrupt file mints a NEW identity instead of failing: the
* alternative is a client that cannot get in at all, and the cost of
* regenerating is one extra member row, not a broken deployment. A write
* failure is not fatal either — the session works, it just will not survive a
* restart — so an identity comes back either way.
*/
function loadOrCreateDeviceIdentity(filePath, fallbackName) {
	try {
		const existing = parseDeviceIdentity((0, fs.readFileSync)(filePath, "utf-8"), fallbackName);
		if (existing) return existing;
	} catch {}
	const identity = {
		deviceId: generateDeviceId(),
		deviceName: fallbackName
	};
	try {
		(0, fs.mkdirSync)((0, path.dirname)(filePath), { recursive: true });
		(0, fs.writeFileSync)(filePath, `${JSON.stringify(identity, null, 2)}\n`, { mode: 384 });
	} catch (err) {
		console.error("[device-identity] failed to persist identity; this session will not survive a restart:", err);
	}
	return identity;
}
//#endregion
//#region src/shared/renderer-route-context.ts
var RENDERER_ROUTE_CONTEXT_CHANNEL = "renderer:route-context";
var MAX_ROUTE_CONTEXT_STRING_LENGTH = 512;
function sanitizeRendererRouteContext(value, reportedAt = /* @__PURE__ */ new Date()) {
	if (!value || typeof value !== "object") return null;
	const input = value;
	if (!isRendererRouteSurface(input.surface)) return null;
	const path = sanitizeString(input.path);
	if (!path) return null;
	return {
		surface: input.surface,
		path,
		reportedAt: reportedAt.toISOString()
	};
}
function isRendererRouteSurface(value) {
	return value === "login" || value === "overlay" || value === "tab";
}
function sanitizeString(value) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	if (!trimmed) return void 0;
	return trimmed.slice(0, MAX_ROUTE_CONTEXT_STRING_LENGTH);
}
//#endregion
//#region src/main/renderer-recovery.ts
var noopDevLog = () => void 0;
function installRendererRecoveryHandlers(window, { isDev, showReloadPrompt, getDiagnosticContext, persistBreadcrumb, clearBreadcrumb, log = noopDevLog, unresponsivePromptDelayMs = 1500 }) {
	let unresponsivePromptTimer = null;
	let unresponsiveBreadcrumbWritten = false;
	const mergeDiagnosticContext = (context) => ({
		...readDiagnosticContext(getDiagnosticContext),
		...context
	});
	const maybePromptReload = (payload) => {
		if (isDev) return;
		showReloadPrompt(payload).then((result) => {
			if (result === "reload" && !window.isDestroyed()) window.webContents.reload();
		});
	};
	window.webContents.on("render-process-gone", (_event, details) => {
		if (isDev) log("process-gone", JSON.stringify(details));
		if (!isRecoverableRendererExit(details)) return;
		const payload = {
			kind: "render-process-gone",
			context: mergeDiagnosticContext({ details })
		};
		persistBreadcrumb?.(payload);
		maybePromptReload(payload);
	});
	window.webContents.on("preload-error", (_event, preloadPath, error) => {
		if (isDev) log("preload-error", `path=${preloadPath} err=${formatError(error)}`);
		maybePromptReload({
			kind: "preload-error",
			context: mergeDiagnosticContext({
				preloadPath,
				error: formatError(error)
			})
		});
	});
	window.on("unresponsive", () => {
		if (isDev || unresponsivePromptTimer) return;
		unresponsivePromptTimer = setTimeout(() => {
			unresponsivePromptTimer = null;
			reportHang();
		}, unresponsivePromptDelayMs);
	});
	const reportHang = () => {
		const payload = {
			kind: "unresponsive",
			context: mergeDiagnosticContext({})
		};
		persistBreadcrumb?.(payload);
		unresponsiveBreadcrumbWritten = true;
		maybePromptReload(payload);
	};
	window.on("responsive", () => {
		if (unresponsivePromptTimer) {
			clearTimeout(unresponsivePromptTimer);
			unresponsivePromptTimer = null;
		}
		if (unresponsiveBreadcrumbWritten) {
			clearBreadcrumb?.();
			unresponsiveBreadcrumbWritten = false;
		}
	});
}
function createElectronReloadPrompt(showMessageBox) {
	return async (payload) => {
		return (await showMessageBox({
			type: "warning",
			buttons: ["Reload", "Dismiss"],
			defaultId: 0,
			cancelId: 1,
			title: "Multica needs to reload",
			message: rendererRecoveryMessage(payload.kind),
			detail: rendererRecoveryDetail(payload)
		})).response === 0 ? "reload" : "dismiss";
	};
}
function isRecoverableRendererExit(details) {
	if (!details || typeof details !== "object") return false;
	const reason = details.reason;
	return reason === "crashed" || reason === "oom" || reason === "abnormal-exit" || reason === "launch-failed" || reason === "integrity-failure";
}
function rendererRecoveryMessage(kind) {
	switch (kind) {
		case "render-process-gone": return "The desktop window stopped unexpectedly.";
		case "preload-error": return "The desktop window could not finish starting.";
		case "unresponsive": return "The desktop window has been stuck for a few seconds.";
	}
}
function rendererRecoveryDetail(payload) {
	const guidance = ["Click Reload to refresh this window and keep using Multica.", "If this keeps happening, please tell us what you were doing right before this message appeared and whether Reload recovered the window."];
	if (payload.kind === "unresponsive") guidance.push("For macOS reports, an Activity Monitor sample of the Multica Helper (Renderer) process helps us find what blocked the app.");
	return [
		...guidance,
		"",
		"Diagnostic details:",
		`kind: ${payload.kind}`,
		`context: ${JSON.stringify(payload.context)}`
	].join("\n");
}
function readDiagnosticContext(getDiagnosticContext) {
	if (!getDiagnosticContext) return {};
	try {
		return getDiagnosticContext();
	} catch {
		return {};
	}
}
function formatError(error) {
	return error instanceof Error ? error.stack ?? error.message : String(error);
}
//#endregion
//#region src/main/dev-log.ts
/**
* Renderer diagnostics are best-effort. A dev launch can outlive its terminal
* or PTY, so a broken stderr sink must never become a second uncaught error
* that hides the renderer failure we were trying to report.
*/
function createBestEffortDevLog(sink = process.stderr) {
	sink.on("error", () => void 0);
	return (tag, ...args) => {
		if (sink.destroyed === true || sink.writable === false) return;
		try {
			sink.write(`[renderer ${tag}] ${args.map(String).join(" ")}\n`);
		} catch {}
	};
}
//#endregion
//#region src/main/freeze-breadcrumb.ts
/**
* How long an unacknowledged breadcrumb keeps being retried. Without a bound,
* a client that can never deliver (analytics disabled, permanently offline)
* would re-report the same ancient failure on every launch forever.
*/
var FREEZE_BREADCRUMB_TTL_MS = 10080 * 60 * 1e3;
/**
* Best-effort write. A breadcrumb we can't persist is lost, never fatal.
*
* Known limitation: this is a single slot — last write wins. Multiple failures
* within one session collapse to the last one, so per-session failure counts
* are undercounted. Acceptable for now: telemetry aggregates presence and
* frequency across users, not exhaustive per-session sequences. Upgrade to an
* append/ring buffer if per-session failure chains become a question.
*/
function writeFreezeBreadcrumb(filePath, breadcrumb) {
	try {
		(0, node_fs.writeFileSync)(filePath, JSON.stringify(breadcrumb), "utf8");
	} catch {}
}
/**
* Delete a persisted breadcrumb. Called when the renderer recovers from a hang
* (a `responsive` event after `unresponsive`): the breadcrumb was written
* pre-emptively while the thread was stuck, but since it came back, the
* in-thread long-frame watchdog already reports it — keeping the breadcrumb
* would double-count it AND mislabel a recovered window as `recovered: false`.
* Best-effort; a stale breadcrumb only costs one duplicate report.
*/
function clearFreezeBreadcrumb(filePath, ownerId) {
	try {
		if (ownerId !== void 0) {
			const parsed = JSON.parse((0, node_fs.readFileSync)(filePath, "utf8"));
			if (!parsed || typeof parsed !== "object" || parsed.ownerId !== ownerId) return;
		}
		(0, node_fs.rmSync)(filePath, { force: true });
	} catch {}
}
/**
* Read the pending breadcrumb WITHOUT deleting it. Returns null when there is
* none (the normal case).
*
* Payloads that can never become a useful report are deleted here rather than
* retried: corrupt JSON, and anything older than the TTL. Everything else
* survives until `ackFreezeBreadcrumb`.
*/
function readFreezeBreadcrumb(filePath, now = Date.now()) {
	let raw;
	try {
		raw = (0, node_fs.readFileSync)(filePath, "utf8");
	} catch {
		return null;
	}
	let breadcrumb = null;
	try {
		const parsed = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && typeof parsed.kind === "string") breadcrumb = parsed;
	} catch {}
	if (!breadcrumb) {
		discard(filePath);
		return null;
	}
	if (isExpired(breadcrumb, now)) {
		discard(filePath);
		return null;
	}
	return breadcrumb;
}
/**
* Delete the breadcrumb the renderer just reported. The timestamp must match
* the stored one exactly: a hang that happened between the read and the ack
* has already overwritten the slot, and that newer failure must survive to be
* reported on the next boot.
*/
function ackFreezeBreadcrumb(filePath, ts) {
	try {
		const parsed = JSON.parse((0, node_fs.readFileSync)(filePath, "utf8"));
		if (!parsed || typeof parsed !== "object" || parsed.ts !== ts) return;
		(0, node_fs.rmSync)(filePath, { force: true });
	} catch {}
}
function isExpired(breadcrumb, now) {
	if (typeof breadcrumb.ts !== "number" || !Number.isFinite(breadcrumb.ts)) return true;
	return now - breadcrumb.ts > FREEZE_BREADCRUMB_TTL_MS;
}
function discard(filePath) {
	try {
		(0, node_fs.rmSync)(filePath, { force: true });
	} catch {}
}
//#endregion
//#region src/main/window-state.ts
var DEFAULT_WINDOW_WIDTH = 1280;
var WINDOW_STATE_FILENAME = "window-state.json";
function windowStateFilePath(userDataPath) {
	return (0, node_path.join)(userDataPath, WINDOW_STATE_FILENAME);
}
/**
* Parse a previously saved window-state JSON blob. Returns `{}` on any
* failure so a corrupt file never blocks app launch.
*/
function parseWindowState(raw) {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
		const obj = parsed;
		const out = {};
		for (const key of [
			"x",
			"y",
			"width",
			"height"
		]) {
			const v = obj[key];
			if (typeof v === "number" && Number.isFinite(v)) out[key] = Math.round(v);
		}
		if (typeof obj.isMaximized === "boolean") out.isMaximized = obj.isMaximized;
		if (typeof obj.isFullScreen === "boolean") out.isFullScreen = obj.isFullScreen;
		return out;
	} catch {
		return {};
	}
}
function loadWindowState(filePath) {
	try {
		return parseWindowState((0, node_fs.readFileSync)(filePath, "utf8"));
	} catch {
		return {};
	}
}
function saveWindowStateToFile(filePath, state) {
	try {
		(0, node_fs.writeFileSync)(filePath, JSON.stringify(state), "utf8");
	} catch {}
}
function intersectionArea(a, b) {
	return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
}
function isUsableWorkArea(wa) {
	return wa != null && wa.width > 0 && wa.height > 0;
}
/**
* Resolve persisted geometry against the connected display work areas.
* Intersecting bounds are resized and repositioned to remain fully visible;
* disconnected bounds keep their size and state flags but omit coordinates.
*
* Size is always clamped to the work area the window will actually land on.
* When saved bounds intersect no display, Electron centers the window on the
* primary display, so `primaryWorkArea` is the clamp target for that path.
* It falls back to the first usable entry in `displays` when not supplied.
*/
function resolveWindowOptions(saved, displays, primaryWorkArea) {
	const width = Math.max(900, typeof saved.width === "number" && saved.width > 0 ? saved.width : DEFAULT_WINDOW_WIDTH);
	const height = Math.max(600, typeof saved.height === "number" && saved.height > 0 ? saved.height : 800);
	const savedBounds = saved.x != null && saved.y != null && saved.width != null && saved.height != null && saved.width > 0 && saved.height > 0 ? {
		x: saved.x,
		y: saved.y,
		width: saved.width,
		height: saved.height
	} : null;
	const workArea = savedBounds ? displays.reduce((best, candidate) => {
		if (candidate.width <= 0 || candidate.height <= 0) return best;
		const candidateArea = intersectionArea(savedBounds, candidate);
		if (candidateArea === 0) return best;
		return !best || candidateArea > intersectionArea(savedBounds, best) ? candidate : best;
	}, null) : null;
	const clampTarget = workArea ?? [primaryWorkArea, ...displays].find(isUsableWorkArea) ?? null;
	const resolvedWidth = clampTarget ? Math.min(width, clampTarget.width) : width;
	const resolvedHeight = clampTarget ? Math.min(height, clampTarget.height) : height;
	return {
		width: resolvedWidth,
		height: resolvedHeight,
		...workArea && savedBounds ? {
			x: Math.min(Math.max(savedBounds.x, workArea.x), workArea.x + workArea.width - resolvedWidth),
			y: Math.min(Math.max(savedBounds.y, workArea.y), workArea.y + workArea.height - resolvedHeight)
		} : {},
		isMaximized: saved.isMaximized === true,
		isFullScreen: saved.isFullScreen === true
	};
}
/** Snapshot used when writing window-state.json from a live BrowserWindow. */
function snapshotWindowState(win) {
	if (!win || win.isDestroyed()) return null;
	try {
		const bounds = win.getNormalBounds();
		return {
			x: bounds.x,
			y: bounds.y,
			width: bounds.width,
			height: bounds.height,
			isMaximized: win.isMaximized(),
			isFullScreen: win.isFullScreen()
		};
	} catch {
		return null;
	}
}
//#endregion
//#region src/shared/issue-window.ts
var ISSUE_WINDOW_ARGUMENT_PREFIX = "--multica-issue-window=";
var MAX_ISSUE_WINDOW_PATH_LENGTH = 2048;
var MAX_ISSUE_WINDOW_TITLE_LENGTH = 256;
var WORKSPACE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
var ISSUE_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
/**
* Validate renderer-controlled input before it can become a BrowserWindow
* launch argument. Dedicated windows host account or workspace issue details;
* list pages and other app destinations stay in the main tabbed window.
*/
function parseIssueWindowRequest(value) {
	if (!value || typeof value !== "object") return null;
	const input = value;
	if (typeof input.path !== "string") return null;
	if (input.path.length === 0 || input.path.length > MAX_ISSUE_WINDOW_PATH_LENGTH) return null;
	const parsedPath = parseIssueWindowPath(input.path);
	if (!parsedPath) return null;
	const title = (typeof input.title === "string" ? input.title.trim() : "").slice(0, MAX_ISSUE_WINDOW_TITLE_LENGTH) || "Issue";
	return {
		...parsedPath,
		kind: "issue",
		title
	};
}
/** Return a canonical issue-detail path, or null for every other URL shape. */
function parseIssueWindowPath(value) {
	if (typeof value !== "string") return null;
	if (value.length > MAX_ISSUE_WINDOW_PATH_LENGTH) return null;
	if (!value.startsWith("/") || value.startsWith("//")) return null;
	const account = parseAccountPath(value);
	if (account) return account.view !== "notifications" && account.issueId ? {
		scope: "account",
		path: accountPath(account),
		issueId: account.issueId
	} : null;
	let url;
	try {
		url = new URL(value, "https://desktop.multica.invalid");
	} catch {
		return null;
	}
	if (url.origin !== "https://desktop.multica.invalid") return null;
	const segments = url.pathname.split("/");
	if (segments.length !== 4 || segments[0] !== "" || segments[2] !== "issues") return null;
	let workspaceSlug;
	let issueId;
	try {
		workspaceSlug = decodeURIComponent(segments[1] ?? "");
		issueId = decodeURIComponent(segments[3] ?? "");
	} catch {
		return null;
	}
	if (!WORKSPACE_SLUG_PATTERN.test(workspaceSlug)) return null;
	if (!ISSUE_REF_PATTERN.test(issueId)) return null;
	const path = `/${workspaceSlug}/issues/${encodeURIComponent(issueId)}${url.search}${url.hash}`;
	if (path.length > MAX_ISSUE_WINDOW_PATH_LENGTH) return null;
	return {
		scope: "workspace",
		path,
		workspaceSlug,
		issueId
	};
}
function encodeIssueWindowArgument(request) {
	const context = parseIssueWindowRequest(request);
	if (!context) throw new Error("Invalid issue window request");
	return `${ISSUE_WINDOW_ARGUMENT_PREFIX}${encodeURIComponent(JSON.stringify({
		path: context.path,
		title: context.title
	}))}`;
}
//#endregion
//#region src/shared/auth-session.ts
var AUTH_SESSION_STATE_CHANNEL = "auth:session-state";
function parseAuthSessionUserId(value) {
	if (value === null) return null;
	if (typeof value !== "string") return void 0;
	const userId = value.trim();
	if (!userId || userId.length > 256) return void 0;
	return userId;
}
//#endregion
//#region src/shared/main-renderer-messages.ts
/**
* Main-process messages that must wait until the main renderer has installed
* the matching listener. A BrowserWindow finishing `loadURL` is not enough:
* React effects subscribe later, so an eager deep link can otherwise vanish.
*/
var MAIN_RENDERER_CHANNEL_STATE_CHANNEL = "main-renderer:channel-state";
var mainRendererMessageChannels = new Set([
	"auth:token",
	"invite:open",
	"inbox:open",
	"account:open",
	"settings:open",
	"runtime-config:edit"
]);
function parseMainRendererChannelState(value) {
	if (!value || typeof value !== "object") return null;
	const candidate = value;
	if (typeof candidate.channel !== "string" || !mainRendererMessageChannels.has(candidate.channel) || typeof candidate.ready !== "boolean") return null;
	return {
		channel: candidate.channel,
		ready: candidate.ready
	};
}
/**
* Holds renderer-bound messages until the specific React listener is ready.
* Readiness is per BrowserWindow lifecycle; pending messages intentionally
* survive a main-window close so recreating the window still delivers them.
*/
var MainRendererMessageQueue = class {
	constructor() {
		this.readyChannels = /* @__PURE__ */ new Set();
		this.pending = /* @__PURE__ */ new Map();
	}
	enqueue(channel, payload, send) {
		if (this.readyChannels.has(channel)) {
			send(channel, payload);
			return;
		}
		const queued = this.pending.get(channel) ?? [];
		queued.push(payload);
		this.pending.set(channel, queued);
	}
	setReady(channel, ready, send) {
		if (!ready) {
			this.readyChannels.delete(channel);
			return;
		}
		this.readyChannels.add(channel);
		const queued = this.pending.get(channel);
		if (!queued) return;
		this.pending.delete(channel);
		for (const payload of queued) send(channel, payload);
	}
	/** Clear readiness when the main renderer is replaced, without losing work. */
	resetReady() {
		this.readyChannels.clear();
	}
	/** Drop messages that are no longer safe for the active account. */
	clear(channel) {
		this.pending.delete(channel);
	}
};
//#endregion
//#region src/main/server-switch.ts
/** A frozen session stays blocked until the replacement renderer boots. */
var ServerSwitchCoordinator = class {
	running = false;
	blocked = false;
	rendererReady() {
		if (!this.running) this.blocked = false;
	}
	async run(actions) {
		if (this.running) throw new Error("Server switch already in progress");
		this.running = true;
		try {
			await actions.probe();
			this.blocked = true;
			actions.freeze();
			await actions.cleanup();
			await actions.save();
			actions.reload();
		} finally {
			this.running = false;
		}
	}
};
async function probeServer(apiUrl, request = fetch) {
	const options = {
		signal: AbortSignal.timeout(5e3),
		credentials: "omit",
		redirect: "error",
		headers: { accept: "application/json" }
	};
	const health = await request(`${apiUrl}/health`, options);
	if (!health.ok) throw new Error(`Server responded with HTTP ${health.status}`);
	const response = await request(`${apiUrl}/api/config`, options);
	if (!response.ok) throw new Error(`Server capabilities returned HTTP ${response.status}`);
	const config = await response.json();
	if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("Invalid server capabilities");
	const fields = config;
	if (fields.auth_mode !== void 0 && fields.auth_mode !== "legacy" && fields.auth_mode !== "password") throw new Error("Unsupported server authentication mode");
	if (fields.auth_mode === "password" && fields.device_auth_available === true) throw new Error("Conflicting server authentication capabilities");
}
async function clearServerCookies(cookies, urls) {
	const hosts = urls.map((url) => new URL(url).hostname);
	for (const cookie of await cookies.get({})) {
		if (cookie.name !== "multica_auth" && cookie.name !== "multica_csrf") continue;
		const domain = cookie.domain?.replace(/^\./, "");
		if (!domain || !hosts.some((host) => host === domain || host.endsWith(`.${domain}`))) continue;
		await cookies.remove(`${cookie.secure ? "https" : "http"}://${domain}${cookie.path || "/"}`, cookie.name);
	}
}
/** Bind browser callbacks to a single main-process login attempt. */
var BrowserLoginAttempt = class {
	nonce = null;
	begin() {
		this.nonce = (0, crypto.randomUUID)();
		return this.nonce;
	}
	clear() {
		this.nonce = null;
	}
	consume(value) {
		if (!value || !this.nonce || value !== this.nonce) return false;
		this.clear();
		return true;
	}
};
//#endregion
//#region src/main/auth-session-coordinator.ts
/**
* Keeps dedicated issue windows bound to the main window's authenticated
* account. Tokens never cross renderer boundaries: only the resolved user id
* is compared, and stale issue windows are closed on logout/account switch.
*/
var AuthSessionCoordinator = class {
	mainUserId;
	issueUserIds = /* @__PURE__ */ new Map();
	constructor(closeIssueWindow) {
		this.closeIssueWindow = closeIssueWindow;
	}
	registerIssueWindow(window) {
		this.issueUserIds.set(window, void 0);
	}
	unregisterIssueWindow(window) {
		this.issueUserIds.delete(window);
	}
	hasActiveMainSession() {
		return typeof this.mainUserId === "string";
	}
	isCurrentIssueSession(window) {
		return typeof this.mainUserId === "string" && this.issueUserIds.get(window) === this.mainUserId;
	}
	reportMain(userId) {
		const becameLoggedOut = userId === null && this.mainUserId !== null;
		const accountChanged = this.mainUserId !== void 0 && this.mainUserId !== userId;
		this.mainUserId = userId;
		if (userId === null || accountChanged) {
			this.closeAllIssueWindows();
			return becameLoggedOut || accountChanged;
		}
		for (const [window, issueUserId] of this.issueUserIds) if (issueUserId !== void 0 && issueUserId !== userId) this.closeIssue(window);
		return false;
	}
	reportIssue(window, userId) {
		if (!this.issueUserIds.has(window)) return;
		this.issueUserIds.set(window, userId);
		if (userId === null || this.mainUserId !== void 0 && this.mainUserId !== userId) this.closeIssue(window);
	}
	closeAllIssueWindows() {
		for (const window of [...this.issueUserIds.keys()]) this.closeIssue(window);
	}
	closeIssue(window) {
		this.issueUserIds.delete(window);
		this.closeIssueWindow(window);
	}
};
//#endregion
//#region src/main/notification-gate.ts
/**
* Main-process authority for native notification eligibility. Renderer focus
* is window-local, so only main can answer whether any Multica window is in
* the foreground and collapse the same realtime event from N renderers.
*/
var NotificationGate = class {
	seenItemIds = /* @__PURE__ */ new Set();
	constructor(maxRememberedItems = 1e3) {
		this.maxRememberedItems = maxRememberedItems;
	}
	shouldShow(itemId, anyWindowFocused) {
		const normalizedItemId = itemId.trim();
		if (!normalizedItemId) return false;
		if (this.seenItemIds.has(normalizedItemId)) return false;
		this.seenItemIds.add(normalizedItemId);
		if (this.seenItemIds.size > this.maxRememberedItems) {
			const oldest = this.seenItemIds.values().next().value;
			if (typeof oldest === "string") this.seenItemIds.delete(oldest);
		}
		return !anyWindowFocused;
	}
};
function parseNativeNotificationPayload(value) {
	if (!value || typeof value !== "object") return null;
	const candidate = value;
	const limits = {
		slug: 256,
		itemId: 256,
		issueKey: 256,
		title: 512,
		body: 2e3
	};
	const result = {};
	for (const key of Object.keys(limits)) {
		const field = candidate[key];
		if (typeof field !== "string" || !(key === "slug" || key === "body") && !field.trim() || field.length > limits[key]) return null;
		result[key] = field;
	}
	return result;
}
//#endregion
//#region src/shared/close-behavior.ts
var CLOSE_BEHAVIOR_VALUES = [
	"quit",
	"minimize",
	"ask"
];
function isCloseBehavior(value) {
	return typeof value === "string" && CLOSE_BEHAVIOR_VALUES.includes(value);
}
var CLOSE_BEHAVIOR_CHANNELS = {
	get: "close-behavior:get",
	set: "close-behavior:set",
	isTraySupported: "close-behavior:is-tray-supported",
	prompt: "close-behavior:prompt",
	acknowledge: "close-behavior:acknowledge",
	respond: "close-behavior:respond"
};
//#endregion
//#region src/main/close-behavior.ts
function closePreferencesPath(userDataPath) {
	return (0, node_path.join)(userDataPath, "close-preferences.json");
}
function parseCloseBehavior(value) {
	if (typeof value === "object" && value !== null && isCloseBehavior(value.closeBehavior)) return value.closeBehavior;
	return "ask";
}
async function loadClosePreferences(filePath) {
	try {
		const raw = await (0, node_fs_promises.readFile)(filePath, "utf-8");
		return parseCloseBehavior(JSON.parse(raw));
	} catch {
		return "ask";
	}
}
async function saveClosePreferences(filePath, value) {
	await (0, node_fs_promises.mkdir)((0, node_path.dirname)(filePath), { recursive: true });
	const temporaryPath = `${filePath}.tmp`;
	await (0, node_fs_promises.writeFile)(temporaryPath, JSON.stringify({ closeBehavior: value }, null, 2), "utf-8");
	await (0, node_fs_promises.rename)(temporaryPath, filePath);
}
/** Serialize writers and publish only preferences that reached disk. */
async function loadClosePreferenceStore(filePath) {
	let committed = await loadClosePreferences(filePath);
	let pending = Promise.resolve();
	return {
		get: () => committed,
		set(value) {
			const save = pending.then(async () => {
				await saveClosePreferences(filePath, value);
				committed = value;
			});
			pending = save.catch(() => {});
			return save;
		}
	};
}
/** Prevent close synchronously; finish any asynchronous decision before hiding. */
function applyCloseBehavior(opts) {
	const { mainWindow, getIsQuitting, quitApp, showTray, promptChoice, getCachedBehavior, setCachedBehavior } = opts;
	if (process.platform === "darwin") return;
	let handlingClose = false;
	mainWindow.on("close", (event) => {
		if (getIsQuitting()) return;
		event.preventDefault();
		if (handlingClose) return;
		handlingClose = true;
		(async () => {
			try {
				const behavior = getCachedBehavior();
				const result = behavior === "ask" ? await promptChoice(mainWindow) : {
					action: behavior,
					remember: false
				};
				if (getIsQuitting() || mainWindow.isDestroyed() || result.action === "ask") return;
				if (result.remember) try {
					await setCachedBehavior(result.action);
				} catch (err) {
					console.warn("[close-behavior] failed to persist choice", err);
				}
				if (getIsQuitting() || mainWindow.isDestroyed()) return;
				if (result.action === "minimize") {
					const shown = await showTray();
					if (getIsQuitting() || mainWindow.isDestroyed()) return;
					if (shown) {
						mainWindow.hide();
						return;
					}
					console.warn("[close-behavior] tray unavailable; quitting instead of hiding");
				}
				quitApp();
			} catch (err) {
				console.warn("[close-behavior] prompt failed; quitting", err);
				if (!getIsQuitting() && !mainWindow.isDestroyed()) quitApp();
			} finally {
				handlingClose = false;
			}
		})();
	});
}
//#endregion
//#region src/main/close-behavior-prompt.ts
var CANCEL = {
	action: "ask",
	remember: false
};
/** Delivery has a deadline; a responsive user-facing dialog does not. */
var CloseBehaviorPromptCoordinator = class {
	pending = null;
	sequence = 0;
	request(window) {
		if (window.isDestroyed() || window.webContents.isDestroyed()) return Promise.resolve(CANCEL);
		if (this.pending) return Promise.resolve(CANCEL);
		const requestId = String(++this.sequence);
		return new Promise((resolve, reject) => {
			const cleanup = () => {
				clearTimeout(timeout);
				window.removeListener("unresponsive", onUnresponsive);
				window.webContents.removeListener("destroyed", onDestroyed);
				window.webContents.removeListener("render-process-gone", onDestroyed);
				window.webContents.removeListener("did-start-navigation", onNavigation);
				this.pending = null;
			};
			const finish = (result) => {
				cleanup();
				resolve(result);
			};
			const fail = (error) => {
				cleanup();
				reject(error);
			};
			const onUnresponsive = () => fail(/* @__PURE__ */ new Error("close-behavior renderer unresponsive"));
			const onDestroyed = () => finish(CANCEL);
			const onNavigation = (_event, _url, sameDocument, mainFrame) => {
				if (mainFrame && !sameDocument) finish(CANCEL);
			};
			const timeout = setTimeout(() => fail(/* @__PURE__ */ new Error("close-behavior prompt delivery timed out")), 5e3);
			this.pending = {
				sender: window.webContents,
				requestId,
				acknowledge: () => clearTimeout(timeout),
				finish
			};
			window.on("unresponsive", onUnresponsive);
			window.webContents.on("destroyed", onDestroyed);
			window.webContents.on("render-process-gone", onDestroyed);
			window.webContents.on("did-start-navigation", onNavigation);
			try {
				window.webContents.send(CLOSE_BEHAVIOR_CHANNELS.prompt, { requestId });
			} catch (error) {
				fail(error);
			}
		});
	}
	acknowledge(sender, requestId) {
		if (this.pending?.sender === sender && this.pending.requestId === requestId) this.pending.acknowledge();
	}
	respond(sender, payload) {
		if (!payload || typeof payload !== "object") return;
		const { requestId, action, remember } = payload;
		if (this.pending?.sender !== sender || this.pending.requestId !== requestId) return;
		if (!isCloseBehavior(action)) return;
		this.pending.finish({
			action,
			remember: remember === true
		});
	}
	cancel() {
		this.pending?.finish(CANCEL);
	}
};
//#endregion
//#region src/main/tray-support.ts
var WATCHER = "org.kde.StatusNotifierWatcher";
var WATCHER_PATH = "/StatusNotifierWatcher";
var HOST_PROPERTY = "IsStatusNotifierHostRegistered";
function queryHost(command, args) {
	return new Promise((resolve) => {
		(0, node_child_process.execFile)(command, args, {
			encoding: "utf8",
			timeout: 1500,
			maxBuffer: 4096,
			killSignal: "SIGKILL"
		}, (error, stdout) => resolve({
			error,
			output: stdout.trim()
		}));
	});
}
/** Probe the session's actual StatusNotifier host without creating an icon. */
async function isTrayEnvironmentSupported() {
	if (process.platform === "win32") return true;
	if (process.platform !== "linux") return false;
	const result = await queryHost("gdbus", [
		"call",
		"--session",
		"--dest",
		WATCHER,
		"--object-path",
		WATCHER_PATH,
		"--method",
		"org.freedesktop.DBus.Properties.Get",
		WATCHER,
		HOST_PROPERTY,
		"--timeout",
		"1"
	]);
	if (!result.error) return result.output === "(<true>,)";
	if (result.error.code !== "ENOENT") return false;
	const fallback = await queryHost("busctl", [
		"--user",
		"--timeout=1s",
		"get-property",
		WATCHER,
		WATCHER_PATH,
		WATCHER,
		HOST_PROPERTY
	]);
	return !fallback.error && fallback.output === "b true";
}
//#endregion
//#region src/main/tray.ts
/** Resources are unpacked beside app.asar in production. */
function buildTrayIconPath(opts) {
	const { isDev, resourcesPath } = opts;
	return isDev ? (0, node_path.join)(resourcesPath, "resources", "icon.png") : (0, node_path.join)(resourcesPath, "app.asar.unpacked", "resources", "icon.png");
}
/** Electron attaches icons at construction, so only show() creates a Tray. */
function createTray(opts) {
	if (process.platform === "darwin") return null;
	let tray = null;
	let destroyed = false;
	let generation = 0;
	function showWindow() {
		const win = opts.getMainWindow();
		if (!win || win.isDestroyed()) return;
		if (win.isMinimized()) win.restore();
		win.show();
		win.focus();
	}
	function hide() {
		generation += 1;
		const previous = tray;
		tray = null;
		previous?.destroy();
	}
	return {
		isSupported: async () => {
			if (destroyed) return false;
			const supported = await isTrayEnvironmentSupported();
			return !destroyed && supported;
		},
		show: async () => {
			if (destroyed) return false;
			const requestedGeneration = generation;
			if (!await isTrayEnvironmentSupported() || destroyed || requestedGeneration !== generation) return false;
			if (tray) return true;
			let candidate = null;
			try {
				const image = electron.nativeImage.createFromPath(opts.iconPath);
				if (image.isEmpty()) {
					console.warn("[tray] icon image is empty at", opts.iconPath);
					return false;
				}
				candidate = new electron.Tray(image);
				candidate.setToolTip(opts.labels.tooltip);
				candidate.setContextMenu(electron.Menu.buildFromTemplate([
					{
						label: opts.labels.show,
						click: showWindow
					},
					{ type: "separator" },
					{
						label: opts.labels.quit,
						click: opts.onQuit
					}
				]));
				candidate.on("click", showWindow);
				tray = candidate;
				return true;
			} catch (error) {
				candidate?.destroy();
				console.warn("[tray] failed to construct tray icon", error);
				return false;
			}
		},
		hide,
		destroy: () => {
			destroyed = true;
			hide();
		}
	};
}
function resolveTrayLabels() {
	const locale = electron.app.getLocale().toLowerCase();
	const product = "Multica";
	if (locale.startsWith("zh")) return {
		show: `显示 ${product}`,
		quit: "退出",
		tooltip: product
	};
	return {
		show: `Show ${product}`,
		quit: "Quit",
		tooltip: product
	};
}
//#endregion
//#region src/main/index.ts
var downloadDialogSessions = /* @__PURE__ */ new WeakSet();
function installDownloadSaveDialogHandler(window) {
	const { session } = window.webContents;
	if (downloadDialogSessions.has(session)) return;
	downloadDialogSessions.add(session);
	session.on("will-download", (_event, item) => {
		item.setSaveDialogOptions({ defaultPath: (0, path.join)(electron.app.getPath("downloads"), item.getFilename()) });
	});
}
var BUNDLED_ICON_PATH = (0, path.join)(__dirname, "../../resources/icon.png").replace("app.asar", "app.asar.unpacked");
if (process.platform !== "win32") {
	(0, fix_path.default)();
	const fallbackPaths = [
		"/opt/homebrew/bin",
		"/usr/local/bin",
		(0, path.join)((0, os.homedir)(), ".local/bin")
	];
	process.env.PATH = `${fallbackPaths.join(":")}:${process.env.PATH ?? ""}`;
}
var PROTOCOL = "multica";
var devLog = _electron_toolkit_utils.is.dev ? createBestEffortDevLog() : void 0;
function freezeBreadcrumbPath() {
	return (0, path.join)(electron.app.getPath("userData"), "last-client-failure.json");
}
var mainWindow = null;
var serverSwitch = new ServerSwitchCoordinator();
var browserLoginAttempt = new BrowserLoginAttempt();
var replacementRendererExpected = false;
var issueWindows = /* @__PURE__ */ new Set();
var authSessionCoordinator = new AuthSessionCoordinator((window) => {
	issueWindows.delete(window);
	if (!window.isDestroyed()) window.close();
});
var notificationGate = new NotificationGate();
var mainRendererMessages = new MainRendererMessageQueue();
var desktopInitialized = false;
var isQuitting = false;
var closePreferences;
var trayHandle = null;
var closePrompt = new CloseBehaviorPromptCoordinator();
function quitApplication() {
	isQuitting = true;
	electron.app.quit();
}
var authSessionGeneration = 0;
var rendererRouteContexts = /* @__PURE__ */ new WeakMap();
var runtimeConfigResult = {
	ok: false,
	error: { message: "Runtime config has not loaded yet" }
};
var deviceIdentity = null;
function sendMainRendererMessage(channel, payload) {
	const window = mainWindow;
	if (!window || window.isDestroyed()) return;
	window.webContents.send(channel, payload);
}
function focusMainWindow(window) {
	if (window.isMinimized()) window.restore();
	window.show();
	window.focus();
}
function ensureMainWindow() {
	if (!desktopInitialized || !electron.app.isReady()) return null;
	if (!mainWindow || mainWindow.isDestroyed()) return createWindow();
	return mainWindow;
}
function dispatchToMainRenderer(channel, payload) {
	mainRendererMessages.enqueue(channel, payload, sendMainRendererMessage);
	const window = ensureMainWindow();
	if (window) focusMainWindow(window);
}
function handleDeepLink(url$1) {
	try {
		const parsed = new URL(url$1);
		if (parsed.protocol !== `${PROTOCOL}:`) return;
		if (parsed.hostname === "auth" && parsed.pathname === "/callback") {
			const token = parsed.searchParams.get("token");
			if (token && !serverSwitch.blocked && browserLoginAttempt.consume(parsed.searchParams.get("desktop_state"))) dispatchToMainRenderer("auth:token", token);
			return;
		}
		const accountPath = parseAccountDeepLink(url$1);
		if (accountPath && !serverSwitch.blocked) {
			dispatchToMainRenderer("account:open", accountPath);
			return;
		}
		if (parsed.hostname === "invite") {
			const id = parsed.pathname.replace(/^\//, "");
			if (id) dispatchToMainRenderer("invite:open", decodeURIComponent(id));
			return;
		}
	} catch {}
}
var lastKnownSystemLocale = "en";
function getSystemLocale() {
	return electron.app.getPreferredSystemLanguages()[0] ?? "en";
}
function loadRenderer(window) {
	const rendererEntry = (0, path.join)(__dirname, "../renderer/index.html");
	installNavigationGuard(window, _electron_toolkit_utils.is.dev && process.env["ELECTRON_RENDERER_URL"] ? process.env["ELECTRON_RENDERER_URL"] : (0, url.pathToFileURL)(rendererEntry).toString());
	installRendererFileAccess(window);
	if (_electron_toolkit_utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) window.loadURL(process.env["ELECTRON_RENDERER_URL"]);
	else window.loadFile(rendererEntry);
}
function installLocaleRefresh(window) {
	window.on("focus", () => {
		const current = getSystemLocale();
		if (current === lastKnownSystemLocale) return;
		lastKnownSystemLocale = current;
		for (const target of electron.BrowserWindow.getAllWindows()) if (!target.isDestroyed()) target.webContents.send("locale:system-changed", current);
	});
}
function installWindowShortcutHandler(window) {
	window.webContents.on("before-input-event", (event, input) => {
		const result = handleAppShortcut(input, window.webContents);
		if (result === "close-tab") {
			event.preventDefault();
			window.webContents.send("tab:close-active");
		} else if (result === "open-settings") {
			event.preventDefault();
			dispatchToMainRenderer("settings:open", null);
		} else if (result) event.preventDefault();
	});
}
function createWindow() {
	const systemLocale = getSystemLocale();
	lastKnownSystemLocale = systemLocale;
	mainRendererMessages.resetReady();
	const stateFile = windowStateFilePath(electron.app.getPath("userData"));
	const windowOpts = resolveWindowOptions(loadWindowState(stateFile), electron.screen.getAllDisplays().map((d) => d.workArea), electron.screen.getPrimaryDisplay().workArea);
	mainWindow = new electron.BrowserWindow({
		width: windowOpts.width,
		height: windowOpts.height,
		...windowOpts.x != null && windowOpts.y != null ? {
			x: windowOpts.x,
			y: windowOpts.y
		} : {},
		minWidth: 900,
		minHeight: 600,
		titleBarStyle: "hiddenInset",
		trafficLightPosition: {
			x: 16,
			y: 17
		},
		show: false,
		autoHideMenuBar: true,
		..._electron_toolkit_utils.is.dev || process.platform === "linux" ? { icon: BUNDLED_ICON_PATH } : {},
		webPreferences: createRendererWebPreferences((0, path.join)(__dirname, "../preload/index.js"), systemLocale)
	});
	const window = mainWindow;
	let persistTimer = null;
	const persistWindowState = () => {
		const snap = snapshotWindowState(window);
		if (snap) saveWindowStateToFile(stateFile, snap);
	};
	const schedulePersistWindowState = () => {
		if (persistTimer) clearTimeout(persistTimer);
		persistTimer = setTimeout(persistWindowState, 400);
	};
	window.on("resize", schedulePersistWindowState);
	window.on("move", schedulePersistWindowState);
	window.on("close", () => {
		if (persistTimer) clearTimeout(persistTimer);
		persistWindowState();
	});
	window.on("closed", () => {
		if (mainWindow === window) {
			mainWindow = null;
			mainRendererMessages.resetReady();
		}
	});
	applyCloseBehavior({
		mainWindow: window,
		getIsQuitting: () => isQuitting,
		quitApp: quitApplication,
		showTray: () => trayHandle?.show() ?? Promise.resolve(false),
		promptChoice: (w) => closePrompt.request(w),
		getCachedBehavior: () => closePreferences.get(),
		setCachedBehavior: (value) => closePreferences.set(value)
	});
	window.on("show", () => trayHandle?.hide());
	window.webContents.session.webRequest.onBeforeSendHeaders({ urls: ["wss://*/*", "ws://*/*"] }, (details, callback) => {
		delete details.requestHeaders["Origin"];
		callback({ requestHeaders: details.requestHeaders });
	});
	window.on("ready-to-show", () => {
		if (windowOpts.isFullScreen) window.setFullScreen(true);
		else if (windowOpts.isMaximized) window.maximize();
		window.show();
	});
	installLocaleRefresh(window);
	installDownloadSaveDialogHandler(window);
	window.webContents.setWindowOpenHandler((details) => {
		openExternalSafely(details.url);
		return { action: "deny" };
	});
	installWindowShortcutHandler(window);
	if (devLog) {
		window.webContents.on("console-message", (details) => {
			const { level, message, sourceId, lineNumber } = details;
			devLog(level, `${message} (${sourceId}:${lineNumber})`);
		});
		window.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
			if (errorCode === -3) return;
			devLog("did-fail-load", `code=${errorCode} desc=${errorDescription} url=${validatedURL} mainFrame=${isMainFrame}`);
		});
	}
	installRendererRecoveryHandlers(window, {
		isDev: _electron_toolkit_utils.is.dev,
		showReloadPrompt: createElectronReloadPrompt((options) => electron.dialog.showMessageBox(window, options)),
		getDiagnosticContext: () => {
			const routeContext = rendererRouteContexts.get(window.webContents);
			return routeContext ? { desktopRoute: routeContext } : {};
		},
		persistBreadcrumb: _electron_toolkit_utils.is.dev ? void 0 : (payload) => writeFreezeBreadcrumb(freezeBreadcrumbPath(), {
			ownerId: `main:${window.id}`,
			kind: payload.kind,
			context: payload.context,
			ts: Date.now(),
			version: getAppVersion()
		}),
		clearBreadcrumb: _electron_toolkit_utils.is.dev ? void 0 : () => clearFreezeBreadcrumb(freezeBreadcrumbPath(), `main:${window.id}`),
		log: devLog
	});
	installContextMenu(window.webContents);
	installNavigationGestures(window);
	loadRenderer(window);
	return window;
}
function createIssueWindow(context) {
	if (serverSwitch.blocked) return;
	const systemLocale = getSystemLocale();
	lastKnownSystemLocale = systemLocale;
	const window = new electron.BrowserWindow({
		width: 960,
		height: 760,
		minWidth: 720,
		minHeight: 520,
		title: context.title,
		titleBarStyle: "hiddenInset",
		trafficLightPosition: {
			x: 16,
			y: 17
		},
		show: false,
		autoHideMenuBar: true,
		..._electron_toolkit_utils.is.dev || process.platform === "linux" ? { icon: BUNDLED_ICON_PATH } : {},
		webPreferences: createRendererWebPreferences((0, path.join)(__dirname, "../preload/index.js"), systemLocale, [encodeIssueWindowArgument(context)])
	});
	issueWindows.add(window);
	authSessionCoordinator.registerIssueWindow(window);
	window.on("closed", () => {
		issueWindows.delete(window);
		authSessionCoordinator.unregisterIssueWindow(window);
	});
	window.on("ready-to-show", () => window.show());
	installLocaleRefresh(window);
	installDownloadSaveDialogHandler(window);
	window.webContents.setWindowOpenHandler((details) => {
		openExternalSafely(details.url);
		return { action: "deny" };
	});
	installWindowShortcutHandler(window);
	const initialRouteContext = sanitizeRendererRouteContext({
		surface: "tab",
		path: context.path
	});
	if (initialRouteContext) rendererRouteContexts.set(window.webContents, initialRouteContext);
	installRendererRecoveryHandlers(window, {
		isDev: _electron_toolkit_utils.is.dev,
		showReloadPrompt: createElectronReloadPrompt((options) => electron.dialog.showMessageBox(window, options)),
		getDiagnosticContext: () => {
			const routeContext = rendererRouteContexts.get(window.webContents);
			return routeContext ? { desktopRoute: routeContext } : {};
		},
		persistBreadcrumb: _electron_toolkit_utils.is.dev ? void 0 : (payload) => writeFreezeBreadcrumb(freezeBreadcrumbPath(), {
			ownerId: `issue:${window.id}`,
			kind: payload.kind,
			context: payload.context,
			ts: Date.now(),
			version: getAppVersion()
		}),
		clearBreadcrumb: _electron_toolkit_utils.is.dev ? void 0 : () => clearFreezeBreadcrumb(freezeBreadcrumbPath(), `issue:${window.id}`),
		log: devLog
	});
	installContextMenu(window.webContents);
	loadRenderer(window);
}
var DEV_APP_NAME = process.env.DESKTOP_APP_SUFFIX ? `Multica Canary ${process.env.DESKTOP_APP_SUFFIX}` : "Multica Canary";
if (_electron_toolkit_utils.is.dev) {
	electron.app.setName(DEV_APP_NAME);
	electron.app.setPath("userData", (0, path.join)(electron.app.getPath("appData"), DEV_APP_NAME));
} else electron.app.setName("Multica");
configurePackagedAcceptanceHome({
	isDev: _electron_toolkit_utils.is.dev,
	setPath: (name, value) => electron.app.setPath(name, value)
});
if (process.defaultApp) electron.app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [electron.app.getAppPath()]);
else electron.app.setAsDefaultProtocolClient(PROTOCOL);
if (!electron.app.requestSingleInstanceLock()) electron.app.quit();
else {
	electron.app.on("before-quit", () => {
		isQuitting = true;
		closePrompt.cancel();
	});
	electron.app.on("open-url", (event, url$2) => {
		event.preventDefault();
		handleDeepLink(url$2);
	});
	electron.app.on("second-instance", (_event, argv) => {
		const window = ensureMainWindow();
		if (window) focusMainWindow(window);
		const deepLinkUrl = argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
		if (deepLinkUrl) handleDeepLink(deepLinkUrl);
	});
	const coldStartDeepLink = process.argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
	if (coldStartDeepLink) handleDeepLink(coldStartDeepLink);
	electron.app.whenReady().then(async () => {
		const viteEnv = {
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SSR": true
		};
		deviceIdentity = loadOrCreateDeviceIdentity(deviceIdentityFilePath(), systemDeviceName());
		runtimeConfigResult = await loadRuntimeConfig({
			isDev: _electron_toolkit_utils.is.dev,
			env: {
				apiUrl: viteEnv.VITE_API_URL,
				wsUrl: viteEnv.VITE_WS_URL,
				appUrl: viteEnv.VITE_APP_URL
			}
		});
		_electron_toolkit_utils.electronApp.setAppUserModelId(_electron_toolkit_utils.is.dev ? "ai.multica.desktop.dev" : "ai.multica.desktop");
		if (_electron_toolkit_utils.is.dev && process.platform === "darwin" && electron.app.dock) {
			const icon = electron.nativeImage.createFromPath(BUNDLED_ICON_PATH);
			if (!icon.isEmpty()) electron.app.dock.setIcon(icon);
		}
		electron.app.on("browser-window-created", (_, window) => {
			_electron_toolkit_utils.optimizer.watchWindowShortcuts(window);
		});
		electron.ipcMain.handle("shell:openExternal", (event, url$3) => {
			const target = new URL(url$3);
			if (target.pathname === "/login" && target.searchParams.get("platform") === "desktop") {
				if (!mainWindow || event.sender !== mainWindow.webContents || serverSwitch.blocked || !runtimeConfigResult.ok || target.origin !== new URL(runtimeConfigResult.config.appUrl).origin) return;
				target.searchParams.set("desktop_state", browserLoginAttempt.begin());
			}
			return openExternalSafely(target.toString());
		});
		electron.ipcMain.on("window:close", (event) => {
			electron.BrowserWindow.fromWebContents(event.sender)?.close();
		});
		electron.ipcMain.handle("window:open-account", (event, value) => {
			const source = electron.BrowserWindow.fromWebContents(event.sender);
			const path$1 = parseDesktopAccountPath(value);
			if (!source || !path$1 || serverSwitch.blocked) return { ok: false };
			if (source === mainWindow ? !authSessionCoordinator.hasActiveMainSession() : !issueWindows.has(source) || !authSessionCoordinator.isCurrentIssueSession(source)) return { ok: false };
			dispatchToMainRenderer("account:open", path$1);
			return { ok: true };
		});
		electron.ipcMain.handle("window:open-issue", (event, request) => {
			if (!electron.BrowserWindow.fromWebContents(event.sender)) return {
				ok: false,
				reason: "invalid_request"
			};
			const context = parseIssueWindowRequest(request);
			if (!context) return {
				ok: false,
				reason: "invalid_request"
			};
			createIssueWindow(context);
			return { ok: true };
		});
		electron.ipcMain.handle("file:download-url", (event, url$4) => {
			const sourceWindow = electron.BrowserWindow.fromWebContents(event.sender);
			if (!sourceWindow) {
				console.warn("[download] ignored file:download-url — source window torn down");
				return;
			}
			downloadURLSafely(sourceWindow, url$4);
		});
		electron.ipcMain.on("app:get-info", (event) => {
			const p = process.platform;
			const os$1 = p === "darwin" ? "macos" : p === "win32" ? "windows" : p === "linux" ? "linux" : "unknown";
			event.returnValue = {
				version: getAppVersion(),
				os: os$1
			};
		});
		electron.ipcMain.on("freeze:get-last", (event) => {
			event.returnValue = readFreezeBreadcrumb(freezeBreadcrumbPath());
		});
		electron.ipcMain.on("freeze:ack", (event, ts) => {
			if (!electron.BrowserWindow.fromWebContents(event.sender)) return;
			if (typeof ts !== "number" || !Number.isFinite(ts)) return;
			ackFreezeBreadcrumb(freezeBreadcrumbPath(), ts);
		});
		electron.ipcMain.on("runtime-config:get", (event) => {
			if (replacementRendererExpected && mainWindow && event.sender === mainWindow.webContents) {
				replacementRendererExpected = false;
				serverSwitch.rendererReady();
			}
			event.returnValue = runtimeConfigResult;
		});
		electron.ipcMain.handle("runtime-config:test", async (event, value) => {
			if (!electron.BrowserWindow.fromWebContents(event.sender) || typeof value !== "string") return {
				ok: false,
				category: "invalid",
				message: "Invalid server address"
			};
			let apiUrl;
			try {
				apiUrl = parseRuntimeConfig(JSON.stringify({
					schemaVersion: 1,
					apiUrl: value
				})).apiUrl;
			} catch {
				return {
					ok: false,
					category: "invalid",
					message: "Enter a valid http or https URL"
				};
			}
			const started = Date.now();
			try {
				await probeServer(apiUrl);
				return {
					ok: true,
					latencyMs: Date.now() - started
				};
			} catch (error) {
				return {
					ok: false,
					category: "network",
					message: error instanceof Error ? error.message : "Could not connect to server"
				};
			}
		});
		electron.ipcMain.handle("runtime-config:open-editor", (event) => openRuntimeConfigEditorFromWindow({
			sourceWindow: electron.BrowserWindow.fromWebContents(event.sender),
			mainWindow,
			issueWindows,
			openMainEditor: () => dispatchToMainRenderer("runtime-config:edit", null)
		}));
		electron.ipcMain.handle("runtime-config:save", async (event, input) => {
			if (!mainWindow || event.sender !== mainWindow.webContents || !input || typeof input !== "object") return {
				ok: false,
				message: "Invalid runtime configuration"
			};
			try {
				const current = runtimeConfigResult.ok && runtimeConfigResult.source === "configured" ? runtimeConfigResult.config : null;
				const config = parseRuntimeConfig(JSON.stringify(mergeRuntimeConfigInput(current, input)));
				const window = mainWindow;
				await serverSwitch.run({
					probe: () => probeServer(config.apiUrl),
					freeze: () => {
						browserLoginAttempt.clear();
						authSessionGeneration += 1;
						mainRendererMessages.clear("auth:token");
						mainRendererMessages.clear("inbox:open");
						mainRendererMessages.clear("account:open");
						for (const issue of issueWindows) if (!issue.isDestroyed()) issue.destroy();
						authSessionCoordinator.reportMain(null);
					},
					cleanup: async () => {
						await new Promise((resolve, reject) => {
							const id = authSessionGeneration;
							const finish = (error) => {
								clearTimeout(timer);
								electron.ipcMain.removeListener("runtime-config:reset-result", listener);
								if (error) reject(error);
								else resolve();
							};
							const listener = (ack, result) => {
								if (ack.sender !== window.webContents || !result || typeof result !== "object" || !("id" in result) || result.id !== id) return;
								finish("ok" in result && result.ok === true ? void 0 : /* @__PURE__ */ new Error("Could not clear the previous session"));
							};
							const timer = setTimeout(() => finish(/* @__PURE__ */ new Error("Session cleanup timed out")), 15e3);
							electron.ipcMain.on("runtime-config:reset-result", listener);
							window.webContents.send("runtime-config:reset", id);
						});
						await resetDaemonForServerSwitch();
						const urls = runtimeConfigResult.ok ? [runtimeConfigResult.config.apiUrl, runtimeConfigResult.config.appUrl] : [];
						await clearServerCookies(window.webContents.session.cookies, [
							...urls,
							config.apiUrl,
							config.appUrl
						]);
					},
					save: async () => {
						runtimeConfigResult = {
							ok: true,
							source: "configured",
							config: await saveRuntimeConfig(config)
						};
					},
					reload: () => {
						replacementRendererExpected = true;
						window.webContents.reload();
					}
				});
				return {
					ok: true,
					config
				};
			} catch (error) {
				return {
					ok: false,
					message: error instanceof Error ? error.message : "Could not save server configuration"
				};
			}
		});
		electron.ipcMain.on("device-identity:get", (event) => {
			event.returnValue = deviceIdentity;
		});
		electron.ipcMain.on(RENDERER_ROUTE_CONTEXT_CHANNEL, (event, context) => {
			if (!electron.BrowserWindow.fromWebContents(event.sender)) return;
			const sanitized = sanitizeRendererRouteContext(context);
			if (!sanitized) return;
			rendererRouteContexts.set(event.sender, sanitized);
		});
		electron.ipcMain.on(MAIN_RENDERER_CHANNEL_STATE_CHANNEL, (event, state) => {
			if (!mainWindow || event.sender !== mainWindow.webContents) return;
			const parsed = parseMainRendererChannelState(state);
			if (!parsed) return;
			mainRendererMessages.setReady(parsed.channel, parsed.ready, sendMainRendererMessage);
		});
		electron.ipcMain.on(AUTH_SESSION_STATE_CHANNEL, (event, value) => {
			const sourceWindow = electron.BrowserWindow.fromWebContents(event.sender);
			const userId = parseAuthSessionUserId(value);
			if (!sourceWindow || userId === void 0 || serverSwitch.blocked) return;
			if (sourceWindow === mainWindow) {
				if (authSessionCoordinator.reportMain(userId)) {
					authSessionGeneration += 1;
					mainRendererMessages.clear("inbox:open");
					mainRendererMessages.clear("account:open");
				}
				return;
			}
			if (issueWindows.has(sourceWindow)) authSessionCoordinator.reportIssue(sourceWindow, userId);
		});
		electron.ipcMain.handle("window:setImmersive", (event, immersive) => {
			if (process.platform !== "darwin") return;
			electron.BrowserWindow.fromWebContents(event.sender)?.setWindowButtonVisibility(!immersive);
		});
		electron.ipcMain.on("notification:show", (event, value) => {
			const sourceWindow = electron.BrowserWindow.fromWebContents(event.sender);
			if (!sourceWindow) return;
			if (sourceWindow === mainWindow) {
				if (!authSessionCoordinator.hasActiveMainSession()) return;
			} else if (!issueWindows.has(sourceWindow) || !authSessionCoordinator.isCurrentIssueSession(sourceWindow)) return;
			const payload = parseNativeNotificationPayload(value);
			if (!payload || !electron.Notification.isSupported()) return;
			const anyWindowFocused = electron.BrowserWindow.getAllWindows().some((window) => !window.isDestroyed() && window.isFocused());
			if (!notificationGate.shouldShow(payload.itemId, anyWindowFocused)) return;
			const notification = new electron.Notification({
				title: payload.title,
				body: payload.body
			});
			const notificationSessionGeneration = authSessionGeneration;
			notification.on("click", () => {
				if (notificationSessionGeneration !== authSessionGeneration) return;
				dispatchToMainRenderer("inbox:open", {
					slug: payload.slug,
					itemId: payload.itemId,
					issueKey: payload.issueKey
				});
			});
			notification.show();
		});
		electron.ipcMain.on("badge:set", (_event, rawCount) => {
			const count = Math.max(0, Math.floor(rawCount));
			if (process.platform === "darwin") {
				const label = count === 0 ? "" : count > 99 ? "99+" : String(count);
				electron.app.dock?.setBadge(label);
			} else electron.app.setBadgeCount(count);
		});
		closePreferences = await loadClosePreferenceStore(closePreferencesPath(electron.app.getPath("userData")));
		electron.ipcMain.handle(CLOSE_BEHAVIOR_CHANNELS.get, () => closePreferences.get());
		electron.ipcMain.handle(CLOSE_BEHAVIOR_CHANNELS.set, async (_event, value) => {
			if (!isCloseBehavior(value)) return {
				ok: false,
				reason: "invalid_value"
			};
			try {
				await closePreferences.set(value);
				return { ok: true };
			} catch (err) {
				console.warn("[close-behavior] failed to persist", err);
				return {
					ok: false,
					reason: "persist_failed"
				};
			}
		});
		electron.ipcMain.handle(CLOSE_BEHAVIOR_CHANNELS.isTraySupported, () => trayHandle?.isSupported() ?? false);
		electron.ipcMain.on(CLOSE_BEHAVIOR_CHANNELS.acknowledge, (event, requestId) => {
			closePrompt.acknowledge(event.sender, requestId);
		});
		electron.ipcMain.on(CLOSE_BEHAVIOR_CHANNELS.respond, (event, payload) => {
			closePrompt.respond(event.sender, payload);
		});
		desktopInitialized = true;
		createWindow();
		trayHandle = createTray({
			getMainWindow: () => mainWindow,
			onQuit: quitApplication,
			labels: resolveTrayLabels(),
			iconPath: buildTrayIconPath({
				isDev: _electron_toolkit_utils.is.dev,
				resourcesPath: _electron_toolkit_utils.is.dev ? electron.app.getAppPath() : process.resourcesPath
			})
		});
		electron.app.on("before-quit", () => {
			trayHandle?.destroy();
			trayHandle = null;
		});
		setupAutoUpdater(() => mainWindow, { getUpdateUrl: () => runtimeConfigResult.ok ? runtimeConfigResult.config.updateUrl : void 0 });
		setupDaemonManager(() => mainWindow, () => serverSwitch.blocked);
		setupLocalDirectory(() => mainWindow);
		electron.app.on("activate", () => {
			const window = ensureMainWindow();
			if (window) focusMainWindow(window);
		});
	});
}
electron.app.on("window-all-closed", () => {
	if (process.platform !== "darwin") electron.app.quit();
});
//#endregion
