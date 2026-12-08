#!/usr/bin/env bash
# Registry-level behaviour of scripts/dev-env.sh, with no services started.
#
# Everything here runs against a throwaway MULTICA_DEV_HOME holding hand-written
# manifests, so the verbs are exercised end to end without a database, a
# backend, or a port.
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

export MULTICA_DEV_HOME="$tmp_dir/dev"
export MULTICA_DEV_WORKSPACES_PARENT="$tmp_dir/workspaces-parent"
export MULTICA_DEV_DESKTOP_APP_DATA="$tmp_dir/app-data"
export MULTICA_DEV_PROFILES_HOME="$tmp_dir/profiles"

fake_bin="$tmp_dir/bin"
mkdir -p "$fake_bin"
cat > "$fake_bin/psql" <<'EOF'
#!/usr/bin/env bash
case " $* " in
  *" DROP DATABASE "*) [ "${FAIL_DROP:-0}" != 1 ] ;;
  *) printf '1\n' ;;
esac
EOF
chmod +x "$fake_bin/psql"
export PATH="$fake_bin:$PATH"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

require_contains() {
  local file=$1 expected=$2
  if ! grep -Fq "$expected" "$file"; then
    echo "Expected output to contain: $expected" >&2
    echo "Observed:" >&2
    sed 's/^/  /' "$file" >&2
    exit 1
  fi
}

dev_env() {
  bash "$root_dir/scripts/dev-env.sh" "$@"
}

write_manifest() {
  local name=$1 dir=$2 offset=$3
  local profile="dev-dev-env-test-$offset"
  mkdir -p "$MULTICA_DEV_HOME/envs/$name/logs"
  cat > "$MULTICA_DEV_HOME/envs/$name/manifest.env" <<EOF
NAME=$name
DIR=$(printf '%q' "$dir")
CREATED_AT=2026-01-01T00:00:00Z
OWNER=agent
TTL_HOURS=0
ENV_FILE=.env.example
OFFSET=$offset
BACKEND_PORT=$((18080 + offset))
FRONTEND_PORT=$((13000 + offset))
DB_NAME=multica_dev_env_test_$offset
DATABASE_URL=postgres://multica:multica@localhost:5432/multica_dev_env_test_$offset?sslmode=disable
PROFILE=$profile
WORKSPACES_ROOT=$(printf '%q' "$MULTICA_DEV_WORKSPACES_PARENT/multica_workspaces_$profile")
DESKTOP_RENDERER_PORT=$((5174 + offset))
DESKTOP_APP_SUFFIX=$name
EOF
}

out="$tmp_dir/out"

# Private history cursors refuse public defaults even in development. Prepare
# a persisted key without evaluating config content or rotating a custom key.
node - "$root_dir/scripts/dev-env.sh" "$tmp_dir/signing-key" <<'JS'
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseEnv } = require("node:util");
const [script, root] = process.argv.slice(2);
fs.mkdirSync(root);
const run = (file, extra = {}) => {
  const env = { ...process.env, ...extra };
  if (!("APP_ENV" in extra)) delete env.APP_ENV;
  if (!("JWT_SECRET" in extra)) delete env.JWT_SECRET;
  const result = spawnSync("bash", ["-c", 'source "$1"; ensure_dev_signing_key "$2"', "_", script, file], { env, encoding: "utf8" });
  assert.equal(result.status, 0, "signing-key preparation failed");
  return result.stdout + result.stderr;
};
const keys = new Set();
for (const [name, setting] of [
  ["missing", ""], ["empty", "JWT_SECRET=\n"],
  ["default", "JWT_SECRET=multica-dev-secret-change-in-production\n"],
  ["template", "JWT_SECRET=change-me-in-production\n"],
  ["quoted", "export JWT_SECRET='  change-me-in-production  '\n"],
  ["whitespace", 'JWT_SECRET="  "\n'],
]) {
  const file = path.join(root, `${name}.env`);
  const original = `# Preserve the rest of the configuration\nAPP_ENV=development\n${setting}OTHER_SETTING=retained\n`;
  fs.writeFileSync(file, original, { mode: 0o644 });
  const output = run(file);
  const text = fs.readFileSync(file, "utf8"), config = parseEnv(text);
  assert.ok(/^[a-f0-9]{64}$/.test(config.JWT_SECRET), `${name}: missing secure key`);
  assert.equal(config.OTHER_SETTING, "retained");
  assert.ok(text.includes("# Preserve the rest of the configuration"));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.ok(!output.includes(config.JWT_SECRET), `${name}: secret leaked`);
  assert.ok(!keys.has(config.JWT_SECRET), `${name}: reused another environment's key`);
  keys.add(config.JWT_SECRET);
  run(file);
  assert.ok(fs.readFileSync(file, "utf8") === text, `${name}: repeated preparation rotated the key`);
}
for (const [name, original, extra] of [
  ["custom", 'APP_ENV=development\nJWT_SECRET="custom-key-with-$-literal"\n', {}],
  ["production", "APP_ENV=production\nJWT_SECRET=\n", {}],
  ["production-case", 'APP_ENV=" Production "\nJWT_SECRET=change-me-in-production\n', {}],
  ["production-expansion", 'APP_ENV="${REVIEW_MODE}"\nJWT_SECRET=\n', { REVIEW_MODE: "production" }],
  ["mode-command", 'APP_ENV=$(printf production)\nJWT_SECRET=\n', {}],
  ["mode-backticks", 'APP_ENV=`printf production`\nJWT_SECRET=\n', {}],
  ["inherited-production", "JWT_SECRET=\n", { APP_ENV: "production" }],
  ["inherited-custom", "APP_ENV=development\n", { JWT_SECRET: "inherited-custom-secret" }],
]) {
  const file = path.join(root, `${name}.env`);
  fs.writeFileSync(file, original);
  run(file, extra);
  assert.ok(fs.readFileSync(file, "utf8") === original, `${name}: existing configuration was changed`);
}
const inert = path.join(root, "inert.env"), marker = path.join(root, "unexpected-command");
fs.writeFileSync(inert, `OTHER_SETTING=$(touch '${marker}')\nJWT_SECRET=\n`);
run(inert);
assert.equal(fs.existsSync(marker), false, "preparation evaluated configuration as shell code");
assert.ok(fs.readdirSync(root).every(name => name.endsWith(".env")), "temporary key files leaked");
JS

# Linux lsof can miss a renamed next-server listener. Socket discovery must
# still produce the actual PID, while component ownership remains separate.
socket_probe="$tmp_dir/socket-probe.sh"
cat > "$socket_probe" <<'EOF'
set -euo pipefail
source "$1"
mode=$2
lsof() { [ "$mode" = lsof ] && printf '456\n'; }
ss() {
  [ "$*" = '-H -ltnp sport = :13071' ] || return 8
  [ "$mode" != empty ] && printf 'LISTEN 0 511 *:13071 *:* users:(("next-server",pid=789,fd=19))\n'
}
port_listener_pid 13071
EOF
[ "$(bash "$socket_probe" "$root_dir/scripts/dev-env.sh" lsof)" = 456 ] || fail "lsof PID changed"
[ "$(bash "$socket_probe" "$root_dir/scripts/dev-env.sh" socket)" = 789 ] || fail "socket listener was missed after lsof returned no PID"
[ -z "$(bash "$socket_probe" "$root_dir/scripts/dev-env.sh" empty)" ] || fail "empty port gained an invented PID"

# ---------------------------------------------------------------------------
# An empty registry is a normal state, not an error.
# ---------------------------------------------------------------------------
dev_env list > "$out" 2>&1 || fail "list on an empty registry must succeed"
require_contains "$out" "No environments registered"

dev_env list --json > "$out" 2>&1 || fail "list --json on an empty registry must succeed"
if [ "$(cat "$out")" != "[]" ]; then
  fail "list --json on an empty registry = $(cat "$out"), want []"
fi

# Exercise the real startup/read selectors with several records for one checkout.
# Stub only service boundaries: no database, listener or developer config is used.
selection_root="$tmp_dir/selection"
mkdir -p "$selection_root/checkout/scripts" "$selection_root/other-checkout"
cp "$root_dir/scripts/local-env.sh" "$selection_root/checkout/scripts/local-env.sh"
cat > "$selection_root/checkout/config.env" <<'EOF'
PORT=18981
FRONTEND_PORT=13901
POSTGRES_DB=multica_selector_new
DATABASE_URL=postgres://fixture:fixture@127.0.0.1:5432/multica_selector_new
MULTICA_DEV_VERIFICATION_CODE=888888
EOF
selection_probe="$selection_root/probe.sh"
cat > "$selection_probe" <<'EOF'
set -euo pipefail
source "$1/scripts/dev-env.sh"
REPO_ROOT=$2
ENV_FILE="$REPO_ROOT/config.env"
DEV_TMPDIR="$REPO_ROOT/tmp"
# This fixture owns PORT; local-env.sh otherwise gives inherited aliases priority.
# In particular, make check exports BACKEND_PORT for its separate allocation.
unset BACKEND_PORT API_PORT SERVER_PORT
shift 2
cmd_gc() { :; }
port_free() { return 0; }
allocate_offset() { printf 901; }
ensure_database() { printf '%s|%s|%s|%s\n' "$NAME" "$BACKEND_PORT" "$FRONTEND_PORT" "$DB_NAME" > "$REPO_ROOT/selected"; }
migrate_database() { :; }
start_api() { :; }
print_handoff() { :; }
if [ "${1:-}" = read ]; then
  shift
  resolve_env_for_read "${1:-}"
  printf '%s\n' "$NAME"
else
  cmd_up --components api "$@"
fi
EOF
original_dev_home="$MULTICA_DEV_HOME"
export MULTICA_DEV_HOME="$selection_root/dev"
write_manifest alpha "$selection_root/checkout" 71
write_manifest zeta "$selection_root/checkout" 72
write_manifest foreign "$selection_root/other-checkout" 73
cp "$MULTICA_DEV_HOME/envs/alpha/manifest.env" "$selection_root/alpha.before"
cp "$MULTICA_DEV_HOME/envs/foreign/manifest.env" "$selection_root/foreign.before"

bash "$selection_probe" "$root_dir" "$selection_root/checkout" --name zeta > "$out" 2>&1 \
  || { cat "$out"; fail "explicit startup could not select its named environment"; }
[ "$(cat "$selection_root/checkout/selected")" = 'zeta|18152|13072|multica_dev_env_test_72' ] \
  || fail "explicit startup selected another same-directory allocation"
cmp "$selection_root/alpha.before" "$MULTICA_DEV_HOME/envs/alpha/manifest.env" \
  || fail "named startup modified the other allocation"

for selection_args in read '' '--name foreign'; do
  rm -f "$selection_root/checkout/selected"
  cp "$selection_root/checkout/config.env" "$selection_root/config.before"
  status=0
  # Word splitting here deliberately supplies the three CLI argument cases.
  bash "$selection_probe" "$root_dir" "$selection_root/checkout" $selection_args > "$out" 2>&1 || status=$?
  [ "$status" -ne 0 ] || fail "unsafe environment selection succeeded: $selection_args"
  [ ! -e "$selection_root/checkout/selected" ] || fail "unsafe selection reached database setup"
  cmp "$selection_root/config.before" "$selection_root/checkout/config.env" \
    || fail "unsafe selection changed source configuration"
  if [ "$selection_args" = '--name foreign' ]; then
    require_contains "$out" 'different directory'
  else
    require_contains "$out" 'Multiple environments'
    require_contains "$out" 'alpha'
    require_contains "$out" 'zeta'
    require_contains "$out" 'explicit'
  fi
done
cmp "$selection_root/foreign.before" "$MULTICA_DEV_HOME/envs/foreign/manifest.env" \
  || fail "foreign startup modified the other checkout's record"

BACKEND_PORT=19999 API_PORT=19998 SERVER_PORT=19997 \
  bash "$selection_probe" "$root_dir" "$selection_root/checkout" --name new > "$out" 2>&1 \
  || { cat "$out"; fail "a new explicit name could not allocate independently"; }
[ "$(cat "$selection_root/checkout/selected")" = 'new|18981|13901|multica_selector_new' ] \
  || fail "a new explicit name reused an existing allocation"
[ "$(bash "$selection_probe" "$root_dir" "$selection_root/checkout" read zeta)" = zeta ] \
  || fail "named read did not select the exact allocation"
rm -rf "$MULTICA_DEV_HOME/envs/alpha" "$MULTICA_DEV_HOME/envs/new"
[ "$(bash "$selection_probe" "$root_dir" "$selection_root/checkout" read)" = zeta ] \
  || fail "unique same-directory read stopped working"
bash "$selection_probe" "$root_dir" "$selection_root/checkout" > "$out" 2>&1 \
  || { cat "$out"; fail "unique same-directory startup stopped working"; }
[ "$(cat "$selection_root/checkout/selected")" = 'zeta|18152|13072|multica_dev_env_test_72' ] \
  || fail "unique same-directory startup changed the allocation"
export MULTICA_DEV_HOME="$original_dev_home"

# ---------------------------------------------------------------------------
# Manifest serialization and user-provided names are safe. A manifest is
# sourced by Bash, so values must be shell-escaped and a name must never be
# able to walk outside envs/ before destroy eventually runs rm -rf.
# ---------------------------------------------------------------------------
quoted="$tmp_dir/quoted.env"
dangerous='a path with spaces;$(touch should-not-exist)'
bash -c 'source "$1"; write_manifest_value DIR "$2"' _ "$root_dir/scripts/dev-env.sh" "$dangerous" > "$quoted"
loaded="$(bash -c 'source "$1"; printf %s "$DIR"' _ "$quoted")"
[ "$loaded" = "$dangerous" ] || fail "manifest value did not round-trip safely"
[ ! -e "$root_dir/should-not-exist" ] || fail "loading a manifest executed its value"

status=0
dev_env up --name ../../escape > "$out" 2>&1 || status=$?
[ "$status" -ne 0 ] || fail "up accepted a path-traversing environment name"
require_contains "$out" "Invalid environment name"

status=0
dev_env up --ttl nope > "$out" 2>&1 || status=$?
[ "$status" -ne 0 ] || fail "up accepted a non-numeric TTL"
require_contains "$out" "TTL must be a positive integer"

# Rewriting an allocated database name must preserve the existing connection
# endpoint, credentials and query parameters.
rewritten="$(bash -c 'source "$1"; database_url_with_name "$2" "$3"' _ \
  "$root_dir/scripts/dev-env.sh" \
  'postgres://dev:p%40ss@127.0.0.1:55432/old_db?sslmode=require&application_name=dev' \
  'new_db')"
[ "$rewritten" = 'postgres://dev:p%40ss@127.0.0.1:55432/new_db?sslmode=require&application_name=dev' ] \
  || fail "database URL rewrite changed more than the database name: $rewritten"

# A cold explicit endpoint must never fall back to creating its database in
# the shared Compose server. Exercise both public entry points with fake
# transports; no service or developer database is touched by these probes.
database_probe="$tmp_dir/database-probe"
mkdir -p "$database_probe/bin"
cat > "$database_probe/bin/psql" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$DATABASE_PROBE/psql.log"
count=0
[ ! -f "$DATABASE_PROBE/attempts" ] || count="$(cat "$DATABASE_PROBE/attempts")"
count=$((count + 1))
printf '%s\n' "$count" > "$DATABASE_PROBE/attempts"
case "${DATABASE_PROBE_MODE:-ready}" in
  delayed) [ "$count" -gt 1 ] || exit 2 ;;
  unavailable|bad-auth) exit 2 ;;
  shared) [ -f "$DATABASE_PROBE/shared-started" ] || exit 2 ;;
esac
if [[ " $* " == *' -c '* || " $* " == *' -tAc '* || " $* " == *' -Atqc '* ]]; then
  case "$*" in
    *pg_database*) ;;
    *'CREATE DATABASE'*) printf '%s\n' "$*" >> "$DATABASE_PROBE/created.log" ;;
    *) printf '1\n' ;;
  esac
else
  cat >> "$DATABASE_PROBE/sql.log"
  printf '%s\n' "$*" >> "$DATABASE_PROBE/created.log"
fi
EOF
cat > "$database_probe/bin/pg_isready" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$DATABASE_PROBE/readiness.log"
[ "${DATABASE_PROBE_MODE:-ready}" != bad-auth ] || exit 0
exit 2
EOF
cat > "$database_probe/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$DATABASE_PROBE/docker.log"
if [ "$*" = 'compose up -d postgres' ]; then
  touch "$DATABASE_PROBE/shared-started"
elif [[ "$*" == *pg_isready* ]]; then
  exit 0
elif [[ "$*" == *'CREATE DATABASE'* ]]; then
  touch "$DATABASE_PROBE/wrong-server-create"
fi
EOF
cat > "$database_probe/bin/sleep" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$database_probe/bin/"*

probe_database() {
  local entry=$1 label=$2 mode=$3 url=$4
  local probe="$database_probe/$label"
  mkdir -p "$probe"
  {
    printf 'DATABASE_URL=%q\n' "$url"
    printf 'POSTGRES_DB=stale_env_database\nPOSTGRES_PORT=5432\n'
    printf 'POSTGRES_USER=stale_user\nPOSTGRES_PASSWORD=stale_password\n'
  } > "$probe/config.env"
  if [ "$entry" = registry ]; then
    DATABASE_PROBE="$probe" DATABASE_PROBE_MODE="$mode" PATH="$database_probe/bin:$PATH" \
      bash -c 'source "$1"; ENV_FILE=$2; load_env_file "$ENV_FILE"; ensure_database' \
      _ "$root_dir/scripts/dev-env.sh" "$probe/config.env" > "$probe/output.log" 2>&1
  else
    DATABASE_PROBE="$probe" DATABASE_PROBE_MODE="$mode" PATH="$database_probe/bin:$PATH" \
      bash "$root_dir/scripts/ensure-postgres.sh" "$probe/config.env" > "$probe/output.log" 2>&1
  fi
}

for database_entry in registry standalone; do
  label="$database_entry-delayed"
  probe_database "$database_entry" "$label" delayed \
    'postgres://actual:p%40ss@127.0.0.1:55432/actual_db?sslmode=disable' \
    || fail "$database_entry did not wait for its explicit database endpoint"
  [ ! -s "$database_probe/$label/docker.log" ] \
    || fail "$database_entry started shared Docker for a nondefault endpoint"
  require_contains "$database_probe/$label/psql.log" 'postgres://actual:p%40ss@127.0.0.1:55432/postgres?sslmode=disable'
  require_contains "$database_probe/$label/created.log" 'actual_db'
  if grep -Fq 'stale_env_database' "$database_probe/$label/created.log"; then
    fail "$database_entry created POSTGRES_DB instead of the DATABASE_URL database"
  fi
done

for mode in unavailable bad-auth; do
  label="standalone-$mode"
  status=0
  probe_database standalone "$label" "$mode" \
    'postgres://actual:private_password@127.0.0.1:55432/actual_db' || status=$?
  [ "$status" -ne 0 ] || fail "$mode explicit endpoint was reported ready"
  [ ! -s "$database_probe/$label/docker.log" ] || fail "$mode endpoint started shared Docker"
  [ ! -s "$database_probe/$label/created.log" ] || fail "$mode endpoint created a database"
  [ "$(cat "$database_probe/$label/attempts")" -le 30 ] || fail "$mode endpoint retry was unbounded"
  if grep -Fq private_password "$database_probe/$label/output.log"; then
    fail "$mode endpoint exposed URL credentials"
  fi
done

probe_database standalone native-ready ready 'postgres://actual:p%40ss@localhost:5432/actual_db' \
  || fail 'ready default endpoint was rejected'
[ ! -s "$database_probe/native-ready/docker.log" ] || fail 'ready native endpoint started shared Docker'
probe_database standalone shared-start shared 'postgres://actual:p%40ss@localhost:5432/actual_db' \
  || fail 'default shared startup was lost'
require_contains "$database_probe/shared-start/docker.log" 'compose up -d postgres'
[ ! -e "$database_probe/shared-start/wrong-server-create" ] || fail 'shared startup provisioned through docker exec'
require_contains "$database_probe/shared-start/created.log" actual_db

status=0
probe_database standalone native-auth bad-auth 'postgres://actual:private_password@localhost:5432/actual_db' || status=$?
[ "$status" -ne 0 ] || fail 'default endpoint authentication failure was reported ready'
[ ! -s "$database_probe/native-auth/docker.log" ] || fail 'authentication failure started a different server'

for query in 'host=elsewhere' 'hostaddr=192.0.2.1' 'port=55432' 'dbname=other' 'service=other'; do
  label="override-${query%%=*}"
  status=0
  probe_database standalone "$label" ready "postgres://actual:private_password@localhost:5432/actual_db?$query" || status=$?
  [ "$status" -ne 0 ] || fail "ambiguous database routing override was accepted: ${query%%=*}"
  [ ! -s "$database_probe/$label/docker.log" ] || fail 'routing override started shared Docker'
  [ ! -s "$database_probe/$label/psql.log" ] || fail 'routing override connected before validation'
done

probe_database standalone ipv6 delayed 'postgresql://actual:p%40ss@[::1]:5432/actual_db' \
  || fail 'explicit IPv6 endpoint was rejected'
[ ! -s "$database_probe/ipv6/docker.log" ] || fail 'IPv6 endpoint started IPv4-only shared Docker'
require_contains "$database_probe/ipv6/created.log" 'postgresql://actual:p%40ss@[::1]:5432/postgres'

probe_database standalone remote ready 'postgres://actual:p%40ss@db.example.test:55432/actual_db' \
  || fail 'configured remote database was not checked'
[ ! -s "$database_probe/remote/docker.log" ] || fail 'remote endpoint started shared Docker'
[ ! -s "$database_probe/remote/created.log" ] || fail 'remote verification created a database'
require_contains "$database_probe/remote/psql.log" 'postgres://actual:p%40ss@db.example.test:55432/actual_db'

probe_database registry remote-registry ready 'postgres://actual:p%40ss@db.example.test:55432/actual_db' \
  || fail 'registry could not provision its explicitly selected remote database'
[ ! -s "$database_probe/remote-registry/docker.log" ] || fail 'remote registry endpoint started Docker'
require_contains "$database_probe/remote-registry/created.log" 'actual_db'
require_contains "$database_probe/remote-registry/created.log" 'postgres://actual:p%40ss@db.example.test:55432/postgres'

# cmd_up loads the registry after the source env. Provisioning must retain
# that effective endpoint rather than source the older development URL again.
registry_override="$database_probe/registry-override"
mkdir -p "$registry_override"
printf 'DATABASE_URL=postgres://stale:stale@localhost:5432/unowned_database\nPOSTGRES_DB=unowned_database\n' \
  > "$registry_override/config.env"
DATABASE_PROBE="$registry_override" DATABASE_PROBE_MODE=ready PATH="$database_probe/bin:$PATH" \
  bash -c 'source "$1"; ENV_FILE=$2; load_env_file "$ENV_FILE"; export DATABASE_URL="postgres://actual:p%40ss@127.0.0.1:55432/registry_owned" POSTGRES_DB=registry_owned; ensure_database' \
  _ "$root_dir/scripts/dev-env.sh" "$registry_override/config.env" > "$registry_override/output.log" 2>&1 \
  || fail 'effective registry database could not be provisioned'
require_contains "$registry_override/created.log" 'postgres://actual:p%40ss@127.0.0.1:55432/postgres'
require_contains "$registry_override/created.log" registry_owned
if grep -Fq unowned_database "$registry_override/psql.log"; then
  fail 'provisioning reloaded the source env over the effective registry database'
fi

probe_database standalone bounded ready 'postgres://actual:p%40ss@127.0.0.1:55432/actual_db?connect_timeout=0' \
  || fail 'explicit connect timeout could not be bounded'
require_contains "$database_probe/bounded/psql.log" 'connect_timeout=3'
if grep -Fq connect_timeout=0 "$database_probe/bounded/psql.log"; then
  fail 'an unbounded URL timeout overrode the connection probe budget'
fi

probe_database standalone query-encoding ready 'postgres://actual:p%40ss@127.0.0.1:55432/actual_db?application_name=probe%20name&options=-c%20statement_timeout%3D1000&connect_timeout=0' \
  || fail 'encoded non-routing connection options were rejected'
require_contains "$database_probe/query-encoding/psql.log" 'application_name=probe%20name&options=-c%20statement_timeout%3D1000&connect_timeout=3'

probe_database standalone legacy ready '' || fail 'legacy no-URL setup was rejected'
require_contains "$database_probe/legacy/docker.log" 'compose up -d postgres'
require_contains "$database_probe/legacy/docker.log" 'CREATE DATABASE "stale_env_database"'

# ---------------------------------------------------------------------------
# A registered environment is visible to both renderings, and the JSON one
# parses — agents read it, so a stray log line in it is a broken contract.
# ---------------------------------------------------------------------------
write_manifest "probe-901" "$tmp_dir/checkout" 901
mkdir -p "$tmp_dir/checkout"

dev_env list > "$out" 2>&1 || fail "list must succeed with one environment"
require_contains "$out" "probe-901"
require_contains "$out" "18981"

dev_env status probe-901 --json > "$out" 2>&1 || fail "status --json must succeed"
node -e '
  const fs = require("fs");
  const payload = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (payload.name !== "probe-901") throw new Error("name = " + payload.name);
  if (payload.backend_port !== 18981) throw new Error("backend_port = " + payload.backend_port);
  for (const key of ["api", "web", "daemon", "desktop"]) {
    if (!payload.components[key]) throw new Error("missing component " + key);
    if (payload.components[key].state !== "stopped") {
      throw new Error(key + " state = " + payload.components[key].state);
    }
  }
' "$out" || fail "status --json is not machine-readable"

# The source check serves the built renderer directly and does not launch
# Electron Main. Keep that distinction explicit in its status receipt: the
# full Desktop component is not applicable, while the renderer gets its own
# identity and listener ownership check.
renderer_state_dir="$tmp_dir/renderer-state"
mkdir -p "$renderer_state_dir"
cat > "$renderer_state_dir/desktop-renderer.running.json" <<'JSON'
{"pid":321,"origin":"http://127.0.0.1:19999","index_sha256":"renderer-index"}
JSON
renderer_probe="$(
  source "$root_dir/scripts/dev-env.sh"
  STATE_DIR="$renderer_state_dir"
  DESKTOP_RENDERER_PORT=19999
  DESKTOP_RENDERER_ONLY=true
  component_pid() { [ "$1" = desktop-renderer ] && printf '321'; }
  port_listener_pid() { [ "$1" = 19999 ] && printf '321'; }
  listener_belongs_to_component() { [ "$1" = desktop-renderer ] && [ "$2" = 19999 ]; }
  curl() { return 0; }
  printf '%s\n' "$(component_state desktop)"
  printf '%s\n' "$(component_state desktop-renderer)"
)"
printf '%s\n' "$renderer_probe" | grep -Fxq 'not_applicable|http://localhost:19999|renderer-only check; see desktop_renderer' \
  || fail "renderer-only status did not mark full Desktop as not applicable"
printf '%s\n' "$renderer_probe" | grep -Fxq 'running|http://127.0.0.1:19999|pid 321 index renderer-index' \
  || fail "renderer-only status did not report the owned renderer identity"

# Daemon probes must find the same isolated profile whether its directory is
# written with trailing slashes or without them. The fake CLI uses the real
# CLI's task-root/profile layout and never reads the operator's configuration.
profile_probe_home="$tmp_dir/profile probe/profiles"
mkdir -p "$profile_probe_home/profile-probe"
printf 'isolated profile\n' > "$profile_probe_home/profile-probe/config.json"
profile_probe_cli="$tmp_dir/profile-probe-cli"
cat > "$profile_probe_cli" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
[ "$1 $2 $3" = 'daemon status --profile' ]
config="${MULTICA_TASK_CONFIG_ROOT:?}/profiles/$4/config.json"
if [ ! -f "$config" ]; then
  printf '{"status":"unknown_profile"}\n'
  exit 1
fi
[ "$(cat "$config")" = 'isolated profile' ]
printf '{"status":"running","pid":123}\n'
EOF
chmod +x "$profile_probe_cli"
for profile_suffix in '' / ///; do
  probe_state="$(MULTICA_DEV_PROFILES_HOME="$profile_probe_home$profile_suffix" \
    MULTICA_TASK_CONFIG_ROOT=/task/config bash -c '
      source "$1"
      MULTICA_BIN=$2
      PROFILE=profile-probe
      WORKSPACES_ROOT=$3
      component_state daemon
    ' _ "$root_dir/scripts/dev-env.sh" "$profile_probe_cli" "$tmp_dir/workspaces")"
  [ "$probe_state" = 'running|profile-probe|pid 123' ] \
    || fail "daemon could not find isolated profile with suffix '$profile_suffix': $probe_state"
done

# ---------------------------------------------------------------------------
# Stopping an environment that is not running is a no-op that SUCCEEDS.
#
# This is the regression that made `make down` exit 1 after reporting success:
# on bash 3.2 a command substitution whose function ends in a failing command
# aborts the whole script under `set -e`, and "no process is listening on this
# port" is that function's normal answer.
# ---------------------------------------------------------------------------
status=0
dev_env down probe-901 --components api,web > "$out" 2>&1 || status=$?
if [ "$status" -ne 0 ]; then
  echo "Observed:" >&2
  sed 's/^/  /' "$out" >&2
  fail "down on a stopped environment exited $status, want 0"
fi
require_contains "$out" "stopped"

# Commands launched through env-exec must not inherit the daemon-task identity
# hints that make human/profile CLI commands reject --profile.
write_manifest "clean-env-903" "$root_dir" 903
MULTICA_TASK_CONFIG_ROOT=/task/config \
MULTICA_TASK_WORKSPACES_ROOT=/task/workspaces \
MULTICA_WORKSPACES_ROOT=/owner/workspaces \
  dev_env exec clean-env-903 -- sh -c '
    test -z "${MULTICA_TASK_CONFIG_ROOT:-}" &&
    test -z "${MULTICA_TASK_WORKSPACES_ROOT:-}" &&
    test "$MULTICA_WORKSPACES_ROOT" = "$1"
  ' _ "$MULTICA_DEV_WORKSPACES_PARENT/multica_workspaces_dev-dev-env-test-903" \
  > "$out" 2>&1 || fail "env-exec leaked daemon task identity or owner workspaces root"

# A health response without process identity is never proof that the process is
# this checkout's freshly launched API.
if bash -c 'source "$1"; api_started_after '\''{"status":"ok"}'\'' 1' _ "$root_dir/scripts/dev-env.sh"; then
  fail "legacy /health without started_at was accepted as current"
fi

# ---------------------------------------------------------------------------
# A listener that was moved into its own process group still belongs to the
# launcher it descends from.
#
# This is the regression that made `make up` fail on its default components:
# turbo starts each task in a fresh process group, so the Next.js dev server
# that `web-dev` had just started reported a pgid that was not the launcher's
# pid, pgid equality read that as a stranger on the port, and up killed the
# server it had launched a second earlier and exited 1.
# ---------------------------------------------------------------------------
detached_fixture="$tmp_dir/detached-child.mjs"
cat > "$detached_fixture" <<'EOF'
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

// detached: true calls setsid(), which is what a task runner does to the task it
// starts: the child lands outside this process's group while staying its child.
const child = spawn("sleep", ["30"], { detached: true, stdio: "ignore" });
writeFileSync(process.argv[2], String(child.pid));
setTimeout(() => {}, 30_000);
EOF

detached_pid_file="$tmp_dir/detached-child.pid"
node "$detached_fixture" "$detached_pid_file" &
fixture_launcher=$!
for _ in $(seq 1 50); do
  if [ -s "$detached_pid_file" ]; then break; fi
  sleep 0.1
done
[ -s "$detached_pid_file" ] || fail "process-group fixture never reported its child"
detached_child="$(cat "$detached_pid_file")"

fixture_pgid="$(bash -c 'source "$1"; process_group_id "$2"' _ \
  "$root_dir/scripts/dev-env.sh" "$detached_child")"
[ "$fixture_pgid" != "$fixture_launcher" ] \
  || fail "fixture did not reproduce a child outside its launcher's process group"

bash -c 'source "$1"; process_ancestry_includes "$2" "$3"' _ \
  "$root_dir/scripts/dev-env.sh" "$detached_child" "$fixture_launcher" \
  || fail "a process whose parent chain reaches the launcher was not recognised as ours"

if bash -c 'source "$1"; process_ancestry_includes "$2" "$3"' _ \
  "$root_dir/scripts/dev-env.sh" "$$" "$detached_child"; then
  fail "an unrelated process was claimed as a descendant"
fi

kill "$detached_child" "$fixture_launcher" 2>/dev/null || true
wait "$fixture_launcher" 2>/dev/null || true

# ---------------------------------------------------------------------------
# Unknown names and components fail loudly instead of doing something else.
# ---------------------------------------------------------------------------
status=0
dev_env status no-such-env > "$out" 2>&1 || status=$?
[ "$status" -ne 0 ] || fail "status on an unknown environment must fail"
require_contains "$out" "Unknown environment"

status=0
dev_env up --components nope > "$out" 2>&1 || status=$?
[ "$status" -ne 0 ] || fail "up with an unknown component must fail"
require_contains "$out" "Unknown component"

# ---------------------------------------------------------------------------
# gc reports what it would collect and touches nothing in --dry-run. An
# environment whose checkout is gone has no owner left to stop it, which is how
# 152 databases accumulated with nothing on the machine able to list them.
# ---------------------------------------------------------------------------
write_manifest "orphan-902" "$tmp_dir/deleted-checkout" 902

dev_env gc --dry-run > "$out" 2>&1 || fail "gc --dry-run must succeed"
require_contains "$out" "orphan-902 would be collected"
if grep -Fq "probe-901 would be collected" "$out"; then
  fail "gc must not collect an environment whose directory still exists"
fi
[ -f "$MULTICA_DEV_HOME/envs/orphan-902/manifest.env" ] || fail "gc --dry-run deleted a manifest"

# A failed database drop keeps the manifest and slot so cleanup can be retried;
# destroy must never print success and forget the only deletion recipe.
write_manifest "drop-fails-904" "$root_dir" 904
status=0
FAIL_DROP=1 dev_env destroy drop-fails-904 --yes > "$out" 2>&1 || status=$?
[ "$status" -ne 0 ] || fail "destroy succeeded after DROP DATABASE failed"
[ -f "$MULTICA_DEV_HOME/envs/drop-fails-904/manifest.env" ] \
  || fail "destroy discarded the manifest after DROP DATABASE failed"
require_contains "$out" "manifest and slot were kept"
dev_env destroy drop-fails-904 --yes > "$out" 2>&1 || fail "retrying destroy after database recovery failed"

# ---------------------------------------------------------------------------
# destroy consumes the manifest: the slot is free afterwards, which is what
# makes the registry an allocator rather than a second place to leak.
# ---------------------------------------------------------------------------
dev_env destroy probe-901 --yes > "$out" 2>&1 || fail "destroy must succeed"
[ ! -d "$MULTICA_DEV_HOME/envs/probe-901" ] || fail "destroy left the environment directory behind"

dev_env list > "$out" 2>&1 || fail "list must succeed after destroy"
if grep -Fq "probe-901" "$out"; then
  fail "destroyed environment is still listed"
fi

# Declining the confirmation is a successful no-op, not a failure.
printf 'n\n' | dev_env destroy orphan-902 > "$out" 2>&1 || fail "declining destroy must exit 0"
require_contains "$out" "Cancelled."
[ -d "$MULTICA_DEV_HOME/envs/orphan-902" ] || fail "declined destroy removed the environment anyway"


# Production Web is built before launch; reuse requires mode, source, build and
# configuration identity in addition to listener ownership. Unknown listeners
# are never stopped, including when a previous build has a different mode.
web_fixture="$tmp_dir/web-fixture.sh"
cat > "$web_fixture" <<'FIXTURE'
set -euo pipefail
source "$1/scripts/dev-env.sh"
fixture_dir=$2
scenario=$3
REPO_ROOT="$fixture_dir/checkout"
DIR="$REPO_ROOT"
STATE_DIR="$fixture_dir/state"
LOG_DIR="$fixture_dir/logs"
FRONTEND_PORT=13999
BACKEND_PORT=18999
WEB_MODE=production
ENV_FILE=.env
ENVS_DIR="$fixture_dir/registry/envs"
mkdir -p "$REPO_ROOT/apps/web/.next" "$STATE_DIR" "$LOG_DIR"
launched=false
fixture_source_id=source-one
eval "$(declare -f checkout_source_id | sed '1s/checkout_source_id/actual_checkout_source_id/')"
if [ "$scenario" = next-mode ] || [ "$scenario" = real-source-change ]; then
  git -C "$REPO_ROOT" init -q
  printf '.next/\n.multica/\n' > "$REPO_ROOT/.gitignore"
  printf 'import "./.next/dev/types/routes.d.ts";\n' > "$REPO_ROOT/apps/web/next-env.d.ts"
  printf 'export const value = 1;\n' > "$REPO_ROOT/apps/web/source.ts"
  git -C "$REPO_ROOT" add .gitignore apps/web/next-env.d.ts apps/web/source.ts
  git -C "$REPO_ROOT" -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm 'Record fixture input'
fi
curl() { [ -f "$fixture_dir/launched" ]; }
port_free() { [ "$scenario" != stranger ]; }
port_listener_pid() { printf 456; }
listener_belongs_to_component() { [ -f "$fixture_dir/launched" ]; }
checkout_commit() { printf testcommit; }
checkout_source_id() {
  if [ "$scenario" = next-mode ] || [ "$scenario" = real-source-change ]; then
    actual_checkout_source_id
  else
    printf '%s' "$fixture_source_id"
  fi
}
component_pid() { printf '%s' "$$"; }
stop_component() { echo stop >> "$fixture_dir/calls"; }
describe_port_owner() { printf stranger; }
pnpm() {
  echo "pnpm $*" >> "$fixture_dir/calls"
  [ "$scenario" != build-failure ] || return 17
  printf 'test-build\n' > "$REPO_ROOT/apps/web/.next/BUILD_ID"
  if [ "$scenario" = next-mode ] || [ "$scenario" = real-source-change ]; then
    printf 'import "./.next/types/routes.d.ts";\n' > "$REPO_ROOT/apps/web/next-env.d.ts"
  fi
  if [ "$scenario" = real-source-change ]; then printf 'export const value = 2;\n' > "$REPO_ROOT/apps/web/source.ts"; fi
  if [ "$scenario" = config-change ]; then printf 'DOCS_URL=http://changed\n' > "$REPO_ROOT/.env"; fi
}
launch_detached() {
  echo "launch $*" >> "$fixture_dir/calls"
  [ -s "$REPO_ROOT/apps/web/.next/BUILD_ID" ]
  printf '%s\n' "$$" > "$(pid_file web)"
  launched=true
  touch "$fixture_dir/launched"
}
if [ "$scenario" = active-other ]; then
  mkdir -p "$ENVS_DIR/other"
  {
    write_manifest_value NAME other
    write_manifest_value DIR "$REPO_ROOT"
    write_manifest_value OFFSET 999
    write_manifest_value PROFILE other
    write_manifest_value FRONTEND_PORT 13998
  } > "$ENVS_DIR/other/manifest.env"
fi
start_web
if [ "$scenario" = next-mode ]; then
  web_identity_matches
  exit 0
fi
[ "$scenario" = success ] || exit 1
[ "$(json_field "$(cat "$STATE_DIR/web.running.json")" mode)" = production ]
[ "$(json_field "$(cat "$STATE_DIR/web.running.json")" build_id)" = test-build ]
start_web
[ "$(grep -c '^launch ' "$fixture_dir/calls")" -eq 1 ]
fixture_source_id=source-two
! web_identity_matches || { echo "Unexpected match in rejection assertion" >&2; exit 1; }
fixture_source_id=source-one
REMOTE_API_URL=http://localhost:18998
! web_identity_matches || { echo "Unexpected match in rejection assertion" >&2; exit 1; }
REMOTE_API_URL=http://localhost:18999
WEB_MODE=development
! web_identity_matches || { echo "Unexpected match in rejection assertion" >&2; exit 1; }
WEB_MODE=production
printf 'changed-build\n' > "$REPO_ROOT/apps/web/.next/BUILD_ID"
! web_identity_matches || { echo "Unexpected match in rejection assertion" >&2; exit 1; }
FIXTURE
for scenario in success next-mode real-source-change stranger build-failure config-change active-other; do
  mkdir -p "$tmp_dir/web-$scenario"
  status=0
  bash "$web_fixture" "$root_dir" "$tmp_dir/web-$scenario" "$scenario" > "$out" 2>&1 || status=$?
  if [ "$scenario" = success ] || [ "$scenario" = next-mode ]; then
    [ "$status" = 0 ] || { cat "$out"; fail "production Web fixture failed"; }
    require_contains "$tmp_dir/web-$scenario/calls" 'launch web pnpm --dir'
    require_contains "$tmp_dir/web-$scenario/calls" 'exec next start --port 13999'
  else
    [ "$status" -ne 0 ] || fail "$scenario unexpectedly succeeded"
    if [ -f "$tmp_dir/web-$scenario/calls" ]; then
      ! grep -Eq '^launch |^stop' "$tmp_dir/web-$scenario/calls" || fail "$scenario launched/stopped a service"
    fi
  fi
done


# Focused production runs must rebuild an owned API after dirty source/config
# changes even if HEAD is unchanged. Development may reuse dirty source, but a
# changed persisted configuration must restart even after an interrupted `up`.
api_fixture="$tmp_dir/api-fixture.sh"
cat > "$api_fixture" <<'FIXTURE'
set -euo pipefail
source "$1/scripts/dev-env.sh"
fixture_dir=$2
scenario=$3
STATE_DIR="$fixture_dir/state"
LOG_DIR="$fixture_dir/logs"
WEB_MODE=production
ENV_FILE=.env
BACKEND_PORT=18999
mkdir -p "$STATE_DIR" "$LOG_DIR"
launched=false
fixture_source_id=source-one
fixture_config_id=config-one
fixture_health='{"pid":456,"commit":"testcommit","started_at":"2026-09-24T00:00:00Z"}'
health_json() { [ "$launched" = true ] && printf '%s' "$fixture_health"; }
health_belongs_to_api() { [ "$launched" = true ]; }
api_started_after() { return 0; }
sleep() { echo "Unexpected API readiness wait in fixture" >&2; return 1; }
port_free() { [ "$launched" = false ]; }
checkout_commit() { printf testcommit; }
checkout_source_id() { printf '%s' "$fixture_source_id"; }
api_configuration_id() { printf '%s' "$fixture_config_id"; }
component_pid() { [ "$launched" = true ] && printf '%s' "$$"; }
stop_component() { echo stop >> "$fixture_dir/calls"; launched=false; }
launch_detached() {
  echo launch >> "$fixture_dir/calls"
  launched=true
  printf '%s\n' "$$" > "$(pid_file api)"
  if [ "$scenario" = changing-source ]; then fixture_source_id=source-two; fi
  if [ "$scenario" = changing-config ]; then fixture_config_id=config-two; fi
}
start_api
[ "$scenario" = success ] || exit 1
[ "$(json_field "$(cat "$STATE_DIR/api.running.json")" listener_pid)" = 456 ]
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 1 ]
fixture_source_id=source-two
! api_identity_matches "$fixture_health" testcommit || { echo "Unexpected match in rejection assertion" >&2; exit 1; }
WEB_MODE=development
api_identity_matches "$fixture_health" testcommit
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 1 ]
WEB_MODE=production
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 2 ]
fixture_config_id=config-two
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 3 ]
WEB_MODE=development
fixture_config_id=config-three
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 4 ]
start_api
[ "$(grep -c '^launch$' "$fixture_dir/calls")" -eq 4 ]
FIXTURE
for scenario in success changing-source changing-config; do
  mkdir -p "$tmp_dir/api-$scenario"
  status=0
  bash "$api_fixture" "$root_dir" "$tmp_dir/api-$scenario" "$scenario" > "$out" 2>&1 || status=$?
  if [ "$scenario" = success ]; then
    [ "$status" = 0 ] || { cat "$out"; fail "production API fixture failed"; }
  else
    [ "$status" -ne 0 ] || fail "$scenario unexpectedly reused an API"
    require_contains "$tmp_dir/api-$scenario/calls" stop
  fi
done

# An inherited signing key is also part of API configuration identity, even
# when the file has no assignment. Only the digest may be emitted.
printf 'APP_ENV=development\n' > "$tmp_dir/fingerprint.env"
key_fingerprint() {
  JWT_SECRET="$1" bash -c 'source "$1"; ENV_FILE=$2; api_configuration_id' _ \
    "$root_dir/scripts/dev-env.sh" "$tmp_dir/fingerprint.env"
}
first_key_fingerprint="$(key_fingerprint synthetic-signing-key-one)"
[ "$first_key_fingerprint" = "$(key_fingerprint synthetic-signing-key-one)" ] \
  || fail "stable inherited signing key changed API identity"
[ "$first_key_fingerprint" != "$(key_fingerprint synthetic-signing-key-two)" ] \
  || fail "changed inherited signing key did not change API identity"
[[ "$first_key_fingerprint" =~ ^[a-f0-9]{64}$ ]] || fail "API identity exposed more than its digest"


# Two check runs can allocate distinct ports but must serialize the shared
# checkout build output. Hold barriers before build completion and PID capture.
lock_fixture="$tmp_dir/lock-fixture.sh"
cat > "$lock_fixture" <<'FIXTURE'
set -euo pipefail
source "$1/scripts/dev-env.sh"
REPO_ROOT=$2
WEB_MODE=production
scenario=$3
start_web_locked() {
  printf '%s\n' "$scenario" >> "$REPO_ROOT/builders"
  [ "$scenario" != failure ] || return 41
  touch "$REPO_ROOT/building"
  for _ in $(seq 1 100); do
    [ -f "$REPO_ROOT/release-build" ] && break
    sleep 0.05
  done
  [ -f "$REPO_ROOT/release-build" ]
  touch "$REPO_ROOT/launching"
  for _ in $(seq 1 100); do
    [ -f "$REPO_ROOT/release-launch" ] && break
    sleep 0.05
  done
  [ -f "$REPO_ROOT/release-launch" ]
  touch "$REPO_ROOT/listener-registered"
}
start_web
FIXTURE
lock_checkout="$tmp_dir/lock-checkout"
mkdir -p "$lock_checkout"
bash "$lock_fixture" "$root_dir" "$lock_checkout" first > "$tmp_dir/first-builder.log" 2>&1 &
first_builder=$!
for _ in $(seq 1 100); do
  [ -f "$lock_checkout/building" ] && break
  sleep 0.05
done
[ -f "$lock_checkout/building" ] || fail "first builder missed barrier"
if bash "$lock_fixture" "$root_dir" "$lock_checkout" second > "$out" 2>&1; then
  fail "second builder entered during build"
fi
require_contains "$out" 'Refusing to modify the shared build output'
touch "$lock_checkout/release-build"
for _ in $(seq 1 100); do
  [ -f "$lock_checkout/launching" ] && break
  sleep 0.05
done
[ -f "$lock_checkout/launching" ] || fail "first builder missed launch barrier"
if bash "$lock_fixture" "$root_dir" "$lock_checkout" second > "$out" 2>&1; then
  fail "second builder entered between build and PID registration"
fi
[ "$(cat "$lock_checkout/builders")" = first ] || fail "concurrent builder touched output"
touch "$lock_checkout/release-launch"
wait "$first_builder" || { cat "$tmp_dir/first-builder.log"; fail "first builder failed"; }
[ -f "$lock_checkout/listener-registered" ] || fail "lock released before PID registration"
[ ! -d "$lock_checkout/.multica/web-build.lock.d" ] || fail "successful build leaked lock"
status=0
bash "$lock_fixture" "$root_dir" "$lock_checkout" failure > "$out" 2>&1 || status=$?
[ "$status" = 41 ] || fail "build failure lost its exit status"
[ ! -d "$lock_checkout/.multica/web-build.lock.d" ] || fail "failed build leaked lock"


# Only the generated Next dev/prod route-types import is normalized. Other
# changes in that same declaration, file identity, and app source still matter.
source_checkout="$tmp_dir/source-checkout"
mkdir -p "$source_checkout/apps/web" "$source_checkout/packages/core"
git -C "$source_checkout" init -q
printf 'import "./.next/dev/types/routes.d.ts";\n' > "$source_checkout/apps/web/next-env.d.ts"
printf 'export const original = true;\n' > "$source_checkout/packages/core/example.ts"
git -C "$source_checkout" add .
git -C "$source_checkout" -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm 'Record fingerprint fixture'
source_fingerprint() {
  bash -c 'source "$1"; DIR=$2; checkout_source_id' _ "$root_dir/scripts/dev-env.sh" "$source_checkout"
}
original_fingerprint="$(source_fingerprint)"
printf 'import "./.next/types/routes.d.ts";\n' > "$source_checkout/apps/web/next-env.d.ts"
[ "$(source_fingerprint)" = "$original_fingerprint" ] || fail "generated Next mode switch changed identity"
printf 'declare const modified: string;\n' >> "$source_checkout/apps/web/next-env.d.ts"
[ "$(source_fingerprint)" != "$original_fingerprint" ] || fail "other next-env declaration edit was ignored"
printf 'import "./.next/types/routes.d.ts";\n' > "$source_checkout/apps/web/next-env.d.ts"
chmod +x "$source_checkout/apps/web/next-env.d.ts"
[ "$(source_fingerprint)" != "$original_fingerprint" ] || fail "next-env file-mode edit was ignored"
chmod -x "$source_checkout/apps/web/next-env.d.ts"
rm "$source_checkout/apps/web/next-env.d.ts"
[ "$(source_fingerprint)" != "$original_fingerprint" ] || fail "next-env deletion was ignored"
printf 'import "./.next/types/routes.d.ts";\n' > "$source_checkout/apps/web/next-env.d.ts"
printf 'export const original = false;\n' > "$source_checkout/packages/core/example.ts"
[ "$(source_fingerprint)" != "$original_fingerprint" ] || fail "tracked source edit was ignored"
printf 'export const original = true;\n' > "$source_checkout/packages/core/example.ts"
printf 'export const added = true;\n' > "$source_checkout/packages/core/new.ts"
[ "$(source_fingerprint)" != "$original_fingerprint" ] || fail "untracked source edit was ignored"

echo "✓ dev-env.sh registry behaviour verified"
