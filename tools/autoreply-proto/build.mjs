// Builds the auto-reply prototype: the demo copy of the system (tools/demo/build.mjs) + the prototype page and its few styles,
// opening on #autoreply. Usage: node build.mjs [out dir]
import { build } from '../demo/build.mjs';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || join(here, 'out');
build(out);
copyFileSync(join(here, 'autoreply-proto.js'), join(out, 'js', 'pages', 'autoreply-proto.js'));
copyFileSync(join(here, 'autoreply-proto.css'), join(out, 'css', 'autoreply-proto.css'));
let html = readFileSync(join(out, 'index.html'), 'utf8');
if (!/<title>[^<]*<\/title>/.test(html)) throw new Error('no <title> in the demo page');
html = html.replace(/<title>[^<]*<\/title>/, '<script>try{if(!location.hash||location.hash==="#")history.replaceState(null,"","#autoreply")}catch(e){}</script>\n<title>بروتوتايب الرد الآلي</title>');
const links = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)];
if (!links.length) throw new Error('no stylesheet link in the demo page');
const last = links[links.length - 1]; const at = last.index + last[0].length;
html = html.slice(0, at) + '<link rel="stylesheet" href="css/autoreply-proto.css">' + html.slice(at);
const end = html.lastIndexOf('</script>'); if (end < 0) throw new Error('no script in the demo page');
html = html.slice(0, end + 9) + '\n<script src="js/pages/autoreply-proto.js"></script>' + html.slice(end + 9);
writeFileSync(join(out, 'index.html'), html);
const files = JSON.parse(readFileSync(join(out, 'files.json'), 'utf8'));
for (const p of ['js/pages/autoreply-proto.js', 'css/autoreply-proto.css']) if (!files.some((f) => f.path === p)) files.push({ path: p });
files.sort((a, b) => (a.path < b.path ? -1 : 1));
writeFileSync(join(out, 'files.json'), JSON.stringify(files));
// a page to open locally (the Artifact wraps index.html in its own html / head / body)
writeFileSync(join(out, 'full.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + html + '</body></html>');
console.log('prototype: ' + out + ' — index.html + ' + files.length + ' files');
