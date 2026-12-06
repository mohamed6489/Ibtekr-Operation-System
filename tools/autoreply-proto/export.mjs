// The auto-reply's 197 starters and its settings, from the prototype v35 to the live system — run once (plan 2026-12-06-autoreply-live.md,
// phase 2). Builds the prototype (build.mjs), opens it in Chromium, reads its items and settings (`exportAll`), and writes:
//   tools/autoreply-proto/seed.mjs             — the rows as the system keeps them, as a module (the e2e mock and the demo copy import it —
//                                                the demo runs the mock in a browser, so no file read)
//   supabase/migrations/0223_autoreply_seed.sql — the seed part of the migration, between its two markers
// Roles go by their id (the names change from the settings); the prototype's demo numbers are dropped (no `channels` = every number of
// the item's kind); a choice that points at a reply points at the reply's new id. Usage: node tools/autoreply-proto/export.mjs
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const require = createRequire(import.meta.url);

// the live roles by the names the prototype uses (0003 / 0081 / 0128 / 0131) — «@self» = the member's own role
export const ROLE_ID = { 'الإدارة': 'admin', 'العمليات والشحن': 'ops', 'خدمة العملاء': 'cs', 'متابعة المبتكرين': 'vendors_followup', 'الحسابات': 'accounts',
  'التصميم': 'designer', 'الإعلانات': 'media_buyer', 'البرمجة': 'developer', 'المحتوى': 'content', 'الموارد البشرية': 'hr' };
const rid = (n) => { if (n === '@self' || n === '') return n; const id = ROLE_ID[n]; if (!id) throw new Error('unknown role: ' + n); return id; };
// the assistants on the team's number, by the names the prototype shows (ai_agents ids — 0120 / 0131)
export const AGENT_ID = { 'المدير العام': 'manager', 'التشغيل الذكي': 'stock', 'خدمة العملاء الذكية': 'cs', 'خدمة المبتكرين الذكية': 'makers', 'المحاسب الذكي': 'accountant',
  'الموارد البشرية الذكية': 'hr', 'المبرمج الذكي': 'dev', 'الميديا باير': 'buyer', 'الديزاينر': 'designer', 'المحتوى الذكي': 'content' };
const aid = (n) => { const id = AGENT_ID[n]; if (!id) throw new Error('unknown assistant: ' + n); return id; };
const uuid = (i) => 'a2230000-0000-4000-8000-' + String(i).padStart(12, '0');

// one item of the prototype → its row
export function rowOf(it, i, ids) {
  const a = it.approval || {};
  const spec = { el: it.el || '', d: it.d == null ? null : it.d, modes: it.modes || [], keys: it.keys || [], keysEn: it.keysEn || [], text: it.text || '', textEn: it.textEn || '',
    choices: (it.choices || []).map((c) => ({ label: c.label, to: /^reply:/.test(c.to) ? 'reply:' + ids[c.to.slice(6)] : c.to })),
    first: !!it.first, gen: !!it.gen, file: !!it.file, how: it.how || 'both', mgr: it.mgr !== false, team: rid(it.team || ''),
    after: { act: (it.after || {}).act || 'none', team: rid((it.after || {}).team || ''), tk: (it.after || {}).tk || '' },
    timing: { mode: (it.timing || {}).mode || 'instant', n: Number((it.timing || {}).n) || 30, unit: (it.timing || {}).unit || 'm' },
    approval: { on: !!a.on, roles: (a.roles || []).map(rid), level: a.level || 'manager', timeout: Number(a.timeout) || 15, after: a.after || [], channels: a.channels || [] } };
  for (const c of spec.choices) if (/^reply:undefined$/.test(c.to)) throw new Error('choice to an unknown reply in ' + it.id);
  return { id: ids[it.id], aud: it.to, kind: it.kind, name: it.name, spec, active: it.on !== false, sort: i };
}

// the settings row «ar» (the admin's) — the master switch off; the numbers live in «الأرقام والقنوات» from the real channels
export function settingsOf(d) {
  const S = d.ST; const roles = (m) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [k, (v || []).map(rid)]));
  const def = JSON.parse(JSON.stringify(d.DEF0));
  def.customers.roles = roles(def.customers.roles); def.makers.roles = roles(def.makers.roles);
  def.teamReq.roles = def.teamReq.roles.map(rid); def.teamAsk.roles = def.teamAsk.roles.map(rid);
  return { live: false, from: S.from, to: S.to, outside: S.outside, outsideText: S.outsideText, apprDefault: !!S.apprDefault, timeout: Number(S.timeout) || 15,
    notifyOn: S.notifyOn, gapMin: Number(S.gapMin) || 20, gapMax: Number(S.gapMax) || 60, silenceH: Number(S.silenceH) || 2, maxChain: Number(S.maxChain) || 3,
    handoff: S.handoff.slice(), voice: !!S.voice, image: !!S.image, lang: !!S.lang, dict: S.dict.map((x) => x.slice()),
    unk: { text: S.unk.text, textEn: S.unk.textEn, to: Object.fromEntries(Object.entries(S.unk.to).map(([k, [r, lv]]) => [k, [rid(r), lv]])), ext: !!S.unk.ext, brain: S.unk.brain, wait: Number(S.unk.wait) || 15 },
    def, after: d.AFTER_DEF.slice(), apprCh: d.APPR_CH_DEF.slice(),
    team: { who: d.TEAM.who.map(([r, lv]) => [rid(r), lv]), agents: Object.fromEntries(d.TEAM.agents.map((a) => [aid(a.n), !!a.on])) } };
}

// the seed as a module: one row a line (tools/autoreply-proto/seed.mjs)
export const seedModule = (seed) => '// written by tools/autoreply-proto/export.mjs from the prototype ' + seed.from + ' — do not edit by hand (0223 holds the same rows)\n'
  + 'export default {\n  from: ' + JSON.stringify(seed.from) + ',\n  items: [\n' + seed.items.map((r) => '    ' + JSON.stringify(r) + ',').join('\n') + '\n  ],\n  settings: ' + JSON.stringify(seed.settings) + ',\n};\n';
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
export function sqlOf(seed) {
  const rows = seed.items.map((r) => '  (' + [q(r.id), q(r.aud), q(r.kind), q(r.name), q(JSON.stringify(r.spec)) + '::jsonb', r.active ? 'true' : 'false', r.sort].join(', ') + ')');
  return '-- ---- seed (tools/autoreply-proto/export.mjs — do not edit by hand) ----\n'
    + 'insert into public.ar_items (id, aud, kind, name, spec, active, sort) values\n' + rows.join(',\n') + '\non conflict (id) do nothing;\n\n'
    + "insert into public.settings (section, data) values ('ar', " + q(JSON.stringify(seed.settings)) + "::jsonb)\non conflict (section) do nothing;\n"
    + '-- ---- end of seed ----\n';
}

async function main() {
  const out = mkdtempSync(join(tmpdir(), 'ar-proto-'));
  execFileSync(process.execPath, [join(here, 'build.mjs'), out], { stdio: 'inherit' });
  const js = join(out, 'js', 'pages', 'autoreply-proto.js'); const a = 'api: { state: S, openForm, openSim,';
  const src = readFileSync(js, 'utf8'); if (src.split(a).length !== 2) throw new Error('the prototype api moved');
  writeFileSync(js, src.replace(a, 'api: { exportAll: () => JSON.parse(JSON.stringify({ RL, SUBS, HID, ST, DEF0, AFTER_DEF, APPR_CH_DEF, TEAM })), state: S, openForm, openSim,'));
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
  const srv = createServer((req, res) => { const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''); const f = join(out, p);
    if (!f.startsWith(out) || !existsSync(f)) { res.statusCode = 404; res.end(); return; } res.setHeader('content-type', TYPES[extname(f)] || 'application/octet-stream'); res.end(readFileSync(f)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { chromium } = require('playwright'); const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }); // CHROME=/opt/pw-browsers/chromium in the cloud sandbox
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://127.0.0.1:' + srv.address().port + '/full.html');
    await p.waitForFunction(() => window.IBPages && window.IBPages.current === 'autoreply' && document.querySelector('#pg-autoreply .ar-body'), null, { timeout: 30000 });
    const d = await p.evaluate(() => window.IBPages.all().autoreply.api.exportAll());
    if (errs.length) throw new Error('the prototype threw: ' + errs.join(' | '));
    if (d.SUBS.length || d.HID.length) throw new Error('the starters have no sub-sections');
    const ids = Object.fromEntries(d.RL.map((it, i) => [it.id, uuid(i + 1)]));
    const sort = {}; const items = d.RL.map((it) => { const k = it.to + '.' + it.kind; sort[k] = (sort[k] || 0) + 1; return rowOf(it, sort[k] - 1, ids); });
    const seed = { from: 'v35', items, settings: settingsOf(d) };
    writeFileSync(join(here, 'seed.mjs'), seedModule(seed));
    const mig = join(root, 'supabase', 'migrations', '0223_autoreply_seed.sql'); const body = readFileSync(mig, 'utf8');
    const at = body.indexOf('-- ---- seed ('); const end = body.indexOf('-- ---- end of seed ----\n');
    if (at < 0 || end < 0) throw new Error('0223 has no seed markers');
    writeFileSync(mig, body.slice(0, at) + sqlOf(seed) + body.slice(end + '-- ---- end of seed ----\n'.length));
    console.log('seed: ' + items.length + ' items → seed.mjs + 0223');
  } finally { await b.close(); srv.close(); rmSync(out, { recursive: true, force: true }); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
