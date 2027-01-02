#!/usr/bin/env node
// Is a package ready to be handed over? One command that says what would send it back:
//   node tools/storefront/ready.mjs --base <the commit it was cut from>
// It reads eight things: the rules of the code (check.mjs), the functions of the database that were written again, the
// code that is running today, the package itself, the pieces its screens are made of, the names the database is asked
// by, the names in the style sheets, and what every sign-in downloads. Nothing found = upload it. «Running today» is
// what origin/main has: git fetch it first, or name its commit with --live. What only running can say is said by
// running: the screens in a browser (tests/e2e/system-opens.spec.mjs · storefront-dressed.spec.mjs), and the shop put
// together (npm run real).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('./ready/run.mjs', import.meta.url));
const args = ['--expose-internals', '--no-warnings', here, ...process.argv.slice(2)];
process.exitCode = spawnSync(process.execPath, args, { stdio: 'inherit' }).status ?? 1;
