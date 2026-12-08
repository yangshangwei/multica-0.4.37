import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { URL } from "node:url";
import { compileFunction } from "node:vm";
// eslint-disable-next-line import-x/no-extraneous-dependencies -- This Node test uses the declared TypeScript devDependency to load its TS fixture.
import ts from "typescript";

function load(filename, dependencies) {
  const source = readFileSync(new URL(filename, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  compileFunction(code, ["exports", "require", "process"])(exports, name => {
    assert(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  }, { env: { GIT_DIR: "/foreign/git", GIT_CONFIG_COUNT: "1", PATH: "/synthetic/bin" } });
  return exports;
}

const allocation = load("./collaboration-conversion-allocation.ts", {});
const oldCommit = "1a97d18fd661001a9ef2cfffb0b33df922994456";
const newCommit = "2".repeat(40);
const oldDatabase = "multica_dispatch_compat_old_current_01";
const newDatabase = "multica_dispatch_compat_new_current_01";
const valid = {
  DISPATCH_COMPAT_OLD_DATABASE: oldDatabase, DISPATCH_COMPAT_NEW_DATABASE: newDatabase,
  DISPATCH_COMPAT_OLD_API: "http://127.0.0.1:23001", DISPATCH_COMPAT_NEW_API: "http://127.0.0.1:23002",
  DISPATCH_COMPAT_OLD_WEB: "http://127.0.0.1:23003", DISPATCH_COMPAT_NEW_WEB: "http://127.0.0.1:23004",
  DISPATCH_COMPAT_OLD_SOURCE_ROOT: "/sources/old", DISPATCH_COMPAT_NEW_SOURCE_ROOT: "/sources/new",
  DISPATCH_COMPAT_NEW_COMMIT: newCommit,
  DISPATCH_E2E_DATABASE: oldDatabase, TASK_DATABASE_NAME: oldDatabase, POSTGRES_DB: oldDatabase,
  E2E_PASSWORD_AUTH: "1", MULTICA_AUTH_MODE: "password",
  DATABASE_URL: `postgres://fixture:synthetic@127.0.0.1:26001/${oldDatabase}`,
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:23001", PLAYWRIGHT_BASE_URL: "http://127.0.0.1:23004",
};

function helper(changes = {}) {
  const gitCalls = [];
  const exports = load("./collaboration-conversion-compatibility.ts", {
    "./collaboration-conversion-allocation": allocation,
    "node:path": path,
    "node:fs": {
      realpathSync: value => value,
      existsSync: () => changes.graft ?? false,
      readFileSync: () => "legacy graft entry",
    },
    "node:child_process": { execFileSync: (binary, args, options) => {
      assert.equal(binary, "git");
      assert(args.includes("--no-replace-objects"));
      assert.equal(options.env.GIT_DIR, undefined);
      assert.equal(options.env.GIT_CONFIG_COUNT, undefined);
      assert.equal(options.env.GIT_NO_REPLACE_OBJECTS, "1");
      gitCalls.push(args);
      if (args.includes("--show-toplevel")) return changes.foreignRoot ?? options.cwd;
      if (args.includes("--git-path")) return "/synthetic/info/grafts";
      if (args.includes("HEAD") && args.includes("rev-parse")) {
        return options.cwd === "/sources/old" ? changes.oldCommit ?? oldCommit : changes.newCommit ?? newCommit;
      }
      if (args.includes("diff") && changes.dirty) throw new Error("dirty checkout");
      if (args.includes("ls-files")) return changes.untracked ?? "";
      return "";
    } },
  });
  return { ...exports, gitCalls };
}

test("current allocations select the opposite client without historical ports or database names", () => {
  const { compatibilityAllocation } = helper();
  assert.deepEqual(compatibilityAllocation(valid, "old"), {
    database: oldDatabase, apiURL: valid.DISPATCH_COMPAT_OLD_API, webURL: valid.DISPATCH_COMPAT_NEW_WEB,
    oldSource: valid.DISPATCH_COMPAT_OLD_SOURCE_ROOT, newSource: valid.DISPATCH_COMPAT_NEW_SOURCE_ROOT, newCommit,
  });
  const next = compatibilityAllocation({ ...valid,
    DISPATCH_E2E_DATABASE: newDatabase, TASK_DATABASE_NAME: newDatabase, POSTGRES_DB: newDatabase,
    DATABASE_URL: `postgres://fixture@localhost:26001/${newDatabase}`,
    NEXT_PUBLIC_API_URL: valid.DISPATCH_COMPAT_NEW_API, PLAYWRIGHT_BASE_URL: valid.DISPATCH_COMPAT_OLD_WEB,
  }, "new");
  assert.equal(next.database, newDatabase);
  assert.equal(next.apiURL, valid.DISPATCH_COMPAT_NEW_API);
  assert.equal(next.webURL, valid.DISPATCH_COMPAT_OLD_WEB);
});

for (const [name, changes] of [
  ["missing old allocation", { DISPATCH_COMPAT_OLD_DATABASE: undefined }],
  ["unrelated database", { DISPATCH_COMPAT_OLD_DATABASE: "multica_dispatch_other" }],
  ["crossed databases", { DISPATCH_COMPAT_OLD_DATABASE: newDatabase }],
  ["foreign PostgreSQL configuration", { POSTGRES_DB: "other" }],
  ["foreign task configuration", { TASK_DATABASE_NAME: "other" }],
  ["missing explicit dispatch allocation", { DISPATCH_E2E_DATABASE: undefined }],
  ["database URL mismatch", { DATABASE_URL: `postgres://localhost/${newDatabase}` }],
  ["database query override", { DATABASE_URL: `${valid.DATABASE_URL}?host=foreign.example` }],
  ["remote PostgreSQL", { DATABASE_URL: `postgres://foreign.example/${oldDatabase}` }],
  ["legacy authentication", { MULTICA_AUTH_MODE: "legacy" }],
  ["missing password opt-in", { E2E_PASSWORD_AUTH: "0" }],
  ["missing new API", { DISPATCH_COMPAT_NEW_API: undefined }],
  ["remote API", { DISPATCH_COMPAT_NEW_API: "http://foreign.example:23002" }],
  ["credential-bearing API", { DISPATCH_COMPAT_NEW_API: "http://user:secret@127.0.0.1:23002" }],
  ["API path", { DISPATCH_COMPAT_NEW_API: "http://127.0.0.1:23002/other" }],
  ["API query", { DISPATCH_COMPAT_NEW_API: "http://127.0.0.1:23002/?foreign=1" }],
  ["API fragment", { DISPATCH_COMPAT_NEW_API: "http://127.0.0.1:23002/#foreign" }],
  ["port zero", { DISPATCH_COMPAT_NEW_API: "http://127.0.0.1:0" }],
  ["reused API listener", { DISPATCH_COMPAT_NEW_API: "http://localhost:23001" }],
  ["reused Web listener", { DISPATCH_COMPAT_OLD_WEB: valid.DISPATCH_COMPAT_NEW_WEB }],
  ["API/Web listener overlap", { DISPATCH_COMPAT_NEW_WEB: valid.DISPATCH_COMPAT_OLD_API }],
  ["wrong selected API", { NEXT_PUBLIC_API_URL: valid.DISPATCH_COMPAT_NEW_API }],
  ["wrong selected client", { PLAYWRIGHT_BASE_URL: valid.DISPATCH_COMPAT_OLD_WEB }],
  ["relative baseline checkout", { DISPATCH_COMPAT_OLD_SOURCE_ROOT: "../old" }],
  ["missing candidate checkout", { DISPATCH_COMPAT_NEW_SOURCE_ROOT: undefined }],
  ["identical checkouts", { DISPATCH_COMPAT_NEW_SOURCE_ROOT: valid.DISPATCH_COMPAT_OLD_SOURCE_ROOT }],
  ["short candidate identity", { DISPATCH_COMPAT_NEW_COMMIT: newCommit.slice(0, 7) }],
  ["candidate equals baseline", { DISPATCH_COMPAT_NEW_COMMIT: oldCommit }],
]) {
  test(`refuses ${name} before any source or database access`, () => {
    const subject = helper();
    assert.throws(() => subject.compatibilityAllocation({ ...valid, ...changes }, "old"));
    assert.equal(subject.gitCalls.length, 0);
  });
}

test("verifies both real checkout identities with Git environment overrides removed", () => {
  const subject = helper();
  subject.assertCompatibilitySources(subject.compatibilityAllocation(valid, "old"), "/sources/new");
  assert(subject.gitCalls.length > 0);
});

for (const [name, changes] of [
  ["wrong baseline", { oldCommit: "3".repeat(40) }],
  ["wrong candidate", { newCommit: "4".repeat(40) }],
  ["nested checkout", { foreignRoot: "/sources" }],
  ["grafted history", { graft: true }],
  ["tracked source changes", { dirty: true }],
  ["untracked product source", { untracked: "server/internal/foreign.go" }],
]) {
  test(`refuses ${name} before database access`, () => {
    const subject = helper(changes);
    assert.throws(() => subject.assertCompatibilitySources(subject.compatibilityAllocation(valid, "old"), "/sources/new"));
  });
}

test("refuses a test checkout different from the declared candidate", () => {
  const subject = helper();
  assert.throws(() => subject.assertCompatibilitySources(subject.compatibilityAllocation(valid, "old"), "/foreign/checkout"));
  assert.equal(subject.gitCalls.length, 0);
});

function specFixture(env, { actualDatabase = "foreign_database", sourceMismatch = false, connectFailure = false } = {}) {
  const calls = [];
  const cases = [];
  const skipped = [];
  const register = (_title, callback) => cases.push(callback);
  register.skip = condition => skipped.push(condition);
  register.setTimeout = () => {};
  class Client {
    constructor() { calls.push("construct"); }
    async connect() { calls.push("connect"); if (connectFailure) throw new Error("connection failed"); }
    async query(sql) { calls.push(sql); return { rows: [{ name: actualDatabase }] }; }
    async end() { calls.push("end"); }
  }
  const subject = helper();
  const code = ts.transpileModule(readFileSync(new URL("../collaboration-conversion-compatibility.spec.ts", import.meta.url), "utf8")
    .replaceAll("import.meta.dirname", '"/sources/new/e2e"'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const dependencies = {
    "@playwright/test": { test: register, expect: actual => ({ toBe: expected => assert.equal(actual, expected) }) },
    "node:crypto": {}, "node:path": path, pg: { default: { Client } },
    "./fixtures": { TestApiClient: class { constructor() { calls.push("account"); assert.fail("No account may be accessed before identity matches"); } } },
    "./fixtures/collaboration-conversion-compatibility": { ...subject, assertCompatibilitySources: (...args) => {
      calls.push("source");
      if (sourceMismatch) throw new Error("source identity mismatch");
      subject.assertCompatibilitySources(...args);
    } },
    "../packages/core/collaboration/conversion-schema": {},
  };
  compileFunction(code, ["exports", "require", "process"])({}, name => {
    assert(name in dependencies, `Unexpected spec dependency: ${name}`);
    return dependencies[name];
  }, { env });
  return { calls, skipped, run: () => cases[0]({ page: {} }, {}) };
}

test("invalid fixture allocation never constructs a database client or account", async () => {
  const subject = specFixture({ ...valid, TASK_DATABASE_NAME: "foreign" });
  await assert.rejects(subject.run(), /explicitly allocated/);
  assert.deepEqual(subject.calls, []);
});

test("source identity failure precedes database and account access", async () => {
  const subject = specFixture(valid, { sourceMismatch: true });
  await assert.rejects(subject.run(), /source identity/);
  assert.deepEqual(subject.calls, ["source"]);
});

test("an actual database mismatch closes its connection before account creation or writes", async () => {
  const subject = specFixture(valid);
  await assert.rejects(subject.run(), /foreign_database/);
  assert.deepEqual(subject.calls, ["source", "construct", "connect", "SELECT current_database() AS name", "end"]);
});

test("a failed connection is also released", async () => {
  const subject = specFixture(valid, { connectFailure: true });
  await assert.rejects(subject.run(), /connection failed/);
  assert.deepEqual(subject.calls, ["source", "construct", "connect", "end"]);
});

test("only absent compatibility opt-in skips; partially configured execution must fail", async () => {
  assert.deepEqual(specFixture({}).skipped, [true]);
  const subject = specFixture({ DISPATCH_COMPAT_OLD_API: valid.DISPATCH_COMPAT_OLD_API });
  assert.deepEqual(subject.skipped, [false]);
  await assert.rejects(subject.run(), /explicitly allocated old\/new/);
  assert.deepEqual(subject.calls, []);
});
