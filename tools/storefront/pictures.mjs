// The sizes the old site keeps beside the pictures of its categories and brands: WooCommerce gives their address alone,
// and one of them is a file of 2.7 MB drawn in a circle of 100 pixels. Reads only: the first bytes of each file, and
// whether the two small ones are there.
//
//   node tools/storefront/pictures.mjs <a JSON list of addresses>   → tests/fixtures/pictures-2026-12.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../../tests/fixtures/pictures-2026-12.json', import.meta.url));
const AGENT = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';
const SMALL = [[150, 150], [300, 300]];
const AT_ONCE = 3;
const HEAD_BYTES = 65_535;

const ask = (url, options) =>
  fetch(url, { ...options, headers: { 'user-agent': AGENT, ...options.headers }, signal: AbortSignal.timeout(20_000) });
const beside = (url, [width, height]) => url.replace(/(\.\w+)$/, `-${width}x${height}$1`);

/** [width, height] of a WebP by its first bytes, or null. */
function webpSize(bytes) {
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  if (kind !== 'VP8L') return null;
  const bits = bytes.readUInt32LE(21);
  return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
}

/** [width, height] of a JPEG: the first frame's own words, wherever it stands. */
function jpegSize(bytes) {
  let at = 2;
  while (at + 9 < bytes.length && bytes[at] === 0xff) {
    const mark = bytes[at + 1];
    const isFrame = mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark);
    if (isFrame) return [bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)];
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  return null;
}

/** [width, height] of a picture by its first bytes, or null when it says nothing. */
export function sizeOf(bytes) {
  if (bytes.toString('latin1', 0, 4) === 'RIFF') return webpSize(bytes);
  if (bytes.toString('latin1', 1, 4) === 'PNG') return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  return bytes[0] === 0xff && bytes[1] === 0xd8 ? jpegSize(bytes) : null;
}

/** One picture's `set`: its own size, then the small ones that are really there. */
async function setOf(url) {
  const first = await ask(url, { headers: { range: `bytes=0-${HEAD_BYTES}` } });
  if (!first.ok) return null;
  const size = sizeOf(Buffer.from(await first.arrayBuffer()));
  if (!size) return null;
  const there = await Promise.all(SMALL.map((one) => ask(beside(url, one), { method: 'HEAD' })));
  const small = SMALL.filter((one, i) => there[i].ok && one[0] < size[0]);
  return [size, ...small].map((one) => one.join('x')).join(' ');
}

async function main(list) {
  const urls = JSON.parse(readFileSync(list, 'utf8')).map((url) => url.replace('//stage.', '//')).sort();
  const sets = {};
  const waiting = [...urls];
  const worker = async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) sets[url] = await setOf(url);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const rows = Object.fromEntries(urls.filter((url) => sets[url]).map((url) => [url, sets[url]]));
  writeFileSync(OUT, `${JSON.stringify(rows, null, 1)}\n`);
  process.stdout.write(`${Object.keys(rows).length} of ${urls.length} pictures\n`);
}

if (process.argv[1]?.endsWith('pictures.mjs')) await main(process.argv[2]);
