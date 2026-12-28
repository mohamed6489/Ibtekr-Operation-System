// «اعمل تصميمك»، P5: the mug's warp map is a file the page ships, so it can be checked here instead of only in a screenshot.
// The design is drawn flat on the face and the face is a slice of a cylinder: every column of the flat drawing moves by the amount the
// map holds for it, and the page's filter reads the map once (design/js/editor.js, mugWarp). A design cut into strips instead is
// resampled once per strip, and thirty-odd of those down the face read as vertical banding across the whole print.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FACE, SPREAD, warp } from '../../tools/build-mug-warp.mjs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('the mug’s warp map on disk is the one the face and the spread make', () => {
  const { svg } = warp();
  assert.equal(read('design/img/mug-warp.svg'), svg, 'design/img/mug-warp.svg is stale — run node tools/build-mug-warp.mjs');
});

test('the map moves the sides and leaves the middle alone', () => {
  // 128 is «stay put»: the column over the middle of the face has to be there, and the columns near the two edges have to move the most
  const cols = [...read('design/img/mug-warp.svg').matchAll(/<rect x="(\d+)" width="1" height="\d+" fill="rgb\((\d+),128,128\)"\/>/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.equal(cols.length, Math.round(FACE.w), 'one column for each pixel of the face');
  const mid = cols[Math.round(FACE.w / 2) - 1][1];
  assert.ok(Math.abs(mid - 128) <= 2, 'the middle column stays put, got ' + mid);
  // the move is zero at the middle and at the two edges (the edge column stays the edge column) and largest between them, where the
  // face turns away from the eye: that is the compression the wrap is for
  const dev = cols.map((c) => Math.abs(c[1] - 128));
  assert.ok(Math.max(...dev) > 100, 'the face between the middle and the edge moves the most, got ' + Math.max(...dev));
  assert.ok(dev[0] < 6 && dev[dev.length - 1] < 6, 'the two edge columns stay put');
  const quarter = dev[Math.round(FACE.w / 4)];
  assert.ok(quarter > 60, 'a quarter of the way across has moved, got ' + quarter);
  // and the move is symmetric the way a cylinder is: the two halves pull towards the middle equally, so a column on one side and its
  // partner on the other add up to 256 (128 each way). The face is an even number of columns measured at their middles, so a pair sits
  // half a column apart and can differ by one column's step, about 3
  for (let i = 0; i < 60; i++) assert.ok(Math.abs(cols[i][1] + cols[cols.length - 1 - i][1] - 256) <= 5, 'column ' + i + ' pulls as much as its other side');
});

test('the engraved cup draws the design once through that map, not in strips', () => {
  const js = read('design/js/editor.js');
  const filter = /<filter id="\$\{id\}warp"[^>]*>.*?<\/filter>/.exec(js);
  assert.ok(filter, 'the page has the warp filter');
  assert.match(filter[0], /feImage href="img\/mug-warp\.svg"/, 'the filter reads the shipped map');
  assert.match(js, /function cupSvg\([\s\S]{0,200}?wrapArt\(designSvg, face, 0\.82, id\)/, 'the cup wraps its etching the same way');
  assert.match(filter[0], /feDisplacementMap in="SourceGraphic" in2="map"/, 'and displaces the drawing once');
  assert.doesNotMatch(js, /function wrapStrips/, 'no strip cutting is left behind');
});

test('the map is a file of ours, which the page’s own policy allows', () => {
  // the page may load pictures from itself and from the two addresses it names; a map made in the page as a data: URI would need the
  // policy widened, so the map is a file beside the page instead
  const csp = /Content-Security-Policy "([^"]+)"/.exec(read('design/.htaccess'))[1];
  const img = csp.split(';').map((x) => x.trim()).find((x) => x.startsWith('img-src'));
  assert.ok(img.includes("'self'"), img);
  assert.match(read('design/img/mug-warp.svg'), /^<!--[\s\S]*-->\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, 'it is an svg of ours');
  assert.equal(SPREAD, 0.82);
});
