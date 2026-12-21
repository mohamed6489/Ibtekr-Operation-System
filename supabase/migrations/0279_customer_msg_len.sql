-- 0279 — رسالة العميل من غير حد حروف من عندنا (صفوت 21 ديسمبر — «شيل الـ limited character»):
--   * الـ 600 حرف اللي في 0217 و0263 و0277 بقت 4000 — ده حد واتساب نفسه (4096) مش حد من تصميمنا، فالرسالة اللي بتتكتب
--     في الصفحة دايمًا بتعرف تخرج. الخانة في الفورم مابقاش عليها عدّاد ولا بتقف، والفحص وقت الحفظ بس
--   * منع < > زي ما هو في التلاتة (الرسالة بتترسم في الجرس وبتتبعت نص)
-- بيعتمد على 0277. Re-runnable.

alter table public.notif_rules drop constraint if exists notif_rules_customer_tpl;
alter table public.notif_rules add constraint notif_rules_customer_tpl check (customer_tpl is null or (char_length(customer_tpl) <= 4000 and customer_tpl !~ '[<>]'));

alter table public.notif_rules drop constraint if exists notif_rules_customer_tpl_low;
alter table public.notif_rules add constraint notif_rules_customer_tpl_low check (customer_tpl_low is null or (char_length(customer_tpl_low) <= 4000 and customer_tpl_low !~ '[<>]'));

-- نفس دالة 0277 بحد الرسالة الجديد (2–10 شرايح، الرقم 1..10,000,000 تصاعدي)
create or replace function public.notif_customer_tiers_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare n int; i int; v_to numeric; v_prev numeric := 0; v_tpl text; e jsonb;
begin
  if p is null then return true; end if;
  if jsonb_typeof(p) <> 'array' then return false; end if;
  n := jsonb_array_length(p);
  if n < 2 or n > 10 then return false; end if;
  for i in 0 .. n - 1 loop
    e := p -> i;
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if (e ->> 'to') is null or e ->> 'to' = '' then
      if i < n - 1 then return false; end if;                       -- only the last one is «فيما فوق»
    else
      if i = n - 1 then return false; end if;                       -- the last one takes no top
      if jsonb_typeof(e -> 'to') <> 'number' then return false; end if;
      v_to := (e ->> 'to')::numeric;
      if v_to < 1 or v_to > 10000000 or v_to <= v_prev then return false; end if;
      v_prev := v_to;
    end if;
    v_tpl := e ->> 'tpl';
    if v_tpl is not null and (char_length(v_tpl) > 4000 or v_tpl ~ '[<>]') then return false; end if;
    if (select count(*) from jsonb_object_keys(e) k where k not in ('to', 'tpl')) > 0 then return false; end if;
  end loop;
  return true;
end $$;
revoke execute on function public.notif_customer_tiers_ok(jsonb) from public, anon;
grant execute on function public.notif_customer_tiers_ok(jsonb) to authenticated, service_role;
