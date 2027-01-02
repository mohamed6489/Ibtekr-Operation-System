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

const APP_JS = /^app\/(?!js\/vendor\/).*\.js$/; const CSS = /^app\/.*\.css$/; const FN = /^supabase\/functions\/.*(?<!_test)\.(ts|js)$/;
const MIG = /^supabase\/migrations\/(\d{4})_[^/]+\.sql$/;
// what the merge makes itself: never in a package's diff
export const NOT_SENT = [
  [/^tools\/blocks\.lock\.json$/, 'قفل الكتل بيتعمل وقت الدمج'], [/^docs\/superpowers\/blocks-log\.md$/, 'سطر سجل الكتل بيتكتب وقت الدمج: اكتب نصه في الـ request'],
  [/^app\/img\/howto\//, 'صور «إزاي…» بتتصوّر وقت الدمج: ابعت الوصفة في `tools/howto/recipes.mjs` بس'], [/^CLAUDE\.md$/, 'القاعدة مكانها ملف موضوعها في `.claude/rules/`'],
];

// one line at a time: [rule, level, files, pattern, why]
const LINES = [
  ['U1', 'stop', APP_JS, /(?<![\w.$'"`])(?<!function\s)(?:window\.)?(?:alert|confirm|prompt)\(/, 'بوب أب المتصفح: استخدم `IBKit.confirm` أو `IBKit.form` أو `IBKit.toast`'],
  ['U2', 'stop', /^app\//, /--color-action-(?:default|hover)\b/, 'اسم قديم: العلامة `--color-mark`، والزرار `--color-brand-default`'],
  ['U2', 'stop', CSS, /(?:^|[;{\s])(?!--)[a-z-]+\s*:[^;{}]*#(?!(?:fff|ffffff|000|000000)\b)[0-9a-f]{3,8}\b(?![^;{}]*\))/i, 'لون مكتوب بالإيد: استخدم متغيّر من أول `app.css`'],
  ['U2', 'look', APP_JS, /(?:color|background|border|fill|stroke)[\w-]*\s*:\s*[^;'"`]{0,24}#[0-9a-f]{3,8}\b/i, 'لون مكتوب بالإيد جوه الـ JS'],
  ['U2', 'stop', /^app\/.*\.(css|js)$/, /font-size\s*:\s*(?:[0-9]|10)(?:\.\d+)?px/, 'خط أصغر من 11px'],
  ['U18', 'look', CSS, /(?:(?:^|[},>\s])table(?:\.[\w-]+)*|\.[\w-]*(?:table|tbl))\s*(?:,[^{}]*)?\{[^}]*min-width\s*:\s*(?:3[6-9]\d|[4-9]\d\d|\d{4,})px/, 'عرض أدنى لجدول: تحت 1024 الصفوف كروت، فلازم يبقى جوه `@media (min-width:1024px)`'],
  ['U18', 'stop', CSS, /min-height\s*:\s*44px\s*!important/, 'مساحة اللمس بتتكبّر بـ `::after` في `mobile.css` §51 من غير ما الزرار يكبر'],
  ['U9', 'look', /^app\/.*\.(css|js)$/, /(?:margin|padding|border)-(?:left|right)\s*:|text-align\s*:\s*(?:left|right)\b/, 'يمين وشمال ثابتين: استخدم `inline-start` / `inline-end`'],
  ['C7', 'stop', /^(?:app|supabase\/functions)\//, /new Date\(\)\s*\.toISOString\(\)\s*\.(?:slice|substring|substr)\(0,\s*10\)/, '«النهارده» بتوقيت UTC: بعد نص الليل بيبقى امبارح. استخدم يوم القاهرة، ومن غير بديل'],
  ['C7', 'look', /^(?:app|supabase\/functions)\//, /(?<!new Date\(\)\s*\.)toISOString\(\)\s*\.(?:slice|substring|substr)\(0,\s*10\)/, 'لو ده يوم من وقت محفوظ، يبقى بتوقيت القاهرة (حساب الأيام على تاريخ من غير ساعة تمام)'],
  ['X20', 'look', APP_JS, /(?:\.then\(|await\s).*window\.open\(/, 'سفاري والآيفون بيمنعوا الفتح بعد رد السيرفر: لينك `<a href>` العضو بيدوسه'],
  ['C12', 'look', APP_JS, /console\.(?:log|debug)\(/, 'سطر تجربة'],
  ['S7', 'stop', FN, /access-control-allow-headers(?!.*authorization)/i, 'المتصفح بيبعت `authorization` و`apikey` و`x-client-info`: من غيرهم النداء بيترفض'],
];
const SECRET = /eyJ[\w-]{15,}\.[\w-]{15,}|sb_secret_\w{10,}|\bsk-[\w-]{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/;
const KEY_READER = /\/\^?-----BEGIN [A-Z ]*PRIVATE KEY-----(?=\/|\[)/g; // code that reads a key names its head inside a regular expression
const ASSET = /\.(?:png|jpe?g|webp|gif|ico|woff2?|ttf|otf|mp3|mp4|webm|wav|pdf|zip|gz)$/i;
const PHONE = /(?<![\d.])(?:\+?20|0)1[0125]\d{8}(?!\d)/g;
const fakePhone = (p) => /1234567|7654321/.test(p) || /(\d)\1{4}/.test(p);
// what runs on a line, without its comment. A comment is cut only when the quotes before it are closed: « // » inside a text is text
const codeOf = (t) => {
  if (/^\s*\/\//.test(t)) return ''; if (/^\s*(?:\/\*|\*(?!\/))/.test(t)) return t.includes('*/') ? t.slice(t.lastIndexOf('*/') + 2) : '';
  const i = t.search(/\s\/\/\s/); const head = t.slice(0, i); return i >= 0 && ['"', "'", '`'].every((q) => head.split(q).length % 2) ? head : t;
};

// git writes a name that is not plain ASCII between quotes, its bytes in octal
const plain = (p) => { const t = p.replace(/\t.*$/, ''); return t[0] === '"' ? Buffer.from(t.slice(1, -1).replace(/\\([0-7]{3})/g, (m, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(["\\])/g, '$1'), 'latin1').toString('utf8') : t; };
// a unified diff → [{ file, isNew, gone, from, binary, odd, removed, added: [{ n, text }], lines: [the same and the lines around them, add, hunk] }].
// The length of a hunk comes from its own head, so a «---» / «+++» after it is the next file and never text of this one; a file without
// its «diff --git» line is kept and marked odd (git applies it, so the check must see it).
export function parseDiff(text) {
  const out = []; let f = null; let n = 0; let olds = 0; let news = 0; let hunk = 0; let old = null;
  const open = (file, odd) => { f = { file, isNew: false, gone: false, from: null, binary: false, odd: !!odd, removed: 0, added: [], lines: [] }; f.named = false; out.push(f); };
  for (const l of String(text || '').split('\n')) {
    if (olds > 0 || news > 0) {
      if (l[0] === '+') { f.added.push({ n, text: l.slice(1) }); f.lines.push({ n, text: l.slice(1), add: true, hunk }); n += 1; news -= 1; }
      else if (l[0] === '-') { f.removed += 1; olds -= 1; } else if (l[0] !== '\\') { f.lines.push({ n, text: l.slice(1), add: false, hunk }); n += 1; olds -= 1; news -= 1; }
      continue;
    }
    const m = /^diff --git (?:"?a\/.+?"?) ("?b\/.+"?)$/.exec(l); if (m) { open(plain(m[1]).replace(/^b\//, '')); old = null; continue; }
    if (/^--- /.test(l)) { old = plain(l.slice(4)).replace(/^a\//, ''); continue; }
    if (/^\+\+\+ /.test(l)) {
      const name = plain(l.slice(4)).replace(/^b\//, ''); const real = name === '/dev/null' ? old : name;
      if (!f || f.named) open(real, true); else f.file = real; // the header line alone cannot tell where a name with « b/» in it ends
      f.named = true; if (name === '/dev/null') f.gone = true; if (old === '/dev/null') f.isNew = true; continue;
    }
    const at = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (at && f) { olds = at[1] == null ? 1 : Number(at[1]); n = Number(at[2]); news = at[3] == null ? 1 : Number(at[3]); hunk += 1; f.named = true; continue; }
    if (!f) continue;
    if (/^new file mode/.test(l)) f.isNew = true; else if (/^deleted file mode/.test(l)) f.gone = true; else if (/^(?:GIT binary patch|Binary files)/.test(l)) f.binary = true;
    else if (/^rename from /.test(l)) f.from = plain(l.slice(12)); else if (/^rename to /.test(l)) f.file = plain(l.slice(10));
    else if (/^copy from /.test(l)) { f.from = plain(l.slice(10)); f.copy = true; } else if (/^copy to /.test(l)) f.file = plain(l.slice(8));
  }
  return out.map(({ named, ...x }) => x);
}

// the SQL that runs: comments and texts become spaces, line by line as they were, so a word in them is never taken for a statement and a
// «--» inside a text never hides one. The body of a function ($$ … $$) stays: it runs too.
export function bareSql(sql) {
  let out = ''; let i = 0; const hide = (t) => t.replace(/[^\n]/g, ' ');
  const upTo = (end, from) => { const k = sql.indexOf(end, from); return k < 0 ? sql.length : k + end.length; };
  while (i < sql.length) {
    const two = sql.slice(i, i + 2); let j = i + 1;
    if (two === '--') { j = sql.indexOf('\n', i); if (j < 0) j = sql.length; out += hide(sql.slice(i, j)); }
    else if (two === '/*') { let deep = 1; j = i + 2; while (j < sql.length && deep) { const t = sql.slice(j, j + 2); if (t === '/*') { deep += 1; j += 2; } else if (t === '*/') { deep -= 1; j += 2; } else j += 1; } out += hide(sql.slice(i, j)); }
    else if (sql[i] === "'") { const esc = /(?:^|[^\w$])e$/i.test(sql.slice(Math.max(0, i - 2), i)); while (j < sql.length) { if (esc && sql[j] === '\\') j += 2; else if (sql[j] === "'" && sql[j + 1] === "'") j += 2; else if (sql[j] === "'") { j += 1; break; } else j += 1; } out += hide(sql.slice(i, j)); }
    else if (sql[i] === '"') { j = upTo('"', i + 1); out += sql.slice(i, j); } else out += sql[i];
    i = j;
  }
  return out;
}
// a space in a pattern is any white space in the SQL
const rx = (text, flags = 'g') => new RegExp(text.replace(/ /g, '\\s+'), flags);
// a migration read whole: the table's RLS and grants, the definer functions, the views, and no UPDATE / DELETE of a whole table
function sqlRules(f, add) {
  const low = bareSql(f.added.map((l) => l.text).join('\n')).toLowerCase(); const T = '(?:(?:public|"public")\\s*\\.\\s*)?"?(\\w+)"?';
  const at = (i) => { const k = low.slice(0, i).split('\n').length - 1; return f.added[k] ? f.added[k].n : 1; };
  for (const m of low.matchAll(rx(`create (?:unlogged )?table (?:if not exists )?${T}`))) {
    const t = m[1]; const has = (re) => rx(re.replace('TBL', `(?:(?:public|"public")\\s*\\.\\s*)?"?${t}"?(?!\\w)`), '').test(low);
    if (!has('alter table (?:if exists )?(?:only )?TBL enable row level security')) add('stop', 'D2', f.file, at(m.index), `جدول \`${t}\` من غير RLS`);
    if (!has('grant [^;]* on (?:table )?[^;]*TBL')) add('stop', 'D2', f.file, at(m.index), `جدول \`${t}\` من غير \`grant\` صريح`);
    if (!low.includes('data_wipe_map')) add('look', 'D7', f.file, at(m.index), `جدول \`${t}\`: قسمه في «امسح كل حاجة»؟`);
  }
  const fns = [...low.matchAll(rx(`create (?:or replace )?(?:function|procedure) ${T}`))];
  fns.forEach((m, i) => {
    const part = low.slice(m.index, i + 1 < fns.length ? fns[i + 1].index : undefined); if (!rx('security definer', '').test(part)) return;
    if (!rx('set search_path', '').test(part)) add('stop', 'D3', f.file, at(m.index), `دالة \`${m[1]}\` من غير \`set search_path\``);
    if (!rx(`revoke [^;]*\\b${m[1]}\\b`, '').test(low)) add('look', 'D3', f.file, at(m.index), `دالة \`${m[1]}\`: فين الـ \`revoke\` من \`public, anon\`؟`);
  });
  for (const m of low.matchAll(rx(`create (?:or replace )?view (?:if not exists )?${T}`))) if (!/^[^;]*?\bwith\s*\([^)]*\bsecurity_invoker(?:\s*=\s*(?:true|on|1))?\s*[,)]/.test(low.slice(m.index))) add('stop', 'D4', f.file, at(m.index), `view \`${m[1]}\` من غير \`security_invoker = true\``);
  for (const m of low.matchAll(rx('alter view [^;]*(?:security_invoker\\s*=\\s*(?!true\\b|on\\b|1\\b)|reset\\s*\\([^)]*security_invoker)'))) add('stop', 'D4', f.file, at(m.index), 'الـ `security_invoker` بيتقفل على view');
  for (const m of low.matchAll(rx('(?:disable|no force) row level security'))) add('stop', 'D2', f.file, at(m.index), 'الـ RLS بيتقفل على جدول');
  for (const m of low.matchAll(rx('\\bgrant [^;]*\\bto\\b[^;]*\\b(?:anon|public)\\b'))) add('look', 'D2', f.file, at(m.index), '`grant` لـ `anon` أو `public`: بقرار مكتوب بس');
  for (const m of low.matchAll(rx(`\\b(delete from|update) (?:only )?${T}([^;]*)`))) {
    if (m[1] === 'update' && !/^(?:\s+(?:as\s+)?\w+)?\s+set\b/.test(m[3])) continue; // a trigger's «update on», a policy's «for update»
    if (/\bdo\s+$/.test(low.slice(Math.max(0, m.index - 6), m.index))) continue; // on conflict … do update
    if (!/\bwhere\b/.test(m[3])) add('stop', 'D5', f.file, at(m.index), `\`${m[1] === 'update' ? 'UPDATE' : 'DELETE'}\` على \`${m[2]}\` من غير \`WHERE\``);
  }
}

// a write on the shop: the gate has to be seen in the same function. What the diff does not show is never taken as «there»
const WRITES = /\bwoo\.(?:put|post|del|delete|batch)\(|\bsafeBatch\(/; const GATE = /\bif\s*\(.*\bpushEnabled\b|\bpushSkip\(|\benv\.WOO_PUSH_ENABLED\b/;
function shopWrites(f, add) {
  let fn = null; let hunk = null;
  const close = () => { if (fn && fn.write) add(fn.gate ? 'look' : 'stop', 'S2', f.file, fn.write, fn.gate ? `\`${fn.name}\` بتكتب على الموقع: قرار صفوت بنصه في الـ request؟` : `\`${fn.name}\` بتكتب على الموقع، والبوابة \`pushEnabled\` مش باينة جواها قبل الكتابة`); fn = null; };
  for (const l of f.lines) {
    if (l.hunk !== hunk) { close(); hunk = l.hunk; }
    const code = codeOf(l.text); const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)|^(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\b|function\b|\()/.exec(code);
    if (m) { close(); fn = { name: m[1] || m[2], gate: false, write: 0 }; }
    if (fn && !fn.write && GATE.test(code)) fn.gate = true;
    if (l.add && code && WRITES.test(l.text)) { if (fn) fn.write = fn.write || l.n; else add('look', 'S2', f.file, l.n, 'كتابة على الموقع: البوابة فين، وقرار صفوت بنصه في الـ request؟'); }
    if (/^\}[;,)\s]*$/.test(code)) close();
  }
  close();
}

// the whole diff → [{ level, rule, file, line, why }]. base = what main has: { migrations: ['0442_x.sql'], reserved: text }
export function checkDiff(text, base = {}) {
  const files = parseDiff(text); const out = []; const seen = new Set();
  const add = (level, rule, file, line, why) => { const k = [rule, file, line, why].join('|'); if (!seen.has(k)) { seen.add(k); out.push({ level, rule, file, line, why }); } };
  const touched = (re) => files.some((f) => re.test(f.file)); const onMain = (f) => (base.migrations || []).includes(f.split('/').pop());
  if (String(text || '').trim() && !files.length) add('stop', 'P1', '—', null, 'الملف ده مش diff: مفيش فيه ولا ملف');
  for (const f of files) {
    if (f.binary && !ASSET.test(f.file)) add('stop', 'P1', f.file, null, 'متبعت كملف ثنائي، فمحدش يقدر يراجعه: ابعته نص');
    if (f.odd) add('stop', 'P1', f.file, null, 'من غير سطر `diff --git`: اعمل الفرق بـ `git diff --binary`');
    const no = NOT_SENT.find(([re]) => re.test(f.file)); if (no) { add('stop', 'P1', f.file, null, no[1]); continue; }
    for (const l of f.added) {
      const code = codeOf(l.text);
      if (SECRET.test(l.text.replace(KEY_READER, ''))) add('stop', 'S1', f.file, l.n, 'شكله سر: الأسرار في Vault بس');
      for (const [rule, level, where, re, why] of LINES) if (where.test(f.file) && re.test(code)) add(level, rule, f.file, l.n, why);
      for (const p of l.text.match(PHONE) || []) if (!fakePhone(p)) add('look', 'C12', f.file, l.n, 'رقم تليفون: لازم يكون وهمي، الريبو عام');
    }
    const big = CSS.test(f.file) ? f.added.filter((l) => /!important/.test(l.text)).length : 0; if (big) add('look', 'U1', f.file, null, `\`!important\` في ${big} سطر: ليه مش بالترتيب العادي؟`);
    if (FN.test(f.file) && !/_test\.ts$/.test(f.file)) shopWrites(f, add);
    const mig = MIG.exec(f.file); const was = [f.copy ? null : f.from, f.file].find((x) => x && MIG.test(x) && onMain(x));
    if (was && !(f.isNew && !f.from)) add('stop', 'P4', was, null, 'migration موجود على `main` ومتطبّق: مايتعدّلش ولا يتشال، اعمل واحد جديد');
    if (mig && f.added.length) sqlRules(f, add);
    if (mig && f.from) add('stop', 'P4', f.file, null, 'migration منقول أو منسوخ من ملف تاني، فمحتواه مش باين: ابعته كملف جديد كامل');
    if (mig && (f.isNew || f.from)) {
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
// what git would change, next to what the check read: a difference means that the check missed something, so it stops
export function sameAsGit(numstat, files) {
  const a = new Map(String(numstat || '').split('\0').filter(Boolean).map((r) => { const [p, m, ...name] = r.split('\t'); return [name.join('\t'), p === '-' ? null : Number(p) + '/' + Number(m)]; }));
  const b = new Map(files.map((f) => [f.file, f.binary ? null : f.added.length + '/' + f.removed]));
  return [...new Set([...a.keys(), ...b.keys()])].filter((k) => !a.has(k) || !b.has(k) || a.get(k) !== b.get(k));
}
function gitAgrees(file, text) {
  const r = spawnSync('git', ['apply', '--numstat', '-z', resolve(file)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return [{ level: 'stop', rule: 'P1', file: '—', line: null, why: 'git مش قادر يقرا الملف ده: ' + String(r.stderr).trim().split('\n')[0] }];
  return sameAsGit(r.stdout, parseDiff(text)).map((k) => ({ level: 'stop', rule: 'P1', file: k, line: null, why: 'الفحص وgit مش شايفين نفس التغيير: راجعه بالعين' }));
}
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
    const body = readFileSync(diff, 'utf8'); const list = [...gitAgrees(diff, body), ...checkDiff(body, mainHas())]; const r = spawnSync('git', ['apply', '--check', '--exclude=app/img/howto/*', resolve(diff)], { cwd: ROOT, encoding: 'utf8' });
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
