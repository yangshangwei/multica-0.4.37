import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import { expect } from "@playwright/test";
import ts from "typescript";

const source = readFileSync(new URL("./collaboration-requirements-history.ts", import.meta.url), "utf8");
const observerSource = source.slice(source.indexOf("class Traffic {"), source.indexOf("\nasync function documentDOM")) + "\nexports.Traffic = Traffic;";
const code = ts.transpileModule(observerSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
const path = "/api/collaboration/issues/fixture-issue";
function makeTraffic(failure = null, delayedFailure = false) {
  const exports = {};
  const schemas = { parse(value) { if (value.valid !== true) throw new TypeError("invalid schema"); return value; } };
  compileFunction(code, ["exports", "expect", "rootPath", "now", "sha", "CollaborationIssueSchema", "CollaborationActivitySchema"])(
    exports, expect, () => path, () => "now", () => "sha", schemas, schemas);
  const page = new EventEmitter(), session = { page, fixture: { issueId: "fixture-issue" }, pendingReads: new Set() };
  const request = { url: () => `http://localhost${path}`, method: () => "GET", headers: () => ({ "x-request-id": "fixture-request" }), failure: () => failure };
  const waits = [];
  page.waitForEvent = async (name, options) => {
    waits.push({ name, timeout: options.timeout, ignoresOther: !options.predicate({}), acceptsExact: options.predicate(request) });
    if (!delayedFailure) throw new Error("fixture event deadline");
    failure = { errorText: "net::ERR_ABORTED" };
    return request;
  };
  const traffic = new exports.Traffic(session);
  const respond = body => page.emit("response", { url: request.url, request: () => request, status: () => 200, body });
  return { traffic, respond, waits };
}

test("successful detail bytes retain exact parsed observation", async () => {
  const { traffic, respond, waits } = makeTraffic();
  respond(async () => Buffer.from(JSON.stringify({ valid: true, description: "V3", collaboration_revision: "3", realtime: { event_seq: "7" } })));
  await traffic.settle();
  assert.deepEqual(traffic.details, [{ at: "now", body_sha256: "sha", description: "V3", collaboration_revision: "3", event_seq: "7" }]);
  assert.deepEqual(waits, []);
});

test("unknown body failure remains failed with exact request diagnostics and redacted URL", async () => {
  const { traffic, respond, waits } = makeTraffic();
  respond(async () => { throw new Error("body unavailable https://user:password@localhost/private?token=hidden Bearer private-token"); });
  await assert.rejects(traffic.settle());
  assert.equal(traffic.errors[0].stage, "response_body");
  assert.equal(traffic.errors[0].path, path);
  assert.equal(traffic.errors[0].client_request_id, "fixture-request");
  assert.equal(traffic.errors[0].request_failure, null);
  assert.equal(traffic.errors[0].confirmed_transport_abort, false);
  assert(!traffic.errors[0].message.includes("private-token"));
  assert(!traffic.errors[0].message.includes("password"));
  assert(!traffic.errors[0].message.includes("hidden"));
  assert.deepEqual(waits, [{ name: "requestfailed", timeout: 1000, ignoresOther: true, acceptsExact: true }]);
  assert.deepEqual(traffic.details, []);
});

test("confirmed cancellation is recorded but not silently admitted as successful history", async () => {
  const { traffic, respond } = makeTraffic({ errorText: "net::ERR_ABORTED" });
  respond(async () => { throw new Error("body canceled"); });
  await assert.rejects(traffic.settle());
  assert.equal(traffic.errors[0].confirmed_transport_abort, true);
  assert.equal(traffic.errors[0].request_failure, "net::ERR_ABORTED");
  assert.deepEqual(traffic.details, []);
});

test("late exact requestfailed event supplies evidence without accepting unrelated events", async () => {
  const { traffic, respond, waits } = makeTraffic(null, true);
  respond(async () => { throw new Error("body unavailable"); });
  await assert.rejects(traffic.settle());
  assert.equal(traffic.errors[0].confirmed_transport_abort, true);
  assert.equal(waits[0].ignoresOther, true);
});

for (const [label, bytes, stage] of [
  ["JSON", "{", "response_json"], ["schema", JSON.stringify({ valid: false }), "detail_schema"],
]) test(`${label} failures cannot become cancellation even if transport later reports abort`, async () => {
  const { traffic, respond, waits } = makeTraffic({ errorText: "net::ERR_ABORTED" });
  respond(async () => Buffer.from(bytes));
  await assert.rejects(traffic.settle());
  assert.equal(traffic.errors[0].stage, stage);
  assert.equal(traffic.errors[0].confirmed_transport_abort, false);
  assert.deepEqual(waits, []);
});

const extras = readFileSync(new URL("./collaboration-recovery-extras.ts", import.meta.url), "utf8");
const reloadSource = extras.slice(extras.indexOf("async function reloadUploadIssue("), extras.indexOf("export async function exerciseRecoveryUploads(")) + "\nexports.reload = reloadUploadIssue;";
const reloadCode = ts.transpileModule(reloadSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
function makeReload(issue) {
  const events = [], exports = {};
  const fixture = { issueId: "fixture-issue", surface: { title: "Retained upload issue" } };
  const expected = actual => ({
    toMatchObject(value) { for (const [key, item] of Object.entries(value)) assert.equal(actual[key], item); },
    async toBeVisible() { assert.equal(actual, "heading"); events.push("heading"); },
  });
  compileFunction(reloadCode, ["exports", "expect", "rootPath", "CollaborationIssueSchema"])(exports, expected, () => path, {
    parse(value) { if (!value || typeof value.collaboration_revision !== "string") throw new TypeError("invalid issue schema"); return value; },
  });
  let predicate, resolveResponse;
  const response = (method, pathname, startTime) => ({ request: () => ({ method: () => method, timing: () => ({ startTime }) }),
    url: () => `http://localhost${pathname}`, status: () => 200, json: async () => issue });
  const session = { page: {
    waitForResponse(check) { events.push("observe"); predicate = check; return new Promise(resolve => { resolveResponse = resolve; }); },
    async reload() {
      events.push("reload");
      assert.equal(predicate(response("POST", path, Date.now())), false);
      assert.equal(predicate(response("GET", path + "/attachments", Date.now())), false);
      assert.equal(predicate(response("GET", path, 0)), false);
      const current = response("GET", path, Date.now()); assert.equal(predicate(current), true); resolveResponse(current);
    },
    getByRole(role, options) { assert.equal(role, "heading"); assert.equal(options.name, fixture.surface.title); return "heading"; },
  } };
  const evidence = { checkpoint(name, value) { events.push("response-validated"); assert.equal(value.issue_id, fixture.issueId); } };
  return { run: () => exports.reload(session, fixture, evidence), events };
}

test("upload reload observes only the new exact issue before its heading assertion", async () => {
  const { run, events } = makeReload({ id: "fixture-issue", title: "Retained upload issue", collaboration_revision: "9" });
  await run();
  assert.deepEqual(events, ["observe", "reload", "response-validated", "heading"]);
});

test("upload reload rejects invalid issue data before its heading assertion", async () => {
  const { run, events } = makeReload({ id: "fixture-issue", title: "Retained upload issue" });
  await assert.rejects(run(), /invalid issue schema/);
  assert.deepEqual(events, ["observe", "reload"]);
});

// Execute each real asynchronous response selector. The owning schema suites
// cover wire fields; these probes cover which failures may be treated as aborts
// and whether unrelated/stale reads can satisfy post-write readiness.
function refreshSelector(filename, functionName) {
  const text = readFileSync(new URL(filename, import.meta.url), "utf8");
  const sourceFile = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const owner = sourceFile.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === functionName);
  assert(owner, `Missing owning function ${functionName}`);
  const selectors = [];
  const visit = node => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === "waitForResponse" && ts.isArrowFunction(node.arguments[0])
      && node.arguments[0].getText(sourceFile).includes("response.body()")) selectors.push(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(owner);
  assert.equal(selectors.length, 1, `${functionName} must have one body-aware refresh selector`);
  const js = ts.transpileModule(`exports.match = ${selectors[0].getText(sourceFile)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  const baseline = { id: "fixture-issue", collaboration_revision: "7" };
  const schema = { parse(value) {
    if (typeof value?.id !== "string" || !/^[0-9]+$/.test(value.collaboration_revision)) throw new TypeError("invalid issue schema");
    return value;
  } };
  compileFunction(js, ["exports", "CollaborationIssueSchema", "issuePath", "baseline", "fixture", "opened", "submittedAt", "forwardedAt"])(
    exports, schema, id => `/api/collaboration/issues/${id}`, baseline, { issueId: baseline.id }, { baseline }, 1000, 1000);
  return exports.match;
}

function refreshResponse({ method = "GET", pathname = path, status = 200, startTime = 1001,
  value = { id: "fixture-issue", collaboration_revision: "8" }, bytes, bodyError, failure = null } = {}) {
  let bodyReads = 0;
  const request = { method: () => method, timing: () => ({ startTime }), failure: () => failure };
  return { request: () => request, url: () => `http://localhost${pathname}`, status: () => status,
    body: async () => { bodyReads++; if (bodyError) throw bodyError; return bytes ?? Buffer.from(JSON.stringify(value)); },
    reads: () => bodyReads };
}

for (const [label, filename, owner] of [
  ["detail action", "./collaboration-detail-journey.ts", "submitJourneyAction"],
  ["information action", "./collaboration-information-recovery.ts", "submitForm"],
]) {
  const match = refreshSelector(filename, owner);
  test(`${label} refresh accepts only a newer current-issue read started after submission`, async () => {
    for (const options of [{ method: "POST" }, { pathname: path + "/activity" }, { status: 403 }, { startTime: 999 }]) {
      const response = refreshResponse(options);
      assert.equal(await match(response), false);
      assert.equal(response.reads(), 0);
    }
    for (const value of [{ id: "another-issue", collaboration_revision: "8" },
      { id: "fixture-issue", collaboration_revision: "7" }, { id: "fixture-issue", collaboration_revision: "6" }]) {
      assert.equal(await match(refreshResponse({ value })), false);
    }
    assert.equal(await match(refreshResponse()), true);
  });

  test(`${label} refresh ignores only a proven body transport abort`, async () => {
    assert.equal(await match(refreshResponse({ bodyError: new Error("body unavailable"), failure: { errorText: "net::ERR_ABORTED" } })), false);
    await assert.rejects(match(refreshResponse({ bodyError: new Error("unknown body failure") })), /unknown body failure/);
    await assert.rejects(match(refreshResponse({ bodyError: new Error("connection failed"), failure: { errorText: "net::ERR_CONNECTION_RESET" } })), /connection failed/);
  });

  test(`${label} refresh keeps malformed JSON fatal despite a later abort`, async () => {
    await assert.rejects(match(refreshResponse({ bytes: Buffer.from("{"), failure: { errorText: "net::ERR_ABORTED" } })), SyntaxError);
  });

  test(`${label} refresh keeps schema errors fatal despite a later abort`, async () => {
    await assert.rejects(match(refreshResponse({ value: { id: "fixture-issue" }, failure: { errorText: "net::ERR_ABORTED" } })), /invalid issue schema/);
  });
}
