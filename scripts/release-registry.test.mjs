import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { parseVerifiedConfig, readPublicRegistryConfig, validateConfigDescriptor } from "./release-registry.mjs";

const ref = (host = "ghcr.io") => `${host}/example/image@sha256:${"a".repeat(64)}`;
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const descriptorFor = (bytes) => ({ mediaType: "application/vnd.oci.image.config.v1+json", digest: `sha256:${sha(bytes)}`, size: bytes.length });
const configBytes = Buffer.from('{"architecture":"amd64","os":"linux","config":{"Healthcheck":{"Test":["CMD","check"]},"OnBuild":["RUN example"],"Shell":["/bin/sh"],"UnknownRuntimeSetting":true},"rootfs":{"type":"layers","diff_ids":[]}}');

test("raw config decoding preserves Docker extensions and unknown fields without reserialization", () => {
  assert.deepEqual(parseVerifiedConfig(descriptorFor(configBytes), configBytes), JSON.parse(configBytes));
  const withWhitespace = Buffer.concat([configBytes, Buffer.from("\n")]);
  assert.deepEqual(parseVerifiedConfig(descriptorFor(withWhitespace), withWhitespace), JSON.parse(configBytes));
  assert.throws(() => parseVerifiedConfig(descriptorFor(configBytes), withWhitespace), /digest or size/);
  const changed = Buffer.from(configBytes.toString().replace("amd64", "arm64"));
  assert.throws(() => parseVerifiedConfig(descriptorFor(configBytes), changed), /digest or size/);
});

test("config descriptors and malformed raw JSON fail closed", () => {
  const valid = descriptorFor(configBytes);
  for (const change of [{ mediaType: "application/vnd.oci.image.layer.v1.tar" }, { digest: "sha256:bad" }, { size: 0 }, { size: 4 * 1024 * 1024 + 1 }, { size: 1.5 }, { urls: ["https://other.example/config"] }]) {
    assert.throws(() => validateConfigDescriptor({ ...valid, ...change }), /descriptor/);
  }
  for (const bytes of [Buffer.from("{"), Buffer.from("null"), Buffer.from("[]"), Buffer.from([0xff])]) {
    assert.throws(() => parseVerifiedConfig(descriptorFor(bytes), bytes), /config JSON|must be an object/);
  }
});

test("public pulls request only the exact anonymous repository scope", async (t) => {
  for (const host of ["ghcr.io", "docker.io"]) await t.test(host, async () => {
    const calls = [];
    const result = await readPublicRegistryConfig(ref(host), descriptorFor(configBytes), async (url, options) => {
      calls.push({ url, options });
      return calls.length === 1 ? new Response(JSON.stringify({ token: "anonymous-test-token" })) : new Response(configBytes);
    });
    assert.deepEqual(result, configBytes);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url.origin, host === "ghcr.io" ? "https://ghcr.io" : "https://auth.docker.io");
    assert.equal(calls[0].url.pathname, "/token");
    assert.equal(calls[0].url.searchParams.get("scope"), "repository:example/image:pull");
    assert.equal(calls[0].url.searchParams.get("service"), host === "ghcr.io" ? "ghcr.io" : "registry.docker.io");
    assert.deepEqual(calls[0].options.headers, {});
    assert.equal(calls[1].url.origin, host === "ghcr.io" ? "https://ghcr.io" : "https://registry-1.docker.io");
    assert.equal(calls[1].url.pathname, `/v2/example/image/blobs/${descriptorFor(configBytes).digest}`);
    assert.deepEqual(calls[1].options.headers, { Authorization: "Bearer anonymous-test-token" });
    for (const call of calls) {
      assert.equal(call.options.redirect, "manual");
      assert.ok(call.options.signal instanceof AbortSignal);
    }
  });
});

test("signed HTTPS blob redirects never receive the registry bearer token", async () => {
  const calls = [];
  await readPublicRegistryConfig(ref(), descriptorFor(configBytes), async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) return new Response('{"token":"anonymous-test-token"}');
    if (calls.length === 2) return new Response(null, { status: 307, headers: { location: "https://objects.example/config?signature=test" } });
    return new Response(configBytes);
  });
  assert.equal(calls[2].url.origin, "https://objects.example");
  assert.deepEqual(calls[2].options.headers, {});
});

test("unsupported registries are refused before a request", async () => {
  for (const value of [ref("private.example"), ref("ghcr.io:443"), ref() + "\n", ref().replace("example/image", "../other"), ref().replace("ghcr.io", "user@ghcr.io")]) {
    await assert.rejects(readPublicRegistryConfig(value, descriptorFor(configBytes), () => assert.fail("must not request")), /public ghcr.io or docker.io/);
  }
});

test("token failures never fall back to credentials or echo response bodies", async (t) => {
  const cases = [
    ["unauthorized", () => new Response("private-provider-secret", { status: 401 })],
    ["token redirect", () => new Response(null, { status: 302, headers: { location: "https://other.example/token" } })],
    ["too large", () => new Response("s".repeat(65 * 1024))],
    ["invalid JSON", () => new Response("private-provider-secret")],
    ["invalid token", () => new Response(JSON.stringify({ token: "private-provider-secret\n" }))],
    ["inconsistent token aliases", () => new Response('{"token":"one","access_token":"two"}')],
    ["transport error", () => { throw new Error("private-provider-secret"); }],
  ];
  for (const [name, response] of cases) await t.test(name, async () => {
    let requests = 0;
    await assert.rejects(readPublicRegistryConfig(ref(), descriptorFor(configBytes), async () => { requests++; return response(); }), (error) => {
      assert.doesNotMatch(error.message, /private-provider-secret/);
      return true;
    });
    assert.equal(requests, 1);
  });
});

test("blob errors, altered bytes and unsafe redirects fail closed", async (t) => {
  const cases = [
    ["unauthorized", () => new Response("private-provider-secret", { status: 401 })],
    ["wrong size", () => new Response(Buffer.concat([configBytes, Buffer.from(" ")]))],
    ["truncated", () => new Response(configBytes.subarray(0, -1))],
    ["altered", () => new Response(configBytes.toString().replace("amd64", "arm64"))],
    ["http downgrade", () => new Response(null, { status: 307, headers: { location: "http://objects.example/config" } })],
    ["redirect credentials", () => new Response(null, { status: 307, headers: { location: "https://user:secret@objects.example/config" } })],
    ["redirect loop", () => new Response(null, { status: 307, headers: { location: "https://objects.example/config" } })],
  ];
  for (const [name, response] of cases) await t.test(name, async () => {
    let requests = 0;
    await assert.rejects(readPublicRegistryConfig(ref(), descriptorFor(configBytes), async () => ++requests === 1 ? new Response('{"token":"test"}') : response()), (error) => {
      assert.doesNotMatch(error.message, /private-provider-secret|user:secret/);
      return true;
    });
    assert.ok(requests <= 5);
  });
});
