import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("./collaboration-conversion-allocation.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});
const exports = {};
compileFunction(outputText, ["exports", "URL"])(exports, URL);
const { assertDispatchAllocation } = exports;
const database = "multica_personal_work_release_091_20261206";
const valid = {
  DISPATCH_E2E_DATABASE: database,
  TASK_DATABASE_NAME: database,
  E2E_PASSWORD_AUTH: "1",
  DATABASE_URL: `postgres://fixture:synthetic@127.0.0.1:5432/${database}`,
};

for (const name of [database, "multica_dispatch_release_091_20261206", "multica_dispatch_20261204_web_r01"]) {
  test(`admits explicitly owned ${name}`, () => {
    assert.equal(assertDispatchAllocation({ ...valid, DISPATCH_E2E_DATABASE: name, TASK_DATABASE_NAME: name,
      DATABASE_URL: `postgresql://fixture@localhost/${name}` }), name);
  });
}

for (const [name, changes] of [
  ["missing opt-in", { DISPATCH_E2E_DATABASE: undefined }],
  ["missing task identity", { TASK_DATABASE_NAME: undefined }],
  ["foreign task identity", { TASK_DATABASE_NAME: "multica_personal_work_other" }],
  ["legacy API lane", { E2E_PASSWORD_AUTH: "0" }],
  ["default database", { DISPATCH_E2E_DATABASE: "multica", TASK_DATABASE_NAME: "multica", DATABASE_URL: "postgres://localhost/multica" }],
  ["foreign database prefix", { DISPATCH_E2E_DATABASE: "production_copy", TASK_DATABASE_NAME: "production_copy", DATABASE_URL: "postgres://localhost/production_copy" }],
  ["missing URL", { DATABASE_URL: undefined }],
  ["invalid URL", { DATABASE_URL: "not-a-url" }],
  ["wrong scheme", { DATABASE_URL: `https://localhost/${database}` }],
  ["remote host", { DATABASE_URL: `postgres://db.example.test/${database}` }],
  ["different database", { DATABASE_URL: "postgres://localhost/multica_dispatch_other" }],
  ["query host override", { DATABASE_URL: `${valid.DATABASE_URL}?host=remote.example.test` }],
  ["query database override", { DATABASE_URL: `${valid.DATABASE_URL}?database=multica` }],
  ["query socket override", { DATABASE_URL: `${valid.DATABASE_URL}?host=/tmp` }],
  ["fragment", { DATABASE_URL: `${valid.DATABASE_URL}#foreign` }],
  ["port zero", { DATABASE_URL: `postgres://localhost:0/${database}` }],
  ["invalid port", { DATABASE_URL: `postgres://localhost:65536/${database}` }],
  ["encoded database alias", { DATABASE_URL: `postgres://localhost/%6d${database.slice(1)}` }],
]) {
  test(`refuses ${name} before database or account access`, () => {
    assert.throws(() => assertDispatchAllocation({ ...valid, ...changes }), /Conversion fixtures require/);
  });
}

test("admits IPv6 loopback without overriding the selected database", () => {
  assert.equal(assertDispatchAllocation({ ...valid, DATABASE_URL: `postgres://[::1]:5432/${database}` }), database);
});

const { dispatchOtherOrigin } = exports;
const apiEnvironment = { COLLABORATION_E2E_API_URL: "http://127.0.0.1:18201", DISPATCH_E2E_OTHER_API_URL: "http://127.0.0.1:18202" };
test("admits the explicit second loopback API and removes only the trailing slash", () => {
  assert.equal(dispatchOtherOrigin({ ...apiEnvironment, DISPATCH_E2E_OTHER_API_URL: "http://127.0.0.1:18202/" }), "http://127.0.0.1:18202");
});
for (const value of [undefined, "http://127.0.0.1:18201", "http://localhost:18201", "https://remote.example.test", "http://user:secret@127.0.0.1:18202", "http://127.0.0.1:18202/path", "http://127.0.0.1:18202?override=1", "http://127.0.0.1:18202#fragment", "http://127.0.0.1:0", "file:///tmp/server"]) {
  test(`refuses unallocated second API ${value ? new URL(value).origin : "missing"}`, () => {
    assert.throws(() => dispatchOtherOrigin({ ...apiEnvironment, DISPATCH_E2E_OTHER_API_URL: value }), /Conversion Server-switch acceptance requires/);
  });
}

const fixtureSource = readFileSync(new URL("./collaboration-conversion.ts", import.meta.url), "utf8");
const fixtureCode = ts.transpileModule(fixtureSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
function loadDispatchFixture(env, actualDatabase) {
  const calls = [];
  const fixture = {};
  class Client {
    constructor() { calls.push("construct"); }
    async connect() { calls.push("connect"); }
    async query(sql) { calls.push(sql); return { rows: [{ name: actualDatabase }] }; }
    async end() { calls.push("end"); }
  }
  compileFunction(fixtureCode, ["exports", "require", "process"])(fixture, name => {
    if (name === "./collaboration-conversion-allocation") return exports;
    if (name === "pg") return { default: { Client } };
    if (name === "@playwright/test") return { expect: actual => ({ toBe: expected => assert.equal(actual, expected) }) };
    if (name === "../fixtures") return { TestApiClient: class { constructor() { calls.push("actor"); assert.fail("must not access an account before matching DB identity"); } } };
    return {};
  }, { env });
  return { fixture, calls };
}

test("invalid allocation never constructs a database client or an account", async () => {
  const { fixture, calls } = loadDispatchFixture({ ...valid, TASK_DATABASE_NAME: "foreign" }, database);
  await assert.rejects(fixture.dispatchFixture(), /explicitly allocated/);
  assert.deepEqual(calls, []);
});

test("a live database mismatch closes its connection before any actor or mutation", async () => {
  const { fixture, calls } = loadDispatchFixture(valid, "foreign_database");
  await assert.rejects(fixture.dispatchFixture(), /foreign_database/);
  assert.deepEqual(calls, ["construct", "connect", "SELECT current_database() AS name", "end"]);
});
