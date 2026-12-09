import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const desktop = createRequire(join(root, "apps/desktop/package.json"));
const mobile = createRequire(join(root, "apps/mobile/package.json"));
const dependency = (parent, name) => createRequire(parent.resolve(name));
const builder = dependency(dependency(desktop, "electron-builder"), "app-builder-lib");
const expo = dependency(dependency(mobile, "expo"), "@expo/cli");
const native = dependency(mobile, "react-native");

function packageRoot(parent, name) {
  let directory = dirname(parent.resolve(name));
  while (dirname(directory) !== directory) {
    const manifest = join(directory, "package.json");
    if (existsSync(manifest) && JSON.parse(readFileSync(manifest, "utf8")).name === name) return directory;
    directory = dirname(directory);
  }
  throw new Error(`Cannot locate ${name}`);
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "multica-dependency-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

const temp = dependency(
  dependency(dependency(builder, "electron-builder-squirrel-windows"), "electron-winstaller"),
  "temp",
);
const browserLauncher = dependency(dependency(expo, "@react-native/dev-middleware"), "chromium-edge-launcher");

for (const [version, parent] of [["2.6.3", temp], ["3.0.2", browserLauncher]]) {
  test(`rimraf ${version} retains callback, sync, no-match and error behavior with patched glob`, async (t) => {
    const rimraf = parent("rimraf");
    const rimrafRequire = dependency(parent, "rimraf");
    assert.equal(rimrafRequire("glob/package.json").version, "14.0.8");
    const directory = await fixture(t);
    const pattern = (...parts) => join(directory, ...parts).replaceAll("\\", "/");
    await mkdir(join(directory, "async"));
    await writeFile(join(directory, "async", "remove.txt"), "remove");
    await writeFile(join(directory, "async", "keep.md"), "keep");
    await new Promise((resolve, reject) => rimraf(pattern("async", "*.txt"), (error) => error ? reject(error) : resolve()));
    assert.equal(existsSync(join(directory, "async", "remove.txt")), false);
    assert.equal(await readFile(join(directory, "async", "keep.md"), "utf8"), "keep");
    await new Promise((resolve, reject) => rimraf(pattern("missing-*.txt"), (error) => error ? reject(error) : resolve()));
    await writeFile(join(directory, "sync.txt"), "remove");
    rimraf.sync(pattern("*.txt"));
    assert.equal(existsSync(join(directory, "sync.txt")), false);
    await writeFile(join(directory, "a"), "remove");
    await writeFile(join(directory, "b"), "remove");
    await new Promise((resolve, reject) => rimraf(pattern("{a,b}"), (error) => error ? reject(error) : resolve()));
    assert.equal(existsSync(join(directory, "a")), false);
    assert.equal(existsSync(join(directory, "b")), false);
    await writeFile(join(directory, "c"), "remove");
    await writeFile(join(directory, "d"), "remove");
    rimraf.sync(pattern("{c,d}"));
    assert.equal(existsSync(join(directory, "c")), false);
    assert.equal(existsSync(join(directory, "d")), false);
    const failure = Object.assign(new Error("fixture refusal"), { code: "EIO" });
    await assert.rejects(new Promise((resolve, reject) => rimraf(join(directory, "async", "keep.md"), {
      disableGlob: true,
      unlink: (_path, callback) => callback(failure),
    }, (error) => error ? reject(error) : resolve())), /fixture refusal/);
    assert.throws(() => rimraf.sync(join(directory, "async", "keep.md"), {
      disableGlob: true,
      unlinkSync: () => { throw failure; },
    }), /fixture refusal/);
    await new Promise((resolve, reject) => rimraf(join(directory, "async", "keep.md"), (error) => error ? reject(error) : resolve()));
    assert.equal(existsSync(join(directory, "async", "keep.md")), false);
  });
}

test("Expo Router retains CommonJS query-string parsing with the patched ESM decoder", () => {
  const router = dependency(mobile, "expo-router");
  const query = router("query-string");
  const decoder = dependency(router, "query-string")("decode-uri-component");
  assert.equal(typeof decoder.default, "function");
  assert.equal(decoder.default("%E4%B8%AD%E6%96%87"), "中文");
  assert.deepEqual({ ...query.parse("label=%E4%B8%AD%E6%96%87&bad=%E0%A4%A&key=a&key=b") }, {
    bad: "%E0%A4%A", key: ["a", "b"], label: "中文",
  });
  assert.equal(query.stringify({ z: "中文", a: "a b" }, { sort: false }), "z=%E4%B8%AD%E6%96%87&a=a%20b");
  assert.equal(query.parse(`value=${"%E0%A4".repeat(5000)}`).value, "%E0%A4".repeat(5000));
});

test("builder archive APIs preserve tar and ASAR roundtrips after security updates", async (t) => {
  const directory = await fixture(t);
  const source = join(directory, "source");
  const output = join(directory, "output");
  await mkdir(source);
  await mkdir(output);
  await writeFile(join(source, "message.txt"), "Multica 中文\n");
  const tar = builder("tar");
  assert.match(builder("tar/package.json").version, /^8\./);
  const archive = join(directory, "fixture.tar");
  await tar.create({ file: archive, cwd: source, portable: true }, ["message.txt"]);
  await tar.extract({ file: archive, cwd: output });
  assert.equal(await readFile(join(output, "message.txt"), "utf8"), "Multica 中文\n");

  const asar = await import(pathToFileURL(builder.resolve("@electron/asar")).href);
  const asarPath = join(directory, "fixture.asar");
  await asar.createPackage(source, asarPath);
  assert.equal(asar.extractFile(asarPath, "message.txt").toString(), "Multica 中文\n");
  // Electron Builder uses the stream API rather than createPackage.
  const builderRoot = packageRoot(dependency(desktop, "electron-builder"), "app-builder-lib");
  const { AsarPackager } = builder(join(builderRoot, "out/asar/asarUtil.js"));
  const packager = new AsarPackager({}, { resourcePath: directory });
  await packager.executeElectronAsar([{
    path: "message.txt",
    type: "file",
    stat: { size: Buffer.byteLength("Multica 中文\n"), mode: 0o644 },
    streamGenerator: () => Readable.from(["Multica 中文\n"]),
  }]);
  assert.equal(asar.extractFile(join(directory, "app.asar"), "message.txt").toString(), "Multica 中文\n");
});

test("patched glob preserves exclusion roots containing braces for real consumers", async (t) => {
  const directory = join(await fixture(t), "root{7,8}");
  await mkdir(directory);
  await writeFile(join(directory, "keep.js"), "export {}");
  await writeFile(join(directory, "secret.js"), "secret");
  const glob = expo("glob");
  const options = { cwd: directory, root: directory, ignore: ["/secret.js"] };
  assert.deepEqual(await glob.glob("*.js", options), ["keep.js"]);
  assert.deepEqual(glob.globSync("*.js", options), ["keep.js"]);

  const nativeGlob = native("glob");
  assert.deepEqual(nativeGlob.sync("*.js", options), ["keep.js"]);
  const codegen = createRequire(native.resolve("@react-native/codegen/package.json"));
  assert.deepEqual(codegen("glob").sync("*.js", options), ["keep.js"]);
});

test("coverage exclusion class retains synchronous and asynchronous file selection", async (t) => {
  const directory = await fixture(t);
  await writeFile(join(directory, "keep.js"), "export {}");
  await writeFile(join(directory, "skip.test.js"), "export {}");
  const instrumenter = dependency(dependency(native, "babel-jest"), "babel-plugin-istanbul");
  const TestExclude = instrumenter("test-exclude");
  const filter = new TestExclude({ cwd: directory, include: ["**/*.js"], exclude: ["**/*.test.js"] });
  assert.equal(filter.shouldInstrument(join(directory, "keep.js")), true);
  assert.equal(filter.shouldInstrument(join(directory, "skip.test.js")), false);
  assert.deepEqual(filter.globSync(), ["keep.js"]);
  assert.deepEqual(await filter.glob(), ["keep.js"]);
});

test("Expo plugin schemas still reject malformed data with Zod 4", () => {
  const cliRoot = packageRoot(dependency(mobile, "expo"), "@expo/cli");
  const { PluginSchema, DevToolsPluginOutputSchema } = expo(join(cliRoot, "build/src/start/server/DevToolsPlugin.schema.js"));
  const { createMCPDevToolsExtensionSchema } = expo(join(cliRoot, "build/src/start/server/createMCPDevToolsExtensionSchema.js"));
  const plugin = {
    packageName: "fixture", packageRoot: "/fixture",
    cliExtensions: {
      description: "Fixture commands", entryPoint: "index.js",
      commands: [{ name: "inspect", title: "Inspect", environments: ["cli", "mcp"], parameters: [{ name: "path", type: "text" }] }],
    },
  };
  assert.equal(PluginSchema.safeParse(plugin).success, true);
  assert.equal(PluginSchema.safeParse({ ...plugin, packageName: "" }).success, false);
  assert.equal(DevToolsPluginOutputSchema.safeParse([{ type: "text", text: "ready", level: "info" }]).success, true);
  assert.equal(DevToolsPluginOutputSchema.safeParse([{ type: "image", url: "invalid" }]).success, false);
  const schema = createMCPDevToolsExtensionSchema(plugin);
  assert.equal(schema.safeParse({ command: "inspect", path: "src" }).success, true);
  assert.equal(schema.safeParse({ command: "unknown" }).success, false);
  assert.equal(schema.safeParse({ command: "inspect", injected: true }).success, false);
});

test("Metro asset parsing keeps common image support without vulnerable image-size", () => {
  const metro = dependency(dependency(native, "@react-native/community-cli-plugin"), "metro");
  assert.equal(metro("metro/package.json").version, "0.83.8");
  const { getAssetSize } = metro("metro/private/Assets");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1WQAAAAASUVORK5CYII=", "base64");
  assert.deepEqual(getAssetSize("png", png, "fixture.png"), { width: 1, height: 1 });
  assert.equal(getAssetSize("txt", Buffer.from("text"), "fixture.txt"), null);
  assert.throws(() => getAssetSize("png", Buffer.alloc(0), "empty.png"), /empty/);
});
