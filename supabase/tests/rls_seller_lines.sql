-- Tests for «البائع الذكي» — the seller's line on each product (0307; docs/superpowers/plans/2026-12-26-smart-seller.md task 1):
--   * an editor of «تخيّل» writes lines through seller_lines_put; a product not in the mirror is named back, a bad row refuses the call;
--   * a «manual» line is never overwritten by an «instinct» / «auto» one unless p_over;
--   * a member who sees the products reads them, one who does not reads nothing; nobody writes the table directly.
-- One transaction rolled back; prints NOTICE 'rls_seller_lines: ok'. Live-safe.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-0000003070a1', 'sl-designer.dev@ibtekr.local', '01000307a01'),
  ('00000000-0000-4000-8000-0000003070c1', 'sl-viewer.dev@ibtekr.local', '01000307c01');
insert into public.profiles (id, name, email, phone, role_id, status) values
  ('00000000-0000-4000-8000-0000003070a1', 'ديزاينر البائع', 'sl-designer.dev@ibtekr.local', '01000307a01', 'designer', 'active'),
  ('00000000-0000-4000-8000-0000003070c1', 'مشاهد البائع', 'sl-viewer.dev@ibtekr.local', '01000307c01', 'viewer', 'active');
delete from public.settings where section = 'imagine';
insert into public.settings (section, data) values ('imagine', '{"editors":{"designer":["employee"]}}');
insert into public.products (id, name) values (930701, 'Seller test sofa'), (930702, 'Seller test lamp');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003070a1","role":"authenticated"}';
do $$
declare r jsonb;
begin
  r := public.seller_lines_put('[{"id":930701,"ar":"كنبة مريحة","en":"A comfy sofa","source":"instinct","basis":"abcdef12"},{"id":930799,"ar":"مش موجود","source":"instinct"}]');
  if (r ->> 'saved')::int <> 1 or r -> 'missing' <> '[930799]'::jsonb then raise exception 'case put: %', r; end if;
  r := public.seller_lines_put('[{"id":930701,"ar":"كلامي أنا","source":"manual"}]');
  r := public.seller_lines_put('[{"id":930701,"ar":"تلقائي","source":"auto"}]');
  if (r ->> 'kept')::int <> 1 or (select ar from public.product_seller_lines where product_id = 930701) <> 'كلامي أنا' then raise exception 'case manual kept: %', r; end if;
  r := public.seller_lines_put('[{"id":930701,"ar":"تلقائي","source":"auto"}]', true);
  if (select source from public.product_seller_lines where product_id = 930701) <> 'auto' then raise exception 'case over'; end if;
  begin perform public.seller_lines_put('[{"id":930702,"ar":"<b>x</b>","source":"manual"}]'); raise exception 'case tags taken';
  exception when sqlstate '22023' then null; end;
  begin perform public.seller_lines_put('[{"id":930702,"ar":"x","source":"ai"}]'); raise exception 'case source taken';
  exception when sqlstate '22023' then null; end;
  begin insert into public.product_seller_lines (product_id, ar, source) values (930702, 'x', 'manual'); raise exception 'case direct insert';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000003070c1","role":"authenticated"}';
do $$
begin
  begin perform public.seller_lines_put('[{"id":930702,"ar":"x","source":"manual"}]'); raise exception 'case viewer wrote';
  exception when insufficient_privilege then null; end;
  if public.has_perm('products.view') <> 'N' and not exists (select 1 from public.product_seller_lines where product_id = 930701) then raise exception 'case viewer reads'; end if;
end $$;

reset role;
do $$ begin raise notice 'rls_seller_lines: ok'; end $$;
rollback;
