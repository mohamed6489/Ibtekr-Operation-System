-- SF-007 · test v1 (SQL) · on 1fd9d592 · 2026-12-29 · its place in the repository: supabase/tests/mk_book.sql
-- The makers' book (0452), held to brief-SF-007-v1.md:
--   * the 83 cases of tests/fixtures/ledger/dokan.json, from the shares of an order to the balance after every event — Dokan's own numbers, and ours in the six
--     that carry them; and asked again at the end, the balance of every past day is what it was: nothing is changed, things are added;
--   * the same event twice is one row, and a share is stamped once: another number sent later changes nothing;
--   * a withdrawal is judged again on the day it is approved, once, and a maker has one that waits;
--   * a share with no rate is refused, never zero; with no settings nothing is written;
--   * nobody changes a row, not the server either; who has no accounts.view reads nothing, and the rates ask for sensitive.commission.
-- One transaction, rolled back; from the root of the repository. NOTICE 'mk_book: ok' only if every case passed.
begin;
create function pg_temp.eq(got jsonb, want jsonb, say text) returns void language plpgsql as $$ begin if coalesce(got, 'null') <> coalesce(want, 'null') then raise exception E'mk_book: %\n  got  %\n  want %', say, got, want; end if; end $$;
create function pg_temp.rules(w int, low numeric, due jsonb, cod boolean) returns void language sql as $$ insert into public.settings (section, data) values ('maker_book', jsonb_build_object('wait_days', w, 'least', low, 'due', due, 'cod_excluded', cod, 'shipping_to', 'admin')) on conflict (section) do update set data = excluded.data $$;
create function pg_temp.maker(n text) returns uuid language sql as $$ insert into public.vendors (name) values (n) returning id $$;
create function pg_temp.moves(o bigint) returns jsonb language sql as $$ select coalesce(jsonb_agg(jsonb_build_array(kind, amount, day - date '2026-12-01', due_day - date '2026-12-01', why) order by id), '[]') from public.mk_moves where order_id = o $$;
create function pg_temp.refused(q text, code text, say text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlstate = any (string_to_array(code, ' ')) then return; end if; raise exception 'mk_book: %: % (%)', say, sqlerrm, sqlstate; end; raise exception 'mk_book: % was let through', say; end $$;
-- the lines of a maker's order with their two shares. The file writes an order as Dokan left it, so where something came back its first shares are worked out again: the plain rule, a percent
create function pg_temp.lines(c jsonb, e jsonb, x jsonb) returns jsonb language sql as $$
  select case when c#>'{given,events}' @> '[{"do":"refund"}]' then (select jsonb_agg(jsonb_build_object('percent', p.percent, 'fee', '', 'from', 'vendor', 'ibtekr', i.v, 'maker', t.total - i.v) order by q.j)
      from (select l, row_number() over (order by j) as j from jsonb_array_elements(e->'lines') with ordinality z(l, j) where coalesce(l->>'maker', x->>'maker_key') = x->>'maker_key') q cross join lateral (select (c#>>array['given', 'makers', x->>'maker_key', 'percent'])::numeric as percent) p
      cross join lateral (select (q.l->>'price')::numeric * (q.l->>'qty')::numeric - coalesce((q.l->>'discount')::numeric, 0) as total, case when q.l->>'discount_from' = 'ibtekr' then (q.l->>'discount')::numeric else 0 end as paid) t cross join lateral (select round((t.total + t.paid) * p.percent / 100 - t.paid) as v) i) else x->'lines' end $$;
\set file `cat tests/fixtures/ledger/dokan.json`
create temp table golden as select x as c, n from jsonb_array_elements((:'file')::jsonb->'cases') with ordinality q(x, n);
-- SF-042: المرآة بتشتغل على `system` بس، والحالات هنا هي اللي بتتحاكم على الجدول
insert into public.settings (section, data) values ('store', '{"platform":"system"}'::jsonb)
on conflict (section) do update set data = excluded.data;

-- ---------------------------------------------------------------- the 83 cases, from the order to the balance
do $$
declare
  g record; given jsonb; e jsonb; s jsonb; i int; d date; base date := '2026-12-01'; who jsonb; asked jsonb; k text; want numeric; got numeric; checked int := 0; orders int := 0; ans text; say text; past jsonb; mirrored int := 0; lasti int;
begin
  for g in select * from golden order by n loop
    given := g.c->'given'; asked := '{}'; past := '{}'; lasti := 0;
    perform pg_temp.rules(coalesce((given->>'wait_days')::int, 0), coalesce((given->>'least_withdraw')::numeric, 0), coalesce((select jsonb_agg(regexp_replace(x, '^wc-', '')) from jsonb_array_elements_text(given->'due_statuses') x), '["completed"]'), coalesce((given->>'cod_excluded')::boolean, false));
    select jsonb_object_agg(key, pg_temp.maker(format('case %s %s', g.n, key))) into who from (select distinct key from (select jsonb_object_keys(given->'makers') as key where jsonb_typeof(given->'makers') = 'object' union select x->>'maker_key' from jsonb_each(g.c#>'{expect,orders}') o(id, l), jsonb_array_elements(o.l) x) z) y;
    for i in 0..jsonb_array_length(given->'events') - 1 loop
      e := given->'events'->i; d := base + (e->>'day')::int; ans := null; say := format('%s, after %s %s on day %s', g.c->>'id', e->>'do', coalesce(e->>'id', ''), e->>'day');
      if e->>'do' = 'order' then orders := orders + 1; -- what SF-001 gives for the order (held to the same file by its own test), in this book's words
        perform public.mk_order(jsonb_build_object('main', g.n * 10000 + orders * 10, 'day', d, 'cash', coalesce(e->>'payment', 'cod') = 'cod', 'orders', (select jsonb_agg(jsonb_build_object('id', g.n * 10000 + orders * 10 + m, 'vendor', who->(x->>'maker_key'), 'parts',
            (select jsonb_agg(jsonb_build_object('part', j::text, 'total', (l->>'ibtekr')::numeric + (l->>'maker')::numeric, 'ibtekr', l->'ibtekr', 'maker', l->'maker', 'rate', case when l->>'from' = 'default' then '0' else l->>'percent' end, 'flat', l->>'fee', 'from', case when l->>'from' = 'default' then 'global' else l->>'from' end)) from jsonb_array_elements(pg_temp.lines(g.c, e, x)) with ordinality q(l, j))
            || case when (x->>'total')::numeric <> t.total and not g.c#>'{given,events}' @> '[{"do":"refund"}]' then jsonb_build_array(jsonb_build_object('part', 'shipping', 'total', (x->>'ibtekr')::numeric - t.ibtekr + (x->>'maker')::numeric - t.maker, 'ibtekr', (x->>'ibtekr')::numeric - t.ibtekr, 'maker', (x->>'maker')::numeric - t.maker)) else '[]' end)) from jsonb_array_elements(g.c#>array['expect', 'orders', e->>'id']) with ordinality z(x, m) cross join lateral (select sum((l->>'ibtekr')::numeric) as ibtekr, sum((l->>'maker')::numeric) as maker, sum((l->>'ibtekr')::numeric + (l->>'maker')::numeric) as total from jsonb_array_elements(x->'lines') l) t)));
        asked := asked || jsonb_build_object(e->>'id', g.n * 10000 + orders * 10);
      elsif e->>'do' = 'status' then for k in select o.order_id::text from public.mk_orders o where o.main_id = (asked->>(e->>'id'))::bigint order by 1 loop perform public.mk_status(k::bigint, e->>'to', d); end loop;
      elsif e->>'do' = 'refund' then
        perform public.mk_refund((select o.order_id from public.mk_orders o where o.main_id = (asked->>(e->>'id'))::bigint and (e->>'maker' is null or o.vendor_id = (who->>(e->>'maker'))::uuid) order by o.order_id limit 1), g.n * 10000 + i + 1, d, (select jsonb_agg(jsonb_build_object('part', j::text, 'amount', x->'amount')) from jsonb_array_elements(e->'lines') with ordinality q(x, j)));
      elsif e->>'do' = 'withdraw' then
        s := public.mk_withdraw_ask((who->>coalesce(e->>'maker', 'A'))::uuid, (e->>'amount')::numeric, d); asked := asked || jsonb_build_object(e->>'id', s->'id');
        ans := case g.c#>>array['expect', 'timeline', i::text, 'answer'] when 'pending' then 'waiting' when 'dokan_withdraw_not_enough_balance' then 'balance' when 'dokan_withdraw_amount' then 'least' end; if g.c->>'id' = 'withdraw-two-at-once' and e->>'id' = 'W2' then ans := 'already'; end if; -- one that waits at a time
        perform pg_temp.eq(s->'answer', to_jsonb(ans), say);
      elsif e->>'do' in ('approve', 'reject') then perform pg_temp.eq(to_jsonb(public.mk_withdraw_decide((asked->>(e->>'id'))::bigint, e->>'do' = 'approve', d)), to_jsonb(case e->>'do' when 'approve' then 'approved' else 'refused' end), say);
      end if;
      lasti := i;
      for k in select jsonb_object_keys(who) loop
        want := (coalesce(g.c->'ours'->i, g.c#>array['expect', 'timeline', i::text, 'balance'])->>k)::numeric; if want is null then continue; end if; got := public.mk_balance((who->>k)::uuid, d); checked := checked + 1;
        if got <> want then raise exception 'mk_book: %: maker % has % and not %', say, k, got, want; end if;
        past := past || jsonb_build_object(k || ' ' || (e->>'day'), want);
      end loop;
    end loop;
    for k, want in select key, value::numeric from jsonb_each_text(past) loop got := public.mk_balance((who->>split_part(k, ' ', 1))::uuid, base + split_part(k, ' ', 2)::int); if got <> want then raise exception 'mk_book: %: day % was %, and is % now', g.c->>'id', split_part(k, ' ', 2), want, got; end if; end loop;
    -- SF-042 (42.2): المرآة صورة «النهارده»، فبتتقارن **بآخر رصيد في الحالة** — والمقارنة بالمتوقع في الملف،
    -- مش بـ`mk_balance` بعد ما المرآة كتبت (ده يثبت إنها بتنسخ اللي دخلها، مش إنها صح).
    for k in select jsonb_object_keys(who) loop
      -- زي حلقة الأحداث: الحالات الستة اللي دفترنا بيختلف فيها بقصد ليها `ours` بالرقم بتاعنا
      want := (coalesce(g.c -> 'ours' -> lasti, g.c #> array['expect', 'timeline', lasti::text, 'balance']) ->> k)::numeric;
      continue when want is null;
      update public.vendors v set woo_vendor_id = coalesce(v.woo_vendor_id, 900000 + abs(hashtext(v.id::text)) % 100000)
       where v.id = (who->>k)::uuid;
      perform public.mk_mirror(array[(who->>k)::uuid], base + (g.c #>> array['expect', 'timeline', lasti::text, 'day'])::int);
      if (select b.balance from public.dokan_balances b where b.vendor_id = (who->>k)::uuid) is distinct from want then
        raise exception 'mk_book 42.2: %: maker % is mirrored as % and the case ends at %', g.c->>'id', k,
          (select b.balance from public.dokan_balances b where b.vendor_id = (who->>k)::uuid), want;
      end if;
      mirrored := mirrored + 1;
    end loop;
  end loop;
  if (select count(*) from golden) <> 83 or checked < 224 then raise exception 'mk_book: % cases, % balances', (select count(*) from golden), checked; end if;
  if mirrored < 83 then raise exception 'mk_book 42.2: only % mirrors checked over 83 cases', mirrored; end if;
  raise notice 'mk_book: % balances of 83 cases', checked;
  raise notice '42.2 ok — % mirrored balances over 83 cases carry the case''s own number', mirrored;
end $$;

-- ---------------------------------------------------------------- what the file does not hold
do $$
declare a uuid := pg_temp.maker('Maker A'); b uuid := pg_temp.maker('Maker B'); base date := '2026-12-01'; one jsonb; r jsonb; n bigint;
begin
  perform pg_temp.rules(7, 100, '["completed"]', false);
  one := jsonb_build_object('main', 1, 'day', base, 'cash', true, 'orders', jsonb_build_array(jsonb_build_object('id', 11, 'vendor', a, 'parts', '[{"part":"501","total":719,"ibtekr":288,"maker":431,"rate":40,"flat":null,"from":"vendor","category":4144},{"part":"shipping","total":95,"ibtekr":95,"maker":0}]'::jsonb), jsonb_build_object('id', 12, 'vendor', b, 'parts', '[{"part":"502","total":300,"ibtekr":20,"maker":280,"rate":null,"flat":20,"from":"product"}]'::jsonb)));
  perform pg_temp.eq(public.mk_order(one), '{"written":3,"kept":0}', 'an order of two makers: a share for each line'); perform pg_temp.eq(public.mk_order(one), '{"written":0,"kept":3}', 'the same order twice');
  perform pg_temp.eq(public.mk_order(jsonb_set(jsonb_set(one, '{orders,0,parts,0,maker}', '1'), '{orders,0,parts,0,ibtekr}', '718')), '{"written":0,"kept":3}', 'the same line by another rate'); perform pg_temp.eq((select to_jsonb(s) - 'created_at' from public.mk_shares s where part = '501'), '{"order_id":11,"part":"501","total":719,"ibtekr":288,"maker":431,"rate":40,"flat":null,"rate_from":"vendor","category_id":4144}', 'is stamped once, with the rate it took and where it came from');
  perform pg_temp.eq((select to_jsonb(o) - 'created_at' from public.mk_orders o where order_id = 11), jsonb_build_object('order_id', 11, 'main_id', 1, 'vendor_id', a, 'day', '2026-12-01', 'due_day', '2026-12-08', 'counts', true, 'status', 'new', 'status_day', null), 'the maker''s order'); perform pg_temp.eq(pg_temp.moves(11), '[]', 'nothing moves before it is completed');

  -- completed inside the waiting days, cancelled, completed again: nobody is owed a pound in between
  perform pg_temp.eq(to_jsonb(public.mk_status(11, 'wc-completed', base + 1)), '1', 'completed, as WooCommerce writes it: one move'); perform pg_temp.eq(to_jsonb(public.mk_status(11, 'completed', base + 1)), '0', 'the same status twice'); perform pg_temp.eq(to_jsonb(public.mk_status(11, 'Cancelled', base + 3)), '1', 'cancelled');
  perform pg_temp.eq(pg_temp.moves(11), '[["share",431,1,7,"completed"],["share",-431,3,7,"cancelled"]]', 'the share and what takes it back, both due on the same day'); perform pg_temp.eq(jsonb_build_array(public.mk_balance(a, base + 2), public.mk_balance(a, base + 5), public.mk_balance(a, base + 30)), '[0,0,0]', 'never under zero while it waits');
  perform public.mk_status(11, 'completed', base + 9); perform pg_temp.eq(jsonb_build_array(public.mk_balance(a, base + 8), public.mk_balance(a, base + 9), public.mk_balance(b, base + 9)), '[0,431,0]', 'completed again after the waiting days: due that day, and the other maker has nothing yet');
  perform pg_temp.eq(to_jsonb(public.mk_status(999, 'completed', base)), 'null', 'an order that is not in the book');

  -- the settings of the day an order is made are the settings of that order
  perform pg_temp.rules(30, 100, '["completed"]', true); perform public.mk_status(12, 'completed', base + 9); perform pg_temp.eq(to_jsonb(public.mk_balance(b, base + 9)), '280', 'an older order keeps its seven days, and its cash');
  perform public.mk_order(jsonb_build_object('main', 2, 'day', base, 'cash', true, 'orders', jsonb_build_array(jsonb_build_object('id', 21, 'vendor', b, 'parts', '[{"part":"601","total":100,"ibtekr":40,"maker":60,"rate":40,"from":"global"}]'::jsonb)))); perform public.mk_status(21, 'completed', base + 1); perform public.mk_refund(21, 7000, base + 2, '[{"part":"601","amount":50}]'); perform pg_temp.eq(pg_temp.moves(21), '[]', 'cash on delivery kept out of the balance: its refund too'); perform pg_temp.rules(7, 100, '["completed"]', false);

  -- a refund: each side by its own share; once by its number; never more than the line; with its order
  perform pg_temp.eq(public.mk_refund(11, 7001, base + 10, '[{"part":"501","amount":359.5},{"part":"shipping","amount":0}]'), '{"written":1,"kept":0}', 'half the line'); perform pg_temp.eq((select jsonb_build_array(amount, ibtekr, maker) from public.mk_refunds where refund_id = 7001), '[359.5,144,215.5]', 'and each side of it'); perform pg_temp.eq(public.mk_refund(11, 7001, base + 11, '[{"part":"501","amount":359.5}]'), '{"written":0,"kept":1}', 'the same refund twice'); perform pg_temp.eq(to_jsonb(public.mk_balance(a, base + 30)), '215.5', 'the balance after it');
  perform pg_temp.refused('select public.mk_refund(11, 7002, ''2026-12-12'', ''[{"part":"501","amount":359.51}]'')', '22023 23514', 'more than the line'); perform pg_temp.refused('select public.mk_refund(11, 7003, ''2026-12-12'', ''[{"part":"777","amount":1}]'')', '22023 23503', 'a refund of a line that is not there'); perform pg_temp.eq(public.mk_refund(999, 7004, base, '[{"part":"1","amount":1}]'), null, 'a refund of an order that is not in the book');
  perform public.mk_status(11, 'refunded', base + 12); perform pg_temp.eq(to_jsonb(public.mk_balance(a, base + 12)), '0', 'an order that left the book leaves with its refunds'); perform public.mk_status(11, 'completed', base + 13); perform pg_temp.eq(jsonb_build_array(public.mk_balance(a, base + 11), public.mk_balance(a, base + 13)), '[215.5,215.5]', 'and comes back with them');
  -- a line whose rate was not known that day comes later, by the days of its order, and counts at once
  perform pg_temp.eq(public.mk_order(jsonb_set(one, '{orders}', jsonb_build_array(jsonb_build_object('id', 11, 'vendor', a, 'parts', '[{"part":"503","total":100,"ibtekr":40,"maker":60,"rate":40,"from":"global"}]'::jsonb)))), '{"written":1,"kept":0}', 'a line that comes later'); perform pg_temp.eq(to_jsonb(public.mk_balance(a, base + 13)), '275.5', 'of an order already completed');

  -- withdrawals
  perform pg_temp.eq(jsonb_build_array(public.mk_withdraw_ask(a, 99, base + 14)->'answer', public.mk_withdraw_ask(a, 275.51, base + 14)->'answer', public.mk_withdraw_ask(a, null, base + 14)->'answer', public.mk_withdraw_ask(b, 280, base + 5)->'answer'), '["least","balance","least","balance"]', 'too little, too much, nothing, and before its day');
  r := public.mk_withdraw_ask(a, 275.5, base + 14); n := (r->>'id')::bigint; perform pg_temp.eq(jsonb_build_array(r->'answer', public.mk_withdraw_ask(a, 100, base + 14)->'answer'), '["waiting","already"]', 'the whole of it: one that waits at a time'); perform pg_temp.eq(to_jsonb(public.mk_balance(a, base + 14)), '275.5', 'and it takes nothing');
  perform public.mk_refund(11, 7005, base + 15, '[{"part":"503","amount":10}]'); perform pg_temp.eq(to_jsonb(public.mk_withdraw_decide(n, true, base + 15)), '"balance"', 'more than the balance on the day it is approved'); perform pg_temp.eq(jsonb_build_array((select status from public.mk_withdraws where id = n), public.mk_balance(a, base + 15)), '["waiting",269.5]', 'more than the balance on the day it is approved: not approved, and still there'); perform pg_temp.eq(jsonb_build_array(public.mk_withdraw_decide(n, false, base + 15), public.mk_withdraw_decide(n, true, base + 15), public.mk_withdraw_decide(-1, true, base)), '["refused","decided",null]', 'refused, and that is the end of it');
  n := (public.mk_withdraw_ask(a, 200, base + 16)->>'id')::bigint; perform pg_temp.eq(jsonb_build_array(public.mk_withdraw_decide(n, true, base + 17), public.mk_withdraw_decide(n, true, base + 17), public.mk_withdraw_decide(n, false, base + 17)), '["approved","decided","decided"]', 'approved once'); perform pg_temp.eq(jsonb_build_array(public.mk_balance(a, base + 16), public.mk_balance(a, base + 17), (select count(*) from public.mk_moves where vendor_id = a and kind = 'withdraw')), '[269.5,69.5,1]', 'and taken once, from its own day');
  perform public.mk_status(11, 'cancelled', base + 18); perform pg_temp.eq(to_jsonb(public.mk_balance(a, base + 18)), '-200', 'cancelled after he took his money: he owes it');

  -- the balance of the day of the move, once
  perform pg_temp.eq(jsonb_build_array(public.mk_opening(b, 1234.5, base), public.mk_opening(b, 99, base), public.mk_opening(a, -50, base)), '["written","already","written"]', 'what Dokan had for him'); perform pg_temp.eq(jsonb_build_array(public.mk_balance(b, base), public.mk_balance(a, base)), '[1234.5,-50]', 'above zero or under it'); perform public.mk_opening(pg_temp.maker('Maker C'), 10, base);

  -- what is wrong is said, and nothing is written of it
  perform pg_temp.refused(format('select public.mk_order(%L)', jsonb_build_object('main', 3, 'day', base, 'cash', true, 'orders', jsonb_build_array(jsonb_build_object('id', 31, 'vendor', a, 'parts', x)))), '22023 23514 23502', 'a part that ' || y) from (values ('[{"part":"1","total":100,"ibtekr":40,"maker":61,"rate":40,"from":"global"}]'::jsonb, 'does not add up'), ('[{"part":"1","total":100,"ibtekr":0,"maker":100,"rate":0,"from":"default"}]', 'has no rate'), ('[{"part":"1","total":100,"ibtekr":0,"maker":100}]', 'does not say where its rate is from'), ('[{"part":"x","total":100,"ibtekr":0,"maker":100,"rate":0,"from":"global"}]', 'has no line')) v(x, y);
  perform pg_temp.refused(format('select public.mk_order(%L)', jsonb_set(one, '{orders,0,vendor}', to_jsonb(b))), '22023 23505', 'another maker''s order'); perform pg_temp.refused('select public.mk_status(11, '''', ''2026-12-12'')', '22023', 'a status with no name'); perform pg_temp.refused('select public.mk_status(11, ''completed'', null)', '22023 23502', 'a status with no day'); perform pg_temp.eq((select to_jsonb(count(*)) from public.mk_orders where main_id = 3), '0', 'nothing of an order that was refused');
  delete from public.settings where section = 'maker_book'; perform pg_temp.eq(jsonb_build_array(public.mk_order(jsonb_set(one, '{orders,0,id}', '41')), public.mk_withdraw_ask(b, 100, base + 9)->'answer'), '[{"error":"settings"},"settings"]', 'no settings: said'); perform pg_temp.eq((select to_jsonb(count(*)) from public.mk_orders where order_id = 41), '0', 'and nothing written'); insert into public.settings (section, data) values ('maker_book', '{"wait_days":7,"least":100,"due":["completed"],"shipping_to":"admin"}'); perform pg_temp.eq(public.mk_order(jsonb_set(one, '{orders,0,id}', '41')), '{"error":"settings"}', 'half of them is none');
end $$;

-- ---------------------------------------------------------------- who reads, who writes, and what a wipe takes
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000382a01', 'book-rates.dev@ibtekr.local'), ('00000000-0000-4000-8000-000000382a02', 'book-view.dev@ibtekr.local'), ('00000000-0000-4000-8000-000000382a03', 'book-none.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms) values ('00000000-0000-4000-8000-000000382a01', 'حسابات بالنسب', 'book-rates.dev@ibtekr.local', 'accounts', 'active', '{"accounts.view":"F","sensitive.commission":"F"}'), ('00000000-0000-4000-8000-000000382a02', 'حسابات من غير النسب', 'book-view.dev@ibtekr.local', 'accounts', 'active', '{"accounts.view":"P","sensitive.commission":"N"}'), ('00000000-0000-4000-8000-000000382a03', 'من غير الحسابات', 'book-none.dev@ibtekr.local', 'ops', 'active', '{"accounts.view":"N","sensitive.commission":"F"}');
insert into public.site_rates (since, rate) values ('2026-12-01', 30);
create temp table seen (who text, tbl text, n bigint); grant all on seen to authenticated;
do $$ declare m text; t text; begin
  for m in select unnest(array['01', '02', '03']) loop perform set_config('role', 'authenticated', true); perform set_config('request.jwt.claims', format('{"sub":"00000000-0000-4000-8000-000000382a%s","role":"authenticated"}', m), true);
    foreach t in array array['mk_moves', 'mk_orders', 'mk_withdraws', 'mk_shares', 'mk_refunds', 'site_rates'] loop execute format('insert into seen select %L, %L, count(*) from public.%I', m, t, t); end loop; end loop; perform set_config('role', 'none', true); end $$;
select pg_temp.eq((select jsonb_object_agg(who, z.l) from (select who, jsonb_agg(tbl order by tbl) filter (where n > 0) as l from seen group by who) z), '{"01":["mk_moves","mk_orders","mk_refunds","mk_shares","mk_withdraws","site_rates"],"02":["mk_moves","mk_orders","mk_withdraws"],"03":null}', 'who reads what') \g /dev/null
do $$
declare t text; f text; r text;
begin
  foreach t in array array['mk_moves', 'mk_orders', 'mk_shares', 'mk_refunds', 'mk_withdraws', 'site_rates'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'mk_book: % has no RLS', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') then raise exception 'mk_book: % is open', t; end if;
    foreach r in array array['authenticated', 'service_role'] loop if has_table_privilege(r, 'public.' || t, 'update') or has_table_privilege(r, 'public.' || t, 'delete') or has_table_privilege(r, 'public.' || t, 'truncate') or has_any_column_privilege(r, 'public.' || t, 'update') then raise exception 'mk_book: % changes a row of %', r, t; end if;
      if has_table_privilege(r, 'public.' || t, 'insert') and not (r = 'service_role' and t = 'site_rates') then raise exception 'mk_book: % writes in % beside its functions', r, t; end if; end loop;
    if not has_table_privilege('service_role', 'public.' || t, 'select') then raise exception 'mk_book: the server cannot read %', t; end if;
  end loop;
  foreach f in array array['mk_order(jsonb)', 'mk_status(bigint,text,date)', 'mk_refund(bigint,bigint,date,jsonb)', 'mk_balance(uuid,date)', 'mk_withdraw_ask(uuid,numeric,date)', 'mk_withdraw_decide(bigint,boolean,date)', 'mk_opening(uuid,numeric,date)'] loop
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'mk_book: the server cannot call %', f; end if; if not (select prosecdef and exists (select 1 from unnest(proconfig) c where c like 'search_path=%') from pg_proc where oid = ('public.' || f)::regprocedure) then raise exception 'mk_book: % is security definer with its own search_path', f; end if; end loop;
  if (select string_agg(proname || ' ' || array_to_string(proargnames, ','), ' · ' order by proname) from pg_proc where oid = any (array['public.mk_order(jsonb)', 'public.mk_status(bigint,text,date)', 'public.mk_refund(bigint,bigint,date,jsonb)', 'public.mk_balance(uuid,date)', 'public.mk_withdraw_ask(uuid,numeric,date)', 'public.mk_withdraw_decide(bigint,boolean,date)', 'public.mk_opening(uuid,numeric,date)']::regprocedure[])) <> 'mk_balance p_vendor,p_day · mk_opening p_vendor,p_amount,p_day · mk_order p · mk_refund p_order,p_refund,p_day,p_lines · mk_status p_order,p_status,p_day · mk_withdraw_ask p_vendor,p_amount,p_day · mk_withdraw_decide p_id,p_ok,p_day' then raise exception 'mk_book: a function takes its question by another name'; end if;
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mk\_%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) loop raise exception 'mk_book: % is open', f; end loop;
  foreach f in array array['mk_status', 'mk_refund', 'mk_withdraw_ask', 'mk_withdraw_decide'] loop if (select prosrc from pg_proc where oid = to_regproc('public.' || f)) !~* 'for update|pg_advisory_xact_lock' and f <> 'mk_status' then raise exception 'mk_book: % lets two in at once', f; end if; end loop;
  if (select count(*) from public.data_wipe_map() where section = 'accounts' and tbl in ('mk_moves', 'mk_orders', 'mk_shares', 'mk_refunds', 'mk_withdraws')) <> 5 or exists (select 1 from public.data_wipe_map() where tbl = 'site_rates') then raise exception 'mk_book: a wipe takes the book, and not the site''s rate'; end if;
end $$;
select pg_temp.refused(format('delete from public.vendors where name = %L', n), '23503 23001', n || ', who is in the book, deleted') from (values ('Maker A'), ('Maker C')) v(n) \g /dev/null
do $$ begin raise notice 'mk_book: ok'; end $$;
rollback;
