-- «اعمل تصميمك»: معاينة بالذكاء الاصطناعي للعميل على أداة Cloudflare المجانية (القرار 58 في docs/superpowers/plans/2026-12-23-design-editor.md).
-- المنتج اللي الفريق اختارها له بس، وتلات صور لكل تصميم، وسقف يومي تحت المجاني عشان مايتسحبش فلوس. الصورة نفسها مابتتخزنش.
alter table public.design_products add column if not exists ai boolean not null default false; -- «العميل بيشوفه إزاي؟»
grant select (ai) on public.design_products to authenticated;
alter table public.designs add column if not exists ai_n integer not null default 0 check (ai_n >= 0); -- كام صورة اتعملت للتصميم ده

-- العدّ بيمشي على نفس جدول الحدود: لعنوان الشبكة، ولليوم كله (يوم UTC، زي يوم Cloudflare)
alter table public.design_rate drop constraint if exists design_rate_action_check;
alter table public.design_rate add constraint design_rate_action_check
  check (action in ('start', 'save', 'photo', 'photo_done', 'confirm', 'preview', 'ai'));
do $$
declare d text := pg_get_functiondef('public.design_rate_take(text, text, integer, integer)'::regprocedure);
begin
  if d not like '%''ai''%' then d := replace(d, '''confirm'', ''preview'')', '''confirm'', ''preview'', ''ai'')'); end if;
  if d not like '%''ai''%' then raise exception '0360: design_rate_take has no list of actions to add to'; end if;
  execute d;
end $$;

-- صورة من التلاتة، ومعاها واحدة من سقف اليوم. الصف مقفول وقت العدّ: ضغطتين مع بعض مابيعدّوش التلاتة.
create or replace function public.design_ai_take(p_id uuid, p_hash text, p_max integer, p_day integer) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare d public.designs;
begin
  select * into d from public.designs x where x.id = p_id and x.token_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'design'); end if;
  if d.locked_at is not null then return jsonb_build_object('ok', false, 'reason', 'locked'); end if;
  if d.ai_n >= greatest(coalesce(p_max, 0), 0) then return jsonb_build_object('ok', false, 'reason', 'max'); end if;
  if not public.design_rate_take(encode(sha256('design-ai-day'::bytea), 'hex'), 'ai', p_day, 1440) then return jsonb_build_object('ok', false, 'reason', 'day'); end if;
  update public.designs set ai_n = ai_n + 1 where id = p_id;
  return jsonb_build_object('ok', true, 'left', p_max - d.ai_n - 1);
end $$;
-- الصورة ماطلعتش: مابتتحسبش على العميل (سقف اليوم بيفضل محسوب، عشان الأداة ممكن تكون اشتغلت)
create or replace function public.design_ai_back(p_id uuid, p_hash text) returns void
language sql volatile security definer set search_path = public as $$
  update public.designs set ai_n = ai_n - 1 where id = p_id and token_hash = p_hash and ai_n > 0;
$$;
revoke execute on function public.design_ai_take(uuid, text, integer, integer), public.design_ai_back(uuid, text) from public, anon, authenticated;
grant execute on function public.design_ai_take(uuid, text, integer, integer), public.design_ai_back(uuid, text) to service_role;

-- الاختيار بيتحفظ مع المنتج (design_setup بترجّع الصف كله، فبيتقري لوحده)
do $$
declare d text := pg_get_functiondef('public.design_product_save(jsonb)'::regprocedure);
begin
  if d not like '%d.ai)%' then d := replace(d, 'multi = coalesce((p ->> ''multi'')::boolean, d.multi),', 'multi = coalesce((p ->> ''multi'')::boolean, d.multi), ai = coalesce((p ->> ''ai'')::boolean, d.ai),'); end if;
  if d not like '%d.ai)%' then raise exception '0360: design_product_save has no multi to sit next to'; end if;
  execute d;
end $$;
