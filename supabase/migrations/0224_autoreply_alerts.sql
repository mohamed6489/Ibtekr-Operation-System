-- 0224 — «الرد الآلي» in the notifications (Safwat 6 Dec: «كمان عايزن نعمل قسم تبيهات للردر الالي و نحط الرد الالي عنصر و نشوف انواع
-- التنبيهات و الاوضاع بنفس الشكل اللي يمشي مع الداتا بيز»، ووافق على التقسيمة: «ابدء زي ما قلت» —
-- docs/superpowers/plans/2026-12-06-autoreply-alerts.md).
-- * the main section «الرد الآلي» right after «الرسائل» (the later main sections move one down), and under it the element's four types as
--   its sub-sections — «مستني موافقة» · «السيستم اتعلّم» · «الإرسال» · «تحديث» — the catalogue's element `autoreply`
--   (app/js/pages/notif-catalog.js = supabase/functions/_shared/notif-catalog.js), its sources in notify/rules.ts.
-- * one rule per state (19), active, on the bell only (Safwat 3 Dec: «من غير اختيار واتساب او ايميل وانا هعدي عليهم اعمل اكتيف بنفسي»),
--   to «الإدارة» + «خدمة العملاء» (+ «العمليات والشحن» + «متابعة المبتكرين» on «مستني موافقة» — the roles that approve the customers' and the
--   makers' requests in the 197 replies; the engine narrows each approval to who may approve that request, and the team's things to the
--   admin), the level «الكل», «لحظي» except «اقتراحات مستنية قرارك» (10:00 every day), the visibility from the state's importance (the
--   catalogue's showOf), the importance from the catalogue (no level of its own).
-- By the element, its types and states: a rule already on a state stays as it is, a type's new rule goes next to its rules wherever the
-- admin moved them, and a sub-section is found by its name under the element's main section. A fresh database without sections gets
-- nothing (as in 0161). Re-runnable.

-- the element's main section: where its rules already are, else «الرد الآلي» by name, else a new one right after «الرسائل»
create or replace function pg_temp.ar_main() returns uuid language plpgsql as $$
declare m uuid; v_after int;
begin
  select s.parent_id into m from public.notif_rules r join public.notif_sections s on s.id = r.section_id
    where r.element = 'autoreply' order by r.created_at, r.id limit 1;
  if m is not null then return m; end if;
  select id into m from public.notif_sections where parent_id is null and name = 'الرد الآلي';
  if m is not null then return m; end if;
  select sort into v_after from public.notif_sections where parent_id is null and name = 'الرسائل';
  if v_after is null then
    insert into public.notif_sections (name, icon, sort)
      values ('الرد الآلي', 'bot', coalesce((select max(sort) + 1 from public.notif_sections where parent_id is null), 0)) returning id into m;
  else
    update public.notif_sections set sort = sort + 1 where parent_id is null and sort > v_after;
    insert into public.notif_sections (name, icon, sort) values ('الرد الآلي', 'bot', v_after + 1) returning id into m;
  end if;
  return m;
end $$;

-- a type's sub-section: next to its rules if the admin moved them, else by its name under the main section, else a new one at the end
create or replace function pg_temp.ar_sub(p_type text, p_name text) returns uuid language plpgsql as $$
declare m uuid; s uuid;
begin
  select r.section_id into s from public.notif_rules r where r.element = 'autoreply' and r.type = p_type order by r.created_at, r.id limit 1;
  if s is not null then return s; end if;
  m := pg_temp.ar_main();
  select id into s from public.notif_sections where parent_id = m and name = p_name;
  if s is null then
    insert into public.notif_sections (parent_id, name, sort)
      values (m, p_name, coalesce((select max(sort) + 1 from public.notif_sections where parent_id = m), 0)) returning id into s;
  end if;
  return s;
end $$;

create or replace function pg_temp.ar_rule(p_type text, p_sub text, p_state text, p_name text, p_show text, p_hours int,
  p_instant boolean, p_at text, p_param numeric, p_roles text[]) returns void language plpgsql as $$
declare v_sec uuid;
begin
  if exists (select 1 from public.notif_rules where element = 'autoreply' and type = p_type and state = p_state) then return; end if;
  v_sec := pg_temp.ar_sub(p_type, p_sub);
  insert into public.notif_rules (section_id, name, element, type, state, param, at, repeat, show, hours, roles, channels, active,
    instant, audience, sort, created_by)
  values (v_sec, p_name, 'autoreply', p_type, p_state, p_param, p_at, '24h', p_show, p_hours,
    array(select r from unnest(p_roles) r where exists (select 1 from public.roles x where x.id = r)), '{bell}', true,
    p_instant, 'all', coalesce((select max(sort) + 1 from public.notif_rules where section_id = v_sec), 0), null);
end $$;

do $$
declare
  ap constant text[] := array['admin', 'cs', 'ops', 'vendors_followup'];  -- «مستني موافقة»: whoever approves customers' / makers' requests
  cs constant text[] := array['admin', 'cs'];
begin
  if not exists (select 1 from public.notif_sections) then return; end if;
  --                         type        sub-section        state       the rule's name                                 show           hours instant at      param roles
  perform pg_temp.ar_rule('approvals', 'مستني موافقة',   'new',      'طلب جديد مستني موافقة',                       'until_read',  6,  true,  '09:00', null, ap);
  perform pg_temp.ar_rule('approvals', 'مستني موافقة',   'near',     'المهلة قرّبت تخلص',                            'until_state', 0,  true,  '09:00', 10,   ap);
  perform pg_temp.ar_rule('approvals', 'مستني موافقة',   'expired',  'المهلة خلصت ومحدش وافق',                       'fixed',       72, true,  '09:00', null, ap);
  perform pg_temp.ar_rule('approvals', 'مستني موافقة',   'unsaved',  'اتوافق عليه ولسه محدش داس «حفظ»',              'until_state', 0,  true,  '09:00', 30,   ap);
  perform pg_temp.ar_rule('approvals', 'مستني موافقة',   'rejected', 'اترفض',                                        'until_read',  2,  true,  '09:00', null, ap);
  perform pg_temp.ar_rule('learned',   'السيستم اتعلّم', 'unknown',  'رسالة محدش فهمها',                             'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('learned',   'السيستم اتعلّم', 'pending',  'اقتراحات مستنية قرارك',                        'until_state', 0,  false, '10:00', null, cs);
  perform pg_temp.ar_rule('sending',   'الإرسال',        'failed',   'رسالة فشلت',                                   'fixed',       72, true,  '09:00', null, cs);
  perform pg_temp.ar_rule('sending',   'الإرسال',        'held',     'رسايل محجوزة',                                 'until_state', 0,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('sending',   'الإرسال',        'cap',      'الحد اليومي خلص على رقم',                      'until_read',  6,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('sending',   'الإرسال',        'handoff',  'محادثة اتحوّلت لعضو من الفريق',                'until_read',  6,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('sending',   'الإرسال',        'ext',      'المساعد الخارجي رد على محادثة',                'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'item_add',    'إضافة رد أو استفسار أو طلب',                'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'item_edit',   'تعديل رد أو استفسار أو طلب',                'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'item_delete', 'حذف رد أو استفسار أو طلب',                  'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'item_on',     'تشغيل رد',                                  'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'item_off',    'إيقاف رد',                                  'until_read',  2,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'live_on',     'تشغيل الرد الآلي',                          'until_read',  6,  true,  '09:00', null, cs);
  perform pg_temp.ar_rule('update',    'تحديث',          'live_off',    'إيقاف الرد الآلي',                          'until_read',  6,  true,  '09:00', null, cs);
end $$;
