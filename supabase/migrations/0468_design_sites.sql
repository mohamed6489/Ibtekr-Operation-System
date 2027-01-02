-- 0468 · SF-037 §2 (37.3): the design page's rules now carry the shop's own two addresses, so a design started on the new site
-- goes back to the new site and one started on the old goes back to the old. The addresses live in `settings.data.design.sites`
-- — the settings row the rest of the design's rules already come from — and nothing else about the rules changes: the body is
-- 0349's own, taken whole, with `sites` added. A key that is not there is `{}`, so a shop that has not set them answers what it
-- answered before. Only `old` and `new` are ever read (design/index.ts, `storeOf`): a third entry is not a way in.
create or replace function public.design_page_rules() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', c -> 'on', 'en', c -> 'en', 'btn_ar', c -> 'btn_ar', 'btn_en', c -> 'btn_en', 'types', c -> 'types', 'mb', c -> 'mb',
    'sharp', c -> 'sharp', 'warn', c -> 'warn', 'sure_ar', c -> 'sure_ar', 'sure_en', c -> 'sure_en',
    'sites', case when jsonb_typeof(c -> 'sites') = 'object' then c -> 'sites' else '{}'::jsonb end) from public.design_cfg() c
$$;
comment on function public.design_page_rules() is
  'قواعد صفحة التصميم للزبون، ومعاها عنوانَي الموقعين (SF-037): {old, new} من settings.data.design.sites، والفاضي {} — ومفيش مفتاح تالت بيتقرا.';
