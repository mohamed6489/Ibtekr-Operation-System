-- 0464: the kit's shape, the design's site, and the line's design — each refuses what it is not. Written as one block in
-- the house style (the harness has no pgTAP): every check raises, and the file ends with its own line.
do $$
declare
  v_ok boolean;
  v_refused int := 0;
begin
  insert into public.products (id, name, price, status, permalink, stock_status)
    values (3951, 'A kit', 1000, 'publish', 'https://x/p/3951/', 'instock') on conflict (id) do nothing;

  -- a kit that is a kit
  insert into public.sf_products (product_id, bundle) values (3951,
    '{"pieces":[{"product":101,"qty":1},{"product":102,"variation":7,"qty":2}],"discount":10}'::jsonb)
    on conflict (product_id) do update set bundle = excluded.bundle;
  select public.sf_bundle_ok((select bundle from public.sf_products where product_id = 3951)) into v_ok;
  if v_ok is not true then raise exception '0464: a well-formed kit was refused'; end if;

  -- and what is not a kit, refused: no pieces, a piece with no product, a discount over 90, a piece that is not an object
  begin
    update public.sf_products set bundle = '{"pieces":[],"discount":10}'::jsonb where product_id = 3951;
  exception when check_violation then v_refused := v_refused + 1; end;
  begin
    update public.sf_products set bundle = '{"pieces":[{"qty":1}],"discount":10}'::jsonb where product_id = 3951;
  exception when check_violation then v_refused := v_refused + 1; end;
  begin
    update public.sf_products set bundle = '{"pieces":[{"product":101}],"discount":91}'::jsonb where product_id = 3951;
  exception when check_violation then v_refused := v_refused + 1; end;
  begin
    update public.sf_products set bundle = '{"pieces":[{"product":101},7],"discount":10}'::jsonb where product_id = 3951;
  exception when check_violation then v_refused := v_refused + 1; end;
  if v_refused <> 4 then raise exception '0464: % of 4 bad kits were refused', v_refused; end if;

  -- the design's site: the two names, and nothing else — tried on a real design, not on no rows
  insert into public.design_products (id, product_id) values ('dddddddd-1111-4111-8111-dddddddddddd', 3951)
    on conflict (product_id) do nothing;
  insert into public.designs (id, design_product_id, token_hash)
    values ('dddddddd-2222-4222-8222-dddddddddddd', 'dddddddd-1111-4111-8111-dddddddddddd', repeat('a', 64))
    on conflict (id) do nothing;
  update public.designs set site = 'new' where id = 'dddddddd-2222-4222-8222-dddddddddddd';
  begin
    update public.designs set site = 'both' where id = 'dddddddd-2222-4222-8222-dddddddddddd';
    raise exception '0464: a third site was accepted';
  exception when check_violation then null; end;
  if (select site from public.designs where id = 'dddddddd-2222-4222-8222-dddddddddddd') <> 'new' then
    raise exception '0464: the refused site changed the row';
  end if;

  -- the line's design column
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'order_items' and column_name = 'design_id'
      and data_type = 'uuid') then
    raise exception '0464: order_items.design_id is not there';
  end if;

  raise notice '0464: the kit, the site and the design line are as they should be';
end $$;
