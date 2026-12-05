-- Tests for 0218 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-any-number.md): «رسالة جديدة» to any WhatsApp number.
--   * cs_conv_open_number is cs.reply = F's, on a number linked by QR only (never a Meta number), the team's number the admin's only;
--   * the makers' number: the maker by the number (his hand-opened thread takes the number), else the number's own thread;
--   * a customers' number: the customer by the number, else a new «عميل واتساب» with his contact row;
--   * the same number again is the same thread (a resolved one opens again); a colleague's thread is not a «محادثاتي» member's;
--   * a phone that is no phone is refused; at most 50 new numbers a member a day.
-- Depends on 0001 … 0218. One transaction, rolled back; NOTICE 'rls_cs_open_number: ok' only if every case passed. Live-safe: made-up
-- members, makers, customers, numbers and conversations.

begin;

insert into auth.users (id, email, phone) values
  ('00000000-0000-4000-8000-000000218a01', 'won-adm.dev@ibtekr.local', '0100218a01'),
  ('00000000-0000-4000-8000-000000218a02', 'won-cs.dev@ibtekr.local', '0100218a02'),
  ('00000000-0000-4000-8000-000000218a03', 'won-mine.dev@ibtekr.local', '0100218a03'),
  ('00000000-0000-4000-8000-000000218a04', 'won-view.dev@ibtekr.local', '0100218a04');
insert into public.profiles (id, name, email, phone, role_id, status, custom_perms) values
  ('00000000-0000-4000-8000-000000218a01', 'أدمن الأرقام', 'won-adm.dev@ibtekr.local', '01099218001', 'admin', 'active', '{}'),
  ('00000000-0000-4000-8000-000000218a02', 'خدمة عملاء بالرقم', 'won-cs.dev@ibtekr.local', '01099218002', 'cs', 'active', '{}'),
  ('00000000-0000-4000-8000-000000218a03', 'محادثاتي بس', 'won-mine.dev@ibtekr.local', '01099218003', 'cs', 'active', '{"cs.view":"P"}'),
  ('00000000-0000-4000-8000-000000218a04', 'من غير رد', 'won-view.dev@ibtekr.local', '01099218004', 'cs', 'active', '{"cs.reply":"N"}');
insert into public.cs_customers (id, phone, name, created_from) values
  ('00000000-0000-4000-8000-000000218c01', '01099218101', 'عميل بالرقم', 'manual');
insert into public.vendors (id, woo_vendor_id, name, status, raw, phone) values
  ('00000000-0000-4000-8000-000000218b01', 9921801, 'مبتكر بالرقم تجربة', 'active', '{}', '+20 109 921 8201');
insert into public.cs_channels (id, name, audience, kind, status) values
  ('wa89', 'رقم مبتكرين بالـ QR تجربة', 'vendors', 'qr', 'connected'),
  ('wa88', 'رقم عملاء بالـ QR تجربة', 'customers', 'qr', 'connected'),
  ('wa87', 'رقم فريق بالـ QR تجربة', 'team', 'qr', 'connected'),
  ('wa86', 'رقم عملاء على Meta تجربة', 'customers', 'meta', 'connected');
-- the maker's thread a member opened by hand (no number on it yet), and a colleague's thread of a number
insert into public.cs_conversations (id, seg, platform, channel, vendor_id, status, assignee) values
  ('00000000-0000-4000-8000-000000218d01', 'vendors', 'whatsapp', 'wa89', '00000000-0000-4000-8000-000000218b01', 'اتحلت', '00000000-0000-4000-8000-000000218a02');
insert into public.cs_conversations (id, seg, platform, channel, external_id, status, assignee) values
  ('00000000-0000-4000-8000-000000218d02', 'vendors', 'whatsapp', 'wa89', '01099218555', 'مستنية ردنا', '00000000-0000-4000-8000-000000218a02');

-- ---- no cs.reply: nothing opens
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a04","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_number('wa89', '01099218300'); raise exception 'case no cs.reply opens nothing failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- cs.reply without cs.view: a thread he could not read is none of his to open
update public.profiles set custom_perms = '{"cs.view":"N"}' where id = '00000000-0000-4000-8000-000000218a04';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a04","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_number('wa89', '01099218300'); raise exception 'case no cs.view opens nothing failed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- customer service (cs.view F, cs.reply F)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a02","role":"authenticated"}', true);
do $$
declare a uuid; b uuid; r record;
begin
  -- the makers' number, nobody's number: the number's own thread, his, waiting for the person
  a := public.cs_conv_open_number('wa89', '+20 109 921 8300');
  select seg, channel, vendor_id, customer_id, external_id, status, assignee, created_by into r from public.cs_conversations where id = a;
  if r.seg <> 'vendors' or r.channel <> 'wa89' or r.vendor_id is not null or r.customer_id is not null or r.external_id <> '01099218300'
     or r.status <> 'مستنية العميل' or r.assignee <> '00000000-0000-4000-8000-000000218a02' or r.created_by <> r.assignee then
    raise exception 'case a number that is no maker: its own thread failed';
  end if;
  -- the same number again, written another way: the same thread
  b := public.cs_conv_open_number('wa89', '٠١٠٩٩٢١٨٣٠٠');
  if b <> a then raise exception 'case the same number is the same thread failed'; end if;
  -- a maker's number: his hand-opened thread takes the number and opens again
  a := public.cs_conv_open_number('wa89', '01099218201');
  select vendor_id, external_id, status into r from public.cs_conversations where id = a;
  if a <> '00000000-0000-4000-8000-000000218d01' or r.external_id <> '01099218201' or r.status <> 'مستنية العميل' then
    raise exception 'case a maker by the number: the hand-opened thread takes it failed';
  end if;
  -- another country's number keeps its code
  a := public.cs_conv_open_number('wa89', '+966 50 123 4567');
  if (select external_id from public.cs_conversations where id = a) <> '966501234567' then raise exception 'case another country''s number failed'; end if;
  -- a customers' number: the customer by the number …
  a := public.cs_conv_open_number('wa88', '01099218101');
  select seg, customer_id, external_id into r from public.cs_conversations where id = a;
  if r.seg <> 'customers' or r.customer_id <> '00000000-0000-4000-8000-000000218c01' or r.external_id <> '01099218101' then
    raise exception 'case a customer by the number failed';
  end if;
  -- … else a new «عميل واتساب» with his contact row
  a := public.cs_conv_open_number('wa88', '01099218102');
  select customer_id into r from public.cs_conversations where id = a;
  if r.customer_id is null then raise exception 'case a new number makes its customer failed'; end if;
  -- never from a Meta number, never from the team's number, never an unknown number of ours
  begin perform public.cs_conv_open_number('wa86', '01099218103'); raise exception 'case a Meta number refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_conv_open_number('wa87', '01099218103'); raise exception 'case the team''s number is the admin''s failed';
  exception when insufficient_privilege then null; end;
  begin perform public.cs_conv_open_number('wa85', '01099218103'); raise exception 'case an unknown number of ours failed';
  exception when no_data_found then null; end;
  begin perform public.cs_conv_open_number('messenger', '01099218103'); raise exception 'case a channel that is no WhatsApp number failed';
  exception when no_data_found then null; end;
  -- a phone that is no phone
  begin perform public.cs_conv_open_number('wa89', '0109921'); raise exception 'case a short phone refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_conv_open_number('wa89', '0309921830'); raise exception 'case a landline refused failed';
  exception when invalid_parameter_value then null; end;
  begin perform public.cs_conv_open_number('wa89', null); raise exception 'case no phone refused failed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from public.cs_customers c join public.cs_conversations v on v.customer_id = c.id
                  where v.channel = 'wa88' and v.external_id = '01099218102' and c.phone = '01099218102' and c.name = 'عميل واتساب' and c.created_from = 'channel'
                    and exists (select 1 from public.cs_contacts k where k.customer_id = c.id and k.platform = 'whatsapp' and k.external_id = '01099218102')) then
    raise exception 'case the new customer and his contact failed';
  end if;
end $$;

-- ---- «محادثاتي» (cs.view P, cs.reply F): a colleague's thread is not his; a new number is
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a03","role":"authenticated"}', true);
do $$
declare a uuid;
begin
  if public.has_perm('cs.view') <> 'P' then raise exception 'case the setup: cs.view P failed'; end if;
  begin perform public.cs_conv_open_number('wa89', '01099218555'); raise exception 'case a colleague''s thread refused failed';
  exception when invalid_parameter_value then null; end;
  a := public.cs_conv_open_number('wa89', '01099218556');
  if not exists (select 1 from public.cs_conversations where id = a) then raise exception 'case his own new thread is read failed'; end if;
end $$;
reset role;

-- ---- the admin: the team's number — the member by his profile's phone, else the number's own thread
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a01","role":"authenticated"}', true);
do $$
declare a uuid; r record;
begin
  a := public.cs_conv_open_number('wa87', '01099218002');
  select seg, member_id, external_id into r from public.cs_conversations where id = a;
  if r.seg <> 'team' or r.member_id <> '00000000-0000-4000-8000-000000218a02' or r.external_id <> '01099218002' then
    raise exception 'case the team''s number: the member by the number failed';
  end if;
  a := public.cs_conv_open_number('wa87', '01099218777');
  if (select member_id from public.cs_conversations where id = a) is not null then raise exception 'case the team''s number: nobody''s number failed'; end if;
end $$;
reset role;

-- ---- at most 50 new numbers a member a day
do $$
begin
  insert into public.cs_conversations (seg, platform, channel, external_id, status, created_by, created_at)
  select 'vendors', 'whatsapp', 'wa89', '0119921' || lpad(g::text, 4, '0'), 'مستنية العميل', '00000000-0000-4000-8000-000000218a03', now()
    from generate_series(1, 50) g;
end $$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000218a03","role":"authenticated"}', true);
do $$
begin
  begin perform public.cs_conv_open_number('wa89', '01099218999'); raise exception 'case the daily limit failed';
  exception when invalid_parameter_value then null; end;
  -- a thread that is there already still opens
  perform public.cs_conv_open_number('wa89', '01099218556');
end $$;
reset role;

do $$ begin raise notice 'rls_cs_open_number: ok'; end $$;
rollback;
