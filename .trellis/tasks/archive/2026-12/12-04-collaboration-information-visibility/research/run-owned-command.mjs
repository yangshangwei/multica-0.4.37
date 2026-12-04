import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { spawn } from 'node:child_process';
import pg from 'pg';

const [lane, ...command] = process.argv.slice(2);
const ledger = JSON.parse(fs.readFileSync(new URL('./environments.json', import.meta.url), 'utf8'));
const allocation = ledger.allocations.find((item) => item.lane === lane);
if (!allocation || command.length === 0) throw new Error('An allocated lane and command are required');
const configured = parseEnv(fs.readFileSync(allocation.env_file, 'utf8'));
const url = new URL(configured.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(url.hostname) || decodeURIComponent(url.pathname.slice(1)) !== allocation.database) {
  throw new Error('Database allocation does not match the private configuration');
}
const db = new pg.Client({ connectionString: configured.DATABASE_URL, connectionTimeoutMillis: 5000 });
try {
  await db.connect();
  const identity = await db.query('SELECT current_database() AS database');
  if (identity.rows[0]?.database !== allocation.database) throw new Error('Database identity mismatch');
} finally { await db.end(); }
const env = { ...process.env, ...configured };
for (const key of ['MULTICA_TASK_CONFIG_ROOT', 'MULTICA_TASK_WORKSPACES_ROOT', 'MULTICA_WORKSPACES_ROOT', 'MULTICA_TOKEN', 'MULTICA_AGENT_ID', 'MULTICA_TASK_ID']) delete env[key];
if (lane !== 'api') {
  for (const key of ['DATABASE_MAX_CONNS', 'DATABASE_MIN_CONNS', 'MULTICA_RESOURCE_PUBLISH_DIR']) delete env[key];
}
console.log(`Verified ${lane} database: ${allocation.database}`);
const child = spawn(command[0], command.slice(1), { env, stdio: 'inherit' });
child.on('error', () => { console.error('Owned command could not start'); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
