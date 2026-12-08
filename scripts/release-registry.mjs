import { createHash } from "node:crypto";

const CONFIG_TYPES = new Set([
  "application/vnd.oci.image.config.v1+json",
  "application/vnd.docker.container.image.v1+json",
  "application/vnd.oci.empty.v1+json",
]);
const MAX_CONFIG_BYTES = 4 * 1024 * 1024;
const requireValue = (condition, message) => { if (!condition) throw new Error(message); };

export function validateConfigDescriptor(descriptor) {
  requireValue(CONFIG_TYPES.has(descriptor?.mediaType) && /^sha256:[a-f0-9]{64}$/.test(descriptor.digest ?? "") &&
    Number.isSafeInteger(descriptor.size) && descriptor.size > 0 && descriptor.size <= MAX_CONFIG_BYTES &&
    descriptor.urls === undefined, "invalid image config descriptor");
}

export function parseVerifiedConfig(descriptor, bytes) {
  validateConfigDescriptor(descriptor);
  requireValue(Buffer.isBuffer(bytes) && bytes.length === descriptor.size &&
    `sha256:${createHash("sha256").update(bytes).digest("hex")}` === descriptor.digest,
  "image config digest or size differs");
  let value;
  try { value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("invalid image config JSON"); }
  requireValue(value !== null && typeof value === "object" && !Array.isArray(value), "image config must be an object");
  return value;
}

function publicEndpoints(ref) {
  const match = /^(ghcr\.io|docker\.io)\/([a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*)@sha256:[a-f0-9]{64}$/.exec(ref);
  requireValue(match && match[0] === ref, "raw config reads require a public ghcr.io or docker.io digest reference");
  const [, host, repository] = match;
  const token = new URL(host === "ghcr.io" ? "https://ghcr.io/token" : "https://auth.docker.io/token");
  token.searchParams.set("service", host === "ghcr.io" ? "ghcr.io" : "registry.docker.io");
  token.searchParams.set("scope", `repository:${repository}:pull`);
  const registry = host === "ghcr.io" ? "ghcr.io" : "registry-1.docker.io";
  return { token, blob: (digest) => new URL(`https://${registry}/v2/${repository}/blobs/${digest}`) };
}

async function request(fetcher, url, headers = {}) {
  try { return await fetcher(url, { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(30_000) }); }
  catch { throw new Error("public registry request failed"); }
}

async function readBoundedResponse(response, limit) {
  requireValue(response.ok && response.body, `public registry read failed (HTTP ${response.status})`);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      requireValue(size <= limit, "public registry response exceeds its byte limit");
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
  } finally { await reader.cancel().catch(() => {}); }
}

// Only public anonymous pull tokens are requested. Docker/gh credential files,
// ambient account tokens and supplied descriptor URLs are never consulted.
export async function readPublicRegistryConfig(ref, descriptor, fetcher = fetch) {
  validateConfigDescriptor(descriptor);
  const endpoints = publicEndpoints(ref);
  const tokenResponse = await request(fetcher, endpoints.token);
  let tokenData;
  try { tokenData = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readBoundedResponse(tokenResponse, 64 * 1024))); }
  catch { throw new Error("public registry anonymous pull token is unavailable"); }
  const token = tokenData?.token ?? tokenData?.access_token;
  requireValue(typeof token === "string" && token.length > 0 && token.length <= 16 * 1024 &&
    /^[A-Za-z0-9._~+/=-]+$/.test(token) &&
    (tokenData.token === undefined || tokenData.access_token === undefined || tokenData.token === tokenData.access_token),
  "invalid public registry anonymous pull token");
  let url = endpoints.blob(descriptor.digest);
  let response = await request(fetcher, url, { Authorization: `Bearer ${token}` });
  // Registries redirect large blobs to signed HTTPS object-storage URLs. Never
  // forward the registry bearer token, including on a same-origin redirect.
  for (let count = 0; [301, 302, 303, 307, 308].includes(response.status); count++) {
    await response.body?.cancel().catch(() => {});
    requireValue(count < 3, "too many public registry redirects");
    const location = response.headers.get("location");
    let target;
    try { target = location && new URL(location, url); } catch { /* Refuse below. */ }
    requireValue(target && target.protocol === "https:" && !target.username && !target.password, "unsafe public registry blob redirect");
    url = target;
    response = await request(fetcher, url);
  }
  let bytes;
  try { bytes = await readBoundedResponse(response, descriptor.size); }
  catch { throw new Error("public registry config blob read failed or exceeded its descriptor size"); }
  parseVerifiedConfig(descriptor, bytes);
  return bytes;
}
