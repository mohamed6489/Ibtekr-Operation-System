// The shell's files, named by their content: storefront/src → storefront/public/_sf/<name>.<hash>.<ext>, and manifest.json with the names
// the page asks for. The colours are the system's own: the tokens are read from `:root` of app/css/app.css, not written here.
// Run again with nothing changed → nothing new is written (the test of that is in the package's request).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = root + 'storefront/src/', out = root + 'storefront/public/_sf/';
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
/** The system's tokens, once, out of the one place they are written. */
export function tokens() {
  const css = readFileSync(root + 'app/css/app.css', 'utf8');
  const at = css.search(/:root\s*\{/);
  if (at < 0) throw new Error('app/css/app.css has no :root');
  const end = css.indexOf('}', at);
  return css.slice(at, end + 1);
}

export function build() {
  mkdirSync(out, { recursive: true });
  const written = [];
  const put = (name, bytes) => {
    const h = hash(bytes), ext = name.split('.').pop(), base = name.slice(0, -(ext.length + 1));
    const file = `${base}.${h}.${ext}`;
    writeFileSync(out + file, bytes);
    written.push(file);
    return file;
  };
  const fonts = {};
  for (const f of readdirSync(src + 'fonts').filter((f) => f.endsWith('.woff2')).sort()) fonts[f] = put(f, readFileSync(src + 'fonts/' + f));
  const css = (readFileSync(src + 'storefront.css', 'utf8') + readFileSync(src + 'blocks.css', 'utf8'))
    .replace('__TOKENS__', tokens())
    .replace('__FONT_AR__', fonts['cairo-arabic.woff2']).replace('__FONT_LAT__', fonts['cairo-latin-basic.woff2']);
  const files = { 'storefront.css': put('storefront.css', Buffer.from(css)), 'shell.js': put('shell.js', readFileSync(src + 'shell.js')), 'shop.js': put('shop.js', readFileSync(src + 'shop.js')) };
  for (const f of readdirSync(src + 'img').filter((f) => /\.(svg|webp|png)$/.test(f)).sort()) files[f] = put(f, readFileSync(src + 'img/' + f));
  const manifest = JSON.stringify(files, null, 1) + '\n';
  const was = existsSync(out + 'manifest.json') ? readFileSync(out + 'manifest.json', 'utf8') : '';
  if (was !== manifest) writeFileSync(out + 'manifest.json', manifest);
  // the ones that are no longer named by anything go
  const keep = new Set([...Object.values(fonts), ...Object.values(files), 'manifest.json']);
  for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(out + f);
  return files;
}
if (process.argv[1] && process.argv[1].endsWith('assets.mjs')) console.log(JSON.stringify(build()));
