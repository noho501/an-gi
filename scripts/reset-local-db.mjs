import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const LOCAL_D1_STATE = path.join(REPO_ROOT, '.wrangler', 'state', 'v3', 'd1');

if (fs.existsSync(LOCAL_D1_STATE)) {
  fs.rmSync(LOCAL_D1_STATE, { recursive: true, force: true });
  console.log('[reset-local-db] Removed local D1 state directory.');
}

const WRANGLER_BIN = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
execFileSync(process.execPath, [WRANGLER_BIN, 'd1', 'migrations', 'apply', 'an-gi-db', '--local'], {
  cwd: REPO_ROOT,
  stdio: 'inherit',
  shell: false,
});

console.log('[reset-local-db] Local D1 database recreated and seeded cleanly.');
