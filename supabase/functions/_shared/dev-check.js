// The developer's daily check (docs/superpowers/plans/2026-11-17-agents-brain.md decision 5, «طريقة أ» — the owner 18 Nov: «المبرمج يكتشف
// المشكلة ويشرحها ويقولك الحل، والتصليح نفسه بيتعمل هنا معايا»): once a day notify reads the system's health and this module turns it into
// the developer assistant's notes — one per problem, each with what happened, since when and how often, the likely cause, the fix, and
// whether it needs a change in the code (copy it to the Claude Code session) or something the owner does himself (and where). Under the
// line «للجلسة:» a short technical summary — places in our code, counts and times, never a customer's data — that the chat's
// «انسخ للجلسة» button copies. Pure: no I/O, no AI call (the check costs nothing). A problem that is gone loses its note (notify clears
// the «dev:» refs this run did not write — a source that could not be read keeps its notes).

import { waitLabel } from './agent-actions.js';
import { COMMANDS, COMMAND_KEYS, LIST_DATE, OTHER_PROVIDERS, PROVIDER_TIERS, TIER_MODEL, modelNews, otherNews, otherText, tierFor } from './ai-routing.js';
import { START_WORDS, madeOn } from './backup-start.js';

export const SESSION_MARK = 'للجلسة:'; // the line before the technical summary (the chat's copy button takes what follows it)
export const DEV_PREFIX = 'dev:';
export const DEV_HOUR = 9; // the check runs once a day from 9 in the morning, Cairo
export const DEV_MAX = 15; // notes in one run (the worst first)
export const SPEED_MIN = 50; // the lowest mobile PageSpeed score that is not a problem
export const SYNC_IN_MIN = 3; // failures of one sync part from the site before it is a problem (one failed write by the team is one)
export const HTTP_MIN = 5; // the scheduler's failed calls to our functions before it is a problem
export const BUSY_MIN = 3; // minutes the scheduler could not start its jobs («job startup timeout») before it is a problem — one minute is a blip
export const BUSY_CODE = 15; // … and from these many it is the code's to look at (what reads the database that hard)
const STARTUP = /^job startup timeout/i;
export const BACKUP_STALE_H = 36; // hours without a good backup before it is a problem (the backup runs once a day)
// where a backup run stopped (tools/backup/backup.sh `step`), in the owner's words; the last five are the code's to look at
const BACKUP_STEP = { start: 'البداية', dump: 'سحب البيانات من قاعدة البيانات', extras: 'قراية الإضافات', check: 'مراجعة النسخة قصاد قاعدة البيانات', pack: 'تجميع الملف', encrypt: 'التشفير', verify: 'فتح الملف المتشفّر', upload: 'الرفع لمخزن النسخ', prune: 'مسح النسخ القديمة', beat: 'تسجيل النتيجة' };
const BACKUP_CODE = ['check', 'pack', 'encrypt', 'verify', 'beat'];
// what the system's own request for the night's backup came to (backup-start.js — notify asks GitHub to start it, with the key of
// «الربط بالمنصات › GitHub»), in the owner's words: the likely cause, the fix and where. «none» = the system did not ask that night
const GH_RUN = 'GitHub › مخزن النسخ الخاص › Actions › Backup';
const GH_CARD = 'الإعدادات › الربط بالمنصات › GitHub';
const LINK_FIX = 'اربط مفتاح GitHub من ' + GH_CARD + ' (الخطوات مكتوبة في الكارت) — السيستم هيشغّل النسخة بيه كل ليلة. ولحد ما يتربط: ' + GH_RUN + ' › «Run workflow».';
const START_WHY = {
  none: { cause: 'السيستم ماطلبش تشغيل النسخة الليلة دي، و GitHub مابيشغّلش ميعادها لوحده في المخزن الخاص.', fix: LINK_FIX, where: GH_CARD },
  no_key: { cause: 'مفيش مفتاح GitHub مربوط في السيستم، فمايقدرش يطلب تشغيل النسخة — و GitHub مابيشغّلش ميعادها لوحده في المخزن الخاص.', fix: LINK_FIX, where: GH_CARD },
  no_repo: { cause: 'مفتاح GitHub مربوط، بس اسم مخزن النسخ مش مكتوب معاه (أو مكتوب غلط).', fix: 'افتح كارت GitHub واكتب اسم المخزن بالشكل «الحساب/اسم-المخزن».', where: GH_CARD },
  bad_key: { cause: 'GitHub رفض المفتاح — مدته انتهت أو اتلغى.', fix: 'اعمل مفتاح جديد من GitHub وحطه مكان القديم في كارت GitHub (الخطوات مكتوبة في الكارت).', where: GH_CARD },
  forbidden: { cause: 'المفتاح المربوط مالوش صلاحية يشغّل النسخة.', fix: 'اعمل مفتاح جديد بصلاحية «Actions: Read and write» على مخزن النسخ وحطه في كارت GitHub.', where: GH_CARD },
  not_found: { cause: 'GitHub مالقاش مخزن النسخ بالمفتاح ده — اسم المخزن غلط، أو المفتاح معمول على مخزن تاني.', fix: 'راجع اسم المخزن في كارت GitHub، وإن المفتاح معمول على مخزن النسخ نفسه.', where: GH_CARD },
  refused: { cause: 'GitHub رفض طلب التشغيل نفسه — شكل الطلب مش زي ما ملف النسخة مستنيه، أو ملف النسخة موقوف على GitHub.', fix: 'نراجع طلب التشغيل قصاد ملف النسخة ونصلّحه، ونتأكد إن ملف النسخة شغّال (' + GH_RUN + ').', code: true },
  failed: { cause: 'GitHub ماردّش على طلب التشغيل (كان واقع أو بطيء وقتها).', fix: 'السيستم بيطلبها تاني لوحده الليلة الجاية. لو مستعجل: ' + GH_RUN + ' › «Run workflow».', where: GH_RUN },
  started: { cause: 'السيستم طلب التشغيل و GitHub قبل الطلب، بس النسخة ماكملتش.', fix: 'افتح آخر تشغيلة في Actions بتاعة مخزن النسخ وشوف وقفت ليه، وبعدها «Run workflow».', where: GH_RUN },
};
START_WHY.asking = START_WHY.failed; // the request went out and its answer was never kept
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const thousands = (n, down) => (Number(n) >= 10000 ? (down ? Math.floor : Math.round)(Number(n) / 1000) + ' ألف' : String(Math.round(Number(n) || 0))); // down: a ceiling is never rounded up
const gigs = (n) => (Math.round((Number(n) || 0) * 10) / 10) + ' جيجا';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (v, n) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const key = (v) => String(v ?? '').replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 80);
const ms = (v) => { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };
const ago = (at, now) => { const t = ms(at); return t == null ? '' : 'من ' + waitLabel((now - t) / 60000); };
const iso = (at) => { const t = ms(at); return t == null ? '' : new Date(t).toISOString().slice(0, 16) + 'Z'; };
const times = (n) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n + ' مرات');

/**
 * The scheduled jobs' failures split (0235 — Safwat 6 Dec): a job pg_cron could not even start («job startup timeout» — the database had no
 * room for its worker that minute, every job of the minute alike) is not that job's fault. → { jobs: [{ name, runs, failed, real, realAt,
 * realMsg }] (real = its own errors only), busy: { n, minutes, first, last } (the minutes the database was that busy, all jobs together) }.
 * Before 0235 dev_cron_health has no `startup` / `busy`: a job whose last failure says so is taken as all of them, and the minutes as the
 * most any one job lost (each runs at most once a minute).
 */
export function cronSplit(cron) {
  const c = isObj(cron) ? cron : {}; const jobs = []; let n = 0; let most = 0; let first = null; let last = null;
  for (const j of Array.isArray(c.jobs) ? c.jobs : []) {
    if (!isObj(j)) continue; const failed = Number(j.failed) || 0; const known = j.startup != null;
    const startup = Math.min(failed, known ? Number(j.startup) || 0 : (STARTUP.test(String(j.msg || '')) ? failed : 0));
    const real = failed - startup; n += startup; most = Math.max(most, startup);
    if (startup && !known && j.last_failed_at) { if (!first || String(j.last_failed_at) < first) first = String(j.last_failed_at); if (!last || String(j.last_failed_at) > last) last = String(j.last_failed_at); }
    jobs.push({ name: j.name, runs: Number(j.runs) || 0, failed, real,
      realAt: known ? (j.last_real_at || null) : (real ? j.last_failed_at || null : null), realMsg: known ? (j.real_msg || '') : (real ? j.msg || '' : '') });
  }
  const b = isObj(c.busy) ? c.busy : null;
  const busy = b ? { n: Number(b.n) || 0, minutes: Number(b.minutes) || 0, first: b.first || null, last: b.last || null } : { n, minutes: most, first, last };
  return { jobs, busy };
}

// 2026-12-23-ai-models-live.md decision 10 (Safwat 23 Dec — «الموديلز مش ابديت لوحدها»): the image and video platforms' lists ai-images keeps in
// sync_state (read a day when a page opens them; a failed read marks `tried`) and the settings' default models on them
export const MEDIA_LISTS = Object.freeze({ magnific_image_models: 'صور Magnific (الحساب)', magnific_video_models: 'فيديو Magnific (الحساب)', higgsfield_models: 'Higgsfield (الصور والفيديو)' });
export const MEDIA_STALE_H = 48; // a list whose reads failed this long (and someone kept asking) is a problem
const MEDIA_PLACE = { 'image_campaign.post': 'صور البوستات في الكامبين', 'image_campaign.carousel': 'صور الكاروسيل في الكامبين', image_products: 'صور المنتجات', video: 'الفيديو' };
/** A list whose reads keep failing: tried after its last good read (or never read well) and that read MEDIA_STALE_H old or more. A list
 *  nobody opened is not stale — it is read when a page asks for it. */
export function mediaStale(list, now) {
  if (!isObj(list)) return false; const tried = ms(list.tried); if (tried == null) return false; const at = ms(list.at);
  if (at != null && tried <= at) return false;
  return at == null || now - at >= MEDIA_STALE_H * 3600_000;
}
/** The settings' default models no longer on their platform's list → [{ place, tool, model }]: `ai` = the settings row «ai»; IT / VT = the
 *  image and video catalogs (IBImageTools / IBVideoTools) with the platforms' kept lists set on them. A default without a model (the
 *  platform's first) or on the Space (no list of its own) has nothing to lose. */
export function mediaGone(ai, IT, VT) {
  const a = isObj(ai) ? ai : {}; const out = [];
  const img = (place, d) => {
    if (!isObj(d) || typeof d.tool !== 'string' || typeof d.model !== 'string' || !d.model || d.tool === 'space' || !IT) return;
    if (!IT.tool(d.tool) || !IT.modelsOf(d.tool).some((m) => m.id === d.model)) out.push({ place, tool: d.tool, model: d.model });
  };
  for (const k of ['post', 'carousel']) img('image_campaign.' + k, isObj(a.image_campaign) ? a.image_campaign[k] : null);
  img('image_products', a.image_products);
  const v = isObj(a.video) ? a.video : null;
  if (v && typeof v.tool === 'string' && typeof v.model === 'string' && v.model && v.tool !== 'space' && VT && !VT.canon(v.tool, v.model)) out.push({ place: 'video', tool: v.tool, model: v.model });
  return out;
}
/** Is the check due now? From DEV_HOUR Cairo, once a day (`last` = the day of the last run). */
export function devDue(cairo, last) {
  const day = String(cairo && cairo.day || '').slice(0, 10); const hour = Number(String(cairo && cairo.time || '00:00').slice(0, 2));
  return !!day && hour >= DEV_HOUR && String(last || '') !== day;
}

/** The text after «للجلسة:» in a note (empty when it has none) — what «انسخ للجلسة» copies. */
export function sessionOf(text) {
  const s = String(text || ''); const i = s.indexOf(SESSION_MARK); return i < 0 ? '' : s.slice(i + SESSION_MARK.length).trim();
}

// one note: the parts in the owner's words, then the technical lines
function note(kind, ref, title, p, rank) {
  const body = [
    'إيه اللي حصل: ' + p.what,
    p.when ? 'إمتى: ' + p.when : '',
    'السبب المتوقع: ' + p.cause,
    'الحل: ' + p.fix,
    p.code ? '← ده محتاج تعديل في الكود: دوس «انسخ للجلسة» وابعته في جلسة Claude Code.' : '← دي حاجة تعملها إنت' + (p.where ? ': ' + p.where : '') + '.',
  ].filter(Boolean).join('\n') + '\n\n' + SESSION_MARK + '\n' + p.tech.filter(Boolean).map((t) => line(t, 300)).join('\n');
  return { agent: 'dev', kind, ref: DEV_PREFIX + ref, link: null, title: line(title, 118), body: body.slice(0, 3900), rank };
}

const CRASH = {
  TypeError: ['حاجة في الصفحة اتقرت وهي فاضية أو مش من النوع المتوقع (غالبًا بيانات ناقصة جت من السيرفر).', 'نشوف السطر ده ونخلّيه يستحمل البيانات الناقصة.'],
  ReferenceError: ['الكود بينادي حاجة مش موجودة (اسم غلط أو ملف ماتحمّلش).', 'نصلّح الاسم أو ترتيب تحميل الملفات.'],
  SyntaxError: ['ملف اتنشر فيه غلط في الكتابة أو داتا مش مفهومة.', 'نصلّح الملف وننشره تاني.'],
  RangeError: ['رقم أو تاريخ برّه الحدود اللي الكود مستنيها.', 'نحط حد للقيمة دي في الكود.'],
  LoadError: ['ملف من ملفات السيستم ماوصلش للمتصفح (النت كان ضعيف، أو وقت ما نسخة جديدة كانت بتتنشر) — مش غلط في الكود.', 'الكارت بيقول للعضو «اعمل رفريش» وبيرجع زي ما هو. لو اتكرر لنفس الملف كتير ابعتهولي.'],
  blank: ['الصفحة فضيت — حاجة وقّفت الرسم قبل ما يخلص.', 'نشوف سجل الأخطاء ساعتها والصفحة اللي كان فيها.'],
};
const crashOf = (kind) => CRASH[kind] || ['خطأ في الكود وهو شغّال على الشاشة.', 'نشوف السطر ده ونصلّحه.'];

// a site error's text → its cause and who fixes it
function syncCause(text) {
  const t = String(text || '');
  if (/\b(401|403)\b|unauthor|forbidden|invalid_username|consumer/i.test(t)) return { cause: 'مفاتيح الموقع (WooCommerce) اتغيّرت أو اتلغت، أو الصلاحية بتاعتها اتقللت.', fix: 'اعمل مفاتيح جديدة من ووكومرس وحطها في الإعدادات › الربط بالمنصات › WooCommerce.', code: false, where: 'الإعدادات › الربط بالمنصات' };
  if (/DbError|statement timeout|canceling statement/i.test(t)) return { cause: 'قاعدة بيانات السيستم نفسها كانت مشغولة وقتها فالكتابة اتقطعت — مش الموقع.', fix: 'المزامنة بتعيد لوحدها في التشغيلة الجاية. لو اتكررت نشوف إيه اللي بيتقل على قاعدة البيانات.', code: true };
  if (/\b(5\d\d)\b|timeout|timed out|network|ECONN|fetch failed|gateway/i.test(t)) return { cause: 'الموقع كان واقع أو بطيء جدًا وقت المحاولة (مشكلة في الاستضافة غالبًا).', fix: 'المزامنة بتعيد لوحدها في التشغيلة الجاية. لو فضلت تتكرر بص على الاستضافة (Hostinger) — الضغط على السيرفر أو إضافة بتقيّل الموقع.', code: false, where: 'لوحة الاستضافة' };
  if (/\b(400|404|409|422)\b|invalid|rest_/i.test(t)) return { cause: 'الموقع رفض البيانات اللي اتبعتت — شكلها مش زي ما هو مستنيه.', fix: 'نشوف الحقل اللي اترفض ونظبط الكود اللي بيبعته.', code: true };
  return { cause: 'خطأ من السيستم نفسه وهو بيكلّم الموقع.', fix: 'نقرا نص الخطأ ونصلّح مكانه.', code: true };
}
// the customers' delivery success rate (0284 — a read, never a write): Bosta refused the ask or answered in another shape
const RATE_READ = { title: 'نسبة نجاح الاستلام ماتقريتش من بوسطة', what: 'السيستم سأل بوسطة عن نسبة نجاح استلام عملاء أوردرات جديدة ومارجعتش',
  cause: 'بوسطة رفضت السؤال أو ردّت بشكل مختلف (الكود في التفاصيل التقنية) — دي قراية بس، مفيش حاجة اتبعتت.', fix: 'السيستم بيسأل تاني لوحده (لحد 6 مرات للأوردر). لو فضلت تتكرر كل يوم ابعت التفاصيل التقنية في جلسة Claude Code.', where: 'الأوردرات' };
// Bosta's failures (woo-sync bosta_cod / bosta_send — the row's reason): the key rejected (checked by a neutral read), an edit refused
// while the key could not be checked, or a delivery Bosta would not change
const BOSTA_WHY = {
  'bosta_rates:status': RATE_READ, 'bosta_rates:shape': RATE_READ, 'bosta_rates:refused': RATE_READ, 'bosta_rates:failed': RATE_READ,
  'bosta_rate:status': RATE_READ, 'bosta_rate:shape': RATE_READ, 'bosta_rate:refused': RATE_READ,
  bad_key: { title: 'بوسطة رفضت مفتاح الربط', what: 'بوسطة بترفض المفتاح اللي في «الربط بالمنصات» — تعديل التحصيل على البوالص واقف، والأوردرات المستنية بتفضل مستنية (السيستم بيجرّب المفتاح مرة كل ساعة).',
    cause: 'مفتاح بوسطة اتغيّر أو اتلغى من حساب بوسطة.', fix: 'اعمل مفتاح جديد من حساب بوسطة وحطه مكان القديم — الأوردرات المستنية بتتبعت لوحدها في خلال 5 دقايق.', where: 'الإعدادات › الربط بالمنصات › بوسطة' },
  unverified: { title: 'بوسطة رفضت تعديل تحصيل والمفتاح ماتأكدش', what: 'بوسطة رفضت تعديل تحصيل، ولما السيستم جه يتأكد من المفتاح بوسطة ماردّتش — فمفيش حاجة اتقررت والأوردرات لسه مستنية',
    cause: 'بوسطة كانت واقعة أو بطيئة وقت المحاولة.', fix: 'السيستم بيجرّب تاني لوحده كل 5 دقايق. لو فضلت كده دوس «اختبار» على كارت بوسطة.', where: 'الإعدادات › الربط بالمنصات › بوسطة' },
  refused: { title: 'بوسطة رفضت طلبات من السيستم', what: 'السيستم بعت لبوسطة (تعديل تحصيل أو بوليصة) وهي رفضت',
    cause: 'غالبًا المندوب استلم الشحنة خلاص، أو الشحنة اتقفلت على بوسطة.', fix: 'السبب مكتوب على رقم التتبع في الأوردر — لو التحصيل لازم يتغيّر عدّله من حساب بوسطة نفسه.', where: 'الأوردرات' },
  // decision 35 in the shipping plan (19 Dec): the pull's stop of a cancelled order's shipment, given up after Bosta's «no» (or no answer
  // three runs) — never asked again by the pull
  stop_refused: { title: 'بوسطة ماقبلتش إلغاء شحنات أوردرات ملغية', what: 'السيستم طلب من بوسطة تلغي شحنات أوردرات اتلغت والمندوب لسه ماخدهاش، وبوسطة رفضت أو ماردّتش 3 مرات — السيستم ساب الشحنات دي ومش هيطلب إلغاءها تاني',
    cause: 'رد بوسطة نفسها (الكود في التفاصيل التقنية) — الشحنة لسه على بوسطة والمندوب ممكن يعدّي عليها.', fix: 'ألغي الشحنات دي من لوحة بوسطة أو من ⋮ صفها في تاب «التتبع» — هي اللي أوردرها «ملغي» ولسه «مستني المندوب».', where: 'الأوردرات › التتبع' },
  // a maker pickup (23 Dec — live pickup 15): the waybills made and the courier refused («one pickup per district per day», the account
  // locked) — they wait with no courier until «اطلب المندوب يوم تاني»; or every waybill refused (the reason beside each in the result)
  'bosta_pickup:pickup': { title: 'بوسطة رفضت طلب المندوب لبيك أب', what: 'بوليصات بيك أب من مبتكر اتعملت على بوسطة بس طلب المندوب اترفض، فالبوليصات مستنية من غير مندوب',
    cause: 'غالبًا فيه بيك أب تاني في نفس المنطقة في اليوم ده (بوسطة بتسمح بواحد بس في المنطقة في اليوم)، أو حساب بوسطة مقفول.', fix: 'افتح «بيك أب من المبتكر» للمبتكر ده ودوس «اطلب المندوب ليها» واختار يوم تاني — البوليصات زي ما هي ومش هتتعمل تاني.', where: 'ملف المبتكر › بيك أب من المبتكر' },
  'bosta_pickup:no_waybill': { title: 'بوسطة رفضت بوليصات بيك أب', what: 'السيستم طلب بوليصات بيك أب من مبتكر وبوسطة رفضتها كلها — مفيش بوليصة ولا مندوب',
    cause: 'السبب مكتوب جنب كل بوليصة في نتيجة البيك أب (زي إن حساب بوسطة مقفول عشان الرصيد بالسالب، أو عنوان ناقص).', fix: 'صلّح السبب وبعدين اعمل البيك أب تاني من ملف المبتكر.', where: 'ملف المبتكر › بيك أب من المبتكر' },
  unreachable: { title: 'بوسطة ماردّتش على السيستم', what: 'السيستم كلّم بوسطة وماردّتش',
    cause: 'بوسطة كانت واقعة أو بطيئة وقت المحاولة.', fix: 'السيستم بيجرّب تاني لوحده. لو فضلت كده دوس «اختبار» على كارت بوسطة.', where: 'الإعدادات › الربط بالمنصات › بوسطة' },
};
const SYNC_AR = { order: 'الأوردرات', sub_order: 'الأوردرات الفرعية', vendor: 'المبتكرين', vendors: 'المبتكرين', product: 'المنتجات', products: 'المنتجات', categories: 'الأقسام', accounts: 'حسابات المبتكرين', webhook: 'رسايل الموقع (webhooks)', brands: 'البراندات', carts: 'السلال' };

const CHANNEL_FIX = { meta: 'اربط صفحة الفيسبوك تاني من الإعدادات › الربط بالمنصات › Meta.', wa1: 'اربط واتساب 1 تاني من الإعدادات › الربط بالمنصات › واتساب.' };
const AD_PLAT = { meta: 'ميتا', tiktok: 'تيك توك', google: 'جوجل' };
const OTHER_NAME = { openai: 'ChatGPT (OpenAI)', gemini: 'Gemini (Google)' };
const AD_BAD = { DISABLED: 'الحساب متوقف من المنصة', UNSETTLED: 'فيه فلوس مستحقة على الحساب', PENDING_RISK_REVIEW: 'الحساب تحت مراجعة من المنصة', PENDING_SETTLEMENT: 'الحساب مستني سداد', CLOSED: 'الحساب اتقفل', PENDING_CLOSURE: 'الحساب بيتقفل' };

/**
 * The day's problems → the developer's notes (the worst first, DEV_MAX at most) and the refs to keep.
 * input: { now: ms, crashes: [{ at, actor, new_value: { kind, at: 'file.js:L:C' } }] | null, sync: [{ at, kind, direction, entity, action,
 *   detail }] | null, cron: { jobs: [{ name, runs, failed, last_failed_at, msg }], http: { failed, codes, msg } } | null,
 *   checks: { pagespeed?: { data, checked_at }, wp_updates?: { data, checked_at } } | null, channels: [{ id, name, kind, status }] | null,
 *   ads: [{ platform, id, name, status, meta }] | null, models: ['claude-…'] (the ids Anthropic serves the linked key; [] = Claude is not
 *   linked) | null, backup: the backup's beat (sync_state «db_backup» — { at, ok, kind, tag, bytes, fail_at, fail_step }; {} = it never ran) |
 *   null, start: what the system's own request for the night's backup came to (sync_state «backup_start» — { day, tries, last_at,
 *   status }; {} = it never asked) | null, day: Cairo's date of this check ('YYYY-MM-DD' — the night that just ended is this day's),
 *   usage: usageView()'s answer (_shared/usage-meter.js — the day's requests and where the billing cycle is heading) | null }
 *   — a source that could not be read is null.
 * → { notes: [{ agent, kind, ref, link, title, body }], keep: ['dev:crash:', …] (the prefixes of the sources not read — their notes stay) }
 */
export function devNotes(input) {
  const x = isObj(input) ? input : {}; const now = Number(x.now) || Date.now();
  const out = []; const keep = [];
  // 1) the screen's errors (app.crash — kind and file:line only)
  if (Array.isArray(x.crashes)) {
    const g = new Map();
    for (const r of x.crashes) {
      // the row is written by a member's browser (log_activity): only the shapes the crash guard writes are taken — an Error name and
      // «file.js:line:col» — so nothing free-form reaches the summary copied to the Claude Code session (security review)
      const v = isObj(r && r.new_value) ? r.new_value : {};
      const kind = /^(blank|[A-Z][A-Za-z]{0,30}Error|Error)$/.test(String(v.kind || '')) ? String(v.kind) : 'Error';
      const where = /^[\w.-]{1,80}\.js:\d{1,6}(:\d{1,6})?$/.test(String(v.at || '')) ? String(v.at).replace(/:\d+$/, '') : ''; const k = kind + '@' + (where || '-');
      const e = g.get(k) || { kind, where, n: 0, people: new Set(), first: r.at, last: r.at };
      e.n++; if (r.actor) e.people.add(String(r.actor)); if (String(r.at) < String(e.first)) e.first = r.at; if (String(r.at) > String(e.last)) e.last = r.at; g.set(k, e);
    }
    for (const e of g.values()) {
      const [cause, fix] = crashOf(e.kind); const file = e.where ? e.where.split(':')[0] : '';
      out.push(note('problem', 'crash:' + key(e.kind + '@' + e.where),
        (e.kind === 'blank' ? 'صفحة فضيت على الشاشة' : e.kind === 'LoadError' ? 'ملف ماتحمّلش عند الفريق' + (file ? ': «' + file + '»' : '') : 'خطأ على الشاشة' + (file ? ' في «' + file + '»' : '')) + ' — ' + times(e.n),
        { what: (e.kind === 'blank' ? 'الشاشة فضيت' : e.kind === 'LoadError' ? 'ملف من السيستم ماتحمّلش' : 'طلع خطأ ' + e.kind) + ' لـ ' + (e.people.size || 1) + ' من الفريق، ' + times(e.n) + ' في آخر 24 ساعة.',
          when: ago(e.first, now) + ' — آخر مرة ' + ago(e.last, now), cause, fix, code: e.kind !== 'LoadError', where: 'اعمل رفريش',
          tech: ['app.crash · ' + e.kind + (e.where ? ' at ' + e.where : ' (blank page)') + ' · ' + e.n + 'x · ' + (e.people.size || 1) + ' member(s)',
            'first ' + iso(e.first) + ' · last ' + iso(e.last), 'source: activity_log action=app.crash (new_value.kind / new_value.at)'] }, 10 + e.n));
    }
  } else keep.push(DEV_PREFIX + 'crash:');
  // 2) the sync with the site (woo_sync_log result=error)
  if (Array.isArray(x.sync)) {
    const g = new Map();
    for (const r of x.sync) {
      // Bosta's rows by their reason too (the key rejected is not a delivery refused)
      const k = [r.kind, r.direction, r.entity, r.action].map((v) => line(v, 30)).join('/') + (/^bosta_/.test(String(r.action || '')) ? '/' + (line(isObj(r.detail) ? r.detail.reason : '', 20) || 'refused') : '');
      const e = g.get(k) || { r, n: 0, first: r.at, last: r.at, err: '', codes: new Set() };
      e.n++; if (String(r.at) < String(e.first)) e.first = r.at; if (String(r.at) >= String(e.last)) { e.last = r.at; const d = isObj(r.detail) ? r.detail : {}; e.err = line(d.error || d.reason || d.code || '', 160); e.step = line(d.step, 30); }
      // a refused Bosta stop: Bosta's status and numeric code (decision 35 — never its message)
      for (const f of isObj(r.detail) && Array.isArray(r.detail.refusals) ? r.detail.refusals.slice(0, 10) : []) if (isObj(f) && e.codes.size < 6) e.codes.add(String(Number(f.status) || 0) + (/^\d{1,6}$/.test(String(f.code ?? '')) ? '/' + f.code : ''));
      g.set(k, e);
    }
    for (const [k, e] of g) {
      if (/^bosta_/.test(String(e.r.action || ''))) { // Bosta, not the site (1 Dec): none of it is the code's — the key is the owner's to put back
        // the action's own words first (23 Dec — a refused pickup courier / the rate read are not «تعديل تحصيل أو بوليصة»)
        const act = String(e.r.action || '') === 'bosta_pickup_again' ? 'bosta_pickup' : String(e.r.action || '');
        const err = e.err || (act === 'bosta_pickup' ? (e.step === 'pickup' ? 'pickup' : e.step === 'delivery' ? 'no_waybill' : '') : ''); // a row before the reason: its step
        const B = BOSTA_WHY[act + ':' + err] || BOSTA_WHY[err] || BOSTA_WHY.refused;
        out.push(note('problem', 'sync:' + key(k), B.title + (e.err === 'bad_key' ? '' : ' ' + times(e.n)),
          { what: B.what + (e.err === 'bad_key' ? '' : ' (' + times(e.n) + ' في آخر 24 ساعة).'), when: ago(e.first, now) + ' — آخر مرة ' + ago(e.last, now), cause: B.cause, fix: B.fix, code: false, where: B.where,
            tech: ['woo_sync_log result=error · ' + k + ' · ' + e.n + 'x', 'first ' + iso(e.first) + ' · last ' + iso(e.last), e.err ? 'reason: ' + e.err : '', e.codes.size ? 'bosta: ' + [...e.codes].join(', ') : ''].filter(Boolean) }, 30 + e.n));
        continue;
      }
      const out_ = e.r.direction === 'out'; if (e.n < (out_ ? 1 : SYNC_IN_MIN)) continue;
      const what = SYNC_AR[e.r.entity] || line(e.r.entity, 30) || 'المزامنة'; const c = syncCause(e.err);
      out.push(note('problem', 'sync:' + key(k),
        (out_ ? 'كتابة على الموقع فشلت — ' : 'مزامنة ') + what + (out_ ? '' : ' مع الموقع فشلت') + ' ' + times(e.n),
        { what: (out_ ? 'السيستم حاول يكتب ' + what + ' على الموقع وفشل' : 'السيستم حاول يجيب ' + what + ' من الموقع وفشل') + ' ' + times(e.n) + ' في آخر 24 ساعة' + (e.err ? ' — آخر رسالة: «' + line(e.err, 100) + '»' : '') + '.',
          when: ago(e.first, now) + ' — آخر مرة ' + ago(e.last, now), cause: c.cause, fix: c.fix, code: c.code, where: c.where,
          tech: ['woo_sync_log result=error · ' + k + (e.step ? ' · step ' + e.step : '') + ' · ' + e.n + 'x', 'first ' + iso(e.first) + ' · last ' + iso(e.last), e.err ? 'last error: ' + e.err : ''].filter(Boolean) }, (out_ ? 30 : 20) + e.n));
    }
  } else keep.push(DEV_PREFIX + 'sync:');
  // 3) the scheduled jobs (pg_cron) and the scheduler's calls to our functions (pg_net)
  if (isObj(x.cron)) {
    const { jobs, busy } = cronSplit(x.cron);
    // the database too busy for the scheduler to start its jobs (0235): one note for all of them; a one-minute blip says nothing
    if (busy.minutes >= BUSY_MIN) {
      const heavy = busy.minutes >= BUSY_CODE;
      out.push(note('problem', 'cron:busy', 'قاعدة البيانات كانت مشغولة ' + busy.minutes + ' دقيقة — المهام اللي بتشتغل لوحدها ماقدرتش تبدأ',
        { what: 'المهام المجدولة ماقدرتش تبدأ ' + times(busy.n) + ' في ' + busy.minutes + ' دقيقة في آخر 24 ساعة — قاعدة البيانات ماكانش فيها مكان تشغّلها (كل المهام في نفس الدقايق). بعدها رجعت تشتغل لوحدها.',
          when: busy.first ? ago(busy.first, now) + (busy.last ? ' — لحد ' + ago(busy.last, now) : '') : '',
          cause: heavy ? 'ضغط كبير على قاعدة البيانات وقتها — حاجة في السيستم بتقرا كتير في نفس اللحظة (صفحة مفتوحة عند كذا حد بتعيد التحميل مع كل إشارة، أو مهمة تقيلة).' : 'ضغط قصير على قاعدة البيانات أو صيانة من Supabase.',
          fix: heavy ? 'نشوف أكتر الاستعلامات اللي اشتغلت وقتها (Supabase › Reports › Database) ونخفّف اللي بيقرا كتير.' : 'مفيش حاجة تتعمل لو ماتكررتش. لو اتكررت كل يوم ابعتهالي.',
          code: heavy, where: 'Supabase › Reports › Database',
          tech: ['pg_cron «job startup timeout» · ' + busy.n + 'x in ' + busy.minutes + ' min (24h) · first ' + iso(busy.first) + ' · last ' + iso(busy.last),
            'source: dev_cron_health().busy (0235) — every job of those minutes alike, so not the jobs\' own errors', 'next: Supabase query_logs postgres + pg_stat_statements around those times'] }, heavy ? 40 : 15));
    }
    for (const j of jobs) {
      if (!(j.real > 0)) continue; const name = line(j.name, 60);
      out.push(note('problem', 'cron:' + key(name), 'مهمة «' + name + '» اللي بتشتغل لوحدها فشلت ' + times(j.real),
        { what: 'المهمة المجدولة «' + name + '» فشلت ' + times(j.real) + ' من ' + j.runs + ' تشغيلة في آخر 24 ساعة' + (j.realMsg ? ' — «' + line(j.realMsg, 100) + '»' : '') + '.',
          when: j.realAt ? 'آخر مرة ' + ago(j.realAt, now) : '',
          cause: /statement timeout|canceling statement/i.test(String(j.realMsg)) ? 'المهمة طوّلت أكتر من الوقت المسموح على قاعدة البيانات (ضغط وقتها أو استعلام تقيل).' : 'المهمة نفسها بترجع خطأ — غالبًا دالة اتغيّرت أو سر ناقص.',
          fix: 'نشوف رسالة الخطأ ونصلّح الدالة أو المهمة.', code: true,
          tech: ['pg_cron job ' + name + ' · failed ' + j.real + '/' + j.runs + ' in 24h (own errors; ' + (j.failed - j.real) + ' startup timeouts left out) · last ' + iso(j.realAt), j.realMsg ? 'return_message: ' + line(j.realMsg, 160) : '', 'source: dev_cron_health() (cron.job_run_details)'].filter(Boolean) }, 40 + j.real));
    }
    const http = isObj(x.cron.http) ? x.cron.http : {}; const n = Number(http.failed) || 0;
    if (n >= HTTP_MIN) {
      const codes = isObj(http.codes) ? Object.entries(http.codes).map(([c, v]) => c + '×' + v).join(', ') : '';
      out.push(note('problem', 'http:functions', 'نداءات المهام المجدولة لدوال السيستم رجعت بخطأ ' + times(n),
        { what: 'المهام اللي بتشتغل لوحدها نادت دوال السيستم ورجعت بخطأ ' + times(n) + ' في آخر 24 ساعة' + (codes ? ' (' + codes + ')' : '') + '.', when: '',
          cause: '500 = الدالة نفسها وقعت؛ «network» = الدالة ماردتش في الوقت.', fix: 'نشوف سجلات الدوال على Supabase في نفس الوقت ونصلّح الدالة اللي بتقع.', code: true,
          tech: ['pg_net net._http_response · status>=500 or error · ' + n + 'x in 24h' + (codes ? ' · ' + codes : ''), http.msg ? 'last error_msg: ' + line(http.msg, 160) : '', 'next: Supabase function logs (query_logs edge-function) around these times'].filter(Boolean) }, 35 + n));
    }
  } else keep.push(DEV_PREFIX + 'cron:', DEV_PREFIX + 'http:');
  // 4) the site's speed and 5) the WordPress updates (site_checks)
  if (isObj(x.checks)) {
    const ps = isObj(x.checks.pagespeed) && isObj(x.checks.pagespeed.data) ? x.checks.pagespeed.data : null;
    if (ps && Number.isFinite(Number(ps.score)) && ps.score !== null && Number(ps.score) < SPEED_MIN) {
      const pages = Array.isArray(ps.pages) ? ps.pages : []; const worst = pages.filter((p) => p && p.mobile && p.mobile.score != null).sort((a, b) => a.mobile.score - b.mobile.score)[0];
      const opps = worst && Array.isArray(worst.mobile.opps) ? worst.mobile.opps.slice(0, 3) : [];
      out.push(note('alert', 'speed:mobile', 'الموقع بطيء على الموبايل — الدرجة ' + Number(ps.score) + '/100',
        { what: 'أقل درجة سرعة على الموبايل ' + Number(ps.score) + ' من 100' + (worst ? ' في «' + line(worst.path, 60) + '»' : '') + ' (Google PageSpeed).', when: 'آخر فحص ' + ago(x.checks.pagespeed.checked_at, now),
          cause: opps.length ? 'أكتر حاجات بتقيّل: ' + opps.map((o) => line(o.title, 60)).join('، ') + '.' : 'صور كبيرة أو إضافات كتير على ووردبريس غالبًا.',
          fix: 'ضغط الصور وكاش الصفحات وتقليل الإضافات من ووردبريس — والتفاصيل اسألني عليها هنا.', code: false, where: 'لوحة ووردبريس (إضافة الكاش والصور)',
          tech: ['site_checks pagespeed · lowest mobile ' + Number(ps.score) + (worst ? ' at ' + line(worst.path, 80) : '') + ' · checked ' + iso(x.checks.pagespeed.checked_at), ...opps.map((o) => '- ' + line(o.title, 80) + (o.ms ? ' (' + Math.round(o.ms / 100) / 10 + 's)' : ''))] }, 8));
    }
    const wp = isObj(x.checks.wp_updates) && isObj(x.checks.wp_updates.data) ? x.checks.wp_updates.data : null;
    if (wp && Number(wp.updates) > 0) {
      const list = [wp.core && wp.core.update ? 'ووردبريس ' + line(wp.core.version, 12) + ' ← ' + line(wp.core.latest, 12) : '',
        wp.theme && wp.theme.update ? 'الثيم ' + line(wp.theme.name, 40) : '',
        ...(Array.isArray(wp.plugins) ? wp.plugins.filter((p) => p && p.update).slice(0, 8).map((p) => line(p.name, 40) + ' ' + line(p.version, 12) + ' ← ' + line(p.latest, 12)) : [])].filter(Boolean);
      out.push(note('update', 'wp:updates', Number(wp.updates) + ' تحديث مستني على ووردبريس',
        { what: 'فيه ' + Number(wp.updates) + ' تحديث مستني: ' + list.slice(0, 4).join('، ') + (list.length > 4 ? '…' : '') + '.', when: 'آخر فحص ' + ago(x.checks.wp_updates.checked_at, now),
          cause: 'نسخ أحدث نزلت من ووردبريس أو الإضافات — فيها إصلاحات أمان غالبًا.', fix: 'خد نسخة احتياطية الأول، وحدّث من لوحة ووردبريس على الـ staging، وجرّب الأوردرات والدفع، وبعدين على الموقع.', code: false, where: 'لوحة ووردبريس',
          tech: ['site_checks wp_updates · ' + Number(wp.updates) + ' pending · checked ' + iso(x.checks.wp_updates.checked_at), ...list.map((s) => '- ' + s)] }, 5));
    }
  } else keep.push(DEV_PREFIX + 'speed:', DEV_PREFIX + 'wp:');
  // 6) the links that fell (the channels, the ad accounts)
  if (Array.isArray(x.channels)) {
    for (const c of x.channels) {
      if (!isObj(c) || c.status !== 'error') continue; const name = line(c.name || c.id, 40); const fixKey = c.id === 'wa1' ? 'wa1' : 'meta';
      out.push(note('problem', 'link:' + key(c.id), 'الربط وقع: ' + name,
        { what: 'قناة «' + name + '» حالتها «خطأ» — الرسايل مش هتوصل ولا هتتبعت منها.', when: '', cause: 'التوكن انتهى أو الصلاحية اتشالت من ميتا، أو الصفحة اتفصلت.', fix: CHANNEL_FIX[fixKey], code: false, where: 'الإعدادات › الربط بالمنصات',
          tech: ['cs_channels id=' + key(c.id) + ' kind=' + key(c.kind) + ' status=error'] }, 25));
    }
  } else keep.push(DEV_PREFIX + 'link:');
  if (Array.isArray(x.ads)) {
    for (const a of x.ads) {
      if (!isObj(a)) continue; const m = isObj(a.meta) ? a.meta : {}; const bad = AD_BAD[a.status]; const err = line(m.error, 40);
      if (!bad && !err) continue; const plat = AD_PLAT[a.platform] || line(a.platform, 20);
      out.push(note('problem', 'ads:' + key(a.platform + '-' + a.id), 'حساب إعلانات ' + plat + ': ' + (bad || 'أرقامه مابتتسحبش'),
        { what: bad ? 'حساب الإعلانات «' + line(a.name || a.id, 40) + '» على ' + plat + ': ' + bad + '.' : 'أرقام حساب الإعلانات «' + line(a.name || a.id, 40) + '» على ' + plat + ' مابتتسحبش — الكود «' + err + '».',
          when: m.synced_at ? 'آخر سحب ناجح ' + ago(m.synced_at, now) : '',
          cause: bad ? 'حاجة على حساب الإعلانات نفسه عند المنصة.' : 'التوكن انتهى أو الصلاحية اتشالت، أو المنصة واقعة.', fix: bad ? 'افتح مدير الإعلانات على ' + plat + ' وشوف التنبيه اللي هناك.' : 'اربط الحساب تاني من الإعدادات › الربط بالمنصات › الإعلانات.', code: false, where: bad ? 'مدير الإعلانات على ' + plat : 'الإعدادات › الربط بالمنصات',
          tech: ['mkt_ad_objects kind=account platform=' + key(a.platform) + ' id=' + key(a.id) + ' status=' + key(a.status) + (err ? ' meta.error=' + err : '') + ' · checked ' + iso(m.checked_at)] }, 22));
    }
  } else keep.push(DEV_PREFIX + 'ads:');
  // 7) Claude's models (the owner 22 Nov — «تعرفني لو فيه تحديثات عن طريق المبرمج عشان نعمل تحديث للسيستم»): the list Anthropic serves the
  // linked key against the one this system knows (ai-routing.js) — a new model is an update to look at, a routed model that is no
  // longer served is a problem (its commands fail). Model ids only; [] = Claude is not linked (nothing to say)
  if (Array.isArray(x.models)) {
    const news = modelNews(x.models); const TIER_AR = { light: 'الضعيف', mid: 'المتوسط', heavy: 'القوي' };
    if (news.fresh.length) {
      const ids = news.fresh.map((m) => line(m, 60));
      out.push(note('update', 'model:new:' + key(ids.join('+')), ids.length === 1 ? 'موديل جديد من Claude: ' + ids[0] : ids.length + ' موديلات جديدة من Claude',
        { what: 'Anthropic بقت بتقدّم ' + (ids.length === 1 ? 'موديل' : 'موديلات') + ' مش في قايمة السيستم: ' + ids.join('، ') + '.', when: '',
          cause: 'قايمة الموديلات وأسعارها وتوزيع الأوامر عليها في السيستم مكتوبين على قايمة Anthropic بتاريخ ' + LIST_DATE + '.',
          fix: 'نراجع الموديل الجديد وسعره، ولو أحسن أو أرخص لمستوى من التلاتة نحدّث القايمة والأسعار والتوزيع. لحد كده السيستم شغّال زي ما هو على موديلاته الحالية.', code: true,
          tech: ['Claude models: served but not in KNOWN_MODELS (supabase/functions/_shared/ai-routing.js, LIST_DATE ' + LIST_DATE + '): ' + ids.join(', '),
            'routed now: light=' + TIER_MODEL.light + ' mid=' + TIER_MODEL.mid + ' heavy=' + TIER_MODEL.heavy,
            'to update: KNOWN_MODELS / TIER_MODEL / TIER_USD / LIST_DATE (ai-routing.js), PRICES (ai-content.js), the page copy app/js/pages/ai-routing.js, tests/functions/ai-routing.test.mjs — from Anthropic\'s models and pricing pages'] }, 6));
    }
    for (const m of news.gone) {
      const tier = Object.keys(TIER_MODEL).find((t) => TIER_MODEL[t] === m); const cmds = COMMAND_KEYS.filter((c) => tierFor(c) === tier);
      out.push(note('problem', 'model:gone:' + key(m), 'موديل Claude اللي السيستم بيستخدمه مابقاش متاح: ' + m,
        { what: 'الموديل «' + m + '» (المستوى ' + (TIER_AR[tier] || tier) + ') مش في القايمة اللي Anthropic بتقدّمها للمفتاح المربوط — الأوامر اللي عليه هتفشل.', when: '',
          cause: 'Anthropic وقّفت الموديل ده أو المفتاح المربوط مالوش صلاحية عليه.',
          fix: 'نحدّث السيستم على الموديل اللي حل محله. ولحد ما يتحدّث: من الإعدادات › الذكاء الاصطناعي › المزوّدين غيّر مستوى الأوامر دي، أو اقفل «اختيار الموديل تلقائي» واختار موديل شغّال.', code: true,
          tech: ['Claude models: ' + m + ' (TIER_MODEL.' + tier + ', supabase/functions/_shared/ai-routing.js) is not in GET /v1/models for the linked key',
            'commands recommended on it: ' + cmds.join(', '), 'served: ' + x.models.map((s) => line(s, 60)).filter((s) => /^claude-/.test(s)).slice(0, 30).join(', ')] }, 30));
    }
  } else keep.push(DEV_PREFIX + 'model:');
  // 8) the other linked text companies (the owner 22 Nov — «المبرمج علي حسب الشركات المتركبة هيبعت لو في موديلات جديدة»): OpenAI's and
  // Gemini's served lists against the first read of each (x.others[company] = { served, baseline }) — a model that came after it
  // is an update, a level's model that is no longer served is a problem. served [] = not linked; null = the read failed
  for (const p of OTHER_PROVIDERS) {
    const o = isObj(x.others) ? x.others[p] : undefined; const name = OTHER_NAME[p];
    if (!isObj(o) || !Array.isArray(o.served)) { keep.push(DEV_PREFIX + 'model:new:' + p + ':', DEV_PREFIX + 'model:gone:' + p + ':'); continue; }
    const news = otherNews(p, o.served, Array.isArray(o.baseline) ? o.baseline : null); const T = PROVIDER_TIERS[p];
    if (news.fresh.length) {
      const ids = news.fresh.map((m) => line(m, 60));
      out.push(note('update', 'model:new:' + p + ':' + key(ids.join('+')), ids.length === 1 ? 'موديل جديد من ' + name + ': ' + ids[0] : ids.length + ' موديلات جديدة من ' + name,
        { what: name + ' بقت بتقدّم ' + (ids.length === 1 ? 'موديل' : 'موديلات') + ' ماكانتش موجودة لما اتربطت: ' + ids.join('، ') + '.', when: '',
          cause: 'تقسيم موديلات ' + name + ' (ضعيف / متوسط / قوي) وأسعارها في السيستم مكتوبين على موديلاتها وقت الربط.',
          fix: 'نراجع الموديل الجديد وسعره، ولو أحسن أو أرخص لمستوى نضيفه للاختيارات وللتقسيم التلقائي. لحد كده السيستم شغّال على موديلاته الحالية.', code: true,
          tech: [name + ' models: served now, not in the first read (sync_state dev_models.' + p + ') nor in OTHER_KNOWN.' + p + ' (supabase/functions/_shared/ai-routing.js): ' + ids.join(', '),
            'levels now: light=' + T.light + ' mid=' + T.mid + ' heavy=' + T.heavy,
            'to update: PROVIDER_TIERS / OTHER_KNOWN (ai-routing.js), TEXT_PROVIDERS.' + p + '.models and TEXT_PRICES (ai-providers.js), the page copy app/js/pages/ai-routing.js, tests/functions/ai-routing.test.mjs — from the company\'s models and pricing pages'] }, 6));
    }
    for (const m of news.gone) {
      out.push(note('problem', 'model:gone:' + p + ':' + key(m), 'موديل ' + name + ' اللي السيستم بيستخدمه مابقاش متاح: ' + m,
        { what: 'الموديل «' + m + '» مش في القايمة اللي ' + name + ' بتقدّمها للمفتاح المربوط — الأوامر اللي عليه هتفشل.', when: '',
          cause: name + ' وقّفت الموديل ده أو المفتاح المربوط مالوش صلاحية عليه.',
          fix: 'نحدّث السيستم على الموديل اللي حل محله. ولحد ما يتحدّث: من الإعدادات › الذكاء الاصطناعي › المزوّدين اقفل «اختيار الموديل تلقائي» واختار موديل شغّال، أو غيّر الشركة.', code: true,
          tech: [name + ' models: ' + m + ' (PROVIDER_TIERS.' + p + ', supabase/functions/_shared/ai-routing.js) is not served for the linked key',
            'served text models: ' + otherText(p, o.served).slice(0, 30).join(', ')] }, 30));
    }
  }
  // 9) the database's backup (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-usage-architecture.md decision 6): tools/backup/backup.sh
  // writes a beat after each run. No good backup at all, the last good one older than BACKUP_STALE_H, or a run that failed since = a
  // note; a fresh good one = none. The beat holds times, a size and the step's name — never an error's text. Decision 16 (15 Dec):
  // the system asks GitHub for the night's backup itself, and what that came to (x.start — sync_state «backup_start», a word) is the
  // cause the owner is told; a night that ended without its backup is said that same morning, while the last one is still fresh
  if (isObj(x.backup)) {
    const b = x.backup; const at = ms(b.at); const failAt = ms(b.fail_at); const step = key(b.fail_step); const stepAr = BACKUP_STEP[step] || '';
    const failed = failAt != null && (at == null || failAt > at);
    const today = DAY.test(String(x.day || '')) ? String(x.day) : '';
    const st = isObj(x.start) ? x.start : null; // null = the start's state was not read: its words are not used
    const word = !st || !today ? '' : st.day !== today ? 'none' : START_WORDS.includes(st.status) ? String(st.status) : 'failed';
    const S = !failed && word ? START_WHY[word] : null; // a run that started and stopped says more than the request that started it
    const code = S ? !!S.code : failed && BACKUP_CODE.includes(step);
    const where = S ? S.where || '' : GH_RUN;
    const why = S ? S.cause : failed
      ? 'آخر تشغيلة وقفت عند «' + (stepAr || 'خطوة مش معروفة') + '»' + (step === 'dump' ? ' — غالبًا باسورد قاعدة البيانات اتغيّر، أو Supabase ماردّش وقتها.' : step === 'upload' ? ' — GitHub رفض الرفع أو ماردّش وقتها.' : step === 'start' ? ' — سر من السرّين ناقص أو كلمة السر أقصر من 16 حرف.' : '.')
      : 'النسخ اليومي مااشتغلش — السرّين (SUPABASE_DB_URL و BACKUP_PASSPHRASE) مش محطوطين في مخزن النسخ، أو الـ workflow واقف.';
    // no good backup ever: whatever the request came to, the workflow's two secrets may be what is missing (without them a run cannot even say where it stopped)
    const first = at == null ? ' ولو دي أول نسخة: السرّين SUPABASE_DB_URL و BACKUP_PASSPHRASE لازم يكونوا محطوطين في مخزن النسخ (Settings › Secrets and variables › Actions).' : '';
    const fix = S ? S.fix + first : code ? 'نشوف الخطوة دي في سكريبت النسخ ونصلّحها.'
      : at == null && !failed ? 'حط السرّين في مخزن النسخ الخاص (Settings › Secrets and variables › Actions)، وبعدها Actions › Backup › «Run workflow» — وأول نسخة هتتعمل.'
      : 'افتح آخر تشغيلة في Actions بتاعة مخزن النسخ وشوف وقفت ليه؛ لو باسورد قاعدة البيانات اتغيّر حدّث السر SUPABASE_DB_URL، وبعدها «Run workflow».';
    const tech = ['sync_state db_backup · last good ' + (at == null ? 'never' : iso(b.at)) + (b.tag ? ' (' + line(b.tag, 40) + ')' : '') + (b.script ? ' · script ' + key(b.script).slice(0, 12) : '') + (failed ? ' · last failure ' + iso(b.fail_at) + ' at step ' + (step || '?') : ''),
      st ? 'sync_state backup_start · ' + (st.day ? 'day ' + key(st.day).slice(0, 10) + ' · tries ' + (Number(st.tries) || 0) + ' · ' + key(st.status).slice(0, 12) + (Number.isInteger(st.http) ? ' (http ' + st.http + ')' : '') : 'the system never asked') + ' — notify asks GitHub for the night\'s backup (_shared/backup-start.js)' : '',
      'script: tools/backup/backup.sh (the private backups repository runs its own copy — tools/backup/sync.sh) · restore: tools/backup/README.md'];
    if (at == null) {
      out.push(note('problem', 'backup:none', 'مفيش نسخة احتياطية لقاعدة البيانات',
        { what: 'مفيش ولا نسخة احتياطية ناجحة لبيانات السيستم برّه Supabase — لو المشروع أو الحساب هناك حصله حاجة مفيش نسخة تانية. (باقة Pro في Supabase بتاخد نسخة يومية عندها لـ 7 أيام؛ المجانية مابتاخدش.)',
          when: failed ? 'آخر محاولة فشلت ' + ago(b.fail_at, now) : '', cause: why, fix, code, where, tech }, 45));
    } else if (now - at > BACKUP_STALE_H * 3600000) {
      out.push(note('problem', 'backup:stale', 'آخر نسخة احتياطية ' + ago(b.at, now),
        { what: 'النسخة الاحتياطية اليومية مااتعملتش — آخر نسخة ناجحة ' + ago(b.at, now) + '. أي حاجة اتسجلت بعدها مالهاش نسخة برّه Supabase.',
          when: failed ? 'آخر محاولة فشلت ' + ago(b.fail_at, now) : '', cause: why, fix, code, where, tech }, 45));
    } else if (failed) {
      out.push(note('alert', 'backup:failed', 'آخر محاولة للنسخة الاحتياطية فشلت',
        { what: 'آخر تشغيلة للنسخة الاحتياطية فشلت — النسخة اللي قبلها (' + ago(b.at, now) + ') سليمة.', when: 'فشلت ' + ago(b.fail_at, now), cause: why, fix, code, where, tech }, 20));
    } else if (S && !madeOn(b, today)) {
      const asked = word !== 'none' && ms(st.last_at) != null;
      out.push(note('alert', 'backup:start', 'نسخة الليلة الاحتياطية ماتعملتش',
        { what: 'النسخة الاحتياطية بتاعة الليلة دي ماتعملتش — آخر نسخة ناجحة ' + ago(b.at, now) + '.',
          when: asked ? 'آخر طلب تشغيل ' + ago(st.last_at, now) + (Number(st.tries) > 1 ? ' (السيستم طلبها ' + times(Number(st.tries)) + ' الليلة)' : '') : '', cause: why, fix, code, where, tech }, 18));
    }
  } else keep.push(DEV_PREFIX + 'backup:');
  // 10) the plan's limits (decisions 7–10): the day's requests — the server's own and the team's pages' — and where the billing cycle is
  // heading against the egress and the logs it includes. The request counts are exact; the gigabytes are an estimate (usage-meter.js).
  // The egress limit is enforced (over it Supabase may restrict the project), so over it is a problem; the logs' is in grace
  // (usage.logs.grace) — over it is a warning until Supabase enforces it
  if (isObj(x.usage) && isObj(x.usage.day) && isObj(x.usage.egress) && isObj(x.usage.logs) && isObj(x.usage.cycle)) {
    const u = x.usage; const E = u.egress, L = u.logs, C = u.cycle;
    if (u.level === 'warn' || u.level === 'over') {
      const eOver = E.level === 'over', eWarn = E.level === 'warn', lOver = L.level === 'over'; const hard = eOver || (lOver && !L.grace);
      const eText = gigs(E.projected_gb) + ' من ' + Number(E.quota_gb), lText = gigs(L.projected_gb) + ' من ' + Number(L.quota_gb);
      const title = eOver ? 'البيانات الطالعة هتعدّي حد الباقة — تقريبًا ' + eText
        : eWarn ? 'البيانات الطالعة قرّبت من حد الباقة — تقريبًا ' + eText
        : lOver ? 'اللوجز فوق حد الباقة — تقريبًا ' + lText
        : 'اللوجز قرّبت من حد الباقة — تقريبًا ' + lText;
      const allow = Math.min(Number(E.allow), Number(L.allow));
      const longRun = Number(u.day.hours) > 36; // the first reading (or one after missed days) is a stretch of days, said as their average
      out.push(note(hard ? 'problem' : 'alert', 'usage:budget', title,
        { what: (longRun ? 'السيستم بيعمل ' + thousands(u.day.total) + ' طلب لقاعدة البيانات في اليوم — متوسط آخر ' + Math.round(Number(u.day.hours) / 24) + ' يوم' : 'السيستم عمل ' + thousands(u.day.total) + ' طلب لقاعدة البيانات في آخر يوم')
            + ' (السيرفر نفسه ' + thousands(u.day.svc) + ' · صفحات الفريق ' + thousands(u.day.auth) + '). بالمعدل ده دورة الفوترة دي هتقفل على تقريبًا '
            + gigs(E.projected_gb) + ' بيانات طالعة (Egress) من ' + Number(E.quota_gb) + '، و' + gigs(L.projected_gb) + ' لوجز (Log Ingestion) من ' + Number(L.quota_gb) + '.'
            + (lOver && L.grace && !eOver ? ' حد اللوجز Supabase لسه مش بتطبّقه (فترة سماح)، إنما حد البيانات الطالعة بيتطبّق.' : ''),
          when: 'الدورة من ' + line(C.from, 10) + ' لحد ' + line(C.to, 10) + ' — فاضل ' + Number(C.left) + ' يوم.'
            + (C.partial ? ' العدّ بدأ في نص الدورة، فالمستهلك لحد دلوقتي بالظبط في Supabase › Usage.' : ' المستهلك لحد دلوقتي تقريبًا ' + gigs(E.sofar_gb) + ' بيانات طالعة و' + gigs(L.sofar_gb) + ' لوجز.'),
          cause: 'عدد الطلبات هو اللي بيحرّك الاتنين: المهام اللي بتشتغل لوحدها بتكلّم قاعدة البيانات كتير، والصفحات بتعيد تحميل بياناتها.'
            + (Number(E.backup_gb) > 0 ? ' والنسخة الاحتياطية اليومية بتاخد تقريبًا ' + gigs(E.backup_gb) + ' من البيانات الطالعة في الدورة.' : ''),
          fix: 'نقلل عدد الطلبات (شغل في الكود — الخطة مكتوبة)، أو الباقة تتكبّر من Supabase › Billing.' + (eOver ? ' لو البيانات الطالعة عدّت الحد Supabase ممكن توقّف الخدمة لحد أول الدورة الجاية.' : '')
            + ' عشان نفضل جوه الباقة لازم أقل من ' + thousands(allow, true) + ' طلب في اليوم. الجيجا هنا تقدير — الرقم الحقيقي في Supabase › Usage.',
          code: true,
          tech: ['usage_read() (0258) · last day ' + line(u.day.d, 10) + ' over ' + Number(u.day.hours) + 'h: service_role ' + Number(u.day.svc) + '/day · authenticated ' + Number(u.day.auth) + '/day · avg of 3 ' + Number(u.avg) + '/day' + (u.day.reset ? ' (the statistics were reset in it)' : ''),
            'cycle ' + line(C.from, 10) + '..' + line(C.to, 10) + ' · so far ~' + Number(C.sofar) + ' requests' + (C.partial ? ' (part of it estimated from the average)' : '') + ' · projected ~' + Number(C.projected),
            'egress ~' + Number(E.projected_gb) + '/' + Number(E.quota_gb) + ' GB (' + Number(E.pct) + '%, backups ~' + (Number(E.backup_gb) || 0) + ' GB of it) · logs ~' + Number(L.projected_gb) + '/' + Number(L.quota_gb) + ' GB (' + Number(L.pct) + '%' + (L.grace ? ', not enforced yet' : '') + ') · inside the plan under ' + Number(E.allow) + ' / ' + Number(L.allow) + ' requests a day',
            'counted from pg_stat_statements (PostgREST\'s set_config per role), kept in sync_state usage_meter · plan: docs/superpowers/plans/2026-12-14-usage-architecture.md'] }, hard ? 28 : 12));
    }
  } else keep.push(DEV_PREFIX + 'usage:');
  // 11) the image and video platforms' lists (2026-12-23-ai-models-live.md decision 10): x.media = { lists: { [key]: { at, tried } | null },
  // gone: mediaGone(…) } — reads that keep failing two days, a default model of the settings its platform no longer has. null = unread
  if (isObj(x.media)) {
    const L = isObj(x.media.lists) ? x.media.lists : {};
    for (const [k, name] of Object.entries(MEDIA_LISTS)) {
      const v = L[k]; if (!mediaStale(v, now)) continue;
      const hf = k === 'higgsfield_models';
      out.push(note('problem', 'media:list:' + k, 'قايمة موديلات ' + name + ' ماتقريتش من يومين',
        { what: 'السيستم بيحاول يقرا قايمة موديلات ' + name + ' وبيفشل — الصفحات شغّالة على آخر قايمة اتقرت' + (v.at ? '' : ' (أو القايمة المكتوبة في السيستم)') + '، فالموديل الجديد مش هيبان.',
          when: v.at ? 'آخر قراية سليمة ' + ago(v.at, now) + ' — آخر محاولة ' + ago(v.tried, now) : 'ماتقريتش ولا مرة — آخر محاولة ' + ago(v.tried, now),
          cause: hf ? 'صفحة كتالوج Higgsfield كانت واقعة، أو شكلها اتغيّر فالسيستم مابقاش لاقي الموديلات فيها.' : 'ربط حساب Magnific وقع (الدخول انتهى) أو Magnific كان واقع وقت المحاولات.',
          fix: hf ? 'لو الصفحة شغّالة من المتصفح يبقى شكلها اتغيّر ومحتاج تعديل في القراية — ابعت الملخص للجلسة.' : 'افتح الإعدادات › الربط بالمنصات › Magnific واربط الحساب تاني لو مكتوب «مش مربوط»، وبعدها «حدّث القايمة» من تاب الصور أو الفيديو.',
          code: hf, where: hf ? '' : 'الإعدادات › الربط بالمنصات',
          tech: ['sync_state ' + k + ' · last good read ' + (iso(v.at) || 'never') + ' · last try ' + iso(v.tried),
            hf ? 'reader: supabase/functions/_shared/higgsfield-catalog.js parseDocs / liveOf on ' + 'docs.higgsfield.ai/llms-full.txt (MIN_IDS endpoints at least)' : 'reader: supabase/functions/ai-images/index.ts ' + (k === 'magnific_image_models' ? 'magnificImageLive (images_models_list)' : 'magnificLive (video_models_list)')] }, 7));
    }
    for (const g of Array.isArray(x.media.gone) ? x.media.gone.slice(0, 10) : []) {
      if (!isObj(g)) continue; const place = MEDIA_PLACE[g.place] || line(g.place, 40); const model = line(g.model, 80); const tool = line(g.tool, 30);
      out.push(note('problem', 'media:gone:' + key(g.place + ':' + tool + ':' + model), 'الموديل الافتراضي لـ «' + place + '» مابقاش موجود على المنصة',
        { what: 'الإعدادات بتقول إن «' + place + '» افتراضيها الموديل «' + model + '» على «' + tool + '»، والمنصة شالته من قايمتها — الجديد هيطلب من العضو يختار موديل تاني.', when: '',
          cause: 'المنصة وقّفت الموديل ده أو غيّرت اسمه.', fix: 'افتح الإعدادات › الذكاء الاصطناعي واختار موديل افتراضي تاني لـ «' + place + '».', code: false, where: 'الإعدادات › الذكاء الاصطناعي',
          tech: ['settings ai.' + line(g.place, 40) + ' = { tool: ' + tool + ', model: ' + model + ' } — not in the platform\'s list now (IBImageTools / IBVideoTools with the kept lists)'] }, 20));
    }
  } else keep.push(DEV_PREFIX + 'media:');
  out.sort((a, b) => b.rank - a.rank);
  return { notes: out.slice(0, DEV_MAX).map(({ rank: _r, ...n }) => n), refs: out.map((n) => n.ref), keep };
}
