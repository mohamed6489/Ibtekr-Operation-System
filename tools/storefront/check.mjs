#!/usr/bin/env node
// Reads the storefront's code against the numbered rules of docs/superpowers/plans/2026-12-29-storefront-rules.md.
//   node tools/storefront/check.mjs --base <commit>   what a package changed: all of it has to be clean
//   node tools/storefront/check.mjs --all             every file, beside what was there already (check/known.json)
//   node tools/storefront/check.mjs <file> …          these files
// Leaves with 1 when something is found. Needs nothing installed: Node 22.13 or newer.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('./check/run.mjs', import.meta.url));
const args = ['--expose-internals', '--no-warnings', here, ...process.argv.slice(2)];
const child = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exitCode = child.status ?? 1;
