import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// video tools decision 12 (Safwat 30 Nov — «سقف كريدت شهري»): the settings card's rules (app/js/pages/video-caps.js) — the credits tools
// are the catalog's, a cap reads as the server's creditCap reads it (ai-images), a field's text becomes a whole number or nothing
const G = { window: {} }; G.globalThis = G; G.window.window = G.window;
runInNewContext(readFileSync(new URL('../../app/js/pages/video-tools.js', import.meta.url), 'utf8'), G);
runInNewContext(readFileSync(new URL('../../app/js/pages/video-caps.js', import.meta.url), 'utf8'), G);
const C = G.window.IBVideoCaps; const V = G.IBVideoTools;
const J = (x) => JSON.parse(JSON.stringify(x));

test('the card\'s tools are the catalog\'s tools billed in credits on their own account (not the free Space)', () => {
  assert.deepEqual(J(C.TOOLS.map(([id]) => id)).sort(), J(V.TOOLS.filter((t) => t.unit === 'credits').map((t) => t.id)).sort());
});

test('capOf = the server\'s creditCap: a whole number ≥ 0 under ai.video_credits.<tool>, else none', () => {
  const ai = { video_credits: { higgsfield: 500, magnific: 0, veo: 3 }, image_monthly_credits: 9 };
  assert.deepEqual([C.capOf(ai, 'higgsfield'), C.capOf(ai, 'magnific'), C.capOf({}, 'higgsfield'), C.capOf(null, 'x'), C.capOf({ video_credits: { higgsfield: 1.5 } }, 'higgsfield'), C.capOf({ video_credits: { higgsfield: '5' } }, 'higgsfield')], [500, 0, null, null, null, null]);
  const server = readFileSync(new URL('../../supabase/functions/ai-images/index.ts', import.meta.url), 'utf8');
  assert.match(server, /const creditCap = \(cfg: ImgCfg, tool: string\): number \| null => \{ const c = isObj\(cfg\.ai\) && isObj\(cfg\.ai\.video_credits\) \? cfg\.ai\.video_credits\[tool\] : null; return Number\.isInteger\(c\) && c >= 0 \? c : null; \};/);
});

test('parse: empty = no cap, digits (Arabic too, commas and spaces dropped) up to MAX, anything else refused', () => {
  assert.deepEqual(['', '  ', '500', '٥٠٠', '2,000', ' 1 000 ', '0', String(C.MAX), String(C.MAX + 1), '-5', '1.5', 'abc'].map(C.parse), [null, null, 500, 500, 2000, 1000, 0, C.MAX, false, false, false, false]);
});

test('phase F: Higgsfield\'s own cap in dollars (video_usd) — two decimals at most, empty = none', () => {
  assert.deepEqual(J(C.USD_TOOLS), [['higgsfield', 'Higgsfield']]);
  assert.deepEqual([C.usdOf({ video_usd: { higgsfield: 25 } }, 'higgsfield'), C.usdOf({ video_usd: { higgsfield: 12.5 } }, 'higgsfield'), C.usdOf({}, 'higgsfield'), C.usdOf({ video_usd: { higgsfield: -1 } }, 'higgsfield')], [25, 12.5, null, null]);
  assert.deepEqual(['', ' ', '25', '12.5', '٣٠', '$40', '9.99', '1.234', 'x', '100001'].map(C.parseUsd), [null, null, 25, 12.5, 30, 40, 9.99, false, false, false]);
});
