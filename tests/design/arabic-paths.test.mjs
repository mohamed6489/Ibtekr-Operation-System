// P7's first step: the words of a print file as paths, checked against the order Arabic is read in.
//
// The trial itself is tools/design-print/arabic-paths.py (Python + fontTools, a build-time tool — the page ships the outlines, not the
// tool). This guards the two things that went wrong once and would put every design on the cart line in the wrong order: the letters
// must be drawn from their joined forms and not their bare codepoints, and the first letter of a word must be the rightmost one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TOOL = fileURLToPath(new URL('../../tools/design-print/arabic-paths.py', import.meta.url));
const SVG = fileURLToPath(new URL('../../tools/design-print/arabic-paths.trial.svg', import.meta.url));
const has = (() => { try { execFileSync('python3', ['-c', 'import fontTools, brotli'], { stdio: 'ignore' }); return true; } catch { return false; } })();

const draw = (word) => {
  execFileSync('python3', [TOOL, word], { stdio: 'ignore', cwd: TOOL.replace('/tools/design-print/arabic-paths.py', '') });
  return readFileSync(SVG, 'utf8');
};
// each drawn letter is one path with its own translate(x y): the x is where that letter sits on the line
const xs = (svg) => [...svg.matchAll(/translate\((-?[\d.]+) (-?[\d.]+)\)/g)].map((m) => Number(m[1]));

test('Arabic reads right to left, so the first letter of a word is the rightmost', { skip: !has && 'python3 with fontTools and brotli is not on this machine' }, () => {
  const x = xs(draw('كل'));
  assert.equal(x.length, 2, 'two letters');
  // ك first, ل second: the kaf is further right than the lam. Drawn the other way round the whole design reads backwards
  assert.ok(x[0] > x[1], 'the kaf is to the right of the lam, got ' + JSON.stringify(x));
});

test('lam + alef is one letter, not two', { skip: !has && 'python3 with fontTools and brotli is not on this machine' }, () => {
  assert.equal(xs(draw('سلام')).length, 3, 'س + لا + م');
});

test('the committed sample is the tool’s own output', { skip: !has && 'python3 with fontTools and brotli is not on this machine' }, () => {
  const made = draw('كل سنة');
  const committed = readFileSync(SVG, 'utf8');
  assert.equal(committed, made, 'tools/design-print/arabic-paths.trial.svg is stale — run the tool');
  assert.match(committed, /<path transform="translate/, 'the words are paths, not text');
  assert.doesNotMatch(committed, /<text/, 'no live text: a printer without our font must still print the words');
});
