-- SF-023 · الصفحات على مستوى الـSQL: مستند واحد ← سطرين في sf_pages، والعنوان المحجوز والمأخوذ، والتحويل 301،
-- والمسودة اللي مابتنزلش على الموقع. البريف: brief-SF-023-v1.md §2 و§3 · 23.3 · 23.5 · 23.8

begin;

create or replace function pg_temp.as_member(p_uid text) returns void language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
end $$;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000425a1', 'pages-admin.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms)
values ('00000000-0000-4000-8000-0000000425a1', 'أدمن الصفحات', 'pages-admin.dev@ibtekr.local', 'admin', 'active', '{}');

do $$
declare
  v_no bigint;
  v_out jsonb;
  v_rows int;
begin
  v_no := public.shop_catalog_no();
  v_out := public.shop_put_page(jsonb_build_object(
    'no', v_no, 'both', jsonb_build_object('path', '/about-us', 'image', jsonb_build_object('src', '/media/2027/01/x-0123abcd.webp')),
    'en', jsonb_build_object('title', 'About us', 'name', 'About', 'seo_description', 'who we are',
      'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'hello'))),
    'ar', jsonb_build_object('title', 'من نحن', 'name', 'عننا', 'seo_description', 'مين احنا',
      'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'أهلاً')))), 'tester');

  if (v_out ->> 'path') <> '/about-us' or (v_out ->> 'ar_path') <> '/ar/about-us' then
    raise exception 'the two addresses are wrong: %', v_out;
  end if;
  select count(*) into v_rows from public.sf_pages where ref = v_no;
  if v_rows <> 2 then raise exception 'one page wrote % rows, not two', v_rows; end if;
  if (select other from public.sf_pages where path = '/about-us') <> '/ar/about-us' then
    raise exception 'the english row does not point at the arabic one';
  end if;
  if (select jsonb_array_length(blocks) from public.sf_pages where path = '/ar/about-us') <> 1 then
    raise exception 'the arabic blocks did not land';
  end if;
  raise notice '23.1 ok — one document is two rows, each with its own blocks and its twin in `other`';

  -- العنوان: محجوز · مأخوذ · حر
  if public.shop_path_taken('/checkout') is distinct from 'reserved' then raise exception 'a reserved address was not reserved'; end if;
  if public.shop_path_taken('/media/x') is distinct from 'reserved' then raise exception 'a reserved first part was not reserved'; end if;
  if public.shop_path_taken('/about-us') is distinct from 'taken' then raise exception 'a taken address was not taken'; end if;
  if public.shop_path_taken('/about-us', v_no) is not null then raise exception 'a page counted itself as taken'; end if;
  if public.shop_path_taken('/a-new-page') is not null then raise exception 'a free address was refused'; end if;
  if public.shop_path_taken('/About Us') is distinct from 'reserved' then raise exception 'an address with a space was allowed'; end if;
  raise notice '23.5 ok — reserved, taken and free, and a page is not its own twin';

  -- العنوان اتغيّر: القديم 301، والجديد 200، وسطور القديم اتشالت
  v_out := public.shop_put_page(jsonb_build_object(
    'no', v_no, 'both', jsonb_build_object('path', '/about'),
    'en', jsonb_build_object('title', 'About', 'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'x'))),
    'ar', jsonb_build_object('title', 'عننا', 'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'س')))), 'tester');
  if (select path_to from public.sf_redirects where path_from = '/about-us') is distinct from '/about' then
    raise exception 'the old address does not redirect to the new one';
  end if;
  if exists (select 1 from public.sf_pages where path in ('/about-us', '/ar/about-us')) then
    raise exception 'the old rows are still there after the move';
  end if;
  if not exists (select 1 from public.sf_pages where path = '/about' and ref = v_no) then
    raise exception 'the new address was not written';
  end if;
  raise notice '23.8 ok — the old address is a 301, the new one is there, and the old rows are gone';
end $$;

-- المسودة: مفيش كتابة على الموقع، والمستند بيتخزن
do $$
declare v_no bigint; v_out jsonb;
begin
  -- SF-025: `shop_page_put` بقت صلاحية العضو (`store.edit`)، فالمسودة بتتكتب بعضو معاه الصلاحية.
  -- الرقم بيتاخد قبل ما نبقى عضو: `shop_catalog_no` للسيرفر، ومفيش عضو بيرسم أرقام الكتالوج
  v_no := public.shop_catalog_no();
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_out := public.shop_page_put(jsonb_build_object('no', v_no, 'both', jsonb_build_object('path', '/draft-only'),
    'en', jsonb_build_object('title', 'Draft', 'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'x')))), 'assistant', false);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  if not (v_out ->> 'draft_only')::boolean then raise exception 'a draft request was not a draft'; end if;
  if exists (select 1 from public.sf_pages where path = '/draft-only') then
    raise exception 'a draft wrote a page on the site';
  end if;
  if not exists (select 1 from public.shop_docs where kind = 'page' and key = v_no::text and live is null) then
    raise exception 'the draft document was not kept';
  end if;
  raise notice '23.3 ok — a draft stays a document and never becomes a page';
end $$;

-- 23.5 — البابين (اتغيّرت في SF-025): العضو اللي معاه `store.edit` بينشر، واللي معاهوش بيترفض،
-- والمهمة اللي مالهاش عضو بتعدّي من `shop_page_put_job` — والاتنين بيكتبوا في نفس المستند
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000425a2', 'pages-edit.dev@ibtekr.local');
insert into public.profiles (id, name, email, role_id, status, custom_perms)
values ('00000000-0000-4000-8000-0000000425a2', 'محرر الصفحات', 'pages-edit.dev@ibtekr.local', 'viewer', 'active', '{"store.edit":"F"}')
on conflict (id) do nothing;
do $$
declare v_no bigint;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a2');
  v_no := public.shop_page_no();
  perform public.shop_page_put(jsonb_build_object('no', v_no, 'both', jsonb_build_object('path', '/by-the-editor'),
    'en', jsonb_build_object('title', 'Editor', 'blocks', jsonb_build_array(jsonb_build_object('type', 'words', 'text', 'x')))), 'editor', true);
  reset role;
  perform set_config('request.jwt.claims', '', true);
  if not exists (select 1 from public.sf_pages where path = '/by-the-editor') then
    raise exception 'a member with store.edit could not publish';
  end if;
  begin
    perform public.shop_page_put_job(jsonb_build_object('no', 1, 'both', jsonb_build_object('path', '/nope')), 'member', true);
    raise exception 'a member called the job door';
  exception when insufficient_privilege then null;
  end;
  -- وباب المهمة بيفتح لصاحب الدور `service_role` بس (الـJWT اللي PostgREST بيبعته بالمفتاح السري)
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  begin
    perform public.shop_page_put_job(jsonb_build_object('no', 999999, 'both', jsonb_build_object('path', '/by-the-job')), 'job', false);
  exception when others then
    raise exception 'the job door refused the service role: %', sqlerrm;
  end;
  perform set_config('request.jwt.claims', '', true);
  raise notice '23.5 ok — store.edit publishes a page, and the job door stays the service role''s';
end $$;

-- عضو بلا store.edit بيترفض ومفيش كتابة
do $$
declare v_rows int;
begin
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000425a3', 'pages-none.dev@ibtekr.local')
  on conflict (id) do nothing;
  insert into public.profiles (id, name, email, role_id, status, custom_perms)
  values ('00000000-0000-4000-8000-0000000425a3', 'بلا صلاحية', 'pages-none.dev@ibtekr.local', 'viewer', 'active', '{"store.view":"F"}')
  on conflict (id) do nothing;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a3');
  begin
    perform public.shop_page_put(jsonb_build_object('no', 1, 'both', jsonb_build_object('path', '/nope')), 'member', true);
    raise exception 'a member without store.edit published a page';
  exception when insufficient_privilege then null;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  select count(*) into v_rows from public.sf_pages where path = '/nope';
  if v_rows <> 0 then raise exception 'a refused member wrote a page'; end if;
  -- الكتلة اللي بعدنا بتقرا بصلاحية الأدمن زي الأول، فبنرجّع الـclaims
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-4000-8000-0000000425a1', 'role', 'authenticated', 'aal', 'aal2')::text, true);
  raise notice '23.5b ok — a member without store.edit is refused and nothing is written';
end $$;

-- المعاينة: عنوان صفحة لسه مسودة بيبان في sf_links وقت المعاينة، ومابيبانش في الرد العادي
do $$
declare v_tok text; v_links jsonb; v_plain jsonb;
begin
  insert into public.shop_docs (kind, key, live, draft, draft_at, version)
  values ('page', '2001', null,
    jsonb_build_object('both', jsonb_build_object('path', '/still-a-draft'),
      'en', jsonb_build_object('title', 'Draft', 'blocks', jsonb_build_array(jsonb_build_object('kind', 'prose', 'rich', 'x')))), now(), 1)
  on conflict (kind, key) do update set draft = excluded.draft, draft_at = now();

  v_tok := public.shop_preview_open() ->> 'token';
  v_links := public.sf_preview(v_tok, jsonb_build_object('read', 'sf_links'));
  v_plain := public.sf_links();
  if not exists (select 1 from jsonb_array_elements(v_links -> 'rows') e
                  where e ->> 'path' = '/still-a-draft' and e ->> 'kind' = 'page') then
    raise exception 'the draft page is not in the preview''s links: %', v_links -> 'rows';
  end if;
  if exists (select 1 from jsonb_array_elements(v_plain -> 'rows') e where e ->> 'path' = '/still-a-draft') then
    raise exception 'a draft page is in the ordinary links, so it is visible to visitors';
  end if;
  raise notice '23.3 ok — a draft address is in the preview and nowhere else';
end $$;

-- القايمة: المنشور والمعدّل والناقص، وكل واحد برقمه
do $$
declare v_list jsonb;
begin
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_list := public.shop_pages_list();
  if jsonb_array_length(v_list) < 2 then raise exception 'the list is empty: %', v_list; end if;
  if not exists (select 1 from jsonb_array_elements(v_list) e where e ->> 'path' = '/about' and e ->> 'state' = 'published') then
    raise exception 'the published page is not in the list: %', v_list;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_list) e where e ->> 'path' = '/still-a-draft' and e ->> 'state' = 'draft') then
    raise exception 'the draft page is not in the list as a draft: %', v_list;
  end if;
  if not exists (select 1 from jsonb_array_elements(v_list) e where e ->> 'path' = '/about' and (e ->> 'ar_path') = '/ar/about') then
    raise exception 'the arabic address is missing from the list';
  end if;
  raise notice '23.1 ok — the list holds the published, the draft and both addresses';
  reset role;
end $$;


-- 23.2: the home and the 108 became documents — from the two rows `other` links, once, and the list finds the twin by
-- `other` rather than by the number (0453's home is 18 in English and 39871 in Arabic)
do $$
declare n int; n2 int; d jsonb; v_list jsonb;
begin
  reset role;
  -- from scratch: the home 0453 seeded (two rows, two different refs, linked by `other`) and one old article
  delete from public.shop_docs where kind = 'page';
  insert into public.sf_pages (path, kind, lang, ref, name, title, description, heading, other, open) values
    ('/legacy-post/', 'post', 'en', 771, 'Legacy', 'An old article', 'words', 'An old article', '/ar/legacy-post/', true),
    ('/ar/legacy-post/', 'post', 'ar', 772, 'قديم', 'مقال قديم', 'كلام', 'مقال قديم', '/legacy-post/', true)
  on conflict (path) do nothing;
  n := public.shop_pages_backfill();
  if n < 1 then raise exception '23.2 — the backfill made no document for the home'; end if;
  select live into d from public.shop_docs where kind = 'page' and key = '18';
  if d is null then raise exception 'no document at the English row''s number'; end if;
  if (d #>> '{both,path}') <> '/' then raise exception 'the document lost the address: %', d #>> '{both,path}'; end if;
  if (d #>> '{en,title}') <> 'Ibtekr | Egypt’s Leading Handmade Marketplace' then raise exception 'the English title is not the row''s: %', d #>> '{en,title}'; end if;
  if (d #>> '{ar,title}') <> 'ابتكر كلوب' then raise exception 'the Arabic twin is not the row `other` points at: %', d #>> '{ar,title}'; end if;
  if (d #>> '{ar,blocks}') is null then raise exception 'the Arabic side has no blocks key'; end if;
  -- and running it again writes nothing
  n2 := public.shop_pages_backfill();
  if n2 <> 0 then raise exception 'a second run made % more documents', n2; end if;
  -- the list shows the home once, with both its titles, from the two rows `other` links
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_list := public.shop_pages_list();
  if jsonb_array_length(v_list) < 1 then raise exception 'the list is empty'; end if;
  if (select count(*) from jsonb_array_elements(v_list) e where e ->> 'path' = '/') <> 1 then raise exception 'the home is not one row in the list'; end if;
  if (select e ->> 'title_ar' from jsonb_array_elements(v_list) e where e ->> 'path' = '/') <> 'ابتكر كلوب' then
    raise exception 'the Arabic title is missing from the home''s row';
  end if;
  -- and with no document at all the list still names both sides: the twin is the row `other` points at, not the ref
  reset role; delete from public.shop_docs where kind = 'page' and key = '18';
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_list := public.shop_pages_list();
  if (select e ->> 'title_ar' from jsonb_array_elements(v_list) e where e ->> 'path' = '/') is distinct from 'ابتكر كلوب' then
    raise exception 'without a document the home lost its Arabic title: the twin is found by ref, not by `other`';
  end if;
  -- a row whose other language was never written is `missing`, never `draft` — 0453 seeds seven of them
  if (select e ->> 'state' from jsonb_array_elements(v_list) e where e ->> 'path' = '/hands/') is distinct from 'missing' then
    raise exception 'a page with no Arabic row reads as % instead of missing', (select e ->> 'state' from jsonb_array_elements(v_list) e where e ->> 'path' = '/hands/');
  end if;
  raise notice '23.2 ok — the home and the old article became documents from the two rows `other` links (% on the first run, 0 on the second), and the home keeps its Arabic title with no document at all', n;
end $$;


-- 23.9: a page whose other language was never written has no document — it still opens in the composer, at its own address,
-- and saves at its own number (the seven of 0453: /bian/ · /fast-login/ · /freelancer/ · /hands/ · /med-store-template/ ·
-- /my-orders/ · /vendor-onboarding/)
do $$
declare v_no bigint; v_doc jsonb; v_saved jsonb; v_live jsonb; v_ver int;
begin
  reset role;
  select ref into v_no from public.sf_pages where path = '/hands/' and lang = 'en';
  if v_no is null then raise exception 'the seed has no /hands/ row to open'; end if;
  if exists (select 1 from public.shop_docs where kind = 'page' and key = v_no::text) then
    raise exception '/hands/ already has a document — the test needs the seven''s state';
  end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_doc := public.shop_doc('page', v_no::text);
  v_live := v_doc -> 'live';
  -- `->` gives jsonb null, not SQL null, when the key is there with nothing in it — so ask the type, not `is null`
  if v_live is null or jsonb_typeof(v_live) <> 'object' then
    raise exception 'a page with no document came back empty: it would open on a blank page';
  end if;
  if (v_live #>> '{both,path}') is distinct from '/hands/' then
    raise exception 'the document lost the address: %', coalesce(v_live #>> '{both,path}', '(nothing)');
  end if;
  if coalesce(v_live #>> '{en,title}', '') = '' then raise exception 'the document lost the row''s title'; end if;
  if jsonb_typeof(v_live #> '{en,blocks}') <> 'array' then raise exception 'the blocks are not a list: %', v_live #> '{en,blocks}'; end if;
  if jsonb_array_length(v_live #> '{en,blocks}') <> 0 then raise exception 'the fallback invented blocks for a page nobody wrote'; end if;
  -- and it saves at its own number: the draft carries the address, and the number is the row's
  v_saved := public.shop_doc_save('page', v_no::text, v_live, 0);
  if (v_saved ->> 'version') is null then raise exception 'the save answered nothing: %', v_saved; end if;
  reset role;
  if (select draft #>> '{both,path}' from public.shop_docs where kind = 'page' and key = v_no::text) <> '/hands/' then
    raise exception 'the draft does not carry the address it was opened at';
  end if;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  -- 23.1 again, from the panel's own door: «انشر» on a document must write the page itself (shop_publish looks for
  -- shop_put_page(key, doc) — without that hook the document goes live and sf_pages is never written). The proof is a
  -- title that only the publish can carry to the page: the row already exists, so counting rows proves nothing.
  reset role;
  select version into v_ver from public.shop_docs where kind = 'page' and key = v_no::text;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_saved := public.shop_doc_save('page', v_no::text, jsonb_set(v_live, '{en,title}', to_jsonb('Art Craft — نشر'::text), true), v_ver);
  if (v_saved ->> 'version') is null then raise exception 'the second save answered nothing: %', v_saved; end if;
  reset role;
  select version into v_ver from public.shop_docs where kind = 'page' and key = v_no::text;
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_saved := public.shop_publish('page', v_no::text, v_ver, 'نشر من المركّب');
  if (v_saved ->> 'version') is null then raise exception 'the publish answered nothing: %', v_saved; end if;
  reset role;
  if (select title from public.sf_pages where ref = v_no and lang = 'en') is distinct from 'Art Craft — نشر' then
    raise exception 'the panel published the document and the page still says %', coalesce((select title from public.sf_pages where ref = v_no and lang = 'en'), '(nothing)');
  end if;
  raise notice '23.9 ok — a page with no document opens at its own address (% · %) and the panel''s own publish writes the page', v_no, v_live #>> '{en,title}';
end $$;


-- 23.4 · 23.6: what a page refuses. A script in the words is not text, and a picture from another site is not ours.
do $$
declare v_doc jsonb; bad jsonb; v_no bigint;
begin
  reset role;
  select coalesce(max(ref), 900) + 1 into v_no from public.sf_pages where lang = 'en';
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  -- 23.4: the words of a block are text, and a value that is not text is refused — a pasted tag stays a character in the
  -- string (the page escapes it), and a structure that is not a string is refused here
  v_doc := jsonb_build_object('both', jsonb_build_object('path', '/script-test'),
    'en', jsonb_build_object('title', 'Script', 'blocks', jsonb_build_array(
      jsonb_build_object('kind', 'prose', 'rich', jsonb_build_object('html', '<p>hello</p><script>alert(1)</script>')))),
    'ar', '{}'::jsonb);
  bad := public.shop_doc_ok('page', v_doc);
  if bad is null then raise exception '23.4 — words that are not text were accepted'; end if;
  if (bad ->> 'why') <> 'not-text' then raise exception '23.4 — refused for the wrong reason: %', bad ->> 'why'; end if;
  if (bad #>> '{path}') <> 'en.blocks[0].rich' then raise exception '23.4 — refused at % instead of the block''s words', bad #>> '{path}'; end if;
  -- 23.6: a picture is a string, and one that is not a string is refused here; «ours only» is the shape's own rule
  -- (storefront/lib/doc-shapes.js `not-our-picture`, asserted in tests/domain/doc-shapes.test.mjs)
  v_doc := jsonb_build_object('both', jsonb_build_object('path', '/picture-test'),
    'en', jsonb_build_object('title', 'Picture', 'blocks', jsonb_build_array(
      jsonb_build_object('kind', 'imagine', 'pic', jsonb_build_object('src', 'https://elsewhere.example/x.webp')))),
    'ar', '{}'::jsonb);
  bad := public.shop_doc_ok('page', v_doc);
  if bad is null then raise exception '23.6 — a picture that is not a string was accepted'; end if;
  if (bad #>> '{path}') <> 'en.blocks[0].pic' then raise exception '23.6 — refused at % instead of the picture', bad #>> '{path}'; end if;
  raise notice '23.4 · 23.6 ok — the words of a block are text (refused at %), and a picture is a string (refused at %)', 'en.blocks[0].rich', bad #>> '{path}';
end $$;


-- 23.7: a private code never comes out of the read the page and the preview share — and the document never stores a code
-- at all, so a code made private after publishing cannot stay on the page through an old copy of it.
do $$
declare v jsonb; v_ok boolean;
begin
  reset role;
  insert into public.shop_coupons (code, kind, amount, is_public, is_on, note) values
    ('PUBLIC10', 'percent', 10, true, true, 'خصم 10%'),
    ('SECRET90', 'percent', 90, false, true, 'كود خاص')
  on conflict (code) do update set is_public = excluded.is_public, is_on = excluded.is_on;
  v := public.shop_public_codes(40);
  if not exists (select 1 from jsonb_array_elements(v) e where e ->> 'code' = 'PUBLIC10') then
    raise exception '23.7 — a public code did not come out of the read: %', v;
  end if;
  if exists (select 1 from jsonb_array_elements(v) e where e ->> 'code' = 'SECRET90') then
    raise exception '23.7 — a private code came out of the read: %', v;
  end if;
  -- the same code, made private after it was public, disappears with it
  update public.shop_coupons set is_public = false where code = 'PUBLIC10';
  v := public.shop_public_codes(40);
  if exists (select 1 from jsonb_array_elements(v) e where e ->> 'code' = 'PUBLIC10') then
    raise exception '23.7 — a code made private is still in the read: %', v;
  end if;
  -- and the document cannot carry codes: the block's shape has no such field, so a stored copy is refused
  perform pg_temp.as_member('00000000-0000-4000-8000-0000000425a1');
  v_ok := public.shop_doc_ok('page', jsonb_build_object('both', jsonb_build_object('path', '/codes'),
    'en', jsonb_build_object('title', 'Codes', 'blocks', jsonb_build_array(
      jsonb_build_object('kind', 'coupons', 'codes', jsonb_build_array(jsonb_build_object('code', 'SECRET90'))))),
    'ar', '{}'::jsonb)) is not null;
  if not v_ok then raise exception '23.7 — a document was allowed to store coupon codes'; end if;
  raise notice '23.7 ok — a private code never comes out of the read (and one made private disappears), and a document cannot store a code at all';
end $$;


-- 23.7 (المعاينة): نفس الأكواد اللي الصفحة بتشوفها، والخاص مايظهرش — بلوك فاضي في المعاينة معناه بلوك مكسور في نظر اللي بيكتبه
do $$
declare v_tok text; v jsonb;
begin
  reset role;
  update public.shop_coupons set is_public = true where code = 'PUBLIC10';
  insert into public.shop_coupons (code, kind, amount, is_public, is_on) values ('SECRET90', 'percent', 90, false, true)
  on conflict (code) do update set is_public = false;
  v_tok := public.shop_preview_open() ->> 'token';
  if v_tok is null then raise exception 'no preview token'; end if;
  v := public.sf_preview(v_tok, jsonb_build_object('read', 'shop_public_codes', 'args', jsonb_build_object('most', 40)));
  if v is null then raise exception '23.7 — the preview answered nothing for the codes read'; end if;
  if not exists (select 1 from jsonb_array_elements(v) e where e ->> 'code' = 'PUBLIC10') then
    raise exception '23.7 — the preview shows no codes while the page does: %', v;
  end if;
  if exists (select 1 from jsonb_array_elements(v) e where e ->> 'code' = 'SECRET90') then
    raise exception '23.7 — the preview shows a private code: %', v;
  end if;
  raise notice '23.7 (preview) ok — the preview shows the page''s public code and none of the private one';
end $$;

rollback;
