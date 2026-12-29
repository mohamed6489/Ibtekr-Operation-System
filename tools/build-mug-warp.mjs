// «اعمل تصميمك»، P5: the mug's warp map, made once and shipped with the page.
//
// The design is drawn flat on the face, and the face is a slice of a cylinder: a destination column x comes from the artwork column that
// a point at angle a sits at — x_src = halfW·(a/spread), x_dst = R·sin(a), with R = halfW/sin(spread). The map holds that shift as one
// red value per column (128 = stay put) and the page's filter (design/js/editor.js, mugWarp) reads it once, so the whole design is
// resampled once. A design cut into strips is resampled once per strip, and thirty-odd of those down the face read as vertical banding.
//
//   node tools/build-mug-warp.mjs          writes design/img/mug-warp.svg
//   node tools/build-mug-warp.mjs --check  exits 1 when the file on disk is not what this makes (tests/design/mug-warp.test.mjs)
import { readFileSync, writeFileSync } from 'node:fs';

export const FACE = { x: 96, y: 120, w: 330, h: 190 };
export const SPREAD = 0.82;
const OUT = new URL('../design/img/mug-warp.svg', import.meta.url);

export function warp() {
  const { w, h } = FACE, R = (w / 2) / Math.sin(SPREAD), half = w / 2, sin = Math.sin(SPREAD);
  const dxAt = (x) => { const a = Math.asin(Math.max(-sin, Math.min(sin, (x - half) / R))); return half * (a / SPREAD) - R * Math.sin(a); };
  let maxDx = 1;
  for (let i = 0; i <= 200; i++) maxDx = Math.max(maxDx, Math.abs(dxAt(i / 200 * w)));
  const scale = maxDx * 2, W = Math.round(w), H = Math.round(h), cols = [];
  for (let i = 0; i < W; i++) cols.push(`<rect x="${i}" width="1" height="${H}" fill="rgb(${Math.round(128 + dxAt(i + 0.5) / scale * 255)},128,128)"/>`);
  const svg = `<!-- the mug: how far each column of the flat face moves when it is wrapped round the body (P5). One red value per column,
     128 = stay put; the page's own filter (design/js/editor.js, mugWarp) reads it once, so the whole design is resampled once instead of
     once per strip. Generated for a ${W}×${H} face and spread ${SPREAD} by tools/build-mug-warp.mjs, which also checks it. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${cols.join('')}</svg>
`;
  return { svg, scale };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { svg, scale } = warp();
  if (process.argv.includes('--check')) {
    const have = readFileSync(OUT, 'utf8');
    if (have !== svg) { console.error('design/img/mug-warp.svg is not what tools/build-mug-warp.mjs makes — run it'); process.exit(1); }
    console.log('mug-warp.svg is current (scale ' + scale.toFixed(2) + ')');
  } else {
    writeFileSync(OUT, svg);
    console.log('wrote design/img/mug-warp.svg (' + svg.length + ' bytes, scale ' + scale.toFixed(2) + ')');
  }
}
