import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { installImageBoundary } from "./release-image-test-helpers.mjs";
import { scratch, scripts, seed } from "./changelog-test-helpers.mjs";

const composeAvailable = spawnSync("docker", ["compose", "version"], { encoding: "utf8" }).status === 0;

test("self-host configuration forwards complete and partial platform install commands", { skip: !composeAvailable }, () => {
  const defaults = {
    MULTICA_CLI_INSTALL_COMMAND: "",
    MULTICA_CLI_INSTALL_COMMAND_WINDOWS: "",
    MULTICA_CLI_INSTALL_COMMAND_MACOS: "",
    MULTICA_CLI_INSTALL_COMMAND_LINUX: "",
  };
  const configured = {
    MULTICA_CLI_INSTALL_COMMAND: "curl -fsSL 'https://packages.internal/legacy.sh' | bash",
    MULTICA_CLI_INSTALL_COMMAND_WINDOWS: "irm 'https://packages.internal/install.ps1' | iex",
    MULTICA_CLI_INSTALL_COMMAND_MACOS: "curl -fsSL 'https://packages.internal/macos.sh' | bash",
    MULTICA_CLI_INSTALL_COMMAND_LINUX: "curl -fsSL 'https://packages.internal/linux.sh' | bash",
  };
  for (const settings of [defaults, configured, { ...defaults, MULTICA_CLI_INSTALL_COMMAND_WINDOWS: configured.MULTICA_CLI_INSTALL_COMMAND_WINDOWS }]) {
    const env = { ...process.env, JWT_SECRET: "fixture-secret", ...settings };
    const result = spawnSync("docker", ["compose", "--env-file", "/dev/null", "-f", resolve(scripts, "../docker-compose.selfhost.yml"), "config", "--format", "json"], { env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const actual = JSON.parse(result.stdout).services.backend.environment;
    for (const [name, expected] of Object.entries(settings)) assert.equal(actual[name], expected, name);
  }
});

test("self-host configuration keeps iterations workspace-owned and forwards administration settings", { skip: !composeAvailable }, () => {
  const defaults = { FF_PROJECTS_P1: "true", MULTICA_PLATFORM_ADMIN_ENABLED: "false", MULTICA_MANAGED_INSTALLATIONS_ENABLED: "false", MULTICA_DEPLOYMENT_ID: "" };
  for (const settings of [defaults, { ...defaults, FF_PROJECTS_P1: "false", MULTICA_PLATFORM_ADMIN_ENABLED: "true", MULTICA_MANAGED_INSTALLATIONS_ENABLED: "true", MULTICA_DEPLOYMENT_ID: "00000000-0000-4000-8000-000000000001" }]) {
    const env = { ...process.env, JWT_SECRET: "fixture-secret" };
    for (const name of Object.keys(defaults)) delete env[name];
    if (settings !== defaults) Object.assign(env, settings);
    env.FF_ITERATIONS_I1 = settings === defaults ? "false" : "true";
    const result = spawnSync("docker", ["compose", "--env-file", "/dev/null", "-f", resolve(scripts, "../docker-compose.selfhost.yml"), "config", "--format", "json"], { env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const actual = JSON.parse(result.stdout).services.backend.environment;
    for (const [name, expected] of Object.entries(settings)) assert.equal(actual[name], expected, name);
    assert.equal(actual.MULTICA_AUTH_MODE, env.MULTICA_AUTH_MODE || "legacy");
    assert.equal(Object.hasOwn(actual, "FF_ITERATIONS_I1"), false);
  }
});

test("self-host builds stamp both images with the selected version and default to dev", { skip: !composeAvailable }, async (t) => {
  for (const version of [undefined, "v0.4.45"]) {
    await t.test(version ?? "default dev", () => {
      const env = { ...process.env, JWT_SECRET: "fixture-secret", COMMIT: "legacy-short", MULTICA_BUILD_COMMIT: "a".repeat(40) };
      if (version === undefined) delete env.VERSION;
      else env.VERSION = version;
      const result = spawnSync("docker", [
        "compose", "--env-file", "/dev/null",
        "-f", resolve(scripts, "../docker-compose.selfhost.yml"),
        "-f", resolve(scripts, "../docker-compose.selfhost.build.yml"),
        "config", "--format", "json",
      ], { env, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      const { backend, frontend } = JSON.parse(result.stdout).services;
      assert.equal(frontend.build.args.MULTICA_BUILD_COMMIT, "a".repeat(40), "explicit full Web build identity stays separate from legacy backend stamp");
      const expected = version ?? "dev";
      assert.deepEqual({
        backendImage: backend.image,
        backendVersion: backend.build.args.VERSION,
        frontendImage: frontend.image,
        frontendVersion: frontend.build.args.NEXT_PUBLIC_APP_VERSION,
      }, {
        backendImage: `multica-backend:${expected}`,
        backendVersion: expected,
        frontendImage: `multica-web:${expected}`,
        frontendVersion: expected,
      });
    });
  }
});

function fixture(t) {
  const cwd = scratch(t);
  for (const directory of ["scripts", "bin", "docs", "server/internal/changelog/content"]) {
    mkdirSync(join(cwd, directory), { recursive: true });
  }
  for (const name of ["release-images.mjs", "release-registry.mjs", "offline-bundle.sh", "build-offline-upgrade.sh", "offline-upgrade.sh", "changelog-lib.mjs", "publish-changelog.mjs", "install-changelog.sh", "install-changelog.mjs", "initialize-platform-admin.sh", "admin-init-compose.mjs"]) {
    cpSync(join(scripts, name), join(cwd, "scripts", name));
  }
  for (const name of ["docker-compose.selfhost.yml", "docker-compose.selfhost.build.yml", "docker-compose.resource-publishing.yml", ".env.example"]) {
    cpSync(resolve(scripts, "..", name), join(cwd, name));
  }
  writeFileSync(join(cwd, "server/internal/changelog/content/changelog.json"), JSON.stringify(seed(), null, 2) + "\n");
  writeFileSync(join(cwd, "docs/offline-upgrade.zh-CN.md"), "Fixture upgrade guide\n");
  cpSync(resolve(scripts, "../docs/mcp-catalog-publishing.md"), join(cwd, "docs/mcp-catalog-publishing.md"));
  cpSync(resolve(scripts, "../docs/admin-resource-publishing.zh-CN.md"), join(cwd, "docs/admin-resource-publishing.zh-CN.md"));
  cpSync(resolve(scripts, "../docs/mcp-intranet-setup.md"), join(cwd, "docs/mcp-intranet-setup.md"));
  writeFileSync(join(cwd, ".env"), "VERSION=v0.0.1\nJWT_SECRET=private-build-host-secret\n");
  // Stub only Docker's external build/pull/save boundary. Return deliberately
  // unordered image names, as Compose does, and record no runtime secrets.
  writeFileSync(join(cwd, "bin/docker"), `#!${process.execPath}
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
appendFileSync(process.env.DOCKER_LOG, JSON.stringify({ args, version: process.env.VERSION, platform: process.env.DOCKER_DEFAULT_PLATFORM }) + '\\n');
if (args[0] === 'compose' && args.includes('version')) process.stdout.write('2.39.4\\n');
else if (args[0] === 'compose' && args.includes('port')) process.stdout.write('127.0.0.1:' + args.at(-1) + '\\n');
else if (args[0] === 'compose' && args.includes('up')) { /* No running containers in script tests. */ }
else if (args[0] === 'compose' && args.includes('config') && args.includes('--images')) {
  if (process.env.FAIL_CONFIG === '1') process.exit(23);
  process.stdout.write(['pgvector/pgvector:pg17', 'multica-web:' + process.env.VERSION, 'multica-backend:' + process.env.VERSION].join('\\n') + '\\n');
} else if (args[0] === 'compose' && args.includes('build')) {
  if (!process.env.CHANGELOG_ARTIFACT_PATH?.startsWith('.changelog-build/')) process.exit(24);
  writeFileSync(process.env.DOCKER_LOG + '.embedded', readFileSync(process.env.CHANGELOG_ARTIFACT_PATH));
} else if (args[0] === 'save') process.stdout.write(JSON.stringify(args.slice(3)));
else if (args[0] !== 'pull') process.exit(25);
`, { mode: 0o755 });
  const env = {
    ...process.env,
    PATH: `${join(cwd, "bin")}:${process.env.PATH}`,
    VERSION: "v0.4.45",
    COMMIT: "fixture",
    DOCKER_LOG: join(cwd, "docker.log"),
    JWT_SECRET: "private-build-host-secret",
  };
  return { cwd, env };
}

function bash({ cwd, env }, ...args) {
  return spawnSync("/bin/bash", args, { cwd, env, encoding: "utf8" });
}

function calls({ env }) {
  return readFileSync(env.DOCKER_LOG, "utf8").trim().split("\n").map(JSON.parse);
}

test("make selfhost-build defaults to dev and respects environment, command-line and env-file versions", async (t) => {
  const cases = [
    { name: "unspecified", expected: "dev" },
    { name: "environment", environment: "v0.4.45", expected: "v0.4.45" },
    { name: "command line", environment: "v0.4.43", envFile: "v0.4.44", argument: "v0.4.45", expected: "v0.4.45" },
    { name: "env file overrides environment", environment: "v0.4.44", envFile: "v0.4.45", expected: "v0.4.45" },
  ];
  for (const scenario of cases) {
    await t.test(scenario.name, (t) => {
      const f = fixture(t);
      cpSync(resolve(scripts, "../Makefile"), join(f.cwd, "Makefile"));
      cpSync(join(scripts, "selfhost-wait.sh"), join(f.cwd, "scripts/selfhost-wait.sh"));
      writeFileSync(join(f.cwd, "bin/curl"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      writeFileSync(join(f.cwd, ".env"), "JWT_SECRET=fixture-secret\n" + (scenario.envFile ? `VERSION=${scenario.envFile}\n` : ""));
      if (scenario.environment) f.env.VERSION = scenario.environment;
      else delete f.env.VERSION;
      const result = spawnSync("make", ["--no-print-directory", "selfhost-build", ...(scenario.argument ? [`VERSION=${scenario.argument}`] : [])], {
        cwd: f.cwd, env: f.env, encoding: "utf8",
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(calls(f).find(({ args }) => args.includes("up")).version, scenario.expected);
      assert.ok(result.stdout.includes(`Local tags: multica-backend:${scenario.expected} and multica-web:${scenario.expected}.`), result.stdout);
    });
  }
});

test("generic Makefile targets retain their inferred version", (t) => {
  const f = fixture(t);
  delete f.env.VERSION;
  cpSync(resolve(scripts, "../Makefile"), join(f.cwd, "Makefile"));
  writeFileSync(join(f.cwd, ".env"), "JWT_SECRET=fixture-secret\n");
  writeFileSync(join(f.cwd, "bin/git"), "#!/bin/sh\nprintf 'v0.4.44-1-gdeadbeef\\n'\n", { mode: 0o755 });
  const result = spawnSync("make", ["--no-print-directory", "-f", "Makefile", "-f", "-", "version-probe"], {
    cwd: f.cwd, env: f.env, encoding: "utf8", input: "version-probe:\n\t@printf '%s\\n' '$(VERSION)'\n",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "v0.4.44-1-gdeadbeef");
});

test("offline bundle saves its versioned build images and records the same identities beside the exact feed", (t) => {
  const f = fixture(t);
  const output = join(f.cwd, "bundle");
  const input = join(f.cwd, "release-changelog.json");
  const feed = seed();
  feed.releases[0].title = "Selected release feed";
  writeFileSync(input, JSON.stringify(feed, null, 2) + "\n");
  const built = bash(f, "scripts/offline-bundle.sh", "--output", output, "--platform", "linux/arm64", "--changelog", input);
  assert.equal(built.status, 0, built.stderr);
  const images = ["multica-backend:v0.4.45", "multica-web:v0.4.45", "pgvector/pgvector:pg17"];
  const manifest = readFileSync(join(output, "MANIFEST.txt"), "utf8");
  assert.match(manifest, /^version: {2}v0\.4\.45$/m);
  assert.match(manifest, /^platform: linux\/arm64$/m);
  assert.deepEqual(manifest.match(/^images:\n((?: {2}.+\n)+)/m)?.[1].trim().split("\n").map((line) => line.trim()), images);
  assert.deepEqual(JSON.parse(gunzipSync(readFileSync(join(output, "multica-images.tar.gz")))), images);
  const commands = calls(f);
  const build = commands.find(({ args }) => args[0] === "compose" && args.includes("build"));
  assert.equal(build.version, "v0.4.45");
  assert.equal(build.platform, "linux/arm64");
  assert.deepEqual(commands.find(({ args }) => args[0] === "save").args, ["save", "--platform", "linux/arm64", ...images]);
  assert.deepEqual(commands.find(({ args }) => args[0] === "pull").args, ["pull", "--platform", "linux/arm64", images[2]]);
  assert.equal(readFileSync(f.env.DOCKER_LOG + ".embedded", "utf8"), readFileSync(input, "utf8"));
  assert.equal(readFileSync(join(output, "changelog/changelog.json"), "utf8"), readFileSync(input, "utf8"));
  assert.match(readFileSync(join(output, "README.md"), "utf8"), /MULTICA_IMAGE_TAG=v0\.4\.45/);
  assert.equal(readFileSync(join(output, ".env.example"), "utf8"), readFileSync(join(f.cwd, ".env.example"), "utf8"));
  assert.equal(existsSync(join(output, ".env")), false);
  assert.deepEqual(readdirSync(join(output, "mcp-templates")), ["README.txt"]);
  assert.match(readFileSync(join(output, "mcp-templates/README.txt"), "utf8"), /docs\/mcp-catalog-publishing\.md/);
  assert.equal(readFileSync(join(output, "docs/mcp-catalog-publishing.md"), "utf8"), readFileSync(join(f.cwd, "docs/mcp-catalog-publishing.md"), "utf8"));
  assert.equal((built.stdout + built.stderr + manifest).includes(f.env.JWT_SECRET), false);
  assert.deepEqual(readdirSync(join(f.cwd, ".changelog-build")), []);
});

test("dry-run resolves the selected version without building, pulling or staging files", (t) => {
  const f = fixture(t);
  const output = join(f.cwd, "bundle");
  const result = bash(f, "scripts/offline-bundle.sh", "--output", output, "--dry-run");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /multica-backend:v0\.4\.45/);
  assert.match(result.stdout, /multica-web:v0\.4\.45/);
  assert.match(result.stdout, /linux\/amd64/);
  assert.equal(existsSync(output), false);
  assert.equal(existsSync(join(f.cwd, ".changelog-build")), false);
  assert.ok(calls(f).every(({ args }) => args[0] === "compose" && args.includes("config") && args.includes("--images")));
});

test("failed image resolution stops before any build or output is staged", (t) => {
  const f = fixture(t);
  f.env.FAIL_CONFIG = "1";
  const output = join(f.cwd, "bundle");
  const result = bash(f, "scripts/offline-bundle.sh", "--output", output);
  assert.notEqual(result.status, 0);
  assert.equal(existsSync(output), false);
  assert.ok(calls(f).every(({ args }) => args.includes("config")));
});

test("upgrade wrapper freezes its inferred version for the child build and archive", (t) => {
  const f = fixture(t);
  delete f.env.VERSION;
  // Simulate the checkout changing between wrapper and child invocations. The
  // child must receive the already selected version instead of deriving again.
  writeFileSync(join(f.cwd, "bin/git"), `#!${process.execPath}
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const counter = process.env.DOCKER_LOG + '.describe-count';
if (process.argv[2] === 'describe') {
  const count = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) : 0;
  writeFileSync(counter, String(count + 1));
  process.stdout.write(count === 0 ? 'v0.4.45\\n' : 'v0.4.46\\n');
} else if (process.argv[2] === 'rev-parse') process.stdout.write('fixture\\n');
else process.exit(26);
`, { mode: 0o755 });
  const result = bash(f, "scripts/build-offline-upgrade.sh", "--output", "upgrade");
  assert.equal(result.status, 0, result.stderr);
  const name = "multica-server-upgrade-v0.4.45-linux-amd64";
  const packageDir = join(f.cwd, "upgrade", name);
  assert.ok(existsSync(`${packageDir}.tar.gz`));
  assert.ok(existsSync(`${packageDir}.tar.gz.sha256`));
  assert.match(readFileSync(join(packageDir, "MANIFEST.txt"), "utf8"), /^version: {2}v0\.4\.45$/m);
  assert.equal(calls(f).find(({ args }) => args.includes("build")).version, "v0.4.45");
  assert.equal(readFileSync(f.env.DOCKER_LOG + ".describe-count", "utf8"), "1");
});

test("bundles never copy private administrator credentials from the checkout", (t) => {
  const f = fixture(t);
  const privateNames = ["admin-initial-password.txt", ".admin-initial-password.fixture", ".admin-initialization-compose.fixture"];
  for (const name of privateNames) writeFileSync(join(f.cwd, name), "private-generated-password");
  const result = bash(f, "scripts/build-offline-upgrade.sh", "--output", "upgrade");
  assert.equal(result.status, 0, result.stderr);
  const archive = join(f.cwd, "upgrade/multica-server-upgrade-v0.4.45-linux-amd64.tar.gz");
  const listing = spawnSync("tar", ["-tzf", archive], { encoding: "utf8" });
  assert.equal(listing.status, 0, listing.stderr);
  for (const name of privateNames) assert.equal(listing.stdout.includes(name), false);
  assert.equal((result.stdout + result.stderr).includes("private-generated-password"), false);
  for (const file of ["initialize-platform-admin.sh", "scripts/admin-init-compose.mjs"]) assert.ok(listing.stdout.includes(file));
});

test("reused build directories reject private initialization files before deleting or building", async (t) => {
  for (const script of ["offline-bundle.sh", "build-offline-upgrade.sh"]) {
    for (const name of ["admin-initial-password.txt", ".admin-initial-password.fixture", ".admin-initialization-compose.fixture"]) {
      await t.test(`${script}: ${name}`, (t) => {
        const f = fixture(t);
        const output = join(f.cwd, "output");
        const packageDir = script === "offline-bundle.sh" ? output : join(output, "multica-server-upgrade-v0.4.45-linux-amd64");
        mkdirSync(join(packageDir, "nested"), { recursive: true });
        const file = join(packageDir, "nested", name);
        writeFileSync(file, "existing-private-file");
        const result = bash(f, `scripts/${script}`, "--output", output);
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /private administrator initialization files/);
        assert.equal(readFileSync(file, "utf8"), "existing-private-file");
        assert.equal(existsSync(packageDir + ".tar.gz"), false);
        const commands = existsSync(f.env.DOCKER_LOG) ? calls(f) : [];
        assert.equal(commands.some(({ args }) => args.includes("build") || args.includes("save") || args.includes("pull")), false);
      });
    }
  }
});

test("git and Docker exclusions cover initial credentials and both staging prefixes at every depth", () => {
  const names = ["admin-initial-password.txt", ".admin-initial-password.fixture", ".admin-initialization-compose.fixture"];
  const paths = names.flatMap((name) => [name, `nested/deployment/${name}`]);
  const checked = spawnSync("git", ["check-ignore", "--no-index", "--stdin"], { cwd: resolve(scripts, ".."), input: paths.join("\n") + "\n", encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr);
  assert.deepEqual(checked.stdout.trim().split("\n"), paths);
  const dockerRules = readFileSync(resolve(scripts, "../.dockerignore"), "utf8").split("\n");
  for (const pattern of ["**/admin-initial-password.txt", "**/.admin-initial-password.*", "**/.admin-initialization-compose.*"]) assert.ok(dockerRules.includes(pattern), `missing recursive Docker exclusion: ${pattern}`);
});

test("a symlinked bundle output cannot bypass private-file checks", (t) => {
  const f = fixture(t);
  const deployment = join(f.cwd, "deployed");
  mkdirSync(deployment);
  const credentials = join(deployment, "admin-initial-password.txt");
  writeFileSync(credentials, "private-initial-password");
  const output = join(f.cwd, "bundle");
  symlinkSync(deployment, output, "dir");
  const result = bash(f, "scripts/offline-bundle.sh", "--output", output);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /private administrator initialization files/);
  assert.equal(readFileSync(credentials, "utf8"), "private-initial-password");
  assert.equal(calls(f).some(({ args }) => args.includes("build") || args.includes("save")), false);
});


test("prebuilt upgrade consumes exact digests without builds and preserves both manual copies", (t) => {
  const f = fixture(t);
  const args = installImageBoundary(f);
  const result = bash(f, "scripts/build-offline-upgrade.sh", "--output", "prebuilt", ...args);
  assert.equal(result.status, 0, result.stderr);
  const dir = join(f.cwd, "prebuilt/multica-server-upgrade-v0.4.45-linux-amd64");
  const evidence = JSON.parse(readFileSync(join(dir, "image-provenance.json")));
  assert.equal(evidence.commit, f.env.COMMIT);
  assert.equal(evidence.images.backend.ref, args[1]);
  assert.equal(evidence.images.web.ref, args[3]);
  assert.equal(evidence.images.database.ref, args[5]);
  const commands = calls(f);
  assert.equal(commands.some(({ args }) => args.includes("build")), false);
  assert.equal(commands.filter(({ args }) => args[0] === "pull").length, 3);
  assert.equal(commands.filter(({ args }) => args[0] === "tag").length, 3);
  assert.deepEqual(commands.find(({ args }) => args[0] === "save").args.slice(3), Object.values(evidence.aliases));
  for (const name of ["README.md", "操作文档.md"]) assert.deepEqual(readFileSync(join(dir, name)), readFileSync(join(f.cwd, "docs/offline-upgrade.zh-CN.md")));
});

test("prebuilt mismatch cannot tag or save images", async (t) => {
  for (const mismatch of ["platform", "binary-version", "binary-commit", "backend-feed", "version", "commit", "web-feed", "build-id", "compiled-version"]) await t.test(mismatch, (t) => {
    const f = fixture(t);
    const args = installImageBoundary(f);
    f.env.IMAGE_MISMATCH = mismatch;
    const result = bash(f, "scripts/offline-bundle.sh", "--output", "prebuilt", ...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /differs/);
    assert.equal(calls(f).some(({ args }) => ["tag", "save"].includes(args[0]) || args.includes("build")), false);
  });
});

test("prebuilt requires explicit version, full source, all immutable refs and explicit feed", async (t) => {
  for (const field of ["version", "commit", "database", "feed", "mutable", "arm64"]) await t.test(field, (t) => {
    const f = fixture(t);
    let args = installImageBoundary(f);
    if (field === "version") delete f.env.VERSION;
    if (field === "commit") f.env.COMMIT = "short";
    if (field === "database") args.splice(4, 2);
    if (field === "feed") args.splice(6, 2);
    if (field === "mutable") args[1] = "ghcr.io/example/backend:latest";
    if (field === "arm64") args.push("--platform", "linux/arm64");
    const result = bash(f, "scripts/offline-bundle.sh", "--output", "prebuilt", ...args);
    assert.notEqual(result.status, 0);
    const commands = existsSync(f.env.DOCKER_LOG) ? calls(f) : [];
    assert.equal(commands.some(({ args }) => ["pull", "tag", "save"].includes(args[0]) || args.includes("build")), false);
  });
});
