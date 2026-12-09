import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { assertDispatchAllocation } from "./collaboration-conversion-allocation";

const baselineCommit = "1a97d18fd661001a9ef2cfffb0b33df922994456";
type Environment = Record<string, string | undefined>;

function origin(value: string | undefined): string {
  let url: URL;
  try { url = new URL(value ?? ""); } catch { throw new Error("Compatibility requires explicit loopback origins"); }
  if (!["http:", "https:"].includes(url.protocol) || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    || url.username || url.password || url.search || url.hash || url.pathname !== "/" || url.port === "0") {
    throw new Error("Compatibility requires credential-free loopback origins without overrides");
  }
  return url.origin;
}

/** The coordinator owns runtime admission and records health/listener/build proofs.
 * These checks bind this fixture to that explicitly selected cross-version lane. */
export function compatibilityAllocation(env: Environment, direction: "old" | "new") {
  const oldDatabase = env.DISPATCH_COMPAT_OLD_DATABASE;
  const newDatabase = env.DISPATCH_COMPAT_NEW_DATABASE;
  if (!oldDatabase || !/^multica_dispatch_compat_old_[a-z0-9_]+$/.test(oldDatabase) || oldDatabase.length > 63
    || !newDatabase || !/^multica_dispatch_compat_new_[a-z0-9_]+$/.test(newDatabase) || newDatabase.length > 63) {
    throw new Error("Compatibility requires distinct explicitly allocated old/new task databases");
  }
  const database = direction === "old" ? oldDatabase : newDatabase;
  if (assertDispatchAllocation(env) !== database || env.POSTGRES_DB !== database || env.MULTICA_AUTH_MODE !== "password") {
    throw new Error("Compatibility database and password authentication must match the selected lane");
  }
  const oldAPI = origin(env.DISPATCH_COMPAT_OLD_API);
  const newAPI = origin(env.DISPATCH_COMPAT_NEW_API);
  const oldWeb = origin(env.DISPATCH_COMPAT_OLD_WEB);
  const newWeb = origin(env.DISPATCH_COMPAT_NEW_WEB);
  const ports = [oldAPI, newAPI, oldWeb, newWeb].map(value => {
    const url = new URL(value);
    return url.port || (url.protocol === "https:" ? "443" : "80");
  });
  if (new Set(ports).size !== ports.length) throw new Error("Compatibility requires four distinct allocated listeners");
  const apiURL = direction === "old" ? oldAPI : newAPI;
  const webURL = direction === "old" ? newWeb : oldWeb;
  if (origin(env.NEXT_PUBLIC_API_URL) !== apiURL || origin(env.PLAYWRIGHT_BASE_URL) !== webURL) {
    throw new Error("Compatibility API and production Web must match the selected cross-version lane");
  }
  const oldSource = env.DISPATCH_COMPAT_OLD_SOURCE_ROOT;
  const newSource = env.DISPATCH_COMPAT_NEW_SOURCE_ROOT;
  const newCommit = env.DISPATCH_COMPAT_NEW_COMMIT;
  if (!oldSource || !newSource || !isAbsolute(oldSource) || !isAbsolute(newSource) || oldSource === newSource
    || !newCommit || !/^[a-f0-9]{40}$/.test(newCommit) || newCommit === baselineCommit) {
    throw new Error("Compatibility requires explicit distinct source roots and a full candidate commit");
  }
  return { database, apiURL, webURL, oldSource, newSource, newCommit };
}

export function assertCompatibilitySources(allocation: ReturnType<typeof compatibilityAllocation>, checkout: string): void {
  const oldSource = realpathSync(allocation.oldSource);
  const newSource = realpathSync(allocation.newSource);
  if (oldSource === newSource || realpathSync(checkout) !== newSource) {
    throw new Error("Compatibility tests must run from their declared candidate checkout");
  }
  // Ambient GIT_DIR/config/object overrides must not redirect the identity check.
  const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  for (const [root, expected] of [[oldSource, baselineCommit], [newSource, allocation.newCommit]] as const) {
    const git = (...args: string[]) => execFileSync("git", ["--no-replace-objects", "-c", "core.fsmonitor=false", ...args], {
      cwd: root, env: { ...gitEnv, GIT_NO_REPLACE_OBJECTS: "1" }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    if (realpathSync(git("rev-parse", "--show-toplevel")) !== root || git("rev-parse", "HEAD") !== expected) {
      throw new Error("Compatibility source identity differs from the published baseline or selected candidate");
    }
    const grafts = git("rev-parse", "--path-format=absolute", "--git-path", "info/grafts");
    if (existsSync(grafts) && readFileSync(grafts, "utf8").trim()) throw new Error("Compatibility rejects grafted source history");
    try { git("diff", "--quiet", "HEAD", "--"); }
    catch { throw new Error("Compatibility requires committed source before production acceptance"); }
    if (git("ls-files", "--others", "--exclude-standard", "--", "apps", "packages", "server", "scripts", "e2e")) {
      throw new Error("Compatibility source contains uncommitted product or acceptance files");
    }
  }
}
