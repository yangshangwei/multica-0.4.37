import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { assertNoNativeDependencies, discoverNativeDependencies, resolveRebuildDiscovery, writeWindowsDependencyProof } from "./windows-dependency-proof.mjs";

const { Rebuilder } = await resolveRebuildDiscovery(fileURLToPath(new URL("..", import.meta.url)));

async function fixture(t, { native = false, rootNative = false } = {}) {
  const root = await mkdtemp(join(tmpdir(), "windows-native-proof-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const manifests = {
    "package.json": { name: "fixture", version: "1.0.0", dependencies: { plain: "1.0.0" }, optionalDependencies: { "@fixture/optional": "1.0.0" }, devDependencies: { "dev-native": "1.0.0" } },
    "node_modules/plain/package.json": { name: "plain", version: "1.0.0", dependencies: { nested: "1.0.0" } },
    "node_modules/plain/node_modules/nested/package.json": { name: "nested", version: "1.0.0" },
    "node_modules/@fixture/optional/package.json": { name: "@fixture/optional", version: "1.0.0" },
    "node_modules/dev-native/package.json": { name: "dev-native", version: "1.0.0" },
  };
  for (const [path, manifest] of Object.entries(manifests)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), JSON.stringify(manifest));
  }
  await writeFile(join(root, "node_modules/dev-native/binding.gyp"), "{}");
  if (native) {
    await writeFile(join(root, "node_modules/plain/node_modules/nested/binding.gyp"), "{}");
    await writeFile(join(root, "node_modules/@fixture/optional/binding.gyp"), "{}");
  }
  if (rootNative) await writeFile(join(root, "binding.gyp"), "{}");
  return root;
}

test("actual Rebuilder discovery keeps ordinary candidates and excludes development-only native modules", async (t) => {
  const root = await fixture(t);
  const result = await discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root });
  assert.equal(result.modulesToRebuild.length, 3);
  assert.deepEqual(result.moduleManifests.map((item) => item.name).sort(), ["@fixture/optional", "fixture", "nested", "plain"]);
  assert.deepEqual(result.nativeModules, []);
  assert.equal(result.options.electronVersion, "43.9.1");
  assert.equal(result.options.platform, "win32");
  assert.equal(result.options.arch, "x64");
  assertNoNativeDependencies(result);
});

test("actual discovery reports every transitive and optional native binding before refusing", async (t) => {
  const root = await fixture(t, { native: true });
  const result = await discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root });
  assert.deepEqual(result.nativeModules.map((item) => item.name).sort(), ["@fixture/optional", "nested"]);
  for (const item of result.nativeModules) {
    assert.match(item.binding.sha256, /^[a-f0-9]{64}$/);
    assert.equal(await readFile(item.binding.path, "utf8"), "{}");
  }
  assert.throws(() => assertNoNativeDependencies(result), /Native rebuild entry points found: 2/);
});

test("application root binding.gyp is included in the native inventory", async (t) => {
  const root = await fixture(t, { rootNative: true });
  const result = await discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root });
  assert.deepEqual(result.nativeModules.map((item) => item.name), ["fixture"]);
  assert.throws(() => assertNoNativeDependencies(result), /Native rebuild entry points/);
});

test("unreadable native entry and malformed module manifest fail closed", async (t) => {
  const root = await fixture(t);
  const binding = join(root, "node_modules/plain/binding.gyp");
  await mkdir(binding);
  await assert.rejects(discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root }));
  await rm(binding, { recursive: true });
  await writeFile(join(root, "node_modules/plain/package.json"), "invalid json");
  await assert.rejects(discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root }));
});

test("linked native dependencies resolve to their actual package paths", async (t) => {
  const root = await fixture(t);
  const linked = join(root, "linked-package");
  await mkdir(linked);
  await writeFile(join(linked, "package.json"), JSON.stringify({ name: "plain", version: "1.0.0" }));
  await writeFile(join(linked, "binding.gyp"), "{}");
  await rm(join(root, "node_modules/plain"), { recursive: true });
  await symlink(linked, join(root, "node_modules/plain"), "junction");
  const result = await discoverNativeDependencies({ Rebuilder, appDir: root, projectRoot: root });
  assert.equal(result.nativeModules.length, 1);
  assert.equal(result.nativeModules[0].modulePath, realpathSync.native(linked));
});

test("unknown discovery result is never treated as zero native modules", async (t) => {
  const root = await fixture(t);
  class UnknownRebuilder {
    constructor(options) { this.buildPath = options.buildPath; }
    async modulesToRebuild() { return undefined; }
  }
  await assert.rejects(discoverNativeDependencies({ Rebuilder: UnknownRebuilder, appDir: root, projectRoot: root }), /Unknown modulesToRebuild/);
  assert.throws(() => assertNoNativeDependencies({}), /unknown/);
});

test("native proof refuses a foreign host and writes its actual platform", { skip: process.platform === "win32" && process.arch === "x64" ? "Foreign-host refusal only applies outside the target runner" : false }, async (t) => {
  const root = await fixture(t);
  const output = join(root, "proof.json");
  await assert.rejects(writeWindowsDependencyProof(output), /Native Windows x64 runner required/);
  const report = JSON.parse(await readFile(output, "utf8"));
  assert.equal(report.status, "failed");
  assert.equal(report.actual.platform, process.platform);
  assert.equal(report.actual.arch, process.arch);
  assert.equal(report.discovery, undefined);
});
