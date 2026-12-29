-- P7: the design's own picture, the one the cart line, the order and the email show.
--
-- The page draws it with the same render.js the print file uses and uploads it; this is where its path is kept. A picture per design,
-- not per variant: a variant's own row has its own preview (each line of the cart shows the design it is). The name is fixed — a second
-- upload of the same design replaces the first, so a customer editing their design for an hour leaves one file, not two hundred.
alter table public.designs add column if not exists preview_path text;
-- the same shape every file in the designs bucket has: the design's own id, then a name
alter table public.designs drop constraint if exists designs_preview_path_check;
alter table public.designs add constraint designs_preview_path_check
  check (preview_path is null or preview_path ~ '^[0-9a-f-]{36}/preview\.png$');

-- the picture's two calls are counted on their own: without the name in the list the counter answered «no» to every one of them
alter table public.design_rate drop constraint if exists design_rate_action_check;
alter table public.design_rate add constraint design_rate_action_check
  check (action in ('start', 'save', 'photo', 'photo_done', 'confirm', 'preview'));
create or replace function public.design_rate_take(p_key text, p_action text, p_limit integer, p_minutes integer)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_w timestamptz; v_n integer;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_action not in ('start', 'save', 'photo', 'photo_done', 'confirm', 'preview') then return false; end if;
  if p_limit is null or p_limit < 1 or p_minutes is null or p_minutes < 1 then return false; end if;
  v_w := to_timestamp(floor(extract(epoch from now()) / (p_minutes * 60)) * (p_minutes * 60));
  insert into public.design_rate as r (key, action, window_at, n) values (p_key, p_action, v_w, 1)
  on conflict (key, action, window_at) do update set n = r.n + 1
  returning r.n into v_n;
  return v_n <= p_limit;
end $$;
revoke execute on function public.design_rate_take(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.design_rate_take(text, text, integer, integer) to service_role;
