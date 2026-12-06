/** Refuse fixture writes until the explicit task database and effective PG target agree. */
export function assertDispatchAllocation(env: Record<string, string | undefined>): string {
  const expected = env.DISPATCH_E2E_DATABASE;
  if (!expected || !/^multica_(?:dispatch|personal_work)_[a-z0-9_]+$/.test(expected)
    || env.TASK_DATABASE_NAME !== expected || env.E2E_PASSWORD_AUTH !== "1") {
    throw new Error("Conversion fixtures require an explicitly allocated password test database");
  }
  let configured: URL;
  try { configured = new URL(env.DATABASE_URL ?? ""); }
  catch { throw new Error("Conversion fixtures require a valid task database URL"); }
  if (!["postgres:", "postgresql:"].includes(configured.protocol)
    || !["localhost", "127.0.0.1", "[::1]"].includes(configured.hostname)
    || configured.search || configured.hash || configured.port === "0"
    || (configured.port && (!/^\d+$/.test(configured.port) || Number(configured.port) > 65535))
    || configured.pathname !== `/${expected}`) {
    throw new Error("Conversion fixtures require the matching loopback task database without connection overrides");
  }
  return expected;
}

/** A second API is opt-in too; never register actors on an old hardcoded listener. */
export function dispatchOtherOrigin(env: Record<string, string | undefined>): string {
  let other: URL;
  let primary: URL;
  try {
    other = new URL(env.DISPATCH_E2E_OTHER_API_URL ?? "");
    primary = new URL(env.COLLABORATION_E2E_API_URL ?? "");
  } catch { throw new Error("Conversion Server-switch acceptance requires an explicitly allocated second API"); }
  if (!["http:", "https:"].includes(other.protocol)
    || !["localhost", "127.0.0.1", "[::1]"].includes(other.hostname)
    || other.username || other.password || other.pathname !== "/" || other.search || other.hash
    || other.port === "0"
    || (other.protocol === primary.protocol && other.port === primary.port)) {
    throw new Error("Conversion Server-switch acceptance requires a distinct credential-free loopback API origin");
  }
  return other.origin;
}
