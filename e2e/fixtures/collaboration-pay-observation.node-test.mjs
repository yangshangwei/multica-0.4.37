import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import { expect } from "@playwright/test";
import ts from "typescript";

const source = readFileSync(new URL("./collaboration-pay-creation.ts", import.meta.url), "utf8");
const sourceFile = ts.createSourceFile("collaboration-pay-creation.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const names = new Set(["trafficErrorMessage", "Traffic", "assertIssue", "observe"]);
const selected = sourceFile.statements.filter(node => names.has(node.name?.text)
  || (ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => names.has(declaration.name.getText(sourceFile)))));
assert.equal(selected.length, names.size);
const code = ts.transpileModule(selected.map(node => node.getText(sourceFile)).join("\n") + "\nexports.Traffic = Traffic; exports.observe = observe;", {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const path = "/api/collaboration/issues/fixture-issue";
const catalogPath = "/api/collaboration/creation-options";
const abort = { errorText: "net::ERR_ABORTED" };
const fixture = { surface: { issueId: "fixture-issue" }, title: "Payment recovery", description: "Complete requirements",
  start: "2026-12-07", due: "2026-12-14", workspace: { id: "source", name: "Payment" }, project: { id: "project", title: "Recovery" },
  actors: { product: { id: "product", name: "Product" }, developer: { id: "developer", name: "Developer" } } };
const completeIssue = { valid: true, id: fixture.surface.issueId, title: fixture.title, description: fixture.description,
  human_delivery_version: 1, ai_policy: "manual", legacy_knowledge_excluded: false, priority: "high", status: "todo", status_category: "todo",
  start_date: fixture.start, due_date: fixture.due, source_workspace: fixture.workspace,
  source_structure: { project: { id: fixture.project.id, name: fixture.project.title } },
  creator: { user_id: "product", name: "Product" }, handler: { user_id: "developer", name: "Developer" },
  session: { queue_state: "paused" }, execution: null };
const reachedUI = new Error("complete current detail accepted; UI assertions follow");

function makeTraffic() {
  const exports = {};
  // Wire-schema cases live beside the schemas. This suite executes the real
  // collector and the real full business assertion with controlled transport.
  const schema = { parse(value) { if (value?.valid !== true) throw new TypeError("invalid schema"); return value; } };
  const immediateExpect = Object.assign(actual => expect(actual), { poll: callback => expect(callback()) });
  compileFunction(code, ["exports", "expect", "issuePath", "now", "sha", "CollaborationIssueSchema", "CollaborationCreationOptionsSchema"])(
    exports, immediateExpect, id => `/api/collaboration/issues/${id}`, () => "now", () => "sha", schema, schema);
  const page = new EventEmitter(), waits = [];
  const session = { page, fixture: { issueId: fixture.surface.issueId }, pendingReads: new Set() };
  page.waitForEvent = async (name, options) => {
    const request = session.delayedRequest;
    waits.push({ name, timeout: options.timeout, ignoresOther: !options.predicate({}), acceptsExact: request ? options.predicate(request) : null });
    if (!request) throw new Error("fixture event deadline");
    request.failure = () => abort;
    return request;
  };
  page.getByRole = () => { throw reachedUI; };
  const traffic = new exports.Traffic(session);
  function response({ pathname = path, method = "GET", status = 200, failure = null, delayed = false, startTime = 1001,
    value = completeIssue, bytes, bodyError } = {}) {
    let reads = 0;
    const request = { url: () => `http://localhost${pathname}`, method: () => method,
      timing: () => ({ startTime }), failure: () => failure };
    if (delayed) session.delayedRequest = request;
    page.emit("response", { url: request.url, request: () => request, status: () => status,
      body: async () => { reads++; if (bodyError) throw bodyError; return bytes ?? Buffer.from(JSON.stringify(value)); } });
    return { request, reads: () => reads };
  }
  return { traffic, response, session, waits, observe: () => exports.observe(session, traffic, fixture, {}, {}, 1000) };
}

test("successful current detail retains parsed data and request start time", async () => {
  const { traffic, response, waits } = makeTraffic();
  response();
  await traffic.settle();
  assert.deepEqual(traffic.details, [{ at: "now", request_started_at: 1001, body_sha256: "sha", issue: completeIssue }]);
  assert.deepEqual(waits, []);
});

test("successful creation catalog remains separate from detail and cancellation evidence", async () => {
  const { traffic, response } = makeTraffic();
  const catalog = { valid: true, source: { id: fixture.workspace.id }, creation_enabled: true };
  response({ pathname: catalogPath, value: catalog });
  await traffic.settle();
  assert.deepEqual(traffic.options, [catalog]);
  assert.deepEqual(traffic.details, []);
  assert.deepEqual(traffic.cancelledReads, []);
});

for (const pathname of [path, catalogPath]) {
  test(`confirmed body cancellation is separate from success for ${pathname}`, async () => {
    const { traffic, response, waits } = makeTraffic();
    response({ pathname, failure: abort, bodyError: new Error("body unavailable") });
    await traffic.settle();
    assert.deepEqual(traffic.details, []);
    assert.deepEqual(traffic.options, []);
    assert.equal(traffic.cancelledReads.length, 1);
    assert.equal(traffic.cancelledReads[0].path, pathname);
    assert.equal(traffic.cancelledReads[0].stage, "response_body");
    assert.equal(traffic.cancelledReads[0].request_failure, "net::ERR_ABORTED");
    assert.deepEqual(waits, []);
  });

  test(`delayed cancellation waits for only the exact request for ${pathname}`, async () => {
    const { traffic, response, waits } = makeTraffic();
    response({ pathname, delayed: true, bodyError: new Error("body unavailable") });
    await traffic.settle();
    assert.equal(traffic.cancelledReads.length, 1);
    assert.deepEqual(waits, [{ name: "requestfailed", timeout: 1000, ignoresOther: true, acceptsExact: true }]);
  });

  for (const [label, failure] of [["unconfirmed", null], ["connection reset", { errorText: "net::ERR_CONNECTION_RESET" }]]) {
    test(`${label} body error remains fatal for ${pathname}`, async () => {
      const { traffic, response } = makeTraffic();
      response({ pathname, failure, bodyError: new Error("unavailable https://user:password@localhost/private?token=hidden Bearer private-token") });
      await assert.rejects(traffic.settle());
      assert.equal(traffic.errors.length, 1);
      assert.equal(traffic.errors[0].request_failure, failure?.errorText ?? null);
      assert(!/password|hidden|private-token/.test(traffic.errors[0].message));
      assert.deepEqual(traffic.cancelledReads, []);
    });
  }

  for (const [label, bytes] of [["JSON", Buffer.from("{")], ["schema", Buffer.from('{"valid":false}')]]) {
    test(`${label} failure remains fatal after transport abort for ${pathname}`, async () => {
      const { traffic, response, waits } = makeTraffic();
      response({ pathname, bytes, failure: abort });
      await assert.rejects(traffic.settle());
      assert.equal(traffic.errors[0].stage, pathname === path ? "detail_schema" : "creation_options_schema");
      assert.deepEqual(traffic.cancelledReads, []);
      assert.deepEqual(waits, []);
    });
  }
}

test("cancellation allowlist rejects foreign issues, subresources, arbitrary APIs, writes and other stages", async () => {
  for (const context of [
    { path: "/api/collaboration/issues/foreign", method: "GET", stage: "response_body" },
    { path: path + "/activity", method: "GET", stage: "response_body" },
    { path: "/api/config", method: "GET", stage: "response_body" },
    { path, method: "POST", stage: "response_body" },
    { path: catalogPath, method: "PATCH", stage: "response_body" },
    { path, method: "GET", stage: "detail_schema" },
  ]) {
    const { traffic, waits } = makeTraffic();
    traffic.track(Promise.reject(new Error("unavailable")), { ...context, request: { method: () => context.method, failure: () => abort } });
    await assert.rejects(traffic.settle());
    assert.equal(traffic.errors.length, 1);
    assert.deepEqual(traffic.cancelledReads, []);
    assert.deepEqual(waits, []);
  }
});

test("unrelated responses are not collected or classified as cancelled reads", async () => {
  for (const options of [{ pathname: "/api/collaboration/issues/foreign" }, { pathname: path + "/activity" },
    { method: "POST" }, { status: 403 }]) {
    const { traffic, response } = makeTraffic();
    const emitted = response({ ...options, failure: abort, bodyError: new Error("unavailable") });
    await traffic.settle();
    assert.equal(emitted.reads(), 0);
    assert.deepEqual(traffic.details, []);
    assert.deepEqual(traffic.cancelledReads, []);
  }
});

test("an unset fixture issue ID cannot admit an issue-root cancellation", async () => {
  const { traffic, session } = makeTraffic();
  session.fixture.issueId = "";
  traffic.track(Promise.reject(new Error("unavailable")), { path: "/api/collaboration/issues/", stage: "response_body",
    request: { method: () => "GET", failure: () => abort } });
  await assert.rejects(traffic.settle());
  assert.deepEqual(traffic.cancelledReads, []);
});

test("write capture failures remain fatal even with a confirmed abort", async () => {
  for (const failHeaders of [true, false]) {
    const { traffic, session } = makeTraffic();
    session.page.emit("request", { url: () => `http://localhost${path}`, method: () => "PATCH", failure: () => abort,
      allHeaders: async () => { if (failHeaders) throw new Error("headers unavailable"); return {}; },
      postData: () => "{", postDataJSON: () => { throw new SyntaxError("invalid body"); } });
    await assert.rejects(traffic.settle());
    assert.equal(traffic.errors[0].stage, failHeaders ? "request_headers" : "request_body");
    assert.deepEqual(traffic.writes, []);
    assert.deepEqual(traffic.cancelledReads, []);
  }
});

test("only a later successful complete current detail admits UI validation after cancellation", async () => {
  const { traffic, response, observe } = makeTraffic();
  response({ failure: abort, bodyError: new Error("unavailable") });
  await traffic.settle();
  await assert.rejects(observe(), error => error !== reachedUI);
  response();
  await traffic.settle();
  await assert.rejects(observe(), error => error === reachedUI);
  assert.equal(traffic.cancelledReads.length, 1);
});

test("a pre-reload response cannot satisfy current detail readiness", async () => {
  const { traffic, response, observe } = makeTraffic();
  response({ startTime: 999 });
  await traffic.settle();
  await assert.rejects(observe(), error => error !== reachedUI);
});

test("foreign identity and incomplete business data cannot satisfy final observation", async () => {
  for (const delta of [{ id: "foreign-issue" }, { description: "Incomplete" }, { handler: { user_id: "product", name: "Product" } },
    { priority: "low" }, { due_date: null }, { source_structure: { project: null } }, { execution: {} }]) {
    const { traffic, response, observe } = makeTraffic();
    response({ value: { ...completeIssue, ...delta } });
    await traffic.settle();
    await assert.rejects(observe(), error => error !== reachedUI);
  }
});
