-- 0916 (P8): a design that became an order's line is never deleted. The maker is given the design and its print file from the portal, and
-- a row that disappears after that leaves a maker holding a file for a line nobody can look up — and a customer whose mug cannot be
-- remade from its own design. A draft (no order, no line) is still the customer's to throw away; that is what the customer's own cart
-- does, and this guard leaves it alone. Read by the tests as text: no database is reachable from this machine (the report says so).
create or replace function public.designs_keep_order() returns trigger
language plpgsql
as $$
begin
  if old.order_id is not null or old.order_item_id is not null then
    raise exception 'design % is an order''s line: it is not deleted', old.id using errcode = 'check_violation';
  end if;
  return old;
end $$;

comment on function public.designs_keep_order() is 'P8: a design on an order line stays — the maker''s print file and the customer''s remake point at it';

drop trigger if exists designs_keep_order on public.designs;
create trigger designs_keep_order before delete on public.designs
  for each row execute function public.designs_keep_order();

-- the portal reads a maker's designs by his own lines' ids: one index for that read, and none of the customer's columns are in it
create index if not exists designs_item_idx on public.designs (order_item_id) where order_item_id is not null;
