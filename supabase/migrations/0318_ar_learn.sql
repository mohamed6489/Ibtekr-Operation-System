-- 0318 — «السيستم يتعلّم من المحادثات» (Safwat 27 Dec — docs/superpowers/plans/2026-12-27-ar-learn.md).
--
-- المحرّك بيسيب الرسالة اللي محدش فهمها في `ar_learned` (0222 — النص متقنّع، من غير تليفون ولا رقم أوردر)، والصفحة بتعرضها في
-- «السيستم اتعلّم» وبتقترح عليها محليًا (guessSg — «تقريب» من غير نص). الباتش الجديد (بيلفّ جوّه `notify` كل أسبوع، ورا
-- `sync_state «ar_learn»` — مافيش cron جديد) بيكمّل اللي ناقص في الصف نفسه:
--   * `reply` — رد الفريق الحقيقي على السؤال، من المحادثة نفسها (أول رسالة ليهم بعده).
--   * `suggestion` — الاقتراح بشكل الصفحة اللي موجود أصلًا (t: kw | new · kind · name · words · text) + `sure` و`why` (الأسباب
--     بكودها وبالعربي) و`times` — الصفحة بتقراها زي ما هي، فمفيش شكل جديد.
--   * `seen` — السؤال الواحد اتكرر في كام محادثة (النص متقنّع، فمفيش رقم بيفرّق نسختين).
--   * `src` — مين اللي لقط الحالة: `engine` (تحويل المحرّك) · `batch` (محادثة خلصت من غير رد — الباتش لقطها) ·
--     `assistant` (مساعد من السيستم رد من غير بيانات — الفجوة نفسها، مش كلام العضو).
--   * `item_id` — الرد اللي الحالة بقت عليه: الباتش بيحطه لما يحفظ بنفسه، أو في اللفة اللي بعدها لما حد حفظه من الصفحة.
--     الاقتراح جنب النص النهائي = التصحيح متسجل (و`outcomeOf` في `_shared/ar-learn.js` بيقارنهم).
--   * `ar_review()` — آخر نسخة من ملف المراجعة (sync_state «ar_review») للي بيقرا صفحة «الرد الآلي»: الأسئلة اللي الباتش
--     ماعرفش يجاوبها لوحده، رد الفريق عليها، وليه مش متأكد — عشان شخص أو Claude يجاوبها، والإجابة تتحفظ من الصفحة.
--
-- مافيش جدول جديد: `ar_learned` كان فيه المكان (`suggestion` و`reply` و`status` و`decided_by`) — الناقص بس اللي فوق. والـ grants
-- الموجودة `select` على الجدول كله بتغطي الأعمدة الجديدة (مفيش كتابة جديدة لـ authenticated؛ الباتش بيكتب بـ service_role).
-- بيتعاد تنفيذه بأمان؛ مافيش drop / delete / truncate لبيانات.

-- ---------------------------------------------------------------- اللي الباتش بيكتبه

alter table public.ar_learned add column if not exists src text not null default 'engine';
alter table public.ar_learned drop constraint if exists ar_learned_src_check;
alter table public.ar_learned add constraint ar_learned_src_check check (src in ('engine', 'batch', 'assistant'));

alter table public.ar_learned add column if not exists seen int not null default 1;
alter table public.ar_learned drop constraint if exists ar_learned_seen_check;
alter table public.ar_learned add constraint ar_learned_seen_check check (seen between 1 and 999);

alter table public.ar_learned add column if not exists item_id uuid references public.ar_items on delete set null;

comment on column public.ar_learned.src is 'من لقط الحالة: engine (تحويل المحرّك) · batch (محادثة خلصت من غير رد) · assistant (مساعد رد من غير بيانات — الفجوة، مش كلام العضو)';
comment on column public.ar_learned.seen is 'السؤال الواحد (بعد التقنيع) اتكرر في كام محادثة — الباتش بيعدّه';
comment on column public.ar_learned.item_id is 'الرد اللي الحالة بقت عليه — والاقتراح جنبه = التصحيح متسجل';
comment on column public.ar_learned.suggestion is 'اقتراح الباتش بشكل الصفحة: { t: kw | new, kind, name, words, wordsEn, text, sure, why, whyAr, times, at, src }';

-- الباتش بيدوّر على المستني بس في نافذة أسبوع — فهرس صغير للقراية دي
create index if not exists ar_learned_pending_idx on public.ar_learned (created_at desc) where status = 'pending';

-- ---------------------------------------------------------------- ملف المراجعة (الباتش بيكتبه، والصفحة بتقراه)

create or replace function public.ar_review() returns jsonb
language sql stable security definer set search_path = public as $$
  -- the whole of customer service only (review fix): «محادثاتي» (P) reads no file of everybody's questions; team cases never in it
  select case when (select public.is_admin()) or (select public.has_perm('cs.view')) = 'F'
    then coalesce((select value from public.sync_state where key = 'ar_review'), '{}'::jsonb) end
$$;
revoke execute on function public.ar_review() from public, anon;
grant execute on function public.ar_review() to authenticated, service_role;
comment on function public.ar_review() is 'ملف المراجعة اللي الباتش بيكتبه كل أسبوع: { at, md, n, sure, unsure, added } — من غير تليفون ولا عنوان';

-- review fix: the file is read through ar_review() only — the table's own read policy (settings.view, 0007) leaves its row out
drop policy if exists sync_state_select on public.sync_state;
create policy sync_state_select on public.sync_state for select to authenticated
  using ((select public.has_perm('settings.view')) <> 'N' and key <> 'ar_review');
