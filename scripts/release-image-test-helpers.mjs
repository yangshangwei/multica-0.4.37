import { renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function registryImage(kind, { architecture = "amd64", created = "qualified", config } = {}) {
  config ??= { created, os: "linux", architecture, config: { Env: ["A=1"] }, rootfs: { type: "layers", diff_ids: [`sha256:${"c".repeat(64)}`] }, history: [] };
  const configBytes = JSON.stringify(config);
  const manifest = { schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json",
    config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: `sha256:${sha(configBytes)}`, size: Buffer.byteLength(configBytes) },
    layers: [{ mediaType: "application/vnd.oci.image.layer.v1.tar+gzip", digest: `sha256:${"d".repeat(64)}`, size: 100 }] };
  const repository = kind === "database" ? "docker.io/pgvector/pgvector" : `ghcr.io/yangshangwei/multica-${kind}`;
  return { ref: `${repository}@sha256:${sha(JSON.stringify(manifest))}`, manifest, config, configBytes };
}

export function registerImage(f, kind, options) {
  const image = registryImage(kind, options);
  f.registry[image.ref] = image;
  return image.ref;
}

// Mock the external engine, never the provenance validator under test.
export function installImageBoundary(f) {
  renameSync(join(f.cwd, "bin/docker"), join(f.cwd, "bin/docker-source"));
  f.env.COMMIT = "a".repeat(40);
  f.env.IMAGE_FEED = join(f.cwd, "server/internal/changelog/content/changelog.json");
  f.env.IMAGE_REGISTRY_FIXTURE = join(f.cwd, "registry.json");
  f.registry = {};
  const refs = Object.fromEntries(["backend", "web", "database"].map((kind) => [kind, registerImage(f, kind)]));
  writeFileSync(f.env.IMAGE_REGISTRY_FIXTURE, JSON.stringify(f.registry));
  const fetchFixture = join(f.cwd, "registry-fetch.mjs");
  writeFileSync(fetchFixture, `
import { readFileSync } from 'node:fs';
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.pathname === '/token' && ['ghcr.io','auth.docker.io'].includes(url.hostname)) {
    if (options.headers.Authorization) throw new Error('anonymous token request carried credentials');
    return new Response(JSON.stringify({token:'test-only-token'}));
  }
  if (options.headers.Authorization !== 'Bearer test-only-token') throw new Error('unexpected registry credentials');
  const registry = JSON.parse(readFileSync(process.env.IMAGE_REGISTRY_FIXTURE));
  const entry = Object.values(registry).find(value => url.pathname.endsWith('/blobs/'+value.manifest?.config?.digest));
  if (!entry) throw new Error('unexpected registry request');
  const bytes = entry.configBytes ?? JSON.stringify(entry.config);
  return new Response(process.env.IMAGE_MISMATCH === 'platform' ? bytes.replace('amd64','arm64') : bytes);
};
`);
  f.env.NODE_OPTIONS = `--import=${pathToFileURL(fetchFixture).href}`;
  writeFileSync(join(f.cwd, "bin/docker"), `#!${process.execPath}
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
const args = process.argv.slice(2);
if (['compose','save'].includes(args[0])) {
  const child = spawnSync(join(import.meta.dirname, 'docker-source'), args, {stdio:'inherit'}); process.exit(child.status);
}
appendFileSync(process.env.DOCKER_LOG, JSON.stringify({args}) + '\\n');
const feed = readFileSync(process.env.IMAGE_FEED);
const wrong = process.env.IMAGE_MISMATCH;
const hash = createHash('sha256').update(feed).digest('hex');
if (args[0] === 'buildx') {
  const registry = JSON.parse(readFileSync(process.env.IMAGE_REGISTRY_FIXTURE));
  const fixture = registry[args[3]];
  if (!fixture || !args.includes('--raw')) process.exit(71);
  process.stdout.write(JSON.stringify(fixture.manifest));
} else if (args[0] === 'create') process.stdout.write('c'.repeat(64));
else if (args[0] === 'cp') {
  const source=args[1].split(':').slice(1).join(':'); const dest=args[2];
  if (source.endsWith('/chunks')) {mkdirSync(dest);writeFileSync(join(dest,'main.js'), JSON.stringify(wrong === 'compiled-version' ? 'v0.0.0' : process.env.VERSION));}
  else if (source.endsWith('/BUILD_ID')) writeFileSync(dest, wrong === 'build-id' ? 'b'.repeat(40) : process.env.COMMIT);
  else if (source.endsWith('/release-provenance.json')) writeFileSync(dest,JSON.stringify({version:wrong === 'version' ? 'v0.0.0' : process.env.VERSION,commit:wrong === 'commit' ? 'b'.repeat(40) : process.env.COMMIT,feed_sha256:hash}));
  else if (source.endsWith('/changelog.json')) writeFileSync(dest,wrong === 'web-feed' ? '{}' : feed);
  else writeFileSync(dest,source.endsWith('/server') && wrong !== 'backend-feed' ? feed : 'binary');
} else if (!['pull','tag','rm'].includes(args[0])) process.exit(70);
`, { mode: 0o755 });
  writeFileSync(join(f.cwd, "bin/go"), `#!${process.execPath}
const version=process.env.IMAGE_MISMATCH === 'binary-version' ? 'v0.0.0' : process.env.VERSION;
const commit=process.env.IMAGE_MISMATCH === 'binary-commit' ? 'b'.repeat(40) : process.env.COMMIT;
console.log('build\\t-ldflags="-s -w -X main.version='+version+' -X main.commit='+commit+'"');
`, { mode: 0o755 });
  return ["--backend-image", refs.backend, "--web-image", refs.web, "--database-image", refs.database, "--changelog", f.env.IMAGE_FEED];
}
