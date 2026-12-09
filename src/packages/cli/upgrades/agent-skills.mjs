#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The CLI owns planning, ownership checks, transactional apply and rollback.
const result = spawnSync(process.execPath, [fileURLToPath(new URL('../src/lighthouse.mjs', import.meta.url)), 'upgrade', '--scope', 'all', ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
