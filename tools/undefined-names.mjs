// npm run names — a name nobody defined, anywhere in the front end, the design page (design/) or the WhatsApp bridge.
//
// JavaScript finds it only when its line runs, so it waits for the one person who presses that button: «الملفات › استيراد من Excel» and
// «قالب الاستيراد» crashed from every page for five weeks (the settings page's api still named a helper its rebuild had removed), and
// «عربون عميل» from «الحساب الفعلي» saved the money and then crashed on its own message (Safwat 22 Dec —
// docs/superpowers/plans/2026-11-16-data-page.md decision 7). There is no linter in the repo; Deno — which the functions' checks already
// need — reads every file's scopes with its no-undef rule in under a second. What is left after the browser's (or Node's) own names and
// the names our files put on `window` is a crash waiting: fix the name, or — a real browser global not listed yet — add it here.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BROWSER = ['document', 'history', 'getComputedStyle', 'Image', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'CSS', 'Node', 'NodeFilter', 'HashChangeEvent', 'ResizeObserver', 'IntersectionObserver', 'MouseEvent', 'KeyboardEvent', 'PointerEvent', 'TouchEvent', 'FontFace', 'ClipboardItem', 'DOMParser', 'XMLSerializer', 'FileReader', 'HTMLElement', 'Element', 'matchMedia', 'getSelection', 'DataTransfer', 'Audio', 'Option', 'XMLHttpRequest',
  'module', 'require']; // the domain files run in Node's tests too: `typeof module === 'object'` / `typeof require === 'function'`
export const NODE = ['process', 'Buffer', '__dirname', '__filename', 'setImmediate', 'clearImmediate', 'global'];

// the names our own files put on the page: `window.IBKit = …` read as `IBKit` elsewhere is defined
export const onWindow = (sources) => new Set(sources.flatMap((s) => [...s.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map((m) => m[1])));

// Deno's findings (its JSON) → what nobody defined: [{ name, file, line }]
export function undefinedNames(report, known) {
  return ((report && report.diagnostics) || []).filter((d) => d.code === 'no-undef').map((d) => {
    const m = /^(\S+) is not defined/.exec(String(d.message || ''));
    return { name: m ? m[1] : String(d.message || ''), file: String(d.filename || '').replace(/^file:\/\//, ''), line: d.range && d.range.start ? d.range.start.line : 0 };
  }).filter((x) => !known.has(x.name));
}

export function check(root) {
  const js = (dir) => readdirSync(new URL(dir, root), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => /\.m?js$/.test(f) && !/(^|\/)(vendor|node_modules)\//.test(f)).map((f) => fileURLToPath(new URL(dir + f, root)));
  const lint = (files) => {
    const r = spawnSync('deno', ['lint', '--json', '--rules-tags=', '--rules-include=no-undef', ...files], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (r.error) throw r.error;
    const at = String(r.stdout || '').indexOf('{'); if (at < 0) throw new Error('deno lint said nothing: ' + String(r.stderr || '').slice(0, 400));
    const out = JSON.parse(r.stdout.slice(at));
    if ((out.errors || []).length) throw new Error('deno lint could not read: ' + out.errors.map((e) => e.file_path || e.filename || e.message).join(', '));
    return out;
  };
  const page = js('app/js/'); const design = js('design/js/'); const bridge = js('services/wa-bridge/src/');
  const ours = onWindow(page.map((f) => readFileSync(f, 'utf8')));
  return { files: page.length + design.length + bridge.length,
    found: undefinedNames(lint(page), new Set([...BROWSER, ...ours])).concat(undefinedNames(lint(design), new Set(BROWSER)), undefinedNames(lint(bridge), new Set(NODE))) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = new URL('../', import.meta.url); const { files, found } = check(root); const base = fileURLToPath(root);
  if (found.length) {
    console.error('A name nobody defined — the page crashes when this line runs:\n' + found.map((x) => '  ' + x.file.replace(base, '') + ':' + x.line + '  ' + x.name).join('\n') + '\n(a real browser global that is missing from the list: add it to BROWSER in tools/undefined-names.mjs)');
    process.exit(1);
  }
  console.log(files + ' files, every name is defined');
}
