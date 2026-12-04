let electron = require("electron");
//#region ../../node_modules/.pnpm/@electron-toolkit+preload@3.0.2_electron@39.8.7/node_modules/@electron-toolkit/preload/dist/index.mjs
var electronAPI = {
	ipcRenderer: {
		send(channel, ...args) {
			electron.ipcRenderer.send(channel, ...args);
		},
		sendTo(webContentsId, channel, ...args) {
			const electronVer = process.versions.electron;
			if ((electronVer ? parseInt(electronVer.split(".")[0]) : 0) >= 28) throw new Error("\"sendTo\" method has been removed since Electron 28.");
			else electron.ipcRenderer.sendTo(webContentsId, channel, ...args);
		},
		sendSync(channel, ...args) {
			return electron.ipcRenderer.sendSync(channel, ...args);
		},
		sendToHost(channel, ...args) {
			electron.ipcRenderer.sendToHost(channel, ...args);
		},
		postMessage(channel, message, transfer) {
			electron.ipcRenderer.postMessage(channel, message, transfer);
		},
		invoke(channel, ...args) {
			return electron.ipcRenderer.invoke(channel, ...args);
		},
		on(channel, listener) {
			electron.ipcRenderer.on(channel, listener);
			return () => {
				electron.ipcRenderer.removeListener(channel, listener);
			};
		},
		once(channel, listener) {
			electron.ipcRenderer.once(channel, listener);
			return () => {
				electron.ipcRenderer.removeListener(channel, listener);
			};
		},
		removeListener(channel, listener) {
			electron.ipcRenderer.removeListener(channel, listener);
			return this;
		},
		removeAllListeners(channel) {
			electron.ipcRenderer.removeAllListeners(channel);
		}
	},
	webFrame: {
		insertCSS(css) {
			return electron.webFrame.insertCSS(css);
		},
		setZoomFactor(factor) {
			if (typeof factor === "number" && factor > 0) electron.webFrame.setZoomFactor(factor);
		},
		setZoomLevel(level) {
			if (typeof level === "number") electron.webFrame.setZoomLevel(level);
		}
	},
	webUtils: { getPathForFile(file) {
		return electron.webUtils.getPathForFile(file);
	} },
	process: {
		get platform() {
			return process.platform;
		},
		get versions() {
			return process.versions;
		},
		get env() {
			return { ...process.env };
		}
	}
};
//#endregion
//#region src/shared/renderer-route-context.ts
var RENDERER_ROUTE_CONTEXT_CHANNEL = "renderer:route-context";
//#endregion
//#region src/shared/navigation-gestures.ts
var NAVIGATION_GESTURE_CHANNEL = "navigation:gesture";
function isNavigationGesture(value) {
	return value === "back" || value === "forward";
}
//#endregion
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
var uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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
	if (notificationId !== null && !uuid.test(notificationId)) return null;
	const issueId = query.get("issue");
	if (issueId !== null && !uuid.test(issueId)) return null;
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
		return issueId && uuid.test(runId) ? {
			...destination,
			runId: runId.toLowerCase()
		} : null;
	}
	if (url.hash.startsWith("#delivery-")) {
		const submissionId = url.hash.slice(10);
		return issueId && uuid.test(submissionId) ? {
			...destination,
			submissionId: submissionId.toLowerCase()
		} : null;
	}
	const commentId = url.hash ? url.hash.slice(9) : null;
	if (url.hash && (!issueId || !url.hash.startsWith("#comment-") || !uuid.test(commentId ?? ""))) return null;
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
function readDesktopWindowContext(argv) {
	const argument = argv.find((item) => item.startsWith(ISSUE_WINDOW_ARGUMENT_PREFIX));
	if (!argument) return { kind: "main" };
	try {
		const encoded = argument.slice(23);
		return parseIssueWindowRequest(JSON.parse(decodeURIComponent(encoded))) ?? { kind: "main" };
	} catch {
		return { kind: "main" };
	}
}
//#endregion
//#region src/shared/auth-session.ts
var AUTH_SESSION_STATE_CHANNEL = "auth:session-state";
//#endregion
//#region src/shared/main-renderer-messages.ts
/**
* Main-process messages that must wait until the main renderer has installed
* the matching listener. A BrowserWindow finishing `loadURL` is not enough:
* React effects subscribe later, so an eager deep link can otherwise vanish.
*/
var MAIN_RENDERER_CHANNEL_STATE_CHANNEL = "main-renderer:channel-state";
//#endregion
//#region src/shared/close-behavior.ts
var CLOSE_BEHAVIOR_CHANNELS = {
	get: "close-behavior:get",
	set: "close-behavior:set",
	isTraySupported: "close-behavior:is-tray-supported",
	prompt: "close-behavior:prompt",
	acknowledge: "close-behavior:acknowledge",
	respond: "close-behavior:respond"
};
//#endregion
//#region src/preload/index.ts
function fetchAppInfo() {
	try {
		const info = electron.ipcRenderer.sendSync("app:get-info");
		if (info && typeof info.version === "string" && typeof info.os === "string") return info;
	} catch {}
	const p = process.platform;
	return {
		version: "unknown",
		os: p === "darwin" ? "macos" : p === "win32" ? "windows" : p === "linux" ? "linux" : "unknown"
	};
}
function fetchRuntimeConfig() {
	try {
		const result = electron.ipcRenderer.sendSync("runtime-config:get");
		if (result && typeof result === "object" && "ok" in result) return result;
	} catch (err) {
		return {
			ok: false,
			error: { message: err instanceof Error ? err.message : String(err) }
		};
	}
	return {
		ok: false,
		error: { message: "Runtime config unavailable" }
	};
}
function fetchDeviceIdentity() {
	try {
		const identity = electron.ipcRenderer.sendSync("device-identity:get");
		if (identity && typeof identity.deviceId === "string") return identity;
	} catch {}
	return null;
}
var appInfo = fetchAppInfo();
var runtimeConfig = fetchRuntimeConfig();
var deviceIdentity = fetchDeviceIdentity();
var windowContext = readDesktopWindowContext(process.argv);
function fetchSystemLocale() {
	return process.argv.find((a) => a.startsWith("--multica-locale="))?.split("=")[1] ?? "en";
}
var systemLocale = fetchSystemLocale();
function subscribeToMainRendererChannel(channel, callback) {
	const handler = (_event, payload) => callback(payload);
	electron.ipcRenderer.on(channel, handler);
	electron.ipcRenderer.send(MAIN_RENDERER_CHANNEL_STATE_CHANNEL, {
		channel,
		ready: true
	});
	return () => {
		electron.ipcRenderer.removeListener(channel, handler);
		electron.ipcRenderer.send(MAIN_RENDERER_CHANNEL_STATE_CHANNEL, {
			channel,
			ready: false
		});
	};
}
var desktopAPI = {
	appInfo,
	systemLocale,
	onSystemLocaleChanged: (callback) => {
		const handler = (_event, locale) => callback(locale);
		electron.ipcRenderer.on("locale:system-changed", handler);
		return () => {
			electron.ipcRenderer.removeListener("locale:system-changed", handler);
		};
	},
	runtimeConfig,
	testRuntimeConfig: (apiUrl) => electron.ipcRenderer.invoke("runtime-config:test", apiUrl),
	openRuntimeConfigEditor: () => electron.ipcRenderer.invoke("runtime-config:open-editor"),
	onRuntimeConfigEditorOpen: (callback) => subscribeToMainRendererChannel("runtime-config:edit", () => callback()),
	onRuntimeConfigReset: (callback) => {
		const listener = (_event, id) => {
			Promise.resolve().then(callback).then(() => electron.ipcRenderer.send("runtime-config:reset-result", {
				id,
				ok: true
			}), () => electron.ipcRenderer.send("runtime-config:reset-result", {
				id,
				ok: false
			}));
		};
		electron.ipcRenderer.on("runtime-config:reset", listener);
		return () => electron.ipcRenderer.removeListener("runtime-config:reset", listener);
	},
	saveRuntimeConfig: (input) => electron.ipcRenderer.invoke("runtime-config:save", input),
	deviceIdentity,
	windowContext,
	getLastFreeze: () => {
		try {
			return electron.ipcRenderer.sendSync("freeze:get-last");
		} catch {
			return null;
		}
	},
	ackFreeze: (ts) => electron.ipcRenderer.send("freeze:ack", ts),
	reportAuthSession: (userId) => electron.ipcRenderer.send(AUTH_SESSION_STATE_CHANNEL, userId),
	onAuthToken: (callback) => subscribeToMainRendererChannel("auth:token", callback),
	onAccountOpen: (callback) => subscribeToMainRendererChannel("account:open", callback),
	openAccount: (path) => electron.ipcRenderer.invoke("window:open-account", path),
	onInviteOpen: (callback) => subscribeToMainRendererChannel("invite:open", callback),
	openExternal: (url) => electron.ipcRenderer.invoke("shell:openExternal", url),
	downloadURL: (url) => electron.ipcRenderer.invoke("file:download-url", url),
	setImmersiveMode: (immersive) => electron.ipcRenderer.invoke("window:setImmersive", immersive),
	showNotification: (payload) => electron.ipcRenderer.send("notification:show", payload),
	setUnreadBadge: (count) => electron.ipcRenderer.send("badge:set", Math.max(0, Math.floor(count))),
	onInboxOpen: (callback) => subscribeToMainRendererChannel("inbox:open", callback),
	onNavigationGesture: (callback) => {
		const handler = (_event, gesture) => {
			if (isNavigationGesture(gesture)) callback(gesture);
		};
		electron.ipcRenderer.on(NAVIGATION_GESTURE_CHANNEL, handler);
		return () => {
			electron.ipcRenderer.removeListener(NAVIGATION_GESTURE_CHANNEL, handler);
		};
	},
	setRendererRouteContext: (context) => electron.ipcRenderer.send(RENDERER_ROUTE_CONTEXT_CHANNEL, context),
	pickDirectory: (defaultPath) => electron.ipcRenderer.invoke("local-directory:pick", defaultPath),
	validateLocalDirectory: (path) => electron.ipcRenderer.invoke("local-directory:validate", path),
	onCloseActiveTab: (callback) => {
		const handler = () => callback();
		electron.ipcRenderer.on("tab:close-active", handler);
		return () => {
			electron.ipcRenderer.removeListener("tab:close-active", handler);
		};
	},
	onOpenSettings: (callback) => subscribeToMainRendererChannel("settings:open", () => callback()),
	closeWindow: () => electron.ipcRenderer.send("window:close"),
	openIssueWindow: (request) => electron.ipcRenderer.invoke("window:open-issue", request)
};
var daemonAPI = {
	endInstallationSession: () => electron.ipcRenderer.invoke("daemon:end-installation-session"),
	getInstallationMetadata: () => electron.ipcRenderer.invoke("daemon:get-installation-metadata"),
	onInstallationMetadata: (callback) => {
		const handler = (_, value) => callback(value);
		electron.ipcRenderer.on("daemon:installation-metadata", handler);
		return () => electron.ipcRenderer.removeListener("daemon:installation-metadata", handler);
	},
	refreshManagedWorkspaces: () => electron.ipcRenderer.invoke("daemon:refresh-managed-workspaces"),
	start: () => electron.ipcRenderer.invoke("daemon:start"),
	stop: () => electron.ipcRenderer.invoke("daemon:stop"),
	restart: () => electron.ipcRenderer.invoke("daemon:restart"),
	getStatus: () => electron.ipcRenderer.invoke("daemon:get-status"),
	probeRuntimes: () => electron.ipcRenderer.invoke("daemon:probe-runtimes"),
	getHostName: () => electron.ipcRenderer.invoke("daemon:get-host-name"),
	onStatusChange: (callback) => {
		const handler = (_, status) => callback(status);
		electron.ipcRenderer.on("daemon:status", handler);
		return () => electron.ipcRenderer.removeListener("daemon:status", handler);
	},
	setTargetApiUrl: (url) => electron.ipcRenderer.invoke("daemon:set-target-api-url", url),
	syncToken: (token, userId) => electron.ipcRenderer.invoke("daemon:sync-token", token, userId),
	clearToken: () => electron.ipcRenderer.invoke("daemon:clear-token"),
	reauthenticate: (token, userId) => electron.ipcRenderer.invoke("daemon:reauthenticate", token, userId),
	getCliPath: () => electron.ipcRenderer.invoke("daemon:get-cli-path"),
	getPrefs: () => electron.ipcRenderer.invoke("daemon:get-prefs"),
	setPrefs: (prefs) => electron.ipcRenderer.invoke("daemon:set-prefs", prefs),
	autoStart: () => electron.ipcRenderer.invoke("daemon:auto-start"),
	retryInstall: () => electron.ipcRenderer.invoke("daemon:retry-install"),
	startLogStream: () => electron.ipcRenderer.send("daemon:start-log-stream"),
	stopLogStream: () => electron.ipcRenderer.send("daemon:stop-log-stream"),
	onLogLine: (callback) => {
		const handler = (_, line) => callback(line);
		electron.ipcRenderer.on("daemon:log-line", handler);
		return () => electron.ipcRenderer.removeListener("daemon:log-line", handler);
	},
	openLogFile: () => electron.ipcRenderer.invoke("daemon:open-log-file")
};
var updaterAPI = {
	onUpdateAvailable: (callback) => {
		const handler = (_, info) => callback(info);
		electron.ipcRenderer.on("updater:update-available", handler);
		return () => electron.ipcRenderer.removeListener("updater:update-available", handler);
	},
	onDownloadProgress: (callback) => {
		const handler = (_, progress) => callback(progress);
		electron.ipcRenderer.on("updater:download-progress", handler);
		return () => electron.ipcRenderer.removeListener("updater:download-progress", handler);
	},
	onUpdateDownloaded: (callback) => {
		const handler = (_, info) => callback(info);
		electron.ipcRenderer.on("updater:update-downloaded", handler);
		return () => electron.ipcRenderer.removeListener("updater:update-downloaded", handler);
	},
	downloadUpdate: () => electron.ipcRenderer.invoke("updater:download"),
	installUpdate: () => electron.ipcRenderer.invoke("updater:install"),
	getPreferences: () => electron.ipcRenderer.invoke("updater:get-preferences"),
	setAutomaticUpdates: (enabled) => electron.ipcRenderer.invoke("updater:set-automatic-updates", enabled),
	checkForUpdates: () => electron.ipcRenderer.invoke("updater:check")
};
var closeBehaviorAPI = {
	get: () => electron.ipcRenderer.invoke(CLOSE_BEHAVIOR_CHANNELS.get),
	set: (value) => electron.ipcRenderer.invoke(CLOSE_BEHAVIOR_CHANNELS.set, value),
	isTraySupported: () => electron.ipcRenderer.invoke(CLOSE_BEHAVIOR_CHANNELS.isTraySupported),
	acknowledge: (requestId) => electron.ipcRenderer.send(CLOSE_BEHAVIOR_CHANNELS.acknowledge, requestId),
	onPrompt: (handler) => {
		const listener = (_event, req) => handler(req);
		electron.ipcRenderer.on(CLOSE_BEHAVIOR_CHANNELS.prompt, listener);
		return () => {
			electron.ipcRenderer.removeListener(CLOSE_BEHAVIOR_CHANNELS.prompt, listener);
		};
	},
	respond: (requestId, result) => electron.ipcRenderer.send(CLOSE_BEHAVIOR_CHANNELS.respond, {
		requestId,
		action: result.action,
		remember: result.remember
	})
};
if (process.contextIsolated) {
	electron.contextBridge.exposeInMainWorld("electron", electronAPI);
	electron.contextBridge.exposeInMainWorld("desktopAPI", desktopAPI);
	electron.contextBridge.exposeInMainWorld("daemonAPI", daemonAPI);
	electron.contextBridge.exposeInMainWorld("updater", updaterAPI);
	electron.contextBridge.exposeInMainWorld("closeBehaviorAPI", closeBehaviorAPI);
} else {
	window.electron = electronAPI;
	window.desktopAPI = desktopAPI;
	window.daemonAPI = daemonAPI;
	window.updater = updaterAPI;
	window.closeBehaviorAPI = closeBehaviorAPI;
}
//#endregion
