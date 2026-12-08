#!/usr/bin/env node
// Discovery only: never rebuild native modules or download Electron headers.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { lstat, mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { arch, platform, release } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const target = { electronVersion: "43.9.1", platform: "win32", arch: "x64" };

async function fileEvidence(path) {
  const bytes = await readFile(path);
  return { path: await realpath(path), sha256: createHash("sha256").update(bytes).digest("hex") };
}

async function packageEvidence(path, expectedName) {
  const value = JSON.parse(await readFile(path, "utf8"));
  if (value.name !== expectedName || typeof value.version !== "string" || !value.version) {
    throw new Error(`Unknown package identity: ${path}`);
  }
  return { ...await fileEvidence(path), name: value.name, version: value.version };
}

export async function resolveRebuildDiscovery(appDir) {
  const desktopRequire = createRequire(resolve(appDir, "package.json"));
  const builderPath = desktopRequire.resolve("electron-builder/package.json");
  const appBuilderPath = createRequire(builderPath).resolve("app-builder-lib/package.json");
  // @electron/rebuild exports only its entry point, not package.json.
  const entry = createRequire(appBuilderPath).resolve("@electron/rebuild");
  const rebuildPath = resolve(dirname(entry), "../package.json");
  const rebuild = await packageEvidence(rebuildPath, "@electron/rebuild");
  if (rebuild.version !== "4.2.1") throw new Error("Re-review native discovery for this @electron/rebuild version");
  const implementation = resolve(dirname(entry), "rebuild.js");
  const { Rebuilder } = await import(pathToFileURL(implementation).href);
  if (typeof Rebuilder?.prototype?.modulesToRebuild !== "function") throw new Error("Unknown Rebuilder discovery API");
  return {
    Rebuilder,
    tools: {
      electron: await packageEvidence(desktopRequire.resolve("electron/package.json"), "electron"),
      electronBuilder: await packageEvidence(builderPath, "electron-builder"),
      appBuilder: await packageEvidence(appBuilderPath, "app-builder-lib"),
      rebuild,
      nodeGyp: await packageEvidence(createRequire(entry).resolve("node-gyp/package.json"), "node-gyp"),
    },
    implementation: await fileEvidence(implementation),
    builderOptionsImplementation: await fileEvidence(resolve(dirname(appBuilderPath), "out/util/yarn.js")),
  };
}

export async function discoverNativeDependencies({ Rebuilder, appDir, projectRoot }) {
  const options = {
    buildPath: await realpath(appDir), projectRootPath: await realpath(projectRoot),
    ...target, mode: "sequential", buildFromSource: false, disablePreGypCopy: true,
  };
  const rebuilder = new Rebuilder({ ...options, lifecycle: new EventEmitter() });
  const modules = await rebuilder.modulesToRebuild();
  if (!Array.isArray(modules) || modules.some((path) => typeof path !== "string" || !isAbsolute(path)) || rebuilder.buildPath !== options.buildPath) {
    throw new Error("Unknown modulesToRebuild result");
  }
  const moduleManifests = [];
  const nativeModules = [];
  // Match Rebuilder.rebuild(): production/optional candidates AND app root.
  // lstat/readFile additionally reject unreadable or dangling native entries;
  // existsSync alone would silently classify some filesystem errors as absent.
  for (const path of [...new Set([...modules, rebuilder.buildPath])]) {
    if (!(await stat(path)).isDirectory()) throw new Error(`Invalid module directory: ${path}`);
    const manifestPath = resolve(path, "package.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    if (typeof manifest.name !== "string" || !manifest.name) throw new Error(`Unknown module manifest: ${manifestPath}`);
    moduleManifests.push({ ...await fileEvidence(manifestPath), name: manifest.name, version: manifest.version ?? null });
    const bindingPath = resolve(path, "binding.gyp");
    try {
      await lstat(bindingPath);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    nativeModules.push({ modulePath: path, name: manifest.name, binding: await fileEvidence(bindingPath) });
  }
  return { options, modulesToRebuild: modules, moduleManifests, nativeModules };
}

export function assertNoNativeDependencies(discovery) {
  if (!Array.isArray(discovery?.modulesToRebuild) || !Array.isArray(discovery?.nativeModules)) {
    throw new Error("Native discovery is unknown");
  }
  if (discovery.nativeModules.length !== 0) throw new Error(`Native rebuild entry points found: ${discovery.nativeModules.length}`);
}

export async function writeWindowsDependencyProof(outputPath) {
  const report = {
    schemaVersion: 1, status: "failed", recordedAt: new Date().toISOString(), target,
    actual: { platform: process.platform, arch: process.arch, osPlatform: platform(), osArch: arch(), osRelease: release(), node: process.version },
    scope: "Electron production/optional native rebuild entry points; not a general security clearance",
  };
  try {
    if (process.platform !== "win32" || process.arch !== "x64" || platform() !== "win32" || arch() !== "x64") {
      throw new Error("Native Windows x64 runner required; cross-platform discovery is not acceptance evidence");
    }
    report.sourceSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
    if (!/^[a-f0-9]{40}$/.test(report.sourceSha) || process.env.GITHUB_SHA && report.sourceSha !== process.env.GITHUB_SHA) {
      throw new Error("Candidate source SHA mismatch");
    }
    report.pnpmVersion = execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "pnpm --version"], { encoding: "utf8" }).trim();
    const rootManifest = JSON.parse(await readFile(resolve(repoRoot, "package.json"), "utf8"));
    if (rootManifest.packageManager !== `pnpm@${report.pnpmVersion}`) throw new Error("Resolved pnpm does not match packageManager");
    report.inputs = await Promise.all([
      "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "apps/desktop/package.json",
      "apps/desktop/electron-builder.yml", "apps/desktop/scripts/windows-dependency-proof.mjs",
    ].map((path) => fileEvidence(resolve(repoRoot, path))));
    const appDir = resolve(repoRoot, "apps/desktop");
    const { Rebuilder, ...resolved } = await resolveRebuildDiscovery(appDir);
    Object.assign(report, resolved);
    if (report.tools.electron.version !== target.electronVersion) throw new Error("Resolved Electron version does not match acceptance target");
    report.discovery = await discoverNativeDependencies({ Rebuilder, appDir, projectRoot: repoRoot });
    if (report.discovery.modulesToRebuild.length === 0) throw new Error("Desktop production dependency discovery is unexpectedly empty");
    assertNoNativeDependencies(report.discovery);
    report.status = "passed";
  } catch (error) {
    report.error = error.message;
  }
  await mkdir(dirname(resolve(outputPath)), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  if (report.status !== "passed") throw new Error(report.error);
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: windows-dependency-proof.mjs REPORT.json");
    const report = await writeWindowsDependencyProof(process.argv[2]);
    console.log(`Windows native dependency proof: ${report.discovery.modulesToRebuild.length} candidates, ${report.discovery.nativeModules.length} native entry points`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
