// The cases (cases.mjs) with Dokan's own answers beside them → tests/fixtures/ledger/dokan.json (package
// storefront-0, output 6). README.md has the whole run.
//
//   node tools/storefront/dokan/build.mjs cases   <cases.json>      the input of engine.php
//   node tools/storefront/dokan/build.mjs fixture <results.json>    the fixture from its output
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CASES } from './cases.mjs';

const FIXTURE = fileURLToPath(new URL('../../../tests/fixtures/ledger/dokan.json', import.meta.url));

/** cases + results → the fixture. Every case has its answer, and there is no answer without a case. */
export function fixtureOf(cases, { engine, results }) {
  const by = new Map(results.map((r) => [r.id, r]));
  const lost = cases.filter((c) => !by.has(c.id)).map((c) => c.id),
    extra = results.filter((r) => !cases.some((c) => c.id === r.id)).map((r) => r.id);
  if (lost.length || extra.length) {
    throw new Error(`no answer: ${lost.join(', ') || '-'} · no case: ${extra.join(', ') || '-'}`);
  }
  return {
    count: cases.length,
    engine,
    cases: cases.map((c) => ({ ...c, expect: { orders: by.get(c.id).orders, timeline: by.get(c.id).timeline } })),
  };
}

/** One case a line inside the list, so a change shows as the cases it changed. */
export const textOf = ({ cases, ...head }) =>
  JSON.stringify({ ...head, cases: [] }, null, 2).replace(
    /"cases": \[\]\n\}$/,
    `"cases": [\n${cases.map((c) => '    ' + JSON.stringify(c)).join(',\n')}\n  ]\n}\n`,
  );

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , what, file] = process.argv;
  if (what === 'cases' && file) writeFileSync(file, JSON.stringify(CASES));
  else if (what === 'fixture' && file) {
    const f = fixtureOf(CASES, JSON.parse(readFileSync(file, 'utf8')));
    mkdirSync(new URL('.', pathToFileURL(FIXTURE)), { recursive: true });
    writeFileSync(FIXTURE, textOf(f));
    console.log(`${f.count} cases → tests/fixtures/ledger/dokan.json`);
  } else {
    console.error('build: cases <file> | fixture <results file>');
    process.exit(2);
  }
}
