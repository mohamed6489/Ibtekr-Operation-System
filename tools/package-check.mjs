// The one check of a package before it is sent for review, and the reviewer's first step (Safwat 2 Jan 2027: «من أي حاجة بنطلبها لازم
// يكون لها جايد لاينز واضحة، سواء ديزاين أو كود … ويبقى الموضوع سهل عليك إن أنت تراجع بسهولة وتدمج بسهولة»).
//   node tools/package-check.mjs ST33 4                    the check + npm test + npm run names, then ../ST33-v4/ with the two files to upload
//   node tools/package-check.mjs AM-012 2 --on am-006-v4   a package on top of another that is not merged yet: only its own difference
//   node tools/package-check.mjs ST33 4 --quick            without the tests
//   node tools/package-check.mjs AM-006 4 --comments <file>  the package's numbered comments go into its request, one row each
//   node tools/package-check.mjs --diff changes-X.diff     a diff file as it is; nothing is applied
//   … --diff changes-X.diff --request request-X.md --comments <file>   and a comment with no answer stops it too
// Every line of the report carries the rule's number in docs/superpowers/build-rules.md. «stop» = the package comes back for it ·
// «look» = somebody has to look and say why it is right. It reads the added lines only: old code is never this package's fault.
// It helps an author who wants to get it right and saves the reviewer's time. It is not a gate: the reviewer reads the diff itself too.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_JS = /^app\/(?!js\/vendor\/).*\.js$/; const CSS = /^app\/.*\.css$/; const FN = /^supabase\/functions\/.*(?<!_test)\.m?(?:ts|js)$/;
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
  ['C7', 'stop', /^(?:app|supabase\/functions)\//, /new Date\(\)\s*\.toISOString\(\)\s*\.(?:slice|substring|substr)\(0,\s*10\)/, '«النهارده» بتوقيت UTC: بعد نص الليل بيبقى امبارح. في الصفحات `IBActivity.cairoDay(new Date().toISOString())`، ومن غير بديل بـ UTC'],
  ['C7', 'look', /^(?:app|supabase\/functions)\//, /(?<!new Date\(\)\s*\.)toISOString\(\)\s*\.(?:slice|substring|substr)\(0,\s*10\)/, 'لو ده يوم من وقت محفوظ، يبقى بتوقيت القاهرة (حساب الأيام على تاريخ من غير ساعة تمام)'],
  ['X20', 'look', APP_JS, /(?:\.then\(|await\s).*window\.open\(/, 'سفاري والآيفون بيمنعوا الفتح بعد رد السيرفر: لينك `<a href>` العضو بيدوسه'],
  ['C12', 'look', APP_JS, /console\.(?:log|debug)\(/, 'سطر تجربة'],
  ['S2', 'look', /^(?:supabase\/functions\/(?!.*_test\.)|tools\/|services\/|\.github\/)/, /\/wp-json\//, 'نداء مباشر على الموقع: قراية بس؟ لو كتابة يبقى بقرار صفوت بنصه'],
  ['T6', 'stop', /^(?:tests|supabase)\//, /\b(?:test|it|describe)\.only\(/, '`.only` بيوقّف باقي الاختبارات'],
  ['T6', 'look', /^(?:tests|supabase)\//, /\b(?:test|it|describe)\.(?:skip|fixme)\(\s*['"`]/, 'اختبار متخطّي: اسمه وليه في الـ request'],
  ['S11', 'look', /pages\/brain-share\.js$/, /^\s*[a-z_]+:\s*D\(/, 'نوع بيانات جديد للمساعدين: فلوس أو فريق أو عملاء؟ ضيف اسمه في `SENSITIVE`، والكلام المكتوب بالإيد بيعدّي على `maskLite`'],
  ['S7', 'stop', FN, /access-control-allow-headers(?!.*authorization)/i, 'المتصفح بيبعت `authorization` و`apikey` و`x-client-info`: من غيرهم النداء بيترفض'],
];
const RUNS = /^(?:\.github\/|\.claude\/(?!rules\/)|tools\/(?:backup\/|deploy)|(?:.*\/)?(?:package(?:-lock)?|deno)\.jsonc?$|deno\.lock$|\.npmrc$|app\/config\.js$)/;
const SECRET = /eyJ[\w-]{15,}\.[\w-]{15,}|sb_secret_\w{10,}|\bsbp_[0-9a-f]{30,}|\bsk[-_][\w-]{20,}|\bc[ks]_[0-9a-f]{40}\b|\bEAA[A-Za-z0-9]{40,}|\bgh[pousr]_[A-Za-z0-9]{36}|\bgithub_pat_\w{30,}|\bxox[abprs]-[\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/g;
const KEY_READER = /\/\^?-----BEGIN [A-Z ]*PRIVATE KEY-----(?=\/|\[)/g; // code that reads a key names its head inside a regular expression
const ASSET = /\.(?:png|jpe?g|webp|gif|ico|avif|woff2?|ttf|otf|mp3|m4a|ogg|mp4|mov|webm|wav|pdf|zip|gz)$/i;
const PHONE = /(?<![\d.])(?:\+?20[ -]?|0)1[0125](?:[ -]?\d){8}(?!\d)/g;
const fakePhone = (p) => { const d = p.replace(/\D/g, ''); return /1234567|7654321/.test(d) || /(\d)\1{4}/.test(d); };
// A check that reads a comment as code, or code as a comment, is worse than none. Three readers:
// a line that is nothing but comment (inside a long comment with no star at its start it counts as code: a false alarm, never a miss)
const allComment = (t) => { const s = t.trim(); if (!s || s.startsWith('//')) return true; if (!/^\/?\*/.test(s)) return false; const e = s.indexOf('*/', s[0] === '/' ? 2 : 0); return e < 0 || allComment(s.slice(e + 2)); };
const blank = (t) => t.replace(/[^\n]/g, ' ');
const BEFORE_RE = /(?:^|[(,=:[!&|?{};+\-*%~^<>\n]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield))\s*$/;
// a piece of a .js / .ts / .css file with its comments as spaces, line by line as it was. A «//» inside a text, a template or a regular
// expression is not a comment. texts: false = the words between quotes too, and what may sit in a comment that began above the piece
export function bareCode(src, { css = false, texts = true } = {}) {
  let out = ''; let tail = ''; let i = 0; const open = []; const next = /["'`/{}*]/g;
  const put = (to, keep) => { const t = keep ? src.slice(i, to) : blank(src.slice(i, to)); out += t; tail = (tail + t).slice(-60); i = to; };
  const quoted = (q) => { // from a quote, or from the «}» that closes a «${ … }», to the end of the text
    let j = i + 1;
    while (j < src.length && src[j] !== q && (q === '`' || src[j] !== '\n')) { if (q === '`' && src.startsWith('${', j)) { open.push(0); put(j + 2, texts); return; } j += src[j] === '\\' ? 2 : 1; }
    put(Math.min(src.length, j + 1), texts);
  };
  const reEnd = () => { let set = false; for (let j = i + 1; j < src.length && src[j] !== '\n'; j += 1) { if (src[j] === '\\') j += 1; else if (src[j] === '[') set = true; else if (src[j] === ']') set = false; else if (src[j] === '/' && !set) return j + 1; } return 0; };
  while (i < src.length) {
    const c = src[i]; const two = src.slice(i, i + 2); const top = open.length - 1;
    if (two === '/*') { const e = src.indexOf('*/', i + 2); put(e < 0 ? src.length : e + 2, false); }
    else if (two === '//' && !css) { const e = src.indexOf('\n', i); put(e < 0 ? src.length : e, false); }
    else if (two === '*/' && !texts) { out = blank(out); put(i + 2, false); }
    else if (c === '"' || c === "'" || (c === '`' && !css)) quoted(c);
    else if (c === '}' && open[top] === 0) { open.pop(); quoted('`'); }
    else if (c === '/' && !css && BEFORE_RE.test(tail) && reEnd()) put(reEnd(), texts);
    else if (/["'`/{}*]/.test(c)) { if (top >= 0 && (c === '{' || c === '}')) open[top] += c === '{' ? 1 : -1; put(i + 1, true); }
    else { next.lastIndex = i; const m = next.exec(src); put(m ? m.index : src.length, true); }
  }
  return out;
}
// every line of a file by its number: code = without its comments · sure = only what runs for certain (a gate is looked for there)
function readings(f) {
  const js = /\.(?:js|mjs|cjs|ts)$/.test(f.file); const css = /\.css$/.test(f.file); const code = new Map(); const sure = new Map(); const parts = new Map();
  for (const l of f.lines) { if (!parts.has(l.hunk)) parts.set(l.hunk, []); parts.get(l.hunk).push(l); }
  for (const lines of parts.values()) {
    const text = lines.map((l) => l.text).join('\n'); const a = js || css ? bareCode(text, { css }).split('\n') : null; const b = js ? bareCode(text, { texts: false }).split('\n') : null;
    lines.forEach((l, k) => { code.set(l.n, !a ? l.text : css || a[k].trim() || allComment(l.text) ? a[k] : l.text); sure.set(l.n, b && !allComment(l.text) ? b[k] : ''); });
  }
  return { code, sure, hunks: [...parts.values()] };
}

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
// «--» inside a text never hides one. The body of a function ($$ … $$) runs too, so it is read on its own: a quote that opens in it ends
// in it. A quote or a comment that is never closed hides nothing.
export function bareSql(sql) {
  let out = ''; let i = 0; const next = /[-/'"$]/g; const put = (to, keep) => { out += keep ? sql.slice(i, to) : blank(sql.slice(i, to)); i = to; };
  while (i < sql.length) {
    const c = sql[i]; const two = sql.slice(i, i + 2); let j = i + 1;
    const tag = c === '$' && !/[\w$]/.test(sql[i - 1] || '') && /^\$(?:[a-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$/i.exec(sql.slice(i, i + 80));
    if (two === '--') { j = sql.indexOf('\n', i); put(j < 0 ? sql.length : j, false); }
    else if (two === '/*') { let deep = 1; j = i + 2; while (j < sql.length && deep) { const t = sql.slice(j, j + 2); if (t === '/*') { deep += 1; j += 2; } else if (t === '*/') { deep -= 1; j += 2; } else j += 1; } put(deep ? i + 2 : j, deep > 0); }
    else if (c === "'") { const esc = /(?:^|[^\w$])e$/i.test(sql.slice(Math.max(0, i - 2), i)); let shut = false; while (j < sql.length && !shut) { if (esc && sql[j] === '\\') j += 2; else if (sql[j] !== "'") j += 1; else if (sql[j + 1] === "'") j += 2; else { j += 1; shut = true; } } put(shut ? j : i + 1, !shut); }
    else if (c === '"') { j = sql.indexOf('"', i + 1); put(j < 0 ? i + 1 : j + 1, true); }
    else if (tag) { const from = i + tag[0].length; const e = sql.indexOf(tag[0], from); if (e < 0) put(from, true); else { out += tag[0] + bareSql(sql.slice(from, e)) + tag[0]; i = e + tag[0].length; } }
    else { next.lastIndex = i + 1; const m = next.exec(sql); put(m ? m.index : sql.length, true); }
  }
  return out;
}
// the words of one statement that are its own, not of a query between brackets inside it; it ends where the bracket around it closes
const own = (t) => { let d = 0; let r = ''; for (const c of t) { if (c === '(') d += 1; else if (c === ')') { d -= 1; if (d < 0) break; } else if (!d) r += c; } return r; };
// a space in a pattern is any white space in the SQL
const rx = (text, flags = 'g') => new RegExp(text.replace(/ /g, '\\s+'), flags);
// a migration read whole: the table's RLS and grants, the definer functions, the views, and no UPDATE / DELETE of a whole table
function sqlRules(f, add) {
  const low = bareSql(f.added.map((l) => l.text).join('\n')).toLowerCase(); const T = '(?:"?\\w+"?\\s*\\.\\s*)?"?(\\w+)"?';
  const at = (i) => { const k = low.slice(0, i).split('\n').length - 1; return f.added[k] ? f.added[k].n : 1; };
  for (const m of low.matchAll(rx(`create (?:unlogged )?table (?:if not exists )?${T}`))) {
    const t = m[1]; const has = (re) => rx(re.replace('TBL', `(?:"?\\w+"?\\s*\\.\\s*)?"?${t}"?(?!\\w)`), '').test(low);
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
    const mine = own(m[3]); const word = m[1] === 'update' ? 'UPDATE' : 'DELETE';
    if (!/\bwhere\b/.test(mine)) add('stop', 'D5', f.file, at(m.index), `\`${word}\` على \`${m[2]}\` من غير \`WHERE\``);
    else if (word === 'DELETE' && /\bwhere\s+(?:true|1\s*=\s*1)\s*$/.test(mine)) add('look', 'D1', f.file, at(m.index), `بيمسح \`${m[2]}\` كله: بقرار مكتوب بس`);
  }
  for (const m of low.matchAll(/\btruncate\s+(?:table\s+)?(?:only\s+)?(?!on\b)["\w]|\bdrop\s+(?:table|schema|materialized\s+view)\b|\balter\s+table\b[^;]*?\bdrop\s+(?!(?:constraint|default|not|expression|identity)\b)/g)) add('look', 'D1', f.file, at(m.index), 'بيمسح جدول أو عمود: بقرار مكتوب بس');
  for (const m of low.matchAll(/\bexecute\b(?!\s+(?:on|function|procedure)\b)/g)) add('look', 'D5', f.file, at(m.index), 'SQL مكتوب جوه نص (`execute`): الفحص مابيقراش اللي جواه، فاقراه بنفسك');
}

// a write on the shop: the gate has to be seen in the same function. What the diff does not show is never taken as «there»
const VERB = '(?:put|post|patch|del|delete|batch)\\b';
const WRITES = new RegExp(`\\bwoo\\s*(?:\\?\\.|\\.)\\s*${VERB}|\\bwoo\\s*(?:\\?\\.\\s*)?\\[\\s*['"\`]?${VERB}|\\bsafeBatch\\s*\\(|\\{[^{}]*\\b${VERB}[^{}]*\\}\\s*=\\s*[\\w.]*\\bwoo\\b`, 'g'); const GATE = /\bif\s*\(.*\bpushEnabled\b|\bpushSkip\(|\benv\.WOO_PUSH_ENABLED\b/;
// the added lines that write: the call may be broken over lines, and a line counts as it is written unless it is nothing but comment
function writeLines(read) {
  const out = new Set();
  for (const lines of read.hunks) {
    const text = lines.map((l) => read.code.get(l.n)).join('\n');
    for (const m of text.matchAll(WRITES)) { const a = text.slice(0, m.index).split('\n').length - 1; const hit = lines.slice(a, a + m[0].split('\n').length); if (hit.some((l) => l.add)) out.add(hit[hit.length - 1].n); }
    for (const l of lines) if (l.add && !allComment(l.text) && l.text.match(WRITES)) out.add(l.n);
  }
  return out;
}
function shopWrites(f, add, read) {
  let fn = null; let hunk = null; const writes = writeLines(read);
  const close = () => { if (fn && fn.write) add(fn.gate ? 'look' : 'stop', 'S2', f.file, fn.write, fn.gate ? `\`${fn.name}\` بتكتب على الموقع: قرار صفوت بنصه في الـ request؟` : `\`${fn.name}\` بتكتب على الموقع، والبوابة \`pushEnabled\` مش باينة جواها قبل الكتابة`); fn = null; };
  for (const l of f.lines) {
    if (l.hunk !== hunk) { close(); hunk = l.hunk; }
    const code = read.code.get(l.n); const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)|^(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\b|function\b|\()/.exec(code);
    if (m) { close(); fn = { name: m[1] || m[2], gate: false, write: 0 }; }
    if (fn && !fn.write && GATE.test(read.sure.get(l.n))) fn.gate = true;
    if (writes.has(l.n)) { if (fn) fn.write = fn.write || l.n; else add('look', 'S2', f.file, l.n, 'كتابة على الموقع: البوابة فين، وقرار صفوت بنصه في الـ request؟'); }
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
    if (RUNS.test(f.file)) add('look', 'S10', f.file, null, 'بيتشغّل وقت الاختبار أو النشر، أو مكتبة من برّه: البريف طلبه؟');
    if (/^supabase\/migrations\//.test(f.file) && !MIG.test(f.file)) add('stop', 'P4', f.file, null, 'اسم الـ migration لازم يبقى `0450_الاسم.sql` في نفس الفولدر: غير كده مابيتطبّقش ولا بيتراجع');
    if (f.binary && !ASSET.test(f.file)) add('stop', 'P1', f.file, null, 'متبعت كملف ثنائي، فمحدش يقدر يراجعه: ابعته نص');
    if (f.gone && /^(?:tests|supabase\/tests)\/|_test\.ts$/.test(f.file)) add('look', 'T6', f.file, null, 'ملف اختبارات اتمسح: ليه؟');
    if (f.odd) add('stop', 'P1', f.file, null, 'من غير سطر `diff --git`: اعمل الفرق بـ `git diff --binary`');
    const no = NOT_SENT.find(([re]) => re.test(f.file)); if (no) { add('stop', 'P1', f.file, null, no[1]); continue; }
    const read = readings(f);
    for (const l of f.added) {
      const code = read.code.get(l.n);
      if ((l.text.replace(KEY_READER, '').match(SECRET) || []).some((k) => !/x{6}/.test(k))) add('stop', 'S1', f.file, l.n, 'شكله سر: الأسرار في Vault بس');
      for (const [rule, level, where, re, why] of LINES) if (where.test(f.file) && re.test(code)) add(level, rule, f.file, l.n, why);
      for (const p of l.text.match(PHONE) || []) if (!fakePhone(p)) add('look', 'C12', f.file, l.n, 'رقم تليفون: لازم يكون وهمي، الريبو عام');
    }
    const big = CSS.test(f.file) ? f.added.filter((l) => /!important/.test(l.text)).length : 0; if (big) add('look', 'U1', f.file, null, `\`!important\` في ${big} سطر: ليه مش بالترتيب العادي؟`);
    if (FN.test(f.file)) shopWrites(f, add, read);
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
const has = (ref) => spawnSync('git', ['rev-parse', '-q', '--verify', ref + '^{commit}'], { cwd: ROOT }).status === 0;
const mainHas = () => { // a shallow copy (the one GitHub tests) has no origin/main: the copy itself is what the package goes on
  const nums = join(ROOT, 'docs/superpowers/migration-numbers.md'); const at = has('origin/main') ? 'origin/main' : 'HEAD';
  return { migrations: git('ls-tree', '--name-only', at, 'supabase/migrations/').split('\n').map((x) => x.split('/').pop()).filter(Boolean), reserved: existsSync(nums) ? readFileSync(nums, 'utf8') : '' };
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
/** a package's name: letters with a number (ST33, AM-006, B2b), or three digits on their own (038) */
export const idOk = (id) => /^(?:[A-Z]{1,4}\d*[a-z]?(?:-\d{3})?|\d{3})$/.test(id || '');
// the numbered comments a package has to answer: «| 3 | what | where | done when |», under the heading that names the package
export function commentsOf(text, id) {
  const lines = String(text || '').split(/\r?\n/); const own = new RegExp(`^#{1,4} .*(?<![A-Z0-9])${id}(?!\\d)`); const at = lines.findIndex((l) => own.test(l)); if (at < 0) return [];
  const depth = /^#+/.exec(lines[at])[0].length; const rest = lines.slice(at + 1); const end = rest.findIndex((l) => { const h = /^(#+) /.exec(l); return h && h[1].length <= depth; });
  return (end < 0 ? rest : rest.slice(0, end)).map((l) => /^\|\s*(\d+)\s*\|\s*(.+?)\s*(?<!\\)\|/.exec(l)).filter(Boolean).map((m) => ({ n: Number(m[1]), what: m[2] }));
}
// what a request still owes: a comment with no answer beside its number, and a place left to fill
export function owed(request, asked) {
  const rows = new Map([...String(request || '').matchAll(/^\|\s*(\d+)\s*\|(.*)\|\s*$/gm)].map((m) => [Number(m[1]), m[2].split(/(?<!\\)\|/).pop().trim()]));
  const out = asked.filter((c) => !rows.get(c.n) || /‹/.test(rows.get(c.n))).map((c) => ({ level: 'stop', rule: '§ك', file: 'request', line: null, why: `الكومنت رقم ${c.n} من غير رد: ${c.what.slice(0, 80)}` }));
  const left = (String(request || '').match(/‹[^›]*›/g) || []).length; if (left && !out.length) out.push({ level: 'stop', rule: '§ك', file: 'request', line: null, why: `${left} مكان لسه فاضي بين ‹›` });
  return out;
}
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }); const t = (r.stdout || '') + (r.stderr || '');
  const count = (k) => (new RegExp(`^(?:#|ℹ) ${k} (\\d+)`, 'm').exec(t) || [])[1]; const last = t.trim().split('\n').pop().slice(0, 200);
  return { ok: r.status === 0, text: count('pass') ? `${count('pass')} ناجح · ${count('fail')} وقع` : r.status === 0 ? 'ناجح' : 'وقع: ' + (r.error ? r.error.code : last) };
};

function template(id, v, sha, on, list, tests, files, asked = []) {
  const has = (re) => files.some((f) => re.test(f.file)); const mig = files.map((f) => MIG.exec(f.file)).filter(Boolean).map((m) => m[0].split('/').pop());
  const specs = files.map((f) => f.file).filter((f) => /^tests\/e2e\/.*\.spec\.mjs$/.test(f));
  const more = [has(/^supabase\/migrations\//) && '- `npm run db:test`: ‹النتيجة، وعلى أنهي Postgres›', has(FN) && '- `npm run deno:check` و`npm run deno:test`: ‹النتيجة›',
    has(/^app\//) && `- e2e (${specs.map((f) => '`' + f.split('/').pop() + '`').join(' · ') || 'الملفات بالاسم'}): ‹النتيجة›`].filter(Boolean);
  return `# request-${id}-v${v} — ‹الاسم›

**الأساس:** \`main\` @ \`${sha}\`${on ? ` فوق ‹${on}›` : ''} · **الـ migration:** ${mig.length ? mig.map((m) => '`' + m + '`').join(' · ') : 'مفيش'} · **البريف:** ‹اسم الملف›

## 1. اللي اتعمل
${asked.length ? '| # | المطلوب | الرد |\n|---|---|---|\n' + asked.map((c) => `| ${c.n} | ${c.what} | ‹اتعمل: الملف:السطر واسم الاختبار. أو مااتعملش: ليه› |`).join('\n') : '‹سطر لكل بند في البريف بنفس رقمه: إيه · فين على الشاشة · بأنهي ملف›'}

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
  const diff = opt('--diff'); const notes = opt('--comments'); const asks = (id) => { const list = notes ? commentsOf(readFileSync(notes, 'utf8'), id) : []; if (notes && !list.length) console.error('مالقيتش كومنتات باسم ' + id + ' في الملف ده.'); return list; };
  if (diff) {
    const ask = opt('--request'); const said = ask ? readFileSync(ask, 'utf8') : ''; const who = (/request-([A-Z0-9]+(?:-\d{3})?)/.exec(ask || '') || [])[1];
    const body = readFileSync(diff, 'utf8'); const list = [...gitAgrees(diff, body), ...checkDiff(body, mainHas()), ...(ask ? owed(said, asks(who)) : [])]; const r = spawnSync('git', ['apply', '--check', '--exclude=app/img/howto/*', resolve(diff)], { cwd: ROOT, encoding: 'utf8' });
    const bad = [...new Set([...String(r.stderr).matchAll(/^error: (?:patch failed: )?([^:\n]+)/gm)].map((m) => m[1]))];
    console.log(report(list) + '\n\n**بيركب على النسخة اللي هنا:** ' + (r.status === 0 ? 'أيوه' : 'لأ: ' + bad.slice(0, 12).join(' · '))); return r.status || list.some((x) => x.level === 'stop') ? 1 : 0;
  }
  const on = opt('--on'); if (on != null && !/^\w[\w./-]*$/.test(on)) return say('اسم الفرع بعد --on مش مظبوط.'); const [id, v] = argv.filter((a, i) => !a.startsWith('--') && !['--on', '--comments'].includes(argv[i - 1]));
  if (!idOk(id) || !/^\d+$/.test(v || '')) return say('اكتب الـ ID والنسخة: node tools/package-check.mjs ST33 4');
  git('fetch', '-q', 'origin', 'main'); const tip = git('rev-parse', 'origin/main').trim(); const base = on || 'origin/main';
  if (git('merge-base', base, 'origin/main').trim() !== tip || git('merge-base', 'HEAD', base).trim() !== git('rev-parse', base + '^{commit}').trim()) return say('الأساس قديم: ادمج آخر origin/main في فرعك الأول، وبعدها شغّل الأمر تاني.');
  const loose = git('ls-files', '--others', '--exclude-standard').trim(); if (loose) return say('ملفات جديدة لسه ماتضافتش (git add):\n' + loose);
  const text = git('diff', '--binary', base, '--', '.', ...['tools/blocks.lock.json', 'docs/superpowers/blocks-log.md', 'app/img/howto'].map((p) => ':(exclude)' + p));
  if (!text.trim()) return say('مفيش فرق عن ' + base + '.');
  const list = checkDiff(text, mainHas());
  const tests = argv.includes('--quick') ? [{ name: 'npm test', text: 'ماتشغّلش (--quick)' }] : [{ name: 'npm test', ...run('npm', ['test', '--silent']) }, { name: 'npm run names', ...run('npm', ['run', '-s', 'names']) }];
  const dir = resolve(ROOT, '..', `${id}-v${v}`); mkdirSync(dir, { recursive: true }); const ask = join(dir, `request-${id}-v${v}.md`); const kept = existsSync(ask);
  writeFileSync(join(dir, `changes-${id}-v${v}.diff`), text); if (!kept) writeFileSync(ask, template(id, v, tip.slice(0, 8), on, list, tests, parseDiff(text), asks(id)));
  console.log(report(list) + '\n\n' + tests.map((t) => `${t.name}: ${t.text}`).join('\n') + `\n\nالملفين في ${dir}.` + (kept ? ' الـ request كان مكتوب، فماتغيّرش: حدّث القسم 6 باللي فوق.' : ' كمّل الأماكن اللي بين ‹› وارفعهم.'));
  return list.some((x) => x.level === 'stop') || tests.some((t) => t.ok === false) ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
