// The shell's files, named by their content: storefront/src → storefront/public/_sf/<name>.<hash>.<ext>, and
// manifest.json with the names the page asks for. The colours are the system's own: the tokens are read from `:root`
// of app/css/app.css, not written here. Run again with nothing changed → nothing new is written (the test of that is
// in the package's request).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const src = root + 'storefront/src/', out = root + 'storefront/public/_sf/';
const hash = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
/** The copy that is served: the comments and the whitespace out, the source left as it is written. */
const squash = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};:,>])\s*/g, '$1')
  .trim();
/** The system's tokens, once, out of the one place they are written. */
export function tokens() {
  const css = readFileSync(root + 'app/css/app.css', 'utf8');
  const at = css.search(/:root\s*\{/);
  if (at < 0) throw new Error('app/css/app.css has no :root');
  const end = css.indexOf('}', at);
  return css.slice(at, end + 1);
}

/**
 * الـJS المنشور من غير تعليقات — زي الـCSS. بنشيل بس التعليقات اللي بتبدأ أول السطر (بلوك أو `//`)،
 * عشان أي `//` أو `/*` جوّه نص أو عنوان مايتلمسش. اللي بيتشال هو الشرح، والكود بيفضل زي ما هو مكتوب.
 */
const unsaid = (text) => `${text
  .replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*$/gm, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim()}\n`;

/** One file published under its own content: `name.<hash>.ext` → the name it got. */
function putter(out, written) {
  return (name, bytes) => {
    const ext = name.split('.').pop(), base = name.slice(0, -(ext.length + 1));
    const file = `${base}.${hash(bytes)}.${ext}`;
    writeFileSync(out + file, bytes);
    written.push(file);
    return file;
  };
}

/** The shop's letters, both languages: the two files the style sheet names. */
function publishFonts(put) {
  const fonts = {};
  for (const f of readdirSync(src + 'fonts').filter((one) => one.endsWith('.woff2')).sort()) {
    fonts[f] = put(f, readFileSync(src + 'fonts/' + f));
  }
  return fonts;
}

/** The styles: `tokens` first (the place that is filled), then what a page stands on, then the parts of the shell. */
function publishCss(put, fonts) {
  const files = {};
  for (const name of readdirSync(src + 'css').filter((one) => one.endsWith('.css')).sort()) {
    const css = readFileSync(src + 'css/' + name, 'utf8')
      .replace('__TOKENS__', tokens())
      .replace('__FONT_AR__', fonts['cairo-arabic.woff2']).replace('__FONT_LAT__', fonts['cairo-latin-basic.woff2']);
    files[name] = put(name, Buffer.from(squash(css)));
  }
  return files;
}

/** The shared rules both sides use (storefront/lib), published before the behaviour that imports them. */
function publishShared(put, files) {
  const shared = readdirSync(root + 'storefront/lib').filter((one) => one.endsWith('.js')).sort();
  for (const name of shared) {
    let text = readFileSync(root + 'storefront/lib/' + name, 'utf8');
    for (const dep of shared) if (files[dep]) text = text.replaceAll(`'./${dep}'`, `'./${files[dep]}'`);
    files[name] = put(name, Buffer.from(unsaid(text)));
  }
  return shared;
}

/**
 * The behaviour, one file each. A module's published name comes from its own source, not from the text after its
 * imports are rewritten - otherwise two modules that import each other would each need the other's name first. With
 * every name known up front, the imports are rewritten in one pass and no module can point at a name that is not there.
 */
function publishJs(put, files, shared = [], written = []) {
  const behaviour = readdirSync(src + 'js').filter((one) => one.endsWith('.js')).sort();
  const source = new Map(behaviour.map((one) => [one, readFileSync(src + 'js/' + one, 'utf8')]));
  for (const one of behaviour) {
    const ext = one.split('.').pop();
    files[one] = `${one.slice(0, -(ext.length + 1))}.${hash(Buffer.from(source.get(one)))}.${ext}`;
  }
  for (const one of behaviour) {
    let text = source.get(one);
    for (const dep of behaviour) text = text.replaceAll(`'./${dep}'`, `'./${files[dep]}'`);
    for (const dep of shared) if (files[dep]) text = text.replaceAll(`'../../lib/${dep}'`, `'./${files[dep]}'`);
    writeFileSync(out + files[one], Buffer.from(unsaid(text)));
    written.push(files[one]);
  }
}

/** The pictures of the shell, by their own names. */
function publishImages(put, files) {
  for (const f of readdirSync(src + 'img').filter((one) => /\.(svg|webp|png)$/.test(one)).sort()) {
    files[f] = put(f, readFileSync(src + 'img/' + f));
  }
}

export function build() {
  mkdirSync(out, { recursive: true });
  const written = [];
  const put = putter(out, written);
  const fonts = publishFonts(put);
  const files = publishCss(put, fonts);
  const shared = publishShared(put, files);
  publishJs(put, files, shared, written);
  publishImages(put, files);
  const manifest = JSON.stringify(files, null, 1) + '\n';
  const was = existsSync(out + 'manifest.json') ? readFileSync(out + 'manifest.json', 'utf8') : '';
  if (was !== manifest) writeFileSync(out + 'manifest.json', manifest);
  // the ones that are no longer named by anything go
  const keep = new Set([...Object.values(fonts), ...Object.values(files), 'manifest.json']);
  for (const f of readdirSync(out)) if (!keep.has(f)) rmSync(out + f);
  return files;
}
if (process.argv[1] && process.argv[1].endsWith('assets.mjs')) console.log(JSON.stringify(build()));
