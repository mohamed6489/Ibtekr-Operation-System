// The one check of a package before it is sent for review, and the reviewer's first step (Safwat 2 Jan 2027: «من أي حاجة بنطلبها لازم
// يكون لها جايد لاينز واضحة، سواء ديزاين أو كود … ويبقى الموضوع سهل عليك إن أنت تراجع بسهولة وتدمج بسهولة»).
//   node tools/package-check.mjs ST33 4                    the check + npm test + npm run names, then ../ST33-v4/ with the two files to upload
//   node tools/package-check.mjs AM-012 2 --on am-006-v4   a package on top of another that is not merged yet: only its own difference
//   node tools/package-check.mjs ST33 4 --quick            without the tests
//   node tools/package-check.mjs --diff changes-X.diff     a diff file as it is; nothing is applied
// Every line of the report carries the rule's number in docs/superpowers/build-rules.md. «stop» = the package comes back for it ·
// «look» = somebody has to look and say why it is right. It reads the added lines only: old code is never this package's fault.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_JS = /^app\/(?!js\/vendor\/).*\.js$/; const CSS = /^app\/.*\.css$/; const FN = /^supabase\/functions\/.*\.(ts|js)$/; const ANY = /./;
const MIG = /^supabase\/migrations\/(\d{4})_[^/]+\.sql$/;
// what the merge makes itself: never in a package's diff
export const NOT_SENT = [
  [/^tools\/blocks\.lock\.json$/, 'قفل الكتل بيتعمل وقت الدمج'], [/^docs\/superpowers\/blocks-log\.md$/, 'سطر سجل الكتل بيتكتب وقت الدمج: اكتب نصه في الـ request'],
  [/^app\/img\/howto\//, 'صور «إزاي…» بتتصوّر وقت الدمج: ابعت الوصفة في `tools/howto/recipes.mjs` بس'], [/^CLAUDE\.md$/, 'القاعدة مكانها ملف موضوعها في `.claude/rules/`'],
];

// one line at a time: [rule, level, files, pattern, why]
const LINES = [
  ['U1', 'stop', APP_JS, /(?<![\w.$'"`])(?:window\.)?(?:alert|confirm|prompt)\(/, 'بوب أب المتصفح: استخدم `IBKit.confirm` أو `IBKit.form` أو `IBKit.toast`'],
  ['U2', 'stop', /^app\//, /--color-action-(?:default|hover)\b/, 'اسم قديم: العلامة `--color-mark`، والزرار `--color-brand-default`'],
  ['U2', 'stop', CSS, /(?:^|[;{\s])(?!--)[a-z-]+\s*:[^;{}]*#(?!(?:fff|ffffff|000|000000)\b)[0-9a-f]{3,8}\b(?![^;{}]*\))/i, 'لون مكتوب بالإيد: استخدم متغيّر من أول `app.css`'],
  ['U2', 'look', APP_JS, /(?:color|background|border|fill|stroke)[\w-]*\s*:\s*[^;'"`]{0,24}#[0-9a-f]{3,8}\b/i, 'لون مكتوب بالإيد جوه الـ JS'],
  ['U2', 'stop', /^app\/.*\.(css|js)$/, /font-size\s*:\s*(?:[0-9]|10)(?:\.\d+)?px/, 'خط أصغر من 11px'],
  ['U18', 'look', CSS, /(?:(?:^|[},>\s])table(?:\.[\w-]+)*|\.[\w-]*(?:table|tbl))\s*(?:,[^{}]*)?\{[^}]*min-width\s*:\s*(?:3[6-9]\d|[4-9]\d\d|\d{4,})px/, 'عرض أدنى لجدول: تحت 1024 الصفوف كروت، فلازم يبقى جوه `@media (min-width:1024px)`'],
  ['U18', 'stop', CSS, /min-height\s*:\s*44px\s*!important/, 'مساحة اللمس بتتكبّر بـ `::after` في `mobile.css` §51 من غير ما الزرار يكبر'],
  ['U9', 'look', /^app\/.*\.(css|js)$/, /(?:margin|padding|border)-(?:left|right)\s*:|text-align\s*:\s*(?:left|right)\b/, 'يمين وشمال ثابتين: استخدم `inline-start` / `inline-end`'],
  ['C7', 'stop', APP_JS, /toISOString\(\)\s*\.slice\(0,\s*10\)/, 'اليوم بتوقيت القاهرة مش UTC'],
  ['C7', 'look', FN, /toISOString\(\)\s*\.slice\(0,\s*10\)/, 'اليوم بتوقيت القاهرة مش UTC'],
  ['X20', 'look', APP_JS, /(?:\.then\(|await\s).*window\.open\(/, 'سفاري والآيفون بيمنعوا الفتح بعد رد السيرفر: لينك `<a href>` العضو بيدوسه'],
  ['C12', 'look', APP_JS, /console\.(?:log|debug)\(/, 'سطر تجربة'],
  ['S7', 'stop', FN, /access-control-allow-headers(?!.*authorization)/i, 'المتصفح بيبعت `authorization` و`apikey` و`x-client-info`: من غيرهم النداء بيترفض'],
  ['S1', 'stop', ANY, /eyJ[\w-]{15,}\.[\w-]{15,}|sb_secret_\w{10,}|\bsk-[\w-]{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/, 'شكله سر: الأسرار في Vault بس'],
];
const PHONE = /(?<![\d.])(?:\+?20|0)1[0125]\d{8}(?!\d)/g;
const fakePhone = (p) => /1234567|7654321/.test(p) || /(\d)\1{4}/.test(p);
const isComment = (t) => /^\s*(?:\/\/|\/\*|\*|--|#\s|<!--)/.test(t);

// a unified diff → [{ file, isNew, binary, removed, added: [{ n, text }] }]
export function parseDiff(text) {
  const out = []; let f = null; let n = 0; let body = false;
  for (const l of String(text || '').split('\n')) {
    const m = /^diff --git "?a\/(.+?)"? "?b\/(.+?)"?$/.exec(l);
    if (m) { f = { file: m[2], isNew: false, gone: false, binary: false, removed: 0, added: [] }; out.push(f); body = false; continue; }
    if (!f) continue;
    const at = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (at) { n = Number(at[1]); body = true; continue; }
    if (!body) { if (/^new file mode/.test(l)) f.isNew = true; else if (/^deleted file mode/.test(l)) f.gone = true; else if (/^(?:GIT binary patch|Binary files)/.test(l)) f.binary = true; continue; }
    if (l[0] === '+') { f.added.push({ n, text: l.slice(1) }); n += 1; } else if (l[0] === '-') f.removed += 1; else if (l[0] === ' ') n += 1;
  }
  return out;
}

const stripSql = (s) => s.replace(/--[^\n]*/g, '').replace(/'(?:[^']|'')*'/g, "''");
// a migration read whole: the table's RLS and grants, the definer functions, the views, and no UPDATE / DELETE of a whole table
function sqlRules(f, add) {
  const sql = stripSql(f.added.map((l) => l.text).join('\n')); const low = sql.toLowerCase();
  const at = (i) => { const k = sql.slice(0, i).split('\n').length - 1; return f.added[k] ? f.added[k].n : 1; };
  for (const m of low.matchAll(/create table (?:if not exists )?(?:public\.)?"?(\w+)"?/g)) {
    const t = m[1]; const has = (re) => new RegExp(re.replace('T', `(?:public\\.)?"?${t}"?\\b`)).test(low);
    if (!has('alter table (?:if exists )?(?:only )?T\\s+enable row level security')) add('stop', 'D2', f.file, at(m.index), `جدول \`${t}\` من غير RLS`);
    if (!has('grant [^;]*\\bon (?:table )?[^;]*T')) add('stop', 'D2', f.file, at(m.index), `جدول \`${t}\` من غير \`grant\` صريح`);
    if (!low.includes('data_wipe_map')) add('look', 'D7', f.file, at(m.index), `جدول \`${t}\`: قسمه في «امسح كل حاجة»؟`);
  }
  const fns = [...low.matchAll(/create (?:or replace )?function (?:public\.)?"?(\w+)"?/g)];
  fns.forEach((m, i) => {
    const part = low.slice(m.index, i + 1 < fns.length ? fns[i + 1].index : undefined);
    if (!/security definer/.test(part)) return;
    if (!/set search_path/.test(part)) add('stop', 'D3', f.file, at(m.index), `دالة \`${m[1]}\` من غير \`set search_path\``);
    if (!new RegExp(`revoke [^;]*\\b${m[1]}\\b`).test(low)) add('look', 'D3', f.file, at(m.index), `دالة \`${m[1]}\`: فين الـ \`revoke\` من \`public, anon\`؟`);
  });
  for (const m of low.matchAll(/create (?:or replace )?view (?:public\.)?"?(\w+)"?/g)) if (!/^[^;]*security_invoker/.test(low.slice(m.index))) add('stop', 'D4', f.file, at(m.index), `view \`${m[1]}\` من غير \`security_invoker\``);
  for (const m of low.matchAll(/\b(delete from|update)\s+(?:only\s+)?(?:public\.)?"?(\w+)"?([^;]*)/g)) {
    if (m[1] === 'update' && !/^(?:\s+(?:as\s+)?\w+)?\s+set\b/.test(m[3])) continue; // a trigger's «update on», a policy's «for update»
    if (/\bdo\s+$/.test(low.slice(Math.max(0, m.index - 6), m.index))) continue; // on conflict … do update
    if (!/\bwhere\b/.test(m[3])) add('stop', 'D5', f.file, at(m.index), `\`${m[1] === 'update' ? 'UPDATE' : 'DELETE'}\` على \`${m[2]}\` من غير \`WHERE\``);
  }
}

// the whole diff → [{ level, rule, file, line, why }]. base = what main has: { migrations: ['0442_x.sql'], reserved: text }
export function checkDiff(text, base = {}) {
  const files = parseDiff(text); const out = []; const seen = new Set();
  const add = (level, rule, file, line, why) => { const k = [rule, file, line, why].join('|'); if (!seen.has(k)) { seen.add(k); out.push({ level, rule, file, line, why }); } };
  const touched = (re) => files.some((f) => re.test(f.file));
  for (const f of files) {
    const no = NOT_SENT.find(([re]) => re.test(f.file)); if (no) { add('stop', 'P1', f.file, null, no[1]); continue; }
    for (const l of f.added) {
      const code = isComment(l.text) ? '' : l.text.replace(/\s\/\/\s.*$/, '').replace(/\/\*.*?\*\//g, '');
      for (const [rule, level, where, re, why] of LINES) if (where.test(f.file) && re.test(rule === 'S1' ? l.text : code)) add(level, rule, f.file, l.n, why);
      for (const p of l.text.match(PHONE) || []) if (!fakePhone(p)) add('look', 'C12', f.file, l.n, 'رقم تليفون: لازم يكون وهمي، الريبو عام');
    }
    const big = CSS.test(f.file) ? f.added.filter((l) => /!important/.test(l.text)).length : 0; if (big) add('look', 'U1', f.file, null, `\`!important\` في ${big} سطر: ليه مش بالترتيب العادي؟`);
    // a new function that writes on the shop has the gate inside it
    if (FN.test(f.file) && !/_test\.ts$/.test(f.file)) {
      let fn = null;
      for (const l of f.added) {
        const m = /^(?:export )?(?:async )?function (\w+)/.exec(l.text); if (m) fn = { name: m[1], n: l.n, gate: false, write: 0 };
        if (/\bpushEnabled\(/.test(l.text) && fn) fn.gate = true;
        if (/\bwoo\.(?:put|post|delete|del)\(/.test(l.text)) { if (fn) fn.write = fn.write || l.n; else add('look', 'S2', f.file, l.n, 'كتابة على الموقع: قرار صفوت بنصه في الـ request؟'); }
        if (l.text === '}' && fn) { if (fn.write) add(fn.gate ? 'look' : 'stop', 'S2', f.file, fn.write, fn.gate ? `\`${fn.name}\` بتكتب على الموقع: قرار صفوت بنصه في الـ request؟` : `\`${fn.name}\` بتكتب على الموقع من غير بوابة \`pushEnabled\``); fn = null; }
      }
    }
    const mig = MIG.exec(f.file);
    if (mig && f.isNew) {
      sqlRules(f, add);
      const same = (base.migrations || []).find((x) => x.startsWith(mig[1] + '_')); if (same) add('stop', 'P4', f.file, null, `رقم ${mig[1]} موجود على \`main\`: ${same}`);
      else if (base.reserved && !new RegExp(`\\b${mig[1]}\\b`).test(base.reserved) && !inRange(base.reserved, mig[1])) add('stop', 'P4', f.file, null, `رقم ${mig[1]} مش محجوز: الأرقام في ملف الحالة`);
      if (!touched(/^supabase\/tests\/.+\.sql$/)) add('stop', 'D9', f.file, null, 'migration من غير اختبار في `supabase/tests/`');
    }
  }
  const ui = files.filter((f) => /^app\/js\/(?:pages|blocks)\//.test(f.file) && f.added.length); const named = (re) => files.find((f) => re.test(f.file) && f.added.length);
  const blocks = ui.filter((f) => /blocks\//.test(f.file)); if (blocks.length) add('look', 'C1', blocks.map((f) => f.file.split('/').pop()).join(' · '), null, 'كتلة مقفولة: رقم القرار اللي بيسمح بيها في الـ request؟');
  if (ui.length && !touched(/^tests\/e2e\//)) add('look', 'T3', ui[0].file, null, 'شاشة اتغيّرت من غير اختبار e2e');
  const btn = ui.find((f) => f.added.some((l) => /Button\(\{[^}]*label\s*:/.test(l.text))); if (btn && !touched(/^app\/js\/pages\/teach-map-data\.js$/)) add('look', '§0-7', btn.file, null, 'زرار جديد؟ سطره في `teach-map-data.js`');
  const srv = named(/^supabase\/functions\/[^/]+\/index\.ts$/); if (srv && !touched(/_test\.ts$/)) add('look', 'T16', srv.file, null, 'دالة اتغيّرت من غير اختبار Deno');
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'stop' ? -1 : 1));
}
const inRange = (text, num) => [...text.matchAll(/\b(\d{4})\s*(?:–|-|لحد|←)\s*(\d{4})\b/g)].some((m) => Number(num) >= Number(m[1]) && Number(num) <= Number(m[2]));

export function report(list) {
  const by = (lv) => list.filter((x) => x.level === lv); const row = (x) => `- **${x.rule}** \`${x.file}${x.line ? ':' + x.line : ''}\` — ${x.why}`;
  const part = (title, l) => (l.length ? [`**${title} (${l.length}):**`, ...l.slice(0, 60).map(row), ...(l.length > 60 ? [`- و${l.length - 60} كمان`] : [])] : [`**${title}:** مفيش`]);
  return [...part('لازم يتصلّح', by('stop')), '', ...part('بص عليه وقول ليه صح', by('look'))].join('\n');
}

// ---------------------------------------------------------------- the command
const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const mainHas = () => {
  const nums = join(ROOT, 'docs/superpowers/migration-numbers.md');
  return { migrations: git('ls-tree', '--name-only', 'origin/main', 'supabase/migrations/').split('\n').map((x) => x.split('/').pop()).filter(Boolean), reserved: existsSync(nums) ? readFileSync(nums, 'utf8') : '' };
};
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); const t = (r.stdout || '') + (r.stderr || '');
  const count = (k) => (new RegExp(`^(?:#|ℹ) ${k} (\\d+)`, 'm').exec(t) || [])[1]; const last = t.trim().split('\n').pop().slice(0, 200);
  return { ok: r.status === 0, text: count('pass') ? `${count('pass')} ناجح · ${count('fail')} وقع` : r.status === 0 ? 'ناجح' : 'وقع: ' + (r.error ? r.error.code : last) };
};

function template(id, v, sha, on, list, tests, files) {
  const has = (re) => files.some((f) => re.test(f.file)); const mig = files.map((f) => MIG.exec(f.file)).filter(Boolean).map((m) => m[0].split('/').pop());
  const specs = files.map((f) => f.file).filter((f) => /^tests\/e2e\/.*\.spec\.mjs$/.test(f));
  const more = [has(/^supabase\/migrations\//) && '- `npm run db:test`: ‹النتيجة، وعلى أنهي Postgres›', has(FN) && '- `npm run deno:check` و`npm run deno:test`: ‹النتيجة›',
    has(/^app\//) && `- e2e (${specs.map((f) => '`' + f.split('/').pop() + '`').join(' · ') || 'الملفات بالاسم'}): ‹النتيجة›`].filter(Boolean);
  return `# request-${id}-v${v} — ‹الاسم›

**الأساس:** \`main\` @ \`${sha}\`${on ? ` فوق ‹${on}›` : ''} · **الـ migration:** ${mig.length ? mig.map((m) => '`' + m + '`').join(' · ') : 'مفيش'} · **البريف:** ‹اسم الملف›

## 1. اللي اتعمل
‹سطر لكل بند في البريف بنفس رقمه: إيه · فين على الشاشة · بأنهي ملف›

## 2. الشكل
‹المكوّنات اللي اتستعملت من الكيت · نسخت شكل إيه · الصور: كل شاشة على 1440 و1280 و820 و390 و360، وحالاتها›

## 3. الكود
${files.map((f) => `- \`${f.file}\`${f.isNew ? ' (جديد)' : ''} +${f.added.length} −${f.removed}: ‹ليه›`).join('\n')}

**شكل رد كل دالة قريت منها (C26):** ‹الدالة ← شكل الرد ← الملف:السطر›

## 4. برّه البريف
‹أي حاجة اتعملت ومش مطلوبة، وليه. أو «مفيش»›

## 5. أسئلة لصفوت
‹سؤال واحد باختيارات وترشيحك. أو «مفيش»›

## 6. الفحص (\`node tools/package-check.mjs\`)
${report(list)}

${[...tests.map((t) => `- \`${t.name}\`: ${t.text}`), ...more].join('\n')}

## 7. اللي ماتجرّبش
‹اسمه وليه. أو «مفيش»›
`;
}

function main(argv) {
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }; const say = (t) => { console.error(t); return 2; };
  const diff = opt('--diff');
  if (diff) {
    const list = checkDiff(readFileSync(diff, 'utf8'), mainHas()); const r = spawnSync('git', ['apply', '--check', '--exclude=app/img/howto/*', resolve(diff)], { cwd: ROOT, encoding: 'utf8' });
    const bad = [...new Set([...String(r.stderr).matchAll(/^error: (?:patch failed: )?([^:\n]+)/gm)].map((m) => m[1]))];
    console.log(report(list) + '\n\n**بيركب على النسخة اللي هنا:** ' + (r.status === 0 ? 'أيوه' : 'لأ: ' + bad.slice(0, 12).join(' · '))); return r.status || list.some((x) => x.level === 'stop') ? 1 : 0;
  }
  const on = opt('--on'); const [id, v] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--on');
  if (!/^[A-Z]{1,4}\d*[a-z]?(?:-\d{3})?$/.test(id || '') || !/^\d+$/.test(v || '')) return say('اكتب الـ ID والنسخة: node tools/package-check.mjs ST33 4');
  git('fetch', '-q', 'origin', 'main'); const tip = git('rev-parse', 'origin/main').trim(); const base = on || 'origin/main';
  if (git('merge-base', base, 'origin/main').trim() !== tip || git('merge-base', 'HEAD', base).trim() !== git('rev-parse', base + '^{commit}').trim()) return say('الأساس قديم: ادمج آخر origin/main في فرعك الأول، وبعدها شغّل الأمر تاني.');
  const loose = git('ls-files', '--others', '--exclude-standard').trim(); if (loose) return say('ملفات جديدة لسه ماتضافتش (git add):\n' + loose);
  const text = git('diff', '--binary', base, '--', '.', ...['tools/blocks.lock.json', 'docs/superpowers/blocks-log.md', 'app/img/howto'].map((p) => ':(exclude)' + p));
  if (!text.trim()) return say('مفيش فرق عن ' + base + '.');
  const list = checkDiff(text, mainHas());
  const tests = argv.includes('--quick') ? [{ name: 'npm test', text: 'ماتشغّلش (--quick)' }] : [{ name: 'npm test', ...run('npm', ['test', '--silent']) }, { name: 'npm run names', ...run('npm', ['run', '-s', 'names']) }];
  const dir = resolve(ROOT, '..', `${id}-v${v}`); mkdirSync(dir, { recursive: true }); const ask = join(dir, `request-${id}-v${v}.md`); const kept = existsSync(ask);
  writeFileSync(join(dir, `changes-${id}-v${v}.diff`), text); if (!kept) writeFileSync(ask, template(id, v, tip.slice(0, 8), on, list, tests, parseDiff(text)));
  console.log(report(list) + '\n\n' + tests.map((t) => `${t.name}: ${t.text}`).join('\n') + `\n\nالملفين في ${dir}.` + (kept ? ' الـ request كان مكتوب، فماتغيّرش: حدّث القسم 6 باللي فوق.' : ' كمّل الأماكن اللي بين ‹› وارفعهم.'));
  return list.some((x) => x.level === 'stop') || tests.some((t) => t.ok === false) ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
