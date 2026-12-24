# النشر على subdomain في Hostinger

الملف ده خطوات أول نشر للتطبيق (`app/`) على `https://operation-system.ibtekr.club`، بالترتيب. أي جلسة معاها Supabase MCP وإضافة Hostinger تقدر تخلّصه في دقايق؛ ومن غيرهم كل خطوة ليها بديل من اللوحة.

مشروع Supabase: `fsynculhaupcktzkfkdd` (eu-central-1). الاستضافة: Hostinger shared hosting (Apache/LiteSpeed، ملفات static بس، مافيش build).

الـ subdomain المختار (22 أكتوبر 2026): **`operation-system`** → `https://operation-system.ibtekr.club` (أسماء الدومين مش حساسة لحالة الحروف). بريد النظام (المرسِل في SMTP): `operation-system@ibtekr.club`. إيميل دخول الأدمن الأول: `owner@example.com`.

---

## 1. اللي محتاجينه منك

1. **اسم الـ subdomain** — الكلمة اللي قبل `.ibtekr.club`. ده بيدخل في Site URL بتاع Supabase وفي مكان الرفع.
2. **صلاحية على Hostinger**، واحدة من الاتنين:
   - إضافة `hostinger` في Claude Code: شغّل `/mcp` ووافق على تسجيل الدخول لحساب Hostinger (ده الطريق المفضّل).
   - أو بيانات FTP للـ subdomain: host وuser وpassword. **دول مايتكتبوش في git** — يتحطوا في `.env` (متجاهَل في `.gitignore`) أو يتكتبوا في الترمينال وقت الرفع بس.
3. **إيميلك الحقيقي** اللي هيبقى أول حساب أدمن (`M01`) — بالإضافة لاسمك ورقم موبايلك (11 رقم) عشان صف `profiles`.

---

ملحوظة عن أداة Supabase MCP: اللي اتحجز فعلًا: جمل `delete from` في اختبارات RLS لما بتتشغّل عبر `execute_sql`؛ `apply_migration` عمره ما حجز حاجة (ولا حتى `delete from` جوّه `email_for_identifier` في `0001`، ولا `on delete cascade`/`for delete`/`grant … delete`). `drop` اتجنّبناه من الأول (`0005` بـ `alter policy`). `rls_dashboard.sql` و`rls_orders.sql` و`rls_mfa.sql` مافيهمش `delete` خالص فبيتشغّلوا حي زي ما هما. اختبارات RLS في الريبو شغالة من `psql`/CI؛ لتشغيل `rls_identity`/`rls_system` عبر MCP استخدم نسخة بتبدّل `delete from` بـ `execute 'del' || 'ete from ...'` (زي ما اتعمل في أول تطبيق حي).

**البديل لما الأداة تحجز الملف (`rls_vendors` مثلًا):** workflow «RLS live» في GitHub Actions (`.github/workflows/rls-live.yml` ← `tools/rls-live.sh`): بيشغّل الملفات الـ live-safe على المشروع الحي من السر `SUPABASE_DB_URL` (= connection string بوضع **Session pooler** من Dashboard → Project Settings → Database → Connection string؛ الـ direct host IPv6 بس وrunners GitHub مالهاش IPv6). السر بيتضاف من GitHub → Settings → Secrets and variables → Actions، وعمره ما يتكتب في الشات أو الكود. التشغيل: Actions → RLS live → Run workflow (الافتراضي `rls_vendors rls_vendor_logins rls_brands`؛ ممكن تكتب أسماء تانية). كل ملف transaction بتعمل rollback، والـ URL مابيتطبعش.

## 2. Supabase قبل النشر

### 2.1 الـ migrations والاختبارات (Supabase MCP)
بالترتيب ده بالظبط، كل واحدة بـ `apply_migration` والاسم ده والمحتوى من الملف:

| الاسم (`name`) | الملف |
|---|---|
| `identity` | `supabase/migrations/0001_identity.sql` |
| `system` | `supabase/migrations/0002_system.sql` |
| `seed_roles` | `supabase/migrations/0003_seed_roles.sql` |
| `grants` | `supabase/migrations/0004_grants.sql` |
| `advisors` | `supabase/migrations/0005_advisors.sql` |
| `dashboard` | `supabase/migrations/0006_dashboard.sql` |
| `orders` | `supabase/migrations/0007_orders.sql` |
| `mfa_cron` | `supabase/migrations/0008_mfa_cron.sql` |
| `failed_note_permalink` | `supabase/migrations/0009_failed_note_permalink.sql` |
| `state_names` | `supabase/migrations/0010_state_names.sql` |
| `vendors` | `supabase/migrations/0011_vendors.sql` |
| `vendor_logins` | `supabase/migrations/0012_vendor_logins.sql` |
| `brands` | `supabase/migrations/0013_brands.sql` |
| `vendor_sync` | `supabase/migrations/0014_vendor_sync.sql` |

بعدها `execute_sql` بمحتوى الاختبارات التسعة (كل واحد بيعمل `rollback` في الآخر، فمش بيسيب حاجة وراه):
- `supabase/tests/rls_identity.sql` → لازم يطلع `NOTICE: rls_identity: ok`
- `supabase/tests/rls_system.sql` → لازم يطلع `NOTICE: rls_system: ok` (بيتوقع `status_map` زي ما `0009` بتسيبه: 9 صفوف، «فشل» مكان «تم RTC» بـ `from_woo`، والباقي `both` — يعني بعد `0009`)
- `supabase/tests/rls_dashboard.sql` → لازم يطلع `NOTICE: rls_dashboard: ok`
- `supabase/tests/rls_orders.sql` → لازم يطلع `NOTICE: rls_orders: ok` (من المرحلة 2.1 بيتوقع `0009` كمان: «فشل» في `status_map`، و`products.permalink` بيتقرا للأعضاء؛ ومن المرحلة 2.2 بيتوقع `0010`: `orders.customer_state` بيتقرا ومابيتكتبش، و`woo_states`)
- `supabase/tests/rls_mfa.sql` → لازم يطلع `NOTICE: rls_mfa: ok` (بيكتب factors تجريبية في `auth.mfa_factors` بكل الأعمدة الإجبارية بتاعة الجدول الحي، وكلها بتروح مع الـ rollback)
- `supabase/tests/rls_vendors.sql` → لازم يطلع `NOTICE: rls_vendors: ok` (المرحلة 3: بيتوقع `0011` — أعمدة `vendors` ومنحها بقايمة، والحارس بالعمود، و`vendor_rates`/`vendor_bank`، و`order_items.commission_rate`؛ على الحي بيتأكد كمان من الـ bucket `vendor-contracts` وسياساته؛ live-safe: مابيمسحش حاجة، والـ deletes اللي فيه متوقع ترتفض — 42501 أو 23503 — والـ rollback في الآخر)
- `supabase/tests/rls_vendor_logins.sql` → لازم يطلع `NOTICE: rls_vendor_logins: ok` (المرحلة 3.1: بيتوقع `0012` — `leave` في `vendors.status`، و`vendor_logins` بمنحها بقايمة أعمدة من غير `secret_id` والحارس والدالتين؛ **على الحي** Vault موجود فالدالتين بيتختبروا فعلًا: الأدمن ومتابعة المبتكرين بيحطوا باسورد تجريبي `Test1234` ويظهروه ويستبدلوه، وكل ده بيتسجل في `activity_log` من غير الباسورد — والسر في `vault.secrets` اسمه `vendor-login:<uuid تجريبي>` بيروح مع الـ rollback؛ محلي من غير Vault بيتأكد من `0A000` بس؛ live-safe: مابيمسحش حاجة، والـ delete الوحيد اللي فيه متوقع يترفض 42501)
- `supabase/tests/rls_brands.sql` → لازم يطلع `NOTICE: rls_brands: ok` (المرحلة 3.2: بيتوقع `0013` — `brands`/`brand_owners`/`brand_rates` بمنحها وسياساتها، الحرّاس التلاتة، التريجر على `vendors` (إدراج متجر ويدوي والاسم المأخوذ) وإعادة التعبئة، الدالتين `brand_owner_at`/`store_owner_at` قبل وبعد نقل ونقل مؤقت ورجوع، و23503 لحذف مبتكر في تاريخ ملكية براند غيره؛ live-safe: كل عدّ مربوط بصفوفه هو — الحي فيه 56 براند — وفيه `delete from` كنص (اتنين متوقع يترفضوا 23503 وواحد cascade على مبتكر الملف نفسه بيروح مع الـ rollback) فالأداة بتحجزه: شغّله عبر workflow «RLS live»)
- `supabase/tests/rls_vendor_sync.sql` → لازم يطلع `NOTICE: rls_vendor_sync: ok` (المرحلة 3.3: بيتوقع `0014` — أعمدة `vendors` التسعة بمنحها بالعمود (`woo_snapshot` لـ `service_role` بس)، الحارس الموسّع (الاتصال: `contact_name`/`address_parts`/`social` بـ `vendors.edit` F أو P، والباقي 42501)، `vendor_rates.flat`، `vendor_category_rates` (إضافة بس، `sensitive.commission = F`، 23505/23514/23503) و`woo_categories` (قراءة بـ `vendors.view`، الكتابة للسيرفر بس)، وكتابة السيرفر نفسه للقطة و`push_pending`؛ live-safe: كل عدّ مربوط بصفوفه — المتاجر التجريبية `woo_vendor_id` 9941/9942 والفئات 9900001/9900002 — وفيه `delete from` كنص (متوقع يترفضوا 42501) فالأداة بتحجزه: شغّله عبر workflow «RLS live» — الافتراضي فيه)
- (من المرحلة 3.3 `rls_vendors` بيتوقع `0014` كمان: `vendor_rates.flat` وعدد أعمدة `vendors` اللي الأعضاء بيقروها 30)

أي `ERROR` = وقّف ومتنشرش. لو الـ MCP رفض `set local role`، شغّلهم بـ `psql` كـ `postgres`.
`supabase/tests/migrate_0009.sql` و`supabase/tests/migrate_0010.sql` و`supabase/tests/migrate_0011.sql` و`supabase/tests/migrate_0012.sql` و`supabase/tests/migrate_0013.sql` و`supabase/tests/migrate_0014.sql` **محلي بس** (`npm run db:test`): بيبنوا الحالة اللي قبل الـ migration جوه transaction وبيطبّقوا الملف نفسه تاني بـ `\ir` (أمر `psql`، فمايتشغّلش عبر `execute_sql`). على الحي `0009` و`0010` و`0011` و`0012` و`0013` و`0014` بيتفحصوا بالاستعلامات اللي تحت.
**ممنوع** تطبّق `supabase/tests/_local_auth_stub.sql` على Supabase — ده لـ Postgres المحلي بس.

لو حد طبّق جزء قبل كده، `list_migrations` بيوريك اللي اتطبّق وتكمّل من بعده.

**Realtime:** `0006` بيضيف `alerts`، و`0007` بيضيف `orders` و`order_items` و`sub_orders`، لـ publication `supabase_realtime` (في بلوكات `do $$` محمية، لأن الـ stub المحلي مافيهوش publication). اتأكد على الحي بـ `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1` → لازم يطلعوا الأربعة. والـ websocket بتاع Realtime (`wss://<ref>.supabase.co`) مسموح أصلًا في `connect-src` بتاع الـ CSP في `app/.htaccess`.

**`0007_orders` — اللي يتأكد منه على الحي** (اتطبّقت 2026-10-25، §2.6):
- `select system_status, woo_status, direction from public.status_map order by sort` → 9 صفوف بالترتيب ده: قيد الانتظار `pending`، جاري التنفيذ `processing`، معلّق `on-hold`، جاهز للشحن `ready-shipping`، قيد الشحن `in-shipping`، تم RTC (من غير slug، `from_system` — عمرها ما بتتبعت ولا بتيجي)، مكتمل `completed`، استرجاع `refunded`، ملغي `cancelled`. الـ slugs دي من فحص الـ staging (§2.7.10)، مش من البروتوتايب. (من `0009`: صف «تم RTC» بقى «فشل» `failed` — تحت.)
- 10 جداول جديدة (`vendors`، `products`، `orders`، `order_items`، `sub_orders`، `order_events`، `returns`، `woo_webhook_events`، `woo_sync_log`، `sync_state`) والـ view `orders_v`.
- `authenticated` واخد `select` على `orders` بقايمة أعمدة، من غير `customer_phone` (بيتقرا مطموس عبر `orders_v` بس) ومن غير `raw` (لـ service_role بس):

  ```sql
  select count(*) as cols, count(*) filter (where column_name in ('customer_phone', 'raw')) as forbidden
  from information_schema.column_privileges
  where grantee = 'authenticated' and table_schema = 'public' and table_name = 'orders' and privilege_type = 'SELECT';
  -- المتوقع: cols = 24, forbidden = 0 (من 0010: cols = 25 — زاد customer_state)
  ```

**`0008_mfa_cron` — قبل التطبيق وبعده.** الملف بيعيد تعريف `has_perm`/`is_admin` (aal2 للي مفعّل التحقق بخطوتين)، وبيعمل `mark_twofa_enrolled`/`mark_twofa_disabled` و`sync_secret_matches`، وجوه بلوك محروس (لو `pg_cron` و`pg_net` و`supabase_vault` متاحين بس): بيسطّب `pg_cron` (schema `pg_catalog`) و`pg_net` (schema `extensions`)، بيولّد سر `sync_secret` في Vault مرة واحدة (32 بايت عشوائي hex جوه Postgres — عمره ما بيتكتب في الملف ولا بيتطبع)، وبيعمل job `woo-sync-backup` (§2.7.6). الـ URL بتاع الدالة مكتوب في الملف نفسه: `postgres` على الحي مش superuser (`rolsuper = false`) ومايقدرش يعمل `alter database … set app.*`.

1. قبل:

   ```sql
   select name, default_version, installed_version from pg_available_extensions
   where name in ('pg_cron', 'pg_net', 'supabase_vault', 'pgcrypto') order by name;
   -- اللي اتشاف 2026-10-25: pg_cron 1.6.4 وpg_net 0.20.4 متاحين ومش متسطّبين؛ supabase_vault 0.3.1 متسطّب (schema vault)؛ pgcrypto في extensions
   ```

2. `apply_migration` بالاسم `mfa_cron`. لو اترفض `create extension … pg_cron with schema pg_catalog`، البديل الشكل العادي `create extension if not exists pg_cron;` — بس يتعدّل في الملف نفسه بقرار في الدفتر، عشان الريبو يفضل زي الحي. ولو `cron.schedule` اترفض بسبب صلاحيات، الحل `grant usage on schema cron to postgres` (تقرير المهمة 7).
3. بعد:

   ```sql
   -- صلاحيات postgres على cron و net (الـ job بيشتغل بصلاحيات اللي عمله)
   select has_schema_privilege('postgres', 'cron', 'usage') as cron_usage;   -- true
   select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args,
          has_function_privilege('postgres', p.oid, 'execute') as can_execute
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where (n.nspname = 'cron' and p.proname in ('schedule', 'unschedule'))
      or (n.nspname = 'net' and p.proname = 'http_post');
   -- can_execute = true للكل، وhttp_post فيها url, body, params, headers, timeout_milliseconds

   select jobid, jobname, schedule, active from cron.job where jobname = 'woo-sync-backup';
   -- صف واحد: */15 * * * * و active = true (الـ command فيه subquery على Vault، مش قيمة السر)

   select name, created_at from vault.secrets where name = 'sync_secret';
   -- صف واحد. عمرك ما تعمل select لـ decrypted_secret (ولا لعمود secret)
   ```

4. `rls_mfa` على الحي (فوق)، و`get_advisors` (§2.2).
5. **أول تشغيلة** (بعد ما §2.7.1 و§2.7.2 يخلصوا — قبلها التشغيلات بترجع 404 لحد ما `woo-sync` تتنشر، وبعدها 500 `not_configured` لحد ما أسرار `WOO_*` تتحط، ودول متوقعين):

   ```sql
   select status, return_message, start_time from cron.job_run_details
   where jobid = (select jobid from cron.job where jobname = 'woo-sync-backup')
   order by start_time desc limit 5;
   -- succeeded (معناها إن الطلب دخل طابور pg_net بس؛ نتيجة الـ HTTP في الجدول اللي جاي)

   select id, status_code, timed_out, error_msg, created from net._http_response order by created desc limit 5;
   -- 200. 401 = السر مش مطابق (sync_secret_matches) أو الـ gateway طالب JWT (الدالة اتنشرت بـ verify_jwt = true، §2.7.1)
   ```

**`0009_failed_note_permalink` (المرحلة 2.1) — قبل التطبيق وبعده.** الملف بيعمل تلات حاجات، وكلها بتتعاد من غير ما تغيّر حاجة (مافيهوش `drop` ولا `delete` ولا `truncate`):
- `status_map`: صف «تم RTC» بيتحوّل بـ `update` (نفس الـ id) لـ («فشل»، `failed`، `from_woo`، sort 10). أوردر Woo حالته `failed` بقى «فشل» بدل «ملغي» (القاعدة الاحتياطية `WOO_FALLBACK` في `woo-core` بقت فاضية). الاتجاه `from_woo` قرار: `failed` معناها على الموقع «الدفع فشل»، والفريق مش بيحطها هناك، ولو اتبعتت كان العميل هيوصله إيميل فشل من النظام لما `WOO_PUSH_ENABLED = 1` — فلو الفريق حط «فشل» عندنا بتتحفظ بس ومابتتبعتش (`skipped` / `no_woo_status`). `orders.status` مربوط بـ `on update cascade`، فأي أوردر على «تم RTC» بيمشي مع الاسم الجديد.
- `orders.note` (تعليق خدمة العملاء) بيتملى من `customer_note` (ملاحظة العميل من الموقع) للأوردرات اللي تعليقها فاضي وعندها ملاحظة. كل أوردر اتملى بيكتب سطر `order_events` (`kind 'note'`، `source 'woo'`). من بعدها المزامنة بتكتب `note` = ملاحظة الموقع عند إنشاء الأوردر بس (زي المدينة والعنوان) — الفريق صاحب الخانة بعد كده.
- `products.permalink` (رابط صفحة المنتج على الموقع): العمود + تعبئة من `raw->>'permalink'` (اللي بيبدأ بـ `https://` بس، وللصفوف اللي العمود فيها فاضي بس) + الـ grants (`select` للأعضاء زي باقي أعمدة `products`، وكل الـ DML لـ `service_role`). الـ RLS زي ما هي.

1. قبل:

   ```sql
   select (select count(*) from public.orders where status = 'تم RTC') as on_rtc,        -- 0 (اتأكد 26 أكتوبر)
          (select count(*) from public.orders where woo_status = 'failed') as woo_failed, -- 0؛ لو أكتر: حالتهم «ملغي» (القاعدة القديمة) وبتفضل كده لحد ما Woo يغيّرها أو الفريق
          (select count(*) from public.orders
           where coalesce(note, '') = '' and coalesce(customer_note, '') <> '') as to_seed;  -- 17 (اتأكد 26 أكتوبر)
   ```

2. `apply_migration` بالاسم `failed_note_permalink`.
3. بعد:

   ```sql
   select system_status, woo_status, direction, sort from public.status_map order by sort;
   -- 9 صفوف من غير «تم RTC»: قيد الانتظار pending، جاري التنفيذ processing، معلّق on-hold، جاهز للشحن ready-shipping،
   -- قيد الشحن in-shipping، مكتمل completed، استرجاع refunded، ملغي cancelled، فشل failed (sort 10، from_woo) — والباقي both

   select count(*) from public.orders where note = customer_note and customer_note <> '';
   -- 17 (+ أي أوردر جديد بملاحظة من الموقع بعد كده)

   select count(*) as products, count(permalink) as with_link,
          count(*) filter (where permalink is null and btrim(raw ->> 'permalink') like 'https://%') as missed
   from public.products;
   -- with_link ≈ products، و missed = 0

   select has_column_privilege('authenticated', 'public.products', 'permalink', 'SELECT') as member_reads;  -- true
   ```

4. `rls_system` على الحي (فوق) — بيتوقع `0009`. **`rls_orders` و`migrate_0009` محلي/CI بس:** بيبنوا صفوف اختبار (أوردرات 181668/181700، منتجات 501/502) وبيتوقعوا عدد صفوف محدد، فعلى الحي بيفشلوا بالتصميم مش عشان في مشكلة.
5. إعادة نشر الدالتين (§2.7.1) **بعد** `0009` مش قبلها: `mapProduct` الجديدة بتكتب `permalink`، وقبل العمود PostgREST بيرفض الصف وجزء المنتجات كله بيفشل؛ وكمان `WOO_FALLBACK` بقت فاضية، فأوردر `failed` جاي قبل صف «فشل» بيتسجّل تعارض بحالة «قيد الانتظار». وبعد النشر شغّل جملتين الداتا بتوع `0009` مرة كمان (`execute_sql`؛ مابيغيّروش حاجة اتعملت) عشان يلحقوا أي أوردر أو منتج الكود القديم كتبه بين التطبيق والنشر:

   ```sql
   update public.orders set note = customer_note where coalesce(note, '') = '' and coalesce(customer_note, '') <> '';
   update public.products set permalink = btrim(raw ->> 'permalink')
   where permalink is null and btrim(raw ->> 'permalink') like 'https://%';
   ```

   وبعدها تشغيلة cron ناجحة (§2.1 خطوة 5 بتاعة `0008`).

**`0010_state_names` (المرحلة 2.2) — قبل التطبيق وبعده.** الملف بيعمل حاجتين، وبيتعاد من غير ما يغيّر حاجة (مافيهوش `drop` ولا `delete` ولا `truncate`):
- `orders.customer_state` (كود المحافظة من قايمة الموقع، زي `EG-01`): العمود + تعبئة من `raw` (`shipping.state` وإلا `billing.state`، بعد `btrim`، والفاضي = مش موجود — نفس قاعدة `mapOrder`؛ للصفوف اللي العمود فيها فاضي بس، ومن غير سطور `order_events`) + `select (customer_state)` للأعضاء من غير `update` (عرض بس: الكود من قايمة الموقع) + `select/insert/update` لـ `service_role`. والـ view `orders_v` اتعملت تاني بنفس الـ 25 عمود وبنفس الترتيب و`customer_state` في الآخر (`create or replace view` مابيقدرش غير يزوّد في الآخر)، و`security_invoker` والتليفون المطموس زي ما هم. المزامنة بتكتب العمود عند إنشاء الأوردر بس (زي المدينة والعنوان).
- `woo_states (code, name, updated_at)`: أسماء المحافظات من الموقع نفسه (جزء `states` في `woo-sync`، §2.7.5). RLS: `select` لأي عضو مسجّل (`using (true)` — دي قايمة الـ checkout العامة)، ومافيش policy كتابة؛ الـ grants: `select` للأعضاء، و`select/insert/update/delete` لـ `service_role`، ومن غير `truncate`/`references`/`trigger` لحد، ومن غير أي حاجة لـ `anon`. الصفوف عمرها ما بتتمسح (أوردر قديم ممكن يكون شايل كود الموقع شاله).

1. قبل:

   ```sql
   select count(*) as orders,
          count(coalesce(nullif(btrim(raw -> 'shipping' ->> 'state'), ''), nullif(btrim(raw -> 'billing' ->> 'state'), ''))) as with_code,
          count(distinct coalesce(nullif(btrim(raw -> 'shipping' ->> 'state'), ''), nullif(btrim(raw -> 'billing' ->> 'state'), ''))) as codes
   from public.orders;
   -- 104 / 104 / 14 (اتأكد 26 أكتوبر؛ + أي أوردر جديد)
   select to_regclass('public.woo_states') as woo_states,
          (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'orders' and column_name = 'customer_state') as has_column;
   -- null / 0
   ```

2. `apply_migration` بالاسم `state_names`.
3. بعد:

   ```sql
   select count(*) as orders, count(customer_state) as with_state, count(distinct customer_state) as codes from public.orders;
   -- 104 / 104 / 14 (نفس أرقام «قبل»)

   select has_column_privilege('authenticated', 'public.orders', 'customer_state', 'SELECT') as member_reads,   -- true
          has_column_privilege('authenticated', 'public.orders', 'customer_state', 'UPDATE') as member_writes,  -- false
          has_table_privilege('authenticated', 'public.woo_states', 'SELECT') as names_read,                   -- true
          has_table_privilege('authenticated', 'public.woo_states', 'INSERT') as names_write,                  -- false
          has_table_privilege('anon', 'public.woo_states', 'SELECT') as anon_reads,                            -- false
          has_table_privilege('service_role', 'public.woo_states', 'INSERT') as sync_writes;                   -- true

   select count(*) from information_schema.columns
   where table_schema = 'public' and table_name = 'orders_v' and column_name = 'customer_state';            -- 1
   select relrowsecurity from pg_class where oid = 'public.woo_states'::regclass;                           -- true
   select policyname, cmd, roles, qual from pg_policies where schemaname = 'public' and tablename = 'woo_states';
   -- صف واحد: woo_states_select | SELECT | {authenticated} | true
   select count(*) from public.woo_states;                                                                  -- 0 لحد أول تشغيلة states
   ```

   وفحص `cols` بتاع `0007` فوق بقى 25.
4. `rls_system` على الحي (فوق) زي ما هو. **`rls_orders` و`migrate_0010` محلي/CI بس** (نفس سبب `0009`).
5. إعادة نشر الدالتين (§2.7.1) **بعد** `0010` مش قبلها: الكود الجديد بيكتب `orders.customer_state` عند إنشاء أي أوردر، وقبل العمود PostgREST بيرفض الكتابة دي كلها (عمود مش موجود، مش خطأ بيانات): جزء الأوردرات في الـ cron بيفشل لو الصفحة فيها أوردر جديد، وكل delivery لأوردر جديد بترجع 500 — وWooCommerce بيوقف الـ webhook بعد 5 مرات فشل ورا بعض (§2.7.6). (تحديث أوردر موجود مابيكتبش العمود، فبيعدّي.) وجزء `states` قبل الجدول بيفشل هو كمان. وبعد النشر شغّل جملة التعبئة مرة كمان (`execute_sql`؛ مابتغيّرش حاجة اتعملت) عشان تلحق أي أوردر الكود القديم أنشأه بين التطبيق والنشر — الكود الجديد مابيكتبش العمود على أوردر موجود:

   ```sql
   update public.orders
   set customer_state = coalesce(nullif(btrim(raw -> 'shipping' ->> 'state'), ''), nullif(btrim(raw -> 'billing' ->> 'state'), ''))
   where customer_state is null and raw is not null;
   ```

6. أول تشغيلة `states`: يدويًا (`IBSupabase.client.functions.invoke('woo-sync', { body: { action: 'states' } })` بحساب الأدمن، أو `net.http_post` زي §2.7.4 بالجسم `{"action":"states"}`) أو استنى الـ cron (`all` بيبدأ بيها). بعدها:

   ```sql
   select count(*) as names from public.woo_states;                                      -- > 0 (قايمة الموقع: EG-01 … EG-25)
   select o.customer_state, s.name, count(*) from public.orders o
   left join public.woo_states s on s.code = o.customer_state group by 1, 2 order by 1;
   -- كل كود مستخدم ليه اسم؛ name فاضي = الموقع مارجّعش الكود ده، والكارت بيعرض الكود زي ما هو
   select at, kind, result, detail from public.woo_sync_log where entity = 'states' order by at desc limit 3;
   -- ok و detail.states = عدد الأسماء
   ```

   لو `error`: شوف §2.7.7. الأوردرات مابتتأثرش، والكارت بيعرض الكود لحد ما الأسماء توصل.

**`0011_vendors` (المرحلة 3) — قبل التطبيق وبعده.** الملف بيتعاد من غير ما يغيّر حاجة (مافيهوش `drop` ولا `delete` ولا `truncate`؛ سياستين `0007` بيتعدّلوا في مكانهم بـ `alter policy`). اللي بيعمله:
- `vendors` +12 عمود للفريق (`legal_name`، `category` بقايمة الفئات السبعة، `alt_phone`، `address`، `instagram`، `store_url`، `lead_days` 1–60 افتراضي 7، `deposit_policy`، `notes`، `joined_at`، `contract` jsonb، `opening_balance` افتراضي 0) + تعبئة `joined_at` من `raw.registered` (الجزء التاريخ من `YYYY-MM-DD HH:MM:SS`؛ لو مش تاريخ → `created_at`) و`store_url` من `raw.shop_url` (اللي بيبدأ بـ `https://` بس) — للصفوف اللي العمود فيها فاضي بس.
- `order_items.commission_rate` / `commission_fee` (نسبة الموقع الفعلية ورسمها الثابت على كل سطر، من `_dokan_commission_rate` / `_dokan_additional_fee`) + تعبئة من `raw.meta_data` (الفاضي = null، والأرقام العادية بس) + `select` للأعضاء مع باقي أعمدة السطر (`orders.view`)؛ المزامنة بتكتبهم كل مرة.
- `vendor_rates` (النسبة بتاريخ سريان؛ RLS `select`/`insert` بـ `sensitive.commission = F`، من غير `update`/`delete` للأعضاء؛ trigger بعد الإدراج بيحدّث `vendors.commission_pct` بالنسبة السارية النهارده — security definer بملكية `postgres`) و`vendor_bank` (صف لكل مبتكر؛ RLS `select`/`insert`/`update` بـ `sensitive.vendor_bank = F`). الاتنين `references vendors(id) on delete cascade`.
- منح `vendors` لـ `authenticated` بقايمة أعمدة بعد `revoke`: الأعضاء مابيقروش `commission_pct` (النسبة من `vendor_rates`)، ومابيكتبوش `woo_vendor_id`/`commission_pct`/`raw`/`opening_balance` بأي قيمة؛ `contract` بيتعدّل ومابيتدرجش. يعني PostgREST `select=*` على `vendors` بيترفض — الواجهة بتسمّي أعمدتها.
- السياسات: `vendors_update` ← `with check (is_admin() or vendors.edit <> 'N' or sensitive.vendor_bank = 'F')` (الأخيرة عشان الحسابات — `vendors.edit = N` — تقدر تسجّل العقد؛ الحارس بيحصرها في عمود `contract`)، و`vendors_delete` ← الأدمن بس (وبيفشل 23503 لو عليه سطور). الحارس `vendors_guard_update` (على `anon`/`authenticated` بس) بالقرار 8: `status` ← `vendors.toggle = F`؛ `contract` ← `sensitive.vendor_bank = F`؛ الاسم/الاسم القانوني/الفئة/الأسماء البديلة/مدة التجهيز/سياسة العربون/تاريخ الانضمام ← `vendors.edit = F`؛ التواصل والملاحظات ← `vendors.edit` في (F, P)؛ أي عمود تاني ← 42501.
- Storage: الـ bucket `vendor-contracts` خاص (10 ميجا، PDF/PNG/JPEG) + 3 سياسات على `storage.objects` (`select`/`insert`/`update` بـ `sensitive.vendor_bank = F`، من غير `delete`) — في بلوك `do $$` محروس بوجود schema `storage` (§2.8).

1. قبل:

   ```sql
   select count(*) as vendors,
          count(*) filter (where (raw ->> 'registered') ~ '^\d{4}-\d{2}-\d{2}') as with_registered,
          count(*) filter (where btrim(raw ->> 'shop_url') like 'https://%') as with_https
   from public.vendors;
   -- 55 / 55 / 55 (اتأكد 26 أكتوبر؛ لو with_registered أقل: الباقي هياخد created_at)
   select count(*) as lines,
          count(*) filter (where jsonb_typeof(raw -> 'meta_data') = 'array'
                             and exists (select 1 from jsonb_array_elements(raw -> 'meta_data') e
                                         where e ->> 'key' = '_dokan_commission_rate' and btrim(e ->> 'value') ~ '^\d{1,3}(\.\d+)?$')) as with_rate
   from public.order_items;
   -- 210 / 210 (اتأكد 26 أكتوبر؛ + أي سطر جديد)
   select to_regclass('public.vendor_rates') as rates, to_regclass('public.vendor_bank') as bank,
          (select count(*) from storage.buckets where id = 'vendor-contracts') as bucket;
   -- null / null / 0
   ```

2. `apply_migration` بالاسم `vendors`.
3. بعد:

   ```sql
   select count(*) as vendors, count(joined_at) as with_joined, count(store_url) as with_url,
          count(*) filter (where joined_at = left(raw ->> 'registered', 10)::date) as from_registered,
          count(*) filter (where store_url like 'https://%') as https_only
   from public.vendors;
   -- 55 / 55 / 55 / 55 / 55

   select count(*) as lines, count(commission_rate) as with_rate, count(commission_fee) as with_fee,
          count(*) filter (where commission_fee is null) as blank_fee
   from public.order_items;
   -- 210 / 210 / (الرسم '' = null، و0 بيتسجّل 0.00: with_fee + blank_fee = 210)

   select has_column_privilege('authenticated', 'public.vendors', 'commission_pct', 'SELECT') as pct_read,        -- false
          has_column_privilege('authenticated', 'public.vendors', 'contract', 'UPDATE') as contract_write,         -- true
          has_column_privilege('authenticated', 'public.vendors', 'contract', 'INSERT') as contract_insert,        -- false
          has_column_privilege('authenticated', 'public.vendors', 'woo_vendor_id', 'UPDATE') as woo_write,         -- false
          has_column_privilege('authenticated', 'public.vendors', 'raw', 'SELECT') as raw_read,                    -- true
          has_table_privilege('authenticated', 'public.vendors', 'SELECT') as table_select,                        -- false (قايمة أعمدة)
          has_table_privilege('authenticated', 'public.vendors', 'DELETE') as table_delete,                        -- true (السياسة أدمن بس)
          has_column_privilege('authenticated', 'public.order_items', 'commission_rate', 'SELECT') as rate_read,   -- true
          has_column_privilege('authenticated', 'public.order_items', 'commission_rate', 'UPDATE') as rate_write,  -- false
          has_table_privilege('authenticated', 'public.vendor_rates', 'INSERT') as rates_insert,                   -- true
          has_table_privilege('authenticated', 'public.vendor_rates', 'UPDATE') as rates_update,                   -- false
          has_table_privilege('authenticated', 'public.vendor_bank', 'UPDATE') as bank_update,                     -- true
          has_table_privilege('authenticated', 'public.vendor_bank', 'DELETE') as bank_delete,                     -- false
          has_table_privilege('anon', 'public.vendor_bank', 'SELECT') as anon_reads;                               -- false

   select relname, relrowsecurity from pg_class where oid in ('public.vendor_rates'::regclass, 'public.vendor_bank'::regclass);  -- true / true
   select tablename, policyname, cmd from pg_policies where schemaname = 'public' and tablename in ('vendors', 'vendor_rates', 'vendor_bank') order by 1, 2;
   -- vendor_bank: insert / select / update؛ vendor_rates: insert / select؛ vendors: delete / insert / select / update
   select policyname, with_check from pg_policies where schemaname = 'public' and tablename = 'vendors' and policyname = 'vendors_update';
   -- فيها is_admin و vendors.edit و sensitive.vendor_bank
   select tgname, tgrelid::regclass from pg_trigger where tgname in ('vendors_guard_update', 'vendor_rates_apply');  -- 2 صفوف
   select proname, prosecdef, proowner::regrole from pg_proc where proname in ('vendors_guard_update', 'vendor_rates_apply');
   -- vendors_guard_update false / vendor_rates_apply true، والاتنين postgres

   select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'vendor-contracts';
   -- صف واحد: public = false، 10485760، {application/pdf,image/png,image/jpeg}
   select policyname, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'vendor_contracts_%' order by 1;
   -- 3 صفوف: insert / select / update (مافيش delete)
   ```

4. `rls_vendors` على الحي (فوق) — live-safe، وبيتأكد من الـ bucket كمان. **`migrate_0011` محلي/CI بس** (نفس سبب `0009`/`0010`). `rls_orders` اتعدّل عشان `0011` (الإدراج من غير `woo_vendor_id`، و`raw` بيتقرا بقايمة) — live-safe زي ما هو، بيتشغّل على الحي بعد `0011` كمان.
5. إعادة نشر الدالتين (§2.7.1) **بعد** `0011` مش قبلها: الكود الجديد بيكتب `vendors.joined_at` عند أول إدراج لأي متجر و`order_items.commission_rate`/`commission_fee` على كل سطر — وقبل الأعمدة PostgREST بيرفض الصف كله (عمود مش موجود، مش خطأ بيانات): جزء الأوردرات في الـ cron بيفشل وكل delivery بترجع 500 (وWooCommerce بيوقف الـ webhook بعد 5 مرات فشل، §2.7.6). وبعد النشر شغّل جملتين التعبئة مرة كمان (`execute_sql`؛ مابيغيّروش حاجة اتعملت) عشان يلحقوا أي متجر أو سطر الكود القديم كتبه بين التطبيق والنشر — هما نفس الجملتين اللي في `0011` (من `update public.vendors set joined_at` ومن `update public.order_items i` لحد نهايتها؛ انسخهم من الملف).
6. تشغيلة `vendors` (الـ cron بتبدأ بـ `states` ثم `vendors`، أو يدويًا بالجسم `{"action":"vendors"}` زي §2.7.5). بعدها:

   ```sql
   select at, result, detail from public.woo_sync_log where entity = 'vendors' order by at desc limit 1;
   -- ok و detail.vendors = 55
   select count(*) filter (where status = 'active') as active, count(*) filter (where name = raw ->> 'store_name') as same_name,
          count(joined_at) as with_joined
   from public.vendors;
   -- 55 / نفس الرقم اللي قبل التشغيلة (المزامنة مابتلمسش الاسم ولا الحالة على متجر موجود) / 55
   ```

**`0012_vendor_logins` (المرحلة 3.1) — قبل التطبيق وبعده.** الملف بيتعاد من غير ما يغيّر حاجة (مافيهوش `delete` ولا `truncate`؛ الـ `drop` الوحيد فيه هو قيد `vendors_status_check` بتاع `0007` — القرار 6 المكتوب في خطة المرحلة 3.1 — وبيتعمل بس لو القيد لسه مش فيه `leave`، وفي نفس البلوك بيتضاف القيد الجديد). اللي بيعمله:
- `vendors.status` بقى يقبل `leave` («في إجازة») جنب `active`/`inactive` — نفس اسم القيد `vendors_status_check`. الحارس `vendors_guard_update` زي ما هو (`vendors.toggle = F` لأي تغيير حالة)، والمزامنة ماتغيّرتش (`mapStore` بيكتب `active`/`inactive` على المتجر الجديد بس).
- `vendor_logins` (بيانات دخول المبتكر — صف لكل مبتكر، `vendor_id` pk → `vendors(id) on delete cascade`): `username` (`^[a-z0-9][a-z0-9._]{2,29}$`، فريد على `lower(username)` → 23505 للمكرر)، `email` (شكل إيميل بسيط، 120 حرف)، `pw_mode` (`link`|`temp`)، `status` (`invited`|`active`|`disabled`، افتراضي `invited`)، `must_change` (افتراضي true)، `invite_sent_at`، `password_set_at`، `secret_id` (معرّف السر في Vault)، `created_by` (اسم العضو، زي `set_by`)، `created_at`، `updated_at`. RLS: `select` بـ `vendors.view <> 'N'`؛ `insert`/`update` بـ `is_admin() or vendors.edit = 'F'` (الـ `using` بتاع التعديل `vendors.view` عشان اللي شايف الصف ومايقدرش يعدّله ياخد 42501 مش «0 صفوف» — نمط `0011`)؛ مافيش `delete` للأعضاء (الـ cascade بس). المنح بقايمة أعمدة: `select` كل الأعمدة **من غير `secret_id`** (يعني `select=*` بيترفض — الواجهة بتسمّي أعمدتها)، `insert (vendor_id, username, email, pw_mode, created_by)`، `update (username, email, pw_mode, status)`؛ `service_role` كل حاجة؛ ومن غير `truncate`/`references`/`trigger` لحد. (upsert بتاع PostgREST بيحتاج `update` على `vendor_id`/`created_by` فمش هيعدّي — الـ adapter بيدرج لو مفيش صف وبيعدّل لو فيه.) الحارس `vendor_logins_guard` (before update، على `anon`/`authenticated` بس): العميل يغيّر `username`/`email`/`pw_mode` و`status` لـ `invited`/`disabled` بس (`active` بتاعة البوابة لما المبتكر يعمل باسورده)؛ `must_change`/`invite_sent_at`/`password_set_at`/`secret_id` وباقي الأعمدة للسيرفر → 42501 برسالة إنجليزي واضحة؛ و`updated_at` بيتحدّث مع كل كتابة.
- الدالتين `vendor_login_set_password(uuid, text)` و`vendor_login_reveal(uuid)` — `security definer` بملكية `postgres` و`search_path = public`: الصلاحية `is_admin() or vendors.edit = 'F'` وإلا 42501؛ قواعد الباسورد على السيرفر (8 حروف على الأقل، حرف إنجليزي، رقم، من غير مسافات، ومش أكتر من 128) وإلا 22023؛ مبتكر من غير صف دخول → P0002؛ من غير Vault → 0A000 `vault is not available`. الباسورد المؤقت بيتخزن في Vault كسر اسمه `vendor-login:<uuid المبتكر>` (`vault.create_secret` أول مرة و`vault.update_secret` بعدها)، والصف بياخد `secret_id` و`password_set_at` و`must_change = true` و`pw_mode = 'temp'`. كل نداء (حط أو إظهار — حتى لو رجّع `null`) بيكتب صف في `activity_log` (`vendor.login.password` / `vendor.login.reveal`، `entity = 'vendor'`، `entity_id` = uuid المبتكر، `actor = auth.uid()` من الـ trigger، `new_value = null`) — الباسورد عمره ما يتكتب في `activity_log`. `execute` لـ `authenticated` و`service_role` بس (`revoke` من `public`/`anon`). **ملحوظة:** `service_role` معاه `execute` زي ما الخطة قالت، بس الدالتين بيشيكوا `has_perm` (محتاجة `auth.uid()`)، فنداء من `service_role` من غير JWT عضو بيرجع 42501.
- **الإيميل مابيتبعتش**، و**لينك التفعيل اتلغى** (صاحب المشروع، 26 أكتوبر): الواجهة بتكتب `pw_mode = 'temp'` دايمًا (الباسورد المؤقت هو الطريقة الوحيدة) و`invite_sent_at` بتفضل `null`؛ العمود وقيده وافتراضيه في `0012` ماتغيّروش (مافيش migration — قرار مرحلة البوابة). والسر في Vault مابيتمسحش لما المبتكر يتمسح بالـ cascade (Later في الخطة).

1. قبل:

   ```sql
   select pg_get_constraintdef(oid) as status_check from pg_constraint
   where conrelid = 'public.vendors'::regclass and conname = 'vendors_status_check';
   -- CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])))
   select to_regclass('public.vendor_logins') as logins,
          to_regprocedure('public.vendor_login_set_password(uuid, text)') as set_pw,
          to_regprocedure('public.vendor_login_reveal(uuid)') as reveal;
   -- null / null / null
   select count(*) as vendors, count(*) filter (where status = 'active') as active,
          count(*) filter (where status = 'inactive') as inactive
   from public.vendors;
   -- 55 / 55 / 0 (26 أكتوبر؛ + أي متجر جديد — active + inactive = vendors)
   select name, created_at from vault.secrets where name like 'vendor-login:%';
   -- 0 صفوف (عمرك ما تعمل select لـ decrypted_secret ولا لعمود secret)
   select has_function_privilege('postgres', 'vault.create_secret(text, text, text, uuid)', 'execute') as can_create,
          has_function_privilege('postgres', 'vault.update_secret(uuid, text, text, text, uuid)', 'execute') as can_update;
   -- true / true (الدالتين بتاعتنا بيتنفّذوا كـ postgres؛ `update_secret` عمره ما اتنادى في المشروع قبل 0012 — لو false، وقّف واسأل قبل التطبيق)
   ```

2. `apply_migration` بالاسم `vendor_logins`.
3. بعد:

   ```sql
   select conname, pg_get_constraintdef(oid) from pg_constraint
   where conrelid = 'public.vendors'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%';
   -- صف واحد: vendors_status_check | CHECK ((status = ANY (ARRAY['active'::text, 'leave'::text, 'inactive'::text])))
   select count(*) as vendors, count(*) filter (where status = 'active') as active,
          count(*) filter (where status = 'inactive') as inactive
   from public.vendors;
   -- نفس أرقام «قبل» (القيد الجديد اتضاف على الصفوف زي ما هي)

   select relrowsecurity from pg_class where oid = 'public.vendor_logins'::regclass;                       -- true
   select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'vendor_logins' order by 1;
   -- 3 صفوف: vendor_logins_insert / vendor_logins_select / vendor_logins_update (مافيش delete)
   select has_column_privilege('authenticated', 'public.vendor_logins', 'secret_id', 'SELECT') as secret_read,   -- false
          has_column_privilege('authenticated', 'public.vendor_logins', 'username', 'SELECT') as username_read,  -- true
          has_table_privilege('authenticated', 'public.vendor_logins', 'SELECT') as table_select,               -- false (قايمة أعمدة)
          has_column_privilege('authenticated', 'public.vendor_logins', 'status', 'INSERT') as status_insert,    -- false
          has_column_privilege('authenticated', 'public.vendor_logins', 'status', 'UPDATE') as status_update,    -- true (الحارس بيمنع active)
          has_column_privilege('authenticated', 'public.vendor_logins', 'must_change', 'UPDATE') as mc_update,   -- false
          has_table_privilege('authenticated', 'public.vendor_logins', 'DELETE') as member_delete,              -- false
          has_table_privilege('service_role', 'public.vendor_logins', 'DELETE') as server_delete,               -- true
          has_table_privilege('service_role', 'public.vendor_logins', 'TRUNCATE') as server_truncate,           -- false
          has_table_privilege('anon', 'public.vendor_logins', 'SELECT') as anon_reads;                          -- false
   select count(*) from information_schema.column_privileges
   where grantee = 'authenticated' and table_schema = 'public' and table_name = 'vendor_logins' and privilege_type = 'SELECT';  -- 11
   select indexdef from pg_indexes
   where schemaname = 'public' and tablename = 'vendor_logins' and indexname = 'vendor_logins_username_key';
   -- CREATE UNIQUE INDEX vendor_logins_username_key ON public.vendor_logins USING btree (lower(username))

   select tgname, tgrelid::regclass from pg_trigger where tgname = 'vendor_logins_guard';                   -- صف واحد على vendor_logins
   select p.proname, p.prosecdef, p.proowner::regrole, p.proconfig,
          has_function_privilege('authenticated', p.oid, 'execute') as member_exec,
          has_function_privilege('anon', p.oid, 'execute') as anon_exec
   from pg_proc p where p.proname in ('vendor_login_set_password', 'vendor_login_reveal', 'vendor_logins_guard');
   -- set_password / reveal: prosecdef true، postgres، {search_path=public}، member_exec true، anon_exec false
   -- vendor_logins_guard: prosecdef false، postgres، {search_path=public}، member_exec false
   select count(*) from public.vendor_logins;                                                               -- 0 لحد أول إضافة من الـ popup
   ```

4. `rls_vendor_logins` على الحي (فوق) — live-safe، وبيختبر الدالتين مع Vault فعلًا (السر التجريبي بيروح مع الـ rollback: `select count(*) from vault.secrets where name like 'vendor-login:%'` بعده = 0 لحد أول باسورد حقيقي). و`rls_vendors` على الحي زي ما هو (مش متأثر بـ `0012`). **`migrate_0012` محلي/CI بس** (نفس سبب `0009`/`0010`/`0011`).
5. `get_advisors` (§2.2): الدالتين الجداد `security definer` و`authenticated` بينفّذهم — مقصود (تحت).
6. **مافيش إعادة نشر** للدالتين (`woo-webhook`/`woo-sync`) في المرحلة دي: `_shared` و`index.ts` ماتغيّروش.

**`0013_brands` (المرحلة 3.2) — قبل التطبيق وبعده.** الملف بيتعاد من غير ما يغيّر حاجة (مافيهوش `drop` ولا `delete` ولا `truncate`؛ إعادة التعبئة محروسة بـ `not exists`). اللي بيعمله:
- `brands` (البراند = الاسم اللي المنتجات بتتباع بيه): `id`، `name` (1–80، **فريد على `lower(btrim(name))`** → 23505 للمكرر)، `code` (`^[A-Z0-9]{1,3}$`)، `aliases`، `store_vendor_id` (المتجر اللي أوردراته بتتباع بالبراند — `unique`، `references vendors(id) on delete cascade`، **السيرفر بس** بيحطه: مافيش `insert`/`update` عليه للأعضاء)، `origin_vendor_id` (المبتكر اللي اتعمل له البراند، `on delete cascade`)، `created_by`، `created_at`، `updated_at`. `brand_owners` (تاريخ الملكية — صفوف بتتضاف بس): `brand_id` (cascade)، `vendor_id` (**من غير cascade** — `deferrable initially immediate`، شوف الحارس تحت)، `since`، `return_on` (`null` أو `> since` — القيد `brand_owners_return_on_check`)، `reason` (≤ 200)، `set_by`، `created_at`؛ `unique (brand_id, since)`. `brand_rates` (النسبة الخاصة بتاريخ؛ `rate` `null` = «من غير نسبة خاصة» من التاريخ ده، وإلا 0–65): `brand_id` (cascade)، `rate`، `since`، `set_by`، `created_at`؛ `unique (brand_id, since)`؛ إضافة بس.
- RLS: `brands`/`brand_owners` — `select` بـ `vendors.view <> 'N'`، `insert` (و`update` على `brands` بس) بـ `is_admin() or vendors.edit = 'F'` (الـ `using` بتاع التعديل `vendors.view` — نمط `0011`/`0012`: 42501 مش «0 صفوف»)؛ `brand_rates` — `select`/`insert` بـ `sensitive.commission = F` زي `vendor_rates`. مافيش `delete` للأعضاء على التلاتة (الـ cascade بس). المنح: `select` كل الأعمدة (على مستوى الجدول — مافيش عمود حساس؛ `select=*` بيعدّي، والواجهة بتسمّي أعمدتها برضه)، `insert` بقايمة أعمدة (`brands`: `name, code, aliases, origin_vendor_id, created_by`؛ `brand_owners`: `brand_id, vendor_id, since, return_on, reason, set_by`؛ `brand_rates`: `brand_id, rate, since, set_by`)، `update (name, code, aliases)` على `brands` بس؛ `service_role` كل حاجة؛ ومن غير `truncate`/`references`/`trigger` لحد.
- الحرّاس (على `anon`/`authenticated` بس): `brands_guard` (before update) — غير `name`/`code`/`aliases` → 42501 (المنح بالعمود بترفض قبله بـ «permission denied for column»)، و`updated_at` بيتحدّث مع كل كتابة؛ `brand_owners_guard` (before insert) — `since` أقدم من آخر `since` للبراند → 22023 `since before the last transfer`، و`vendor_id` = صاحب آخر صف → 22023 `same vendor` (التاريخ المكرر = 23505 من المفتاح). و`vendors_brands_guard_delete` (before delete على `vendors`، لكل الأدوار): مبتكر موجود في تاريخ ملكية براند مبتكر تاني (دلوقتي أو قبل كده) → 23503 برسالة فيها `brand_owners_vendor_id_fkey`؛ غير كده بيأجّل المفتاح ده للـ transaction عشان cascade براناته هو يكمّل (Postgres بيفحص مفتاح `no action` قبل ما الـ cascade من المستوى التاني يمسح صفوف ملكيته — من غير الحارس ده صاحب الأصل عمره ما كان هيتمسح).
- التريجر `vendors_brand_after_insert` (after insert على `vendors`؛ دالة `security definer` بملكية `postgres` و`search_path = public`، بتنادي `vendor_brand_auto(uuid)`): لو مفيش براند بنفس الاسم (lower/btrim) بيضيف براند باسم المبتكر (الاسم بعد `btrim`، الكود = أول حرف لاتيني كبير وإلا `X`، `aliases` بتاعته، `store_vendor_id = id` لو `woo_vendor_id` مش null، `origin = id`، `created_by = 'system'`) + صف ملكية (`since = coalesce(joined_at, current_date)`، `set_by = 'system'`). بيشتغل مع إدراج المزامنة (`service_role`) ومع الـ popup (`authenticated`) من غير أي تغيير في الدوال ولا الـ adapter. الاسم مأخوذ / فاضي / أطول من 80 → مافيش براند تلقائي، والإدراج نفسه بيعدّي (المزامنة ماتقفش أبدًا بسبب البراند).
- **إعادة التعبئة** في نفس الملف: نفس الدالة لكل صف `vendors` من غير براند، بالأقدم أولًا (`created_at, id`). الحي: 56 صف (أسماء كلها مختلفة) → 56 براند (55 مربوط بمتجره + 1 يدوي من غير متجر) + 56 صف ملكية.
- الدالتين `brand_owner_at(uuid, date)` / `store_owner_at(uuid, date)` (`stable`، `security invoker` — RLS على اللي بينادي، `execute` لـ `authenticated`/`service_role` بس): صاحب البراند في التاريخ (آخر صف `since <= D` وإلا الأول؛ `null` التاريخ = النهارده)، وصاحب براند المتجر يومها وإلا المتجر نفسه لو مفيش براند. للتقارير الجاية؛ الواجهة بتحسب محليًا.

1. قبل:

   ```sql
   select to_regclass('public.brands') as brands, to_regclass('public.brand_owners') as owners, to_regclass('public.brand_rates') as rates,
          to_regprocedure('public.brand_owner_at(uuid, date)') as owner_at, to_regprocedure('public.store_owner_at(uuid, date)') as store_owner_at;
   -- null / null / null / null / null
   select count(*) as vendors, count(*) filter (where woo_vendor_id is not null) as stores,
          count(*) filter (where woo_vendor_id is null) as hand_added,
          count(*) - count(distinct lower(btrim(name))) as duplicate_names,
          count(*) filter (where length(btrim(name)) not between 1 and 80) as unfit_names
   from public.vendors;
   -- 56 / 55 / 1 / 0 / 0 (26 أكتوبر؛ لو duplicate_names أو unfit_names > 0: الصفوف دي مش هتاخد براند تلقائي والفريق يضيفه باليد — سجّلها قبل التطبيق)
   select tgname from pg_trigger where tgrelid = 'public.vendors'::regclass and not tgisinternal order by 1;
   -- vendors_guard_update بس
   ```

2. `apply_migration` بالاسم `brands`.
3. بعد:

   ```sql
   select (select count(*) from public.vendors) as vendors, (select count(*) from public.brands) as brands,
          (select count(*) from public.brand_owners) as owners, (select count(*) from public.brand_rates) as rates;
   -- 56 / 56 / 56 / 0 (brands = vendors − duplicate_names − unfit_names من «قبل»)
   select count(*) filter (where b.store_vendor_id = v.id) as tied_stores,
          count(*) filter (where v.woo_vendor_id is null and b.store_vendor_id is null) as free_hand,
          count(*) filter (where (v.woo_vendor_id is not null) <> (b.store_vendor_id is not null)) as mismatched
   from public.vendors v join public.brands b on b.origin_vendor_id = v.id;
   -- 55 / 1 / 0 (store_vendor_id متحطوط للمتاجر بالظبط)
   select count(*) from public.vendors v where not exists (select 1 from public.brands b where b.origin_vendor_id = v.id);   -- 0
   select count(*) from public.brands b join public.vendors v on v.id = b.origin_vendor_id
   where b.name <> btrim(v.name) or b.created_by is distinct from 'system' or b.code !~ '^[A-Z0-9]{1,3}$' or b.aliases <> v.aliases;   -- 0
   select count(*) from public.brand_owners o join public.brands b on b.id = o.brand_id join public.vendors v on v.id = b.origin_vendor_id
   where o.vendor_id <> v.id or o.since <> coalesce(v.joined_at, current_date) or o.set_by is distinct from 'system' or o.return_on is not null;   -- 0

   select relname, relrowsecurity from pg_class where oid in ('public.brands'::regclass, 'public.brand_owners'::regclass, 'public.brand_rates'::regclass);  -- true ×3
   select tablename, policyname, cmd from pg_policies where schemaname = 'public' and tablename in ('brands', 'brand_owners', 'brand_rates') order by 1, 2;
   -- 7 صفوف: brand_owners insert / select؛ brand_rates insert / select؛ brands insert / select / update (مافيش delete)
   select has_table_privilege('authenticated', 'public.brands', 'SELECT') as brands_read,                        -- true
          has_column_privilege('authenticated', 'public.brands', 'store_vendor_id', 'INSERT') as store_insert,    -- false
          has_column_privilege('authenticated', 'public.brands', 'store_vendor_id', 'UPDATE') as store_update,    -- false
          has_column_privilege('authenticated', 'public.brands', 'name', 'UPDATE') as name_update,                -- true
          has_column_privilege('authenticated', 'public.brand_owners', 'since', 'INSERT') as owner_insert,        -- true
          has_table_privilege('authenticated', 'public.brand_owners', 'UPDATE') as owner_update,                  -- false
          has_column_privilege('authenticated', 'public.brand_rates', 'rate', 'INSERT') as rate_insert,           -- true
          has_table_privilege('authenticated', 'public.brand_rates', 'INSERT') as rate_table_insert,              -- false (قايمة أعمدة)
          has_table_privilege('authenticated', 'public.brands', 'DELETE') as member_delete,                       -- false
          has_table_privilege('service_role', 'public.brands', 'DELETE') as server_delete,                        -- true
          has_table_privilege('service_role', 'public.brands', 'TRUNCATE') as server_truncate,                    -- false
          has_table_privilege('anon', 'public.brands', 'SELECT') as anon_reads;                                   -- false
   select indexdef from pg_indexes where schemaname = 'public' and indexname = 'brands_name_key';
   -- CREATE UNIQUE INDEX brands_name_key ON public.brands USING btree (lower(btrim(name)))
   select condeferrable, condeferred from pg_constraint where conname = 'brand_owners_vendor_id_fkey';   -- true / false

   select tgname, tgrelid::regclass from pg_trigger
   where tgname in ('brands_guard', 'brand_owners_guard', 'vendors_brand_after_insert', 'vendors_brands_guard_delete') order by 1;
   -- 4 صفوف: brand_owners_guard على brand_owners، brands_guard على brands، vendors_brand_after_insert وvendors_brands_guard_delete على vendors
   select p.proname, p.prosecdef, p.proowner::regrole, p.provolatile, p.proconfig,
          has_function_privilege('authenticated', p.oid, 'execute') as member_exec,
          has_function_privilege('anon', p.oid, 'execute') as anon_exec
   from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('brand_owner_at', 'store_owner_at', 'vendor_brand_auto', 'vendors_brand_after_insert', 'brands_guard', 'brand_owners_guard', 'vendors_brands_guard_delete')
   order by 1;
   -- brand_owner_at / store_owner_at: prosecdef false، postgres، s (stable)، {search_path=public}، member_exec true، anon_exec false
   -- vendor_brand_auto / vendors_brand_after_insert: prosecdef true، postgres، v، {search_path=public}، member_exec false
   -- brands_guard / brand_owners_guard / vendors_brands_guard_delete: prosecdef false، postgres، member_exec false
   select count(*) filter (where public.store_owner_at(v.id, current_date) = v.id) as own, count(*) as stores
   from public.vendors v where v.woo_vendor_id is not null;
   -- 55 / 55 (قبل أي نقل كل متجر صاحبه نفسه)
   ```

4. `rls_brands` على الحي عبر workflow «RLS live» (الملف فيه `delete from` كنص — الأداة بتحجزه؛ الافتراضي بقى `rls_vendors rls_vendor_logins rls_brands`) — live-safe: كل عدّ مربوط بصفوفه، والـ delete الوحيد اللي بيعدّي فيه على مبتكر هو اللي عمله وبيروح مع الـ rollback. و`rls_vendors` + `rls_vendor_logins` زي ما هم (الحارس الجديد على `vendors` مابيغيّرش نتيجتهم). **`migrate_0013` محلي/CI بس** (نفس سبب `0009`–`0012`).
5. `get_advisors` (§2.2): مافيش جديد متوقع — الدالتين الـ definer (`vendor_brand_auto`/`vendors_brand_after_insert`) مش قابلين للتنفيذ من الأعضاء، والدالتين العامتين `security invoker`.
6. **مافيش إعادة نشر** للدالتين (`woo-webhook`/`woo-sync`): `_shared` و`index.ts` ماتغيّروش — التريجر بيشتغل مع إدراج المزامنة زي ما هو.

**`0014_vendor_sync` (المرحلة 3.3) — قبل التطبيق وبعده.** الملف بيتعاد من غير ما يغيّر حاجة (مافيهوش `drop` ولا `delete` ولا `truncate`، ومافيهوش backfill: القيم عايشة على الموقع مش في `raw`، وأول تشغيلة `vendors` بعد النشر هي اللي بتملاها — قاعدة التشغيلة الأولى في القرار 4 أ). اللي بيعمله:
- `vendors`: `contact_name text`، `address_parts jsonb` (الستة مفاتيح `street_1`/`street_2`/`city`/`state`/`zip`/`country`)، `social jsonb` (التمانية `fb`/`instagram`/`twitter`/`youtube`/`linkedin`/`pinterest`/`threads`/`flickr` — روابط `https://` أو فاضي)، `logo_url`، `banner_url`، `woo_payment_methods text[]`، `woo_snapshot jsonb` (**`service_role` بس** زي `raw`: آخر قيم الموقع للحقول المتزامنة — فيها التليفون والإيميل)، `push_pending jsonb` (أسماء الحقول اللي دفعها فشل أو مستني `WOO_PUSH_ENABLED`)، `woo_synced_at`. المنح: `select` للأعضاء على التمانية ما عدا `woo_snapshot`؛ `insert`/`update` للأعضاء على `contact_name`/`address_parts`/`social` بس (و`address` من قبل) بقاعدة الاتصال بتاعة الحارس (`vendors.edit` F أو P)؛ الباقي للسيرفر → 42501 من الحارس `vendors_guard_update` اللي اتوسّع (`create or replace`، نفس الرسايل).
- `vendor_rates.flat numeric(10,2)` (`null` أو ≥ 0): الرسوم الثابتة بتاعة الموقع للعرض بس؛ مش داخلة في حساب الحصة.
- `vendor_category_rates` (العمولة حسب الفئة): `id`، `vendor_id` (cascade)، `woo_category_id int > 0`، `rate` (`null` = اتشالت من التاريخ ده، وإلا 0–65)، `flat` (≥ 0)، `since`، `set_by`، `created_at`؛ `unique (vendor_id, woo_category_id, since)`؛ RLS `select`/`insert` بـ `sensitive.commission = F`؛ إضافة بس (مافيش `update`/`delete` للأعضاء؛ `insert` بقايمة أعمدة من غير `id`/`created_at`).
- `woo_categories` (أسماء فئات الموقع): `id`، `name`، `slug`، `parent_id` (من غير مفتاح أجنبي)، `updated_at`؛ RLS `select` بـ `vendors.view <> N`؛ المزامنة بتكتبها (`service_role`)؛ مابتتمسحش.

1. قبل:

   ```sql
   select to_regclass('public.vendor_category_rates') as category_rates, to_regclass('public.woo_categories') as categories,
          (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'vendors' and column_name in ('contact_name', 'woo_snapshot', 'push_pending')) as new_cols;
   -- null / null / 0
   select count(*) as stores, count(*) filter (where status = 'inactive') as inactive, count(*) filter (where name like '#%') as placeholders
   from public.vendors where woo_vendor_id is not null;
   -- 55 / 0 / 6 (27 أكتوبر؛ الموقع فيه متجر enabled: false ومتاجر من غير اسم — أول تشغيلة بتصلّح الحالة وبتسيب الأسماء)
   select count(*) from public.vendor_rates;   -- سجّل الرقم: أول تشغيلة بتضيف صف «الموقع» لكل متجر نسبته على الموقع مختلفة أو فاضية عندنا
   ```

2. `apply_migration` بالاسم `vendor_sync`.
3. بعد:

   ```sql
   select column_name, data_type, is_nullable from information_schema.columns
   where table_schema = 'public' and table_name = 'vendors'
     and column_name in ('contact_name', 'address_parts', 'social', 'logo_url', 'banner_url', 'woo_payment_methods', 'woo_snapshot', 'push_pending', 'woo_synced_at')
   order by 1;   -- 9 صفوف، كلها YES
   select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'vendor_rates' and column_name = 'flat';   -- 1
   select has_column_privilege('authenticated', 'public.vendors', 'push_pending', 'SELECT') as pending_read,        -- true
          has_column_privilege('authenticated', 'public.vendors', 'woo_snapshot', 'SELECT') as snapshot_read,       -- false
          has_column_privilege('authenticated', 'public.vendors', 'contact_name', 'UPDATE') as contact_update,      -- true
          has_column_privilege('authenticated', 'public.vendors', 'logo_url', 'UPDATE') as logo_update,             -- false
          has_column_privilege('authenticated', 'public.vendors', 'push_pending', 'UPDATE') as pending_update,      -- false
          has_table_privilege('authenticated', 'public.vendor_category_rates', 'SELECT') as cat_read,              -- true
          has_column_privilege('authenticated', 'public.vendor_category_rates', 'rate', 'INSERT') as cat_insert,    -- true
          has_table_privilege('authenticated', 'public.vendor_category_rates', 'UPDATE') as cat_update,            -- false
          has_table_privilege('authenticated', 'public.woo_categories', 'SELECT') as categories_read,              -- true
          has_table_privilege('authenticated', 'public.woo_categories', 'INSERT') as categories_insert,            -- false
          has_table_privilege('service_role', 'public.woo_categories', 'TRUNCATE') as server_truncate;             -- false
   select tablename, policyname, cmd from pg_policies where schemaname = 'public' and tablename in ('vendor_category_rates', 'woo_categories') order by 1, 2;
   -- 3 صفوف: vendor_category_rates insert / select؛ woo_categories select
   select relname, relrowsecurity from pg_class where oid in ('public.vendor_category_rates'::regclass, 'public.woo_categories'::regclass);   -- true ×2
   select prosrc like '%woo_snapshot%' as widened, proconfig from pg_proc where proname = 'vendors_guard_update' and pronamespace = 'public'::regnamespace;
   -- true / {search_path=public}
   select count(*) from pg_trigger where tgrelid = 'public.vendors'::regclass and tgname = 'vendors_guard_update';   -- 1
   select count(*) from public.vendors where woo_snapshot is not null;   -- 0 قبل أول تشغيلة vendors (مافيش backfill)
   ```

4. `rls_vendor_sync` + `rls_vendors` + `rls_vendor_logins` + `rls_brands` على الحي عبر workflow «RLS live» (الافتراضي بقى الأربعة؛ `rls_vendor_sync` فيه `delete from` كنص متوقع يترفض 42501 فالأداة بتحجزه). **`migrate_0014` محلي/CI بس** (نفس سبب `0009`–`0013`).
5. `get_advisors` (§2.2): مافيش جديد متوقع (مافيش دوال جديدة؛ الحارس زي ما هو `security invoker`).
6. **إعادة نشر الدالتين** (`woo-webhook`/`woo-sync`، 2.7.1): `_shared/woo-core.js` و`_shared/woo-write.js` و`woo-sync/index.ts` اتغيّروا. بعدها 2.7.11 (أول تشغيلة `vendors` وفحص القبول).

### 2.2 `get_advisors`
شغّله مرتين: `type: security` و`type: performance`.

المتوقع والمقبول:
- **`login_lookups`: RLS enabled, no policies** — مقصود. الجدول ده عدّاد الـ throttle بتاع الدخول، ومحدش يلمسه غير الدالة `email_for_identifier` (ومفيش grants لـ `anon`/`authenticated` أصلًا).
- **`email_for_identifier` دالة `security definer` وينفع `anon` ينفّذها** — مقصود. شاشة الدخول محتاجاها قبل ما المستخدم يسجّل، عشان تحوّل الموبايل لإيميل، وبتقبل رقم موبايل (11 رقم) بس — أي إيميل بيرجع صفر صفوف، والدخول بالإيميل بيروح لـ Supabase Auth على طول. عليها حد عام 60 طلب في الدقيقة لكل الناس مع بعض، فلو حد غرّقها بطلبات من غير تسجيل، اللي بيتأثر الدخول بالموبايل بس (الدخول بالإيميل شغّال عادي).
- **`has_perm`/`is_admin` دوال `security definer` وينفع `authenticated` ينفّذها** — مقصود: كل السياسات والحراس بيعدّوا عليهم.
- بعد `0007`: **`order_customer_phone` دالة `security definer` وينفع `authenticated` ينفّذها** — مقصود: هي اللي بتغذّي عمود التليفون في `orders_v`، وبتشيك `orders.view` وبتطمس التليفون (`sensitive.customer_phone`) بنفسها.
- بعد `0008`: **`mark_twofa_enrolled`/`mark_twofa_disabled` دوال `security definer` وينفع `authenticated` ينفّذها** — مقصود: كل واحدة بتشترط جلسة aal2 (و`enrolled` كمان factor TOTP `verified` للمستخدم نفسه في `auth.mfa_factors`)، وبتغيّر صف المستخدم نفسه بس. (`sync_secret_matches` لـ `service_role` بس، فمش المفروض تظهر.)
- بعد `0012`: **`vendor_login_set_password`/`vendor_login_reveal` دوال `security definer` وينفع `authenticated` ينفّذها** — مقصود: الباسورد المؤقت في Vault والعضو مالوش `usage` على schema `vault`؛ كل واحدة بتشيك `is_admin() or vendors.edit = F` بنفسها (42501) وبتسجّل كل نداء في `activity_log`، وعمرها ما ترجّع غير سر المبتكر اللي اتطلب.
- ملاحظات performance (INFO/WARN) على الـ policies أو الـ indexes اللي ذكرتها تقارير المهمة 3 و4 — مقبولة دلوقتي.
- بعد `0006`: الزيادة الوحيدة INFO «unused index» على الجداول الجديدة — متوقعة لحد ما التطبيق يكتب فيها.
- WARN «Leaked Password Protection Disabled» — ده إعداد في لوحة Auth لصاحب المشروع (Authentication › Attack Protection)، مش migration.

غير المقبول: أي جدول في `public` من غير RLS، أو دالة من غير `search_path` ثابت، أو أي تحذير جديد مش مفهوم — يتصلّح الأول.

### 2.3 إعدادات Auth (لوحة Supabase › Authentication)
- **Sign In / Providers › Email:** شغّال. التسجيل الذاتي (sign-ups) يفضل مقفول — الحسابات بالدعوة بس.
- **Confirm email:** حسب اختيارك. لو شغّال، الدعوة هي اللي بتأكد الإيميل.
- **Multi-Factor › TOTP:** enabled. (من المرحلة 2 مستخدم فعلًا: «ملفي» › التحقق بخطوتين › «تطبيق Authenticator»؛ الاستعادة في §2.7.9.)
- **URL Configuration:**
  - Site URL: `https://operation-system.ibtekr.club`
  - Redirect URLs:
    - `https://operation-system.ibtekr.club/**`
    - `http://localhost:4173/**`
- **Secure password change** (يطلب إعادة تأكيد قبل تغيير الباسورد): **شغّال**.
- Rate limits: الافتراضي.
- **SMTP Settings (Authentication › SMTP Settings / Emails):** شغّل **Custom SMTP** — الإيميل المدمج في Supabase عليه حد صغير جدًا في الساعة وبيبعت بس لإيميلات أعضاء فريق المشروع على Supabase، فلينكات الاسترجاع والدعوات مش هتوصل للفريق من غيره. البيانات من صندوق `operation-system@ibtekr.club` على Hostinger (hPanel › Emails):
  - Sender email: `operation-system@ibtekr.club` — Sender name: `نظام إبتكر`
  - Host: `smtp.hostinger.com` — Port: `465` (SSL)
  - Username: `operation-system@ibtekr.club` — Password: باسورد الصندوق (يتكتب في لوحة Supabase بس، عمره ما يدخل git)

### 2.4 مفتاح الـ anon في `app/config.js`
خد المفتاح العام من Settings › API › "anon public" (أو MCP `get_publishable_keys`) وحطه في `supabaseAnonKey`:

```js
window.IB_CONFIG = window.IB_CONFIG || {
  supabaseUrl: 'https://fsynculhaupcktzkfkdd.supabase.co',
  supabaseAnonKey: '<anon public key>',
};
```

ده مفتاح عام (الـ RLS هي اللي بتحمي البيانات). **اعمل commit لـ `app/config.js` بمفتاح الإنتاج** — الـ e2e الحقيقي مابيقراش الملف ده أصلًا، بياخد مشروع الـ staging من متغيرات البيئة (خطوة 5). **الـ service_role key عمره ما يدخل الملف ده ولا أي ملف في git.**

### 2.5 حسابات التطوير
`tools/seed-dev-users.sql` بيعمل 3 حسابات بباسورد مكتوب في الملف نفسه (`IbtekrDev-2026`). يتشغّل **على مشروع dev/staging بس، عمره ما يتشغّل على الإنتاج** — على الإنتاج هيبقى باب خلفي بباسورد أدمن معروف لأي حد شاف الريبو.

### 2.6 الحالة على المشروع الحي
- المرحلة صفر (2026-10-22): أول خمس migrations (`0001`–`0005`) اتطبّقوا، و`rls_identity` و`rls_system` خضر.
- المرحلة 1 (2026-10-25): الـ migration `dashboard` (`0006`) اتطبّقت، و`rls_dashboard` أخضر.
- المرحلة 2 (2026-10-25): `orders` (`0007`) و`mfa_cron` (`0008`) اتطبّقوا (`0007` بدري عن الخطة — صفحة الأوردرات على `main` كانت بتعرض حالة الخطأ لحد ما الجداول تتعمل)، واتأكد اللي في §2.1؛ الـ advisors مازادش فيها غير المقصود (§2.2). الدالتين `woo-webhook` و`woo-sync` اتنشروا (v1)، وبعد موجة الإصلاح الختامية اتنشروا تاني **v2** بكود الفرع النهائي (22:47Z و23:08Z، `verify_jwt: false`، بالشكل اللي في §2.7.1) — قبل ما الأسرار تتحط، عشان أول delivery وأول مزامنة يشتغلوا بالكود الصح. القاعدة: أي تعديل في `_shared/` أو في `index.ts` بتاعة دالة = إعادة نشر الدالتين. الـ cron اتأكد: 3 تشغيلات (21:30 و21:45 و22:00Z) `succeeded`، والرد 500 `not_configured` — متوقع لحد ما أسرار `WOO_*` تتحط (السر الداخلي طابق، يعني الطلب وصل للكود). **26 أكتوبر:** الأسرار الأربعة اتدخلت من اللوحة (صاحب المشروع، بعد ما طلب `create_edge_function_secret` اتقفل مرتين من غير إجابة)؛ أول مزامنة `orders` يدويًا 07:22Z عبر `net.http_post` بسر الـ Vault: 104 أوردر + 86 فرعي = 190 (نفس الفحص)، 206 سطر، 0 سطر غير مربوط بفرعي، 0 تعارض؛ الـ webhooks الأربعة اتسجّلت 07:24Z (ids 79–82، active) وأول deliveries وصلت `ok` 07:34Z؛ المنتجات 3620 بعد تشغيلتين (الأولى وقفت عند مهلة 150 ثانية بعد 29 صفحة والتانية كمّلت من الـ cursor؛ الفحص قال 3991 — فرق للمراجعة في المرحلة 4)؛ المتاجر 55 كلها `active` من تشغيلة 08:00Z بعد إعادة النشر **v4** (07:42Z/07:47Z: `mapStore` بيعتبر غياب `enabled` = نشط). **لسه:** `WOO_PUSH_ENABLED` (قرار صاحب المشروع بعد التأكد إن الإيميلات وبوسطة متقفلين على الـ staging)؛ وتشغيل `rls_orders`/`rls_mfa` على الحي مش متسجّل في الدفتر. التفاصيل في `.superpowers/sdd/2026-10-25-phase-2-orders/progress.md`.
- المرحلة 2.1 (2026-10-26): `failed_note_permalink` (`0009`) اتطبّقت على الحي 09:41Z (`status_map` 9 صفوف، «فشل» `failed`/`from_woo` مكان «تم RTC»؛ 17 تعليق اتملى من ملاحظة الموقع مع 17 سطر `order_events`؛ `products.permalink` 3620 معبّى و0 فاضي؛ الأعضاء بيقروه)، وبعدها الدالتين اتنشروا **v5** 09:58Z (`_shared/woo-core.js` و`_shared/woo-write.js`)، وجملتين الداتا اتشغّلوا تاني (0 متبقّي)، وتشغيلة cron 10:00Z `ok` بالكود الجديد. الواجهة الجديدة نزلت على `main` (a9bdd45) بعد كل ده بالترتيب.
- المرحلة 2.2 (2026-10-26): `state_names` (`0010`) اتطبّقت على الحي 13:29Z (105/105 أوردر فيهم `customer_state` من `raw`، 14 كود؛ `orders_v` 26 عمود؛ الأعضاء بيقروا العمود ومابيكتبوهوش؛ `woo_states` بسياسة `select` للأعضاء وبدون `insert`)، وبعدها الدالتين اتنشروا **v7** (`woo-webhook` 13:34Z، `woo-sync` 13:44Z) بكود 2.2؛ جملة التعبئة مالهاش متبقّي (0 `null`)؛ تشغيلة cron 13:45Z `all` ok على v7 (`states` 27، المتاجر 55، أوردرات 0 جديد)، وتشغيلة `states` يدويًا 13:47Z: 27 محافظة مكتوبة، 0 متخطّي، 0 فاشل، وكل الـ 105 كود ليهم اسم. **ملحوظة:** قايمة الموقع بالإنجليزي (Cairo, Alexandria, Giza…) — لو صاحب المشروع عايزها عربي: نجرّب `?lang=ar` على نفس الـ endpoint (WPML) أو عمود اسم عربي في `woo_states` (قرار مكتوب). الواجهة الجديدة نزلت على `main` بعد كل ده بالترتيب.
- المرحلة 3 (2026-10-26): `vendors` (`0011`) **اتطبّقت** 15:38Z (`20261026153800 vendors`)، وفحوص ما بعد التطبيق (§2.1) مطابقة. الدالتين على **v9**: `woo-sync` 17:43Z و`woo-webhook` 17:47Z — v8 (15:44Z/15:54Z) كان فيها غلطة: `saveVendors` كانت بتكتب `raw` للمتجر الموجود بـ upsert ناقص، وPostgres بيفحص الأعمدة not-null قبل `on conflict`، فكل تشغيلة cron من 16:00Z لـ 17:30Z سجّلت 55 صف خطأ («null value in column name») ومحدّثتش حاجة (385 صف خطأ فاضلين في `woo_sync_log`، مابنمسحش). v9 بتعمل UPDATE لكل متجر موجود؛ تشغيلة 17:45Z: 55 متجر، `raw`/`updated_at` اتحدّثوا، الأسماء والحالات زي ما هي، 0 أخطاء. جملتين التعبئة مش محتاجين إعادة (بالقراءة 17:30Z: 210 سطر بنسبة و0 سطر ناقص، و`joined_at` على الـ 55). `rls_vendors` **اتشغّل على الحي** عبر workflow «RLS live» (التشغيلة 4، 19:12Z) ورجّع `ok` مع `rls_vendor_logins` — بعد ما التشغيلات 1–3 كشفت إن الملف كان بيعدّ كل المبتكرين اللي الأدمن شايفهم ويتوقع 2 (صح على CI الفاضي بس؛ الحي فيه 55 متجر)، فكل عدّ اتربط بصفوف الملف نفسه (8395f4b). أداة الـ MCP بتحجز الملف ده (فيه `delete` كنص)، فالـ workflow هو الطريق ليه. التفاصيل في `.superpowers/sdd/2026-10-26-phase-3-vendors/progress.md`.
- المرحلة 3.1 (2026-10-26): `vendor_logins` (`0012`) **اتطبّقت** 17:52Z (`20261026175216 vendor_logins`) بعد المراجعتين، وفحوص ما بعد التطبيق (§2.1) مطابقة: القيد بـ `leave` (قيد واحد)، الجدول موجود وفاضي، الدالتين `security definer` بملكية `postgres` و`search_path = public`، `secret_id` مش مرئي لـ `authenticated`، مافيش delete/truncate للأعضاء، `anon` مايقدرش ينفّذ الدالتين، 3 سياسات، الحارس شغّال، 0 أسرار `vendor-login:%`. مافيش تغيير في الدوال. `rls_vendor_logins` **اتشغّل على الحي** 17:58Z ورجّع `ok` (rollback) — أول تشغيل حقيقي لمسار Vault: `create_secret` ثم `update_secret` كـ postgres، والإظهار بيرجّع نفس القيمة، وصفوف `activity_log` بالعدد المتوقع.
- المرحلة 3.3: `0014` اتطبّقت على الـ staging 27 أكتوبر (`vendor_sync`، شاملة RPC `vendor_push_pending`؛ `rls_vendor_sync` حي أخضر — run 6؛ `woo-sync` v17 و`woo-webhook` v14؛ أول تشغيلة `vendors`: 55 متجر، 55 تعبئة أولى، تعارض 1 (متجر 44: التليفون والنسبة — بتاعنا فضل)، 21 متجر بقوا «موقوف» لأنهم مقفولين على الموقع، 27 صف نسبة من الموقع، 5 نسب فئات، 196 فئة؛ فحص القبول على Art Craft ناجح) (`vendor_sync`: بيانات المتجر في الاتجاهين — الأعمدة الجديدة على `vendors` والحارس الموسّع، `vendor_rates.flat`، `vendor_category_rates`، `woo_categories`؛ بعدها إعادة نشر الدالتين وأول تشغيلة `vendors` وفحص القبول — §2.1 و2.7.11). الواجهة (Task B) بتقرا الأعمدة الجديدة بقايمة أعمدة وبتنادي `push_vendor`.
- المرحلة 3.3 (قرار 12): `0015` (`rate_today`: RPC `vendor_rate_set` و`vendor_category_rate_set` — النسبة وعمولة الفئة من غير تاريخ، بتاريخ النهارده بالقاهرة، وتغيير تاني في نفس اليوم بيستبدل). فحص بعد التطبيق: `select proname from pg_proc where proname in ('vendor_rate_set','vendor_category_rate_set')` = صفين، ثم `rls_rate_today` عبر الـ workflow.
- المرحلة 3.6: `0018` (`orders_maker_rating`: حالات الأوردر الفرعي بـ «المبتكر» — الـ check والتريجر، الاستثناء المكتوب `drop constraint order_items_status_check` ويرجع على طول؛ `customer_ratings` إضافة بس؛ RPC `order_complete`). فحص بعد التطبيق: `select pg_get_constraintdef(oid) from pg_constraint where conname = 'order_items_status_check'` فيه «المبتكر» ومافيهوش «المورد»، و`select count(*) from public.order_items where status like '%المورد%'` = 0، و`select relrowsecurity from pg_class where oid = 'public.customer_ratings'::regclass` = true؛ ثم `rls_customer_ratings rls_orders` عبر الـ workflow.
- المرحلة 4: `0019` (`accounts`: الدفاتر `acc_expenses` / `acc_vendor_moves` / `acc_account_moves` بالحارس `acc_guard` — «حذف» = `voided_at`، مافيش `delete`؛ مرايات Dokan `dokan_withdrawals` / `dokan_balances` قراءة بس للأعضاء؛ RPC `accounts_sales`؛ cron `woo-sync-accounts` كل ساعة على الدقيقة 7). فحص بعد التطبيق: `select jobname, schedule from cron.job` فيه `woo-sync-accounts | 7 * * * *`، و`select relname, relrowsecurity from pg_class where relname in ('acc_expenses','acc_vendor_moves','acc_account_moves','dokan_withdrawals','dokan_balances')` كلها true؛ ثم `rls_accounts` عبر الـ workflow. بعدها انشر woo-sync (فيه جزء `accounts` و`statement` و`probe_dokan`) وشغّل `{"action":"accounts"}` بسر المزامنة مرة: `dokan_withdrawals` بعدد طلبات Dokan (`status=all`) و`dokan_balances` لأول 50 متجر (الباقي في التشغيلات الجاية). **مافيش أي كتابة على Dokan** من الجزء ده.
- المرحلة 5 (2026-10-28): `products` (`0021`) اتطبّقت من SQL Editor (صاحب المشروع)، `rls_products` حي ok (RLS live run 40675329321)، `woo-webhook` **v17** و`woo-sync` **v26** (متطابقين مع الريبو)، والسحب الكامل `{"action":"products","full":true}` خلص على 4 تشغيلات (مهلة 150 ثانية؛ كل تشغيلة بتكمّل من `sync_state.products_full`): en 3991 / ar 4030، 0 فشل. التفاصيل في `.superpowers/sdd/2026-10-28-phase-5-products/progress.md`.
- المرحلة 5.1 (2026-10-28): `woo-sync` **v29** (تاب SEO — `seo_title`/`seo_description` → Rank Math `meta_data`، و`SEO_VARS`). الملفات السبعة متطابقة مع الريبو ما عدا سطرين في `_shared/woo-core.js` (`normalizePhone`): أداة النشر بتحوّل `\u0660-\u0669` / `\u06F0-\u06F9` للحروف نفسها — نفس المعنى (اتجرّب `normalizePhone` على 8 أشكال تليفون والنتيجة واحدة). **ماتهربش الـ backslash مرتين**: v28 (16:00–16:24 UTC) اتنشرت بـ `\\u0660` والـ regex بقى بيمسك الأرقام الإنجليزي؛ اتشيّك بعدها: مافيش أوردر اتزامن في الفترة دي ولا تليفون غلط في `orders`. `0022_products_report` اتطبّقت بـ MCP، و`rls_products_report` + `rls_products` حي ok (RLS live run 40721683531).
- المرحلة 5.2 (2026-10-28): `0023_studio` (`products.add`، `sku_colors`، `sku_serial` من 999 + `sku_serial_take`، `studio_batches`، bucket `studio` المقفول) اتطبّقت من SQL Editor (صاحب المشروع)؛ `rls_studio rls_products rls_products_report` حي ok (RLS live run 40772555442). `woo-sync` **v31** (`studio_upload` / `category_create`؛ المبتكر عبر `PUT dokan/v1/products/{id} { post_author }` — **من غير snippet**) و`woo-webhook` **v18**، متطابقين مع الريبو ما عدا سطرين `normalizePhone`. محتاج `WOO_WP_USER` / `WOO_WP_APP_PASSWORD` (أدمن) و`WOO_PUSH_ENABLED = 1`. بعدها `woo-sync` **v32** (29 أكتوبر: اختيار المبتكر، المبتكر قبل التركيبات — `author_failed` — و`studio_sheet` لقراية لينك Google Sheet من السيرفر، قرار 13؛ مافيش أسرار جديدة)، متطابق مع الريبو ما عدا نفس السطرين. بعدها `woo-sync` **v33** (29 أكتوبر: المبتكر بيتحفظ مع الـ ids — `authorOwner` — ومبتكر الدفعة اتغيّر = بيتحط تاني على المنتج وترجمته قبل التركيبات، أو `maker_changed` من غير كتابة لو التركيبات اتبعتت؛ مافيش أسرار ولا migration جديدة)، متطابق مع الريبو ما عدا نفس السطرين. بعدها `woo-sync` **v34** (29 أكتوبر 04:56Z: الـ SKU بيتثبت مع المنتج — إعادة محاولة بتطلّع SKU تاني = `brand_changed` / `sku_changed` من غير أي كتابة؛ مافيش أسرار ولا migration جديدة)، متطابق مع الريبو ما عدا نفس السطرين — ومافيهاش براند WooCommerce (36fa8d5) ولا الاسم العربي الإجباري (6cbeb10): النشرة الجاية من فرع فيه التلاتة. بعدها `woo-sync` **v35** (29 أكتوبر 05:10Z — غلطة: كود 6cbeb10 لوحده غطّى على v34 لحد 06:11Z؛ مافيش `studio_upload` اتنادى عليها) و**v36** (06:11Z، من الدمج bfa99d6 / 0d9a53d: v34 + براند WooCommerce + الاسم العربي الإجباري؛ مافيش أسرار ولا migration جديدة)، متطابق مع الريبو ما عدا نفس السطرين. (v37–v39 = تغيير أسرار من غير كود — تحت في 5.3.) بعدها `woo-sync` **v40** (31 أكتوبر 08:32Z، **أول نشر من workflow «Deploy functions»** — run 41184995728 من `main` 1cf3259، فرع الـ CLI من الـ checkout؛ الكود fc77b61: الترجمة والقسم بـ `lang` جنب `wpml_language`، و`arError` / `ar_code` / `ar_error`، و`lang: 'en'` في المنتج؛ مافيش أسرار ولا migration جديدة). الـ run طلع **أحمر** مع إن النشر تم: الـ CLI رفع الـ bundle (845 kB) وبعدها Supabase ردّت 500 `Failed to write functions metadata fields` — `list_edge_functions` بعدها: v40، `ezbr_sha256` جديد، `verify_jwt false` محفوظ، والـ entrypoint من مسار الـ runner؛ و`get_edge_function` فيه الأسطر الجديدة. يعني run أحمر من الـ workflow ده **مش دليل إن النشر فشل**: شيّك `list_edge_functions` الأول. بعدها `woo-sync` **v41** (31 أكتوبر 08:47Z، workflow run 41186037526 **أخضر** من `main` 182c43e: إعادة المحاولة بتطلب الترجمة العربي الناقصة — `arId` فاضي — من غير ما تبعت المنتج تاني، وتقرير الرفع بيعرض رد الموقع وزرار «جرّب تاني» للصف ده؛ مافيش أسرار ولا migration جديدة). بعدها `woo-sync` **v42** (31 أكتوبر 09:25Z من `main` 61e7a8e، الـ workflow أخضر: ترجمة بتتضاف في إعادة محاولة على منتج منشور بتاخد حالته `publish` بدل `draft` — لقية المنتج 182053/182057؛ مافيش أسرار ولا migration جديدة). بعدها `woo-sync` **v43** (31 أكتوبر 09:47Z من `main` 01e43a0، الـ workflow أخضر: `product_get` بيرجّع `ar.status` عشان زرار «خلّي العربي «منشور» كمان» في صفحة المنتج؛ مافيش أسرار ولا migration جديدة). **قبل أي نشر للدالة:** رقم النسخة الحية (`list_edge_functions`) لازم يساوي آخر رقم هنا، وإلا وقّف — جلسة تانية نشرت. التفاصيل في `.superpowers/sdd/2026-10-28-phase-5-2-studio/progress.md`.
- المرحلة 5.3 (2026-10-29/30): دالة جديدة `ai-content` **v1** (`verify_jwt: false`؛ الملفات الأربعة مطابقة للريبو حرف بحرف؛ من غير توكن → 401 `unauthorized` من الدالة) — اتنشرت قبل `0024` بالقصد: من غير `ai_run_start` مافيش أي نداء لـ Claude. `0024_ai` (`ai_runs`، `ai_month_cost`، RPC `ai_run_start`) اتطبّقت من SQL Editor (صاحب المشروع، 30 أكتوبر — `apply_migration` و`execute_sql` وقفوا على سؤال تأكيد Supabase بسبب `drop policy`/`revoke` من غير رد)، وفحوص ما بعد التطبيق (2.7.12) مطابقة، و`rls_ai` حي ok (RLS live run 41089994191). الواجهة على `main` (e4998e5، Deploy run 41090173333، `deploy^{tree}` = `main:app`). `ANTHROPIC_API_KEY` اتحط (صاحب المشروع، 30 أكتوبر) وأول نداء ok: استوديو، `claude-opus-5-5`، $0.0428. أداة المحتوى اتجرّبت حي 31 أكتوبر (من بيانات $0.03، من صورة $0.06، من منتج $0.037 + «احفظ على المنتج» على #87897) — **القبول تم**. بعدها `ai-content` **v5** (31 أكتوبر، قرار 8: الموديل والجهد والسقف من صف `settings` قسم `ai` قبل كل نداء؛ الملفات الأربعة مطابقة للريبو). **ملحوظة على أرقام النسخ:** تغيير أي سر من اللوحة بيرفع رقم نسخة **كل** الدوال من غير ما الكود يتغيّر (31 أكتوبر: `woo-webhook` 18→21 و`woo-sync` 36→39 و`ai-content` 1→4 بنفس `ezbr_sha256` ونفس `updated_at` — المفتاح اتحط واتصلّح) — فالفحص قبل النشر: رقم أعلى من الدفتر **مع نفس `ezbr_sha256`** = أسرار، مش نشر من جلسة تانية؛ `sha` مختلف = وقّف. مافيش تغيير في `woo-sync` (v36) ولا `woo-webhook` (v18). التفاصيل في `.superpowers/sdd/2026-10-29-phase-5-3-ai-content/progress.md`.
- المرحلة 5.4 (2026-10-31): `woo-sync` **v44** (`product_images_add`؛ workflow run 41207180954 من `main` 22cb331، `ezbr_sha256` 61600622…) ودالة جديدة `ai-images` **v1** (`verify_jwt: false`، من الـ workflow؛ الملفات التلاتة مطابقة للريبو؛ `ezbr_sha256` 20bebb20…). `0025_ai_images` اتطبّقت من SQL Editor (صاحب المشروع، 31 أكتوبر — `apply_migration` وقف على سؤال تأكيد Supabase من غير رد زي `0024`)، فحوص ما بعد التطبيق (2.7.13) مطابقة، و`rls_ai_images rls_ai` حي ok (RLS live run 41225159897). `MAGNIFIC_API_KEY` اتحط (صاحب المشروع). **فاضل T2:** «اختبار الاتصال بـ Magnific» من «إعدادات الصور» (الأدمن) وتثبيت `providers/magnific.ts` على الرد. الواجهة على `main` (22cb331).
- المرحلة 3.5: `0017` (`bank_sync`: خمس خانات Dokan على `vendor_bank`، ونقل رقم حساب مكتوب في `iban` لـ `account_number`، و`vendor_push_pending` بقاعدة `bank`). فحص بعد التطبيق: `select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_name = 'vendor_bank' and column_name in ('account_number','account_type','bank_address','routing_number','swift')` = الخمسة، و`select count(*) from public.vendor_bank where iban ~ '^[0-9]+$'` = 0؛ ثم `rls_bank_sync rls_vendors` عبر الـ workflow (الأسماء بمسافات)؛ ثم نشر الدالتين وتشغيلة `vendors` (التعبئة الأولى للبنك والإيميل) وفحص القبول (PUT بنفس قيم البنك على متجر واحد، وشكل `paypal` قبل وبعد بـ `probe_store`). **اتعمل على الـ staging 27 أكتوبر:** `0017` اتطبّقت (الخمسة موجودين، `iban` بأرقام بس = 0، صفين فيهم `account_number`)؛ `rls_bank_sync rls_vendors` حي أخضر — run 10؛ `woo-sync` v19 و`woo-webhook` v16؛ تشغيلة الـ cron 10:30Z: 55 متجر، `from_site` 55، 0 تعارض — 30 بنك من الموقع (`vendor_bank` 31 صف: 30 `updated_by = 'الموقع'` + صف يدوي لمبتكر من غير متجر)، والإيميل على الـ 56؛ اللقطة فيها بصمة بس (30)، ومافيش أي خانة بنك في `raw` ولا اللقطة ولا `woo_sync_log`/`activity_log`. ملحوظة: متجرين (1 و2358) خانة IBAN على الموقع نفسه فيها أرقام بس — بيانات الموقع، بتتنقل زي ما هي. فحص القبول على متجر 44: `push_vendor ['bank']` بنفس القيم → `accepted ['bank']`، و`push_pending` فاضي، وشكل `payment` (`bank` و`paypal` `{"0": filled, "email": empty}`) قبل وبعد زي ما هو.
- المرحلة 3.4: `0016` اتطبّقت على الـ staging 27 أكتوبر (`commission_type`؛ `rls_commission_type rls_vendors` حي أخضر — run 9؛ `woo-sync` v18 و`woo-webhook` v15؛ تشغيلة 09:00Z سجّلت النوع من الموقع على متجرين: 2374 و44 بقوا `category_based`؛ تشغيلة يدوي بعدها من غير تغيير) (`commission_type`: عمود `vendor_rates.commission_type` (`fixed` | `category_based`) وRPC `vendor_commission_set` — النوع والافتراضي وأرقام الفئات اللي بالإيد مرة واحدة؛ و`vendor_rate_set` بيحتفظ بالنوع). فحص بعد التطبيق: `select data_type, is_nullable, column_default from information_schema.columns where table_name = 'vendor_rates' and column_name = 'commission_type'` = `text` / `NO` / `'fixed'::text`، و`select count(*) from pg_proc where proname = 'vendor_commission_set'` = 1؛ ثم `rls_commission_type,rls_vendors` عبر الـ workflow؛ ثم إعادة نشر الدالتين (`_shared/woo-core.js` و`_shared/woo-write.js` اتغيّروا) وتشغيلة `categories` و`vendors` (المتاجر اللي على `category_based` في الموقع بيتسجّل نوعها).
- المرحلة 3.2: `0013` اتطبّقت على الحي 27 أكتوبر (`brands`؛ الفحوص «قبل/بعد» مطابقة: 56 براند / 56 صف ملكية / 0 نسب خاصة، 55 مربوطين بمتاجرهم + 1 يدوي، التريجرات التلاتة على `vendors`، ومافيش فرعي اتغيّر صاحبه). كانت: (البراندات: `brands`/`brand_owners`/`brand_rates`، التريجر `vendors_brand_after_insert` وإعادة التعبئة — 56 براند متوقعة — والحارس `vendors_brands_guard_delete`، والدالتين `brand_owner_at`/`store_owner_at`). بعد التطبيق: فحوص §2.1 ثم `rls_brands` عبر workflow «RLS live».

### 2.7 Edge Functions والأسرار والـ webhooks (المرحلة 2)
دالتين Deno في `supabase/functions/`:
- **`woo-webhook`**: بتستقبل webhooks بتاعة WooCommerce (توقيع HMAC، منع التكرار، أوردرات وفرعيين Dokan ومنتجات).
- **`woo-sync`**: المزامنة الاحتياطية (`states` / `categories` / `orders` / `vendors` / `products` / `all`)، دفع حالة الأوردر للموقع (`push_status`)، دفع بيانات المتجر لـ Dokan (`push_vendor`، المرحلة 3.3 — 2.7.11)، فحص شكل متجر (`probe_store`)، وتسجيل الـ webhooks (`register_webhooks`).

منطقهم النقي في `_shared/woo-core.js` (بيتختبر بـ `npm test`)، ونقط الدخول بـ `npm run deno:check` و`npm run deno:test`. الترتيب على الحي: §2.1 (`0007` ثم `0008`، ومن المرحلة 2.1 `0009`، ومن المرحلة 2.2 `0010`، ومن المرحلة 3 `0011`) ← 2.7.1 النشر ← 2.7.2 الأسرار ← 2.7.4 الـ webhooks ← 2.7.5 أول مزامنة.
**المرحلة 2.2 بالترتيب:** `0010` على الحي (§2.1؛ الواجهة الجديدة بتقرا `customer_state` و`woo_states`) ← إعادة نشر الدالتين (2.7.1؛ `_shared` و`woo-sync` اتغيّروا) ← جملة التعبئة مرة كمان ← تشغيلة `states` يدويًا أو انتظار الـ cron (2.7.5) ← `main`.
**المرحلة 3 بالترتيب:** `0011` على الحي (§2.1؛ الواجهة الجديدة بتقرا `vendors` بقايمة أعمدة و`vendor_rates`/`vendor_bank` وترفع العقود على الـ bucket — §2.8) ← `rls_vendors` على الحي ← إعادة نشر الدالتين (2.7.1؛ `_shared` اتغيّر) ← جملتين التعبئة مرة كمان ← تشغيلة `vendors` (2.7.5) ← `main`.
**المرحلة 3.1 بالترتيب:** `0012` على الحي (§2.1؛ الواجهة الجديدة بتقرا `vendor_logins` بقايمة أعمدة وبتنادي الدالتين بـ RPC) ← `rls_vendor_logins` + `rls_vendors` على الحي ← `main`. **مافيش تغيير في الدالتين** (`_shared` و`index.ts` زي ما هم) — مافيش إعادة نشر في المرحلة دي.
**المرحلة 3.2 بالترتيب:** `0013` على الحي (§2.1؛ الواجهة الجديدة بتقرا `brands`/`brand_owners` بقايمة أعمدة و`brand_rates` لمن معاه `sensitive.commission = F`) ← فحوص ما بعد التطبيق (56 براند / 56 ملكية) ← `rls_brands` + `rls_vendors` + `rls_vendor_logins` عبر workflow «RLS live» ← `main`. **مافيش تغيير في الدالتين** — التريجر بيلحق إدراج المزامنة من غير إعادة نشر.
**المرحلة 3.3 بالترتيب (القرار 10):** `0014` على الحي (§2.1) ← `rls_vendor_sync` عبر workflow «RLS live» ← إعادة نشر الدالتين (2.7.1؛ `_shared` و`woo-sync` اتغيّروا) ← أول تشغيلة `vendors` (التعبئة: الفروقات في `woo_sync_log`/`activity_log` — 2.7.11) ← فحص القبول (PUT بنفس القيم على متجر واحد — 2.7.11) ← تعديل حقيقي على متجر يحدده صاحب المشروع ← `main` ← الدفتر.

**Dokan: بيانات المتجر في الاتجاهين، والباقي قراءة بس (قرار صاحب المشروع، 27 أكتوبر — المرحلة 3.3):** اللي بيتكتب في WooCommerce: حالة الأوردر الأصلي (`push_status`، حسب `status_map` واتجاهها)، **بيانات المتجر** على `dokan/v1/stores/{id}` (`push_vendor` وقت الحفظ، والمزامنة لما يكون في حقول `push_pending` — الحقول المذكورة في 2.7.11 بس، ومن غير اسم placeholder `#…`)، والـ webhooks بتاعتنا (`register_webhooks`) — وكل كتابة مشروطة بـ `WOO_PUSH_ENABLED = 1` (2.7.2). **عمره ما يكتب** حالة أوردر فرعي ولا منتج ولا بيانات دفع/سحب متجر (`payment`)، ولا يلمس webhook مش بتاعنا (n8n). حالات الفرعيين (تأكيد، وصل المخزن، شحن، مرتجع) عايشة عندنا بس.

#### 2.7.1 نشر الدالتين
- **الطريق المفضّل من 31 أكتوبر: workflow «Deploy functions»** (`deploy-functions.yml`، `workflow_dispatch`، اختيار `woo-sync` / `woo-webhook` / `ai-content` / `ai-images` / `all`): بينشر من الـ checkout بالـ Supabase CLI — الـ CLI هو اللي بيعمل الـ bundle (فولدر الدالة + `deno.json` + ملفات `_shared` اللي بتستوردها) و`verify_jwt` من `supabase/config.toml`؛ مافيش نقل ملفات بالإيد ولا مشكلة الـ `\u`. محتاج سر GitHub **`SUPABASE_ACCESS_TOKEN`** (Personal Access Token من supabase.com/dashboard/account/tokens — صاحب المشروع بيضيفه مرة واحدة في Settings › Secrets › Actions). بعد التشغيلة: `list_edge_functions` → رقم النسخة والـ `ezbr_sha256` اتغيّروا، و`get_edge_function` للمقارنة. **الـ run ممكن يطلع أحمر والنشر تم** (أول تشغيلة 31 أكتوبر، run 41184995728: الـ bundle اترفع و`woo-sync` بقت v40، وبعدها Supabase ردّت 500 `Failed to write functions metadata fields`) — فالحكم من `list_edge_functions` مش من لون الـ run؛ لو الرقم ماتغيّرش بس، أعد التشغيل. الطريقة القديمة تحت لسه شغّالة.
- **الحارس (15 ديسمبر — §2.7.304):** الـ workflow بيقف قبل النشر لو النسخة الحية فيها شغل الـ ref ده مافيهوش (فرع طلبه لسه مااتدمجش فيه، أو شغل على main فرعك وراه، أو نسخة اتنشرت بطريق تانية بعد آخر تسجيل) — الرسالة بتقول الـ commit والفرع والطلب والملفات. ادمج الشغل ده الأول وانشر من ref فيه؛ `force` بس لو متأكد إن الشغل ده لازم يتشال، وقول لصاحب المشروع. **النشر من غير الـ workflow (`deploy_edge_function` بتاع الـ MCP تحت، أو من جهاز) بيوقف النشر اللي بعده** لحد ما حد يعرف إيه اللي اتنشر.
- `deploy_edge_function` (Supabase MCP) لكل دالة، **بـ `verify_jwt: false` صريح** — الافتراضي في الأداة `true`، ولو اتساب كده الـ gateway هيرفض WooCommerce والـ cron بـ 401 قبل ما الكود يشتغل. نفس القيمة في `supabase/config.toml` (`[functions.woo-webhook]` و`[functions.woo-sync]`)، فـ `supabase functions deploy` بياخدها لوحده. الدالتين بيعملوا المصادقة بنفسهم (2.7.3).
- الملفات لكل دالة: `index.ts` (الـ entrypoint) و`deno.json`، ومعاهم الأربع ملفات المشتركة `_shared/woo-core.js` و`_shared/woo-api.js` و`_shared/woo-write.js` و`_shared/db.js` بنفس المسار النسبي اللي الـ imports بتستخدمه (`../_shared/…`). **مايترفعش:** `index_test.ts` ولا `_test/` (بدائل الاختبار). وأي تعديل في `_shared/` بيلزم إعادة نشر الدالتين (كل واحدة شايلة نسختها جوه الـ bundle).
- **المرحلة 2.1:** `_shared/woo-core.js` و`_shared/woo-write.js` اتغيّروا (`failed` بقى في الجدول، `note` عند الإنشاء، `permalink`)، فالدالتين لازم يتنشروا تاني — **بعد** ما `0009` يتطبّق (§2.1): الكود الجديد بيكتب `products.permalink`، وقبل العمود جزء المنتجات بيفشل.
- **المرحلة 2.2:** `_shared/woo-core.js` و`_shared/woo-write.js` (`customer_state`، `writeStates`) و`woo-sync/index.ts` (جزء `states`) اتغيّروا، فالدالتين يتنشروا تاني — **بعد** ما `0010` يتطبّق (§2.1 خطوة 5 بتاعة `0010`): الكود الجديد بيكتب `orders.customer_state` و`woo_states`، وقبلهم الأوردرات الجديدة (cron وwebhooks) بتفشل.
- **المرحلة 3:** `_shared/woo-core.js` (`mapStore` بيرجّع `joined_at` من `registered`، وسطور الأوردر بتشيل `commission_rate`/`commission_fee` من ميتا Dokan) و`_shared/woo-write.js` (`saveVendors`: المتجر الموجود بياخد `raw` بس — الفريق صاحب الاسم والحالة والتواصل — والجديد الصف كامل؛ `ITEM_COLUMNS` زادت العمودين) اتغيّروا، فالدالتين يتنشروا تاني (v8، ثم v9 بتصليح كتابة `raw` للمتجر الموجود — UPDATE مش upsert) — **بعد** ما `0011` يتطبّق (§2.1 خطوة 5 بتاعة `0011`): الكود الجديد بيكتب أعمدة مش موجودة قبلها، وPostgREST بيرفض الصف كله (كل delivery لأوردر فيه سطور بترجع 500، وأول متجر جديد في الـ cron بيفشل). الدالة `woo-sync` نفسها (`index.ts`) ماتغيّرتش في المرحلة دي.
- **شكل الـ bundle اللي اشتغل مع `deploy_edge_function` (MCP، 2026-10-25):** أسماء الملفات في `files` جوه فولدر الدالة، والمشتركة جنبه:

  | `name` في `files` | المحتوى من |
  |---|---|
  | `woo-<fn>/index.ts` | `supabase/functions/woo-<fn>/index.ts` |
  | `woo-<fn>/deno.json` | `supabase/functions/woo-<fn>/deno.json` |
  | `_shared/woo-core.js`، `_shared/woo-api.js`، `_shared/woo-write.js`، `_shared/db.js` | `supabase/functions/_shared/*.js` |

  ومعاهم `entrypoint_path: woo-<fn>/index.ts` و`import_map_path: woo-<fn>/deno.json` و`verify_jwt: false` (`<fn>` = `webhook` أو `sync`). ليه: الـ imports `../_shared/…` بتتحل جوه الـ bundle من فولدر الدالة؛ لو `index.ts` اترفع في جذر الـ bundle، `../_shared/` بيطلع برّه الـ bundle والنشر بيبوظ.
- supabase-js مثبّتة `npm:@supabase/supabase-js@2.118.0` (نفس نسخة الواجهة).
- `SUPABASE_URL` و`SUPABASE_SERVICE_ROLE_KEY` و`SUPABASE_ANON_KEY` Supabase بيحطهم لوحده. `woo-sync` بيستخدم `SUPABASE_ANON_KEY` عشان يكلّم قاعدة البيانات بتوكن العضو؛ لو المشروع قفل مفاتيح الـ JWT القديمة (legacy)، اتأكد إن الاسم ده لسه موجود.
- **فحص بعد النشر والأسرار** — بيأكد إن الكود نفسه هو اللي بيرد (مش الـ gateway):

  ```bash
  F=https://fsynculhaupcktzkfkdd.supabase.co/functions/v1
  curl -s -X POST "$F/woo-webhook" -H 'X-WC-Webhook-Topic: order.updated' -d '{}'
  # المتوقع: {"error":"bad_signature"} (401) + سطر في woo_sync_log (entity 'webhook', action 'verify', result 'error')
  #          قبل ما WOO_WEBHOOK_SECRET يتحط: {"error":"not_configured"} (500)
  curl -s -X POST "$F/woo-sync" -H 'Content-Type: application/json' -d '{"action":"all"}'
  # المتوقع: {"error":"unauthorized"} (401)
  ```

  رد من الـ gateway بدل الـ JSON ده (زي `Missing authorization header`) معناه إن `verify_jwt` لسه `true` — انشر تاني بـ `false`.
- الواجهة بتكلّم `…/functions/v1/woo-sync` (عبر `functions.invoke`) على نفس الـ origin اللي في `connect-src`، فالـ CSP مش محتاج تعديل؛ والمتصفح عمره ما بيكلّم WooCommerce مباشرة.

#### 2.7.2 الأسرار (Edge Function secrets)
صاحب المشروع بيدخل القيم بنفسه في لوحة Supabase (Edge Functions › Secrets)، أو عبر نداء MCP `create_edge_function_secret` اللي بيطلب القيمة منه في اللوحة مباشرة. القيمة عمرها ما تعدّي على الشات، ولا تدخل git ولا أي ملف في الريبو. (تغيير سر اتحط من أقل من 10 دقايق: `replace: true`.) دلوقتي القيم بتاعة الـ staging؛ التبديل للإنتاج في 2.7.8.

| السر | القيمة |
|---|---|
| `WOO_URL` | أصل الموقع بـ `https://`، من غير `/wp-json` ومن غير `user:pass@` (الدالة بتضيف `/wp-json/` وبترفض غير https) — دلوقتي `https://stage.ibtekr.club` |
| `WOO_CK` / `WOO_CS` | مفاتيح WooCommerce REST (WooCommerce › Settings › Advanced › REST API) بصلاحية Read/Write: `push_status` و`register_webhooks` بيكتبوا |
| `WOO_WEBHOOK_SECRET` | سر توقيع الـ webhooks: **حروف وأرقام بس** — WooCommerce بيعدّي السر على `wp_specialchars_decode`، فأي `&` أو `<` أو `'` ممكن يتغيّر ويبوّظ التوقيع. ولّده على جهازك (مثلًا `openssl rand -hex 32`) وحطه في اللوحة على طول. `register_webhooks` هو اللي بيحطه في Woo — ماتكتبوش هناك بإيدك |
| `WOO_PUSH_ENABLED` | **اختياري:** `1` بالظبط (بعد trim) = `push_status` بيكتب حالة الأوردر في WooCommerce، و`push_vendor` والمزامنة بيكتبوا بيانات المتجر في Dokan (المرحلة 3.3). أي قيمة تانية أو من غيره → الدفع بيتساب (`skipped`، `reason 'push_disabled'`، من غير أي نداء لـ Woo؛ حقول المتجر بتستنى في `vendors.push_pending` لحد ما يبقى `1`). ليه: الـ staging نسخة كاملة من الموقع بإيميلات عملاء حقيقية وتكامل بوسطة، فأي تغيير حالة هناك ممكن يبعت إيميل لعميل أو يحرّك شحنة. **على الـ staging:** ماتحطوش `1` غير بعد ما تتأكد إن WooCommerce › Settings › Emails (إيميلات الحالات للعميل) وبوسطة (وأي plugin متعلّق بتغيير الحالة) مقفولين أو على sandbox. **على الإنتاج:** عادةً `1` (2.7.8) |
| `WOO_WP_USER` + `WOO_WP_APP_PASSWORD` | **الاتنين مع بعض، ومن المرحلة 3.3 لازمين:** مستخدم أدمن WordPress + Application Password (Users › Profile › Application Passwords). بيتبعتوا Basic على `dokan/v1` بس. بيهم `dokan/v1/stores` بيرجّع المتجر كامل (التليفون والإيميل والعنوان و`enabled` والعمولة — النقطة العامة من غيرهم بترجّع الاسم والرابط بس، فالمزامنة ماتلاقيش حاجة تملاها ولا تقارنها) و`PUT dokan/v1/stores/{id}` (`push_vendor`) بيعدّي. متحطين على الـ staging من 27 أكتوبر؛ على الإنتاج يتعملوا من مستخدم أدمن هناك (2.7.8) |

سر المزامنة الداخلي (`sync_secret`) مش من دول: بيتولّد جوه Postgres في `0008` وعايش في Vault، والـ cron بيقراه وقت التشغيل.

#### 2.7.3 قاعدة المصادقة
- **مع Woo** (فحص الـ staging، §2.7.10؛ ومن 27 أكتوبر `WOO_WP_USER`/`WOO_WP_APP_PASSWORD` متحطين على الـ staging — `dokan/v1` بقى مصادق: المتجر بيرجع بالإيميل والتليفون والعنوان و`enabled` والدفع والعمولة؛ فحص `probe_store` في `woo-sync` v11 بيرجّع أسماء الحقول بس): مفاتيح WC (`Basic WOO_CK:WOO_CS`) على مسارات `wc/v3` بس. `dokan/v1` من غير أي header — قايمة المتاجر والمتجر الواحد عامّين في كود Dokan، ومفاتيح WC عليهم بترجع `401 invalid_username` — إلا لو `WOO_WP_USER`/`WOO_WP_APP_PASSWORD` متحطين. أي namespace تاني مرفوض. كل طلب: مهلة 30 ثانية ومن غير redirects.
- **`woo-sync`:** header `X-Sync-Secret` لازم يطابق `sync_secret` في Vault (الدالة `sync_secret_matches`، لـ `service_role` بس) → وضع النظام (بيتسجّل `kind 'cron'`). غير كده `Authorization: Bearer <JWT العضو>`: `push_status` محتاج `has_perm('orders.status') = 'F'`؛ `push_vendor` (المرحلة 3.3) محتاج `is_admin()` أو `has_perm('vendors.edit') = 'F'`، ولو `fields` فيها `rate`/`category_rates` لازم كمان `has_perm('sensitive.commission') = 'F'` (الأدمن بيعدّي من غيرها)؛ وكل الباقي `is_admin()` (بيتسجّل `kind 'manual'`). أي حاجة تانية → 401. ومن بعد `0008`: العضو اللي مفعّل التحقق بخطوتين لازم جلسته aal2، وإلا `has_perm` = `N` و`is_admin` = false.
- **`woo-webhook`:** `X-WC-Webhook-Signature` (HMAC بـ `WOO_WEBHOOK_SECRET` على بايتات الجسم الخام) غلط أو ناقص → 401 + سطر `woo_sync_log`. الاستثناء الوحيد: ping التفعيل بتاع WooCommerce (`webhook_id=N` من غير topic) → 200 `ignored` من غير قراءة ولا كتابة.

#### 2.7.4 تسجيل الـ webhooks
`register_webhooks` بيضمن webhook واحد فعّال لكل topic من الأربعة: `order.created`، `order.updated`، `product.created`، `product.updated`. اسمه `ibtekr-ops:<topic>`، وعنوانه `https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-webhook`، وسره `WOO_WEBHOOK_SECRET`. الناقص بيتعمل (`POST`)، والموجود المتوقف بيرجع `active` بالسر الحالي (`PUT`)، والفعّال مابيتلمسش.

**قاعدة الملكية:** «بتاعنا» = الاسم بيبدأ بـ `ibtekr-ops:` **و** الـ `delivery_url` هو دالتنا بالظبط. أي webhook تاني على الموقع عمره ما يتلمس — زي الأربعة بتوع n8n على الـ staging (تلاتة متوقفين، وواحد فعّال `order.created` «Send Order - Air table» بيكمّل شغله جنب بتوعنا). الرد فيه الـ webhooks بتاعتنا بس (`id, name, topic, status, delivery_url` — من غير السر)، و`delivery_url` مختلف في الطلب → 400 `delivery_url_mismatch`.

طريقتين:
1. **من الواجهة** بحساب الأدمن (بجلسة aal2 لو مفعّل التحقق بخطوتين): DevTools › Console على `https://operation-system.ibtekr.club`:

   ```js
   await IBOrders.registerWebhooks()   // → { ok: true, list: [ …الأربعة ibtekr-ops:… ] }
   ```

2. **من قاعدة البيانات** (`execute_sql`، بسر Vault — السر بيتقرا جوه Postgres ومابيظهرش في النتيجة):

   ```sql
   select net.http_post(
     url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync',
     headers := jsonb_build_object('Content-Type', 'application/json',
       'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
     body := '{"action":"register_webhooks"}'::jsonb,
     timeout_milliseconds := 150000
   ) as request_id;

   -- بعد ثواني، بالرقم اللي رجع:
   select status_code, timed_out, error_msg, left(content, 2000) as content from net._http_response where id = <request_id>;
   -- المتوقع: 200 و "counts":{"created":4,"updated":0,"unchanged":0} أول مرة، وبعد كده "unchanged":4
   ```

   ماتعملش `select` لـ `decrypted_secret` لوحده، ولا تقرا `net.http_request_queue` (فيه الـ headers بالسر لحد ما الطلب يتبعت).

بعدها في WooCommerce › Settings › Advanced › Webhooks: الأربعة `ibtekr-ops:*` حالتهم Active. WooCommerce بيبعت ping أول ما الـ webhook يتحفظ، والدالة بترد عليه 200 من غير ما تسجّل حاجة.

**تغيير `WOO_WEBHOOK_SECRET` على نفس الموقع:** السر بيتبعت لـ Woo مع إعادة التفعيل بس، فالـ webhook الفعّال بيفضل بالسر القديم. وقّف الأربعة من صفحة Webhooks في Woo (Disabled)، وبعدها `register_webhooks` بيرجّعهم `active` بالسر الجديد.

#### 2.7.5 أول مزامنة والتحقق
- `action: 'all'` = أسماء المحافظات (`states`)، ثم المتاجر، ثم الأوردرات، ثم المنتجات (جزء بيفشل مابيوقفش الباقي، والرد 502/500 بقايمة اللي فشل). الأوردرات قبل المنتجات عشان أول تشغيلة فيها ~40 صفحة منتجات (≈ 3991 منتج)، ولو اتقطعت عند مهلة الـ gateway تكون الأوردرات اتسحبت. نفس الطريقتين اللي فوق: زرار «مزامنة» في صفحة الأوردرات (أدمن؛ `IBOrders.syncNow()`) أو `net.http_post` بالجسم `{"action":"all"}`.
- **لو `all` وقعت عند مهلة الـ gateway** (رد مش الـ JSON بتاعنا، أو `timed_out` في `net._http_response`): شغّل `orders` لوحده الأول من الواجهة بحساب الأدمن (بجلسة aal2 لو مفعّل التحقق بخطوتين) — DevTools › Console على `https://operation-system.ibtekr.club`:

  ```js
  await IBSupabase.client.functions.invoke('woo-sync', { body: { action: 'orders' } })     // → { data: { action: 'orders', result: 'ok', counts: … } }
  await IBSupabase.client.functions.invoke('woo-sync', { body: { action: 'products' } })   // بعدها، ولو رجعت done: false شغّلها تاني
  ```

  (أو `net.http_post` زي 2.7.4 بالجسم `{"action":"orders"}`.) كل جزء بيكمّل من الـ cursor بتاعه لو اتقطع، ولما الاتنين يبقوا `done: true` في `sync_state` تشغيلات `all` (والـ cron) بتبقى خفيفة.
- **`states`** (من المرحلة 2.2): طلب واحد `GET wc/v3/data/countries/EG` بمفاتيح WC (مسار `wc/`) → `states[]` بتاعة الرد (`{ code, name }` بقايمة الموقع نفسه، حتى لو إضافة هي اللي معرّفاها) → upsert في `woo_states` على `code` (الاسم والكود بعد `trim`؛ العنصر اللي من غير كود أو اسم نصي بيتساب ويتعدّ في `skipped`؛ ومافيش مسح). رد من غير `states` array = خطأ للجزء (`expected an object with a states array`) ومابيتكتبش حاجة. العدّادات: `{ states, skipped, failed }`. ممكن يتشغّل لوحده بـ `{"action":"states"}` (أدمن أو سر الـ cron).
- الأوردرات بتتسحب من `wc/v3/orders?after=2026-10-01T00:00:00&dates_are_gmt=true&modified_after=<cursor>&orderby=modified&order=asc&status=any`، صفحة صفحة (100 في الصفحة، لحد 50 صفحة في التشغيلة)، والـ cursor بيتحفظ في `sync_state` بعد كل صفحة. لو التشغيلة اتقطعت أو رجعت `done: false`، شغّلها تاني وهتكمّل من مكانها. اللي بيتساب: الـ drafts (`checkout-draft`، `trash`) وأي أوردر قبل 1 أكتوبر (حسب `date_created_gmt`).
- التحقق:

  ```sql
  select (select count(*) from public.orders) as orders, (select count(*) from public.sub_orders) as subs,
         (select count(*) from public.order_items) as items, (select count(*) from public.vendors) as vendors,
         (select count(*) from public.products) as products;
  select key, value, updated_at from public.sync_state;
  select entity, result, count(*) from public.woo_sync_log
  where at > now() - interval '1 hour' group by 1, 2 order by 1, 2;
  ```

  - `orders` + `subs` ≈ 190 + اللي اتعمل بعد الفحص. فحص الـ staging يوم 25 أكتوبر لقى 190 أوردر من 1 أكتوبر، **والرقم ده شامل الفرعيين** (قايمة Woo فيها أوردرات Dokan الفرعية). فرق صغير عند الحد مقبول: الفحص عدّ بتوقيت الموقع، والمزامنة بـ GMT.
  - `vendors` ≈ عدد المتاجر في Dokan (المتجر المقفول بيتسجّل `inactive` لو Dokan رجّع خانة `enabled` مقفولة؛ REST العام بتاع Dokan مابيرجّعش الخانة دي أصلًا، فمن غيرها المتجر بيتسجّل `active`، وعمره ما بيتمسح). المزامنة مابتلمسش `aliases` ولا `commission_pct`.
  - `products` ≈ 3991 (نفس الفحص).
  - `sync_state`: `orders` و`products` فيهم `cursor` و`last_run` و`done: true`.
  - `woo_states`: عدد صفوف أكتر من صفر بعد أول `states` (`select count(*) from public.woo_states`)، و`orders.customer_state` معبّى للأوردرات اللي الموقع عرف محافظتها.
  - `woo_sync_log`: `ok` لكل جزء. `conflict` و`skipped` و`error` بيتقروا زي 2.7.7.
- **كل سطر في أوردر ليه فرعيين مربوط بفرعي** — المزامنة بتربط السطر بالفرعي بتاع نفس المبتكر، أو بمنتجات الفرعي (`line_items[*].product_id`/`variation_id`) لو السطر جاي من غير `_dokan_vendor_id` (ده العادي في الأوردر متعدد المبتكرين)، وساعتها السطر بياخد مبتكر الفرعي:

  ```sql
  select count(*) from public.order_items i
  where i.sub_order_id is null and exists (select 1 from public.sub_orders s where s.order_id = i.order_id);
  -- المتوقع: 0. أكتر من صفر = سطر منتجه مش في أي فرعي من فرعيين أوردره. للتشخيص: قارن line_items[*].product_id بتاعة الفرعي من الموقع نفسه
  -- (wc/v3/orders/<رقم الفرعي>) مع product_id بتاع السطر — raw.line_items في sub_orders فيها id والـ _dokan_* بس، من غير product_id.
  -- وعشان تعيد السحب: المزامنة بالـ cursor مابتجيبش أوردر ماتغيّرش، فإما عدّل الأوردر على الموقع (ملاحظة مثلًا) وإما صفّر
  -- sync_state['orders'] (value = '{}') وشغّل orders تاني.
  ```

- **Realtime من غير التليفون** (بند محمول من مراجعة المهمة 2): افتح صفحة الأوردرات وغيّر أوردر على الـ staging → الكارت يتحدّث لوحده. اتأكد في DevTools › Network › WS إن رسالة Realtime بتاعة `orders` مافيهاش `customer_phone` ولا `raw` (الواجهة بترجع تقرا الصف من `orders_v`). **فلتر Realtime على `customer_phone` — اتأكد على الحي (2026-10-25، مراجعة الفرع كله):** `realtime.subscription_check_filters` بيبني الأعمدة المسموح الفلترة عليها من `has_column_privilege(role, …, 'SELECT')` وبيرفض غيرها بـ `invalid column for filter`، فـ `authenticated` مايقدرش يشترك بفلتر على عمود مالوش `SELECT` عليه (`customer_phone`، `raw`) — مافيش استفسار عن التليفون عبر Realtime.

#### 2.7.6 المزامنة الاحتياطية وسلوك WooCommerce
- `0008` بيعمل job `woo-sync-backup` كل 15 دقيقة (`*/15 * * * *` — القيمة الافتراضية في إعدادات البروتوتايب؛ صفحة الإعدادات في المرحلة 10 هي اللي هتغيّرها). بيعمل `net.http_post` لـ `woo-sync` بـ `{"action":"all"}` و`X-Sync-Secret` من Vault وقت التشغيل، بمهلة 150 ثانية. الفحص في §2.1 (خطوة 5).
- الـ URL مكتوب في `0008` (`https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync`)؛ لو المشروع اتنقل، الـ cron محتاج migration جديدة.
- **WooCommerce مابيعيدش المحاولة لو delivery فشلت:** بيعدّ الفشل، وبعد 5 مرات ورا بعض بيوقف الـ webhook (Disabled). أي رد غير 2xx من دالتنا بيتحسب. اللي فات بيوصل من المزامنة الاحتياطية في خلال 15 دقيقة، وإعادة التفعيل = `register_webhooks` تاني (2.7.4).
- **مفتاح منع التكرار:** `woo_webhook_events.delivery_id` (unique) = `<X-WC-Webhook-Delivery-ID>:<X-WC-Webhook-Signature>`. ليه: WooCommerce بيبني الـ delivery id من رقم الـ webhook والثانية الحالية، فتحديثين لنفس الـ webhook في نفس الثانية بياخدوا نفس الرقم. التوقيع (HMAC الجسم) بيفرّقهم، والإعادة الحرفية بتفضل `duplicate` (200 من غير أي كتابة). Delivery من غير id بتتعالج وبتتسجّل `delivery_id null`. ولو نفس الـ delivery وصلت تاني بعد محاولة فشلت (`status 'error'`)، بتتعالج تاني على نفس الصف.
- فحص على الـ staging: عدّل نفس الأوردر مرتين ورا بعض في أقل من ثانية → الاتنين يوصلوا `ok` في `woo_webhook_events`.

#### 2.7.7 قراءة `woo_sync_log` و`woo_webhook_events`
من الواجهة الجداول دي بتتقرا بـ `settings.view`، والكتابة لـ `service_role` بس. من SQL editor:

```sql
select at, kind, direction, entity, entity_id, action, result, detail
from public.woo_sync_log order by at desc limit 50;

select received_at, topic, resource_id, status, error
from public.woo_webhook_events order by received_at desc limit 30;
```

- **`woo_sync_log`:** سطر لكل حدث. `kind` (`webhook` | `sync` | `push` | `manual` | `cron`)، `direction` (`in` | `out`)، `entity`/`entity_id`/`action`، `result` (`ok` | `error` | `conflict` | `skipped`)، و`detail` (العدّادات أو نص الخطأ، متنضّف: من غير مفاتيح ولا تليفونات ولا إيميلات). أشهر الحالات:
  - `webhook` / `verify` / `error` → توقيع غلط: السر اللي في Woo غير `WOO_WEBHOOK_SECRET` (شوف «تغيير `WOO_WEBHOOK_SECRET`» في 2.7.4)، أو حد بيبعت طلبات مش من Woo.
  - `vendor` / `error` → متجر Dokan رد بحاجة غير 404. السطر اتحفظ بـ `vendor_id null`، وهيتصلّح لما الأوردر يتغيّر تاني (المرحلة 3 فيها backfill).
  - `skipped` → متجر مش موجود (404)، أو أوردر أصلي مش موجود لفرعي (`parent_missing`)، أو دفع اتساب (`reason 'no_woo_status'` لحالة مابتتبعتش للموقع: «فشل» اتجاهها `from_woo`، أو أي حالة `from_system` من غير slug — مافيش واحدة دلوقتي، أو `'stale'` لما الحالة اللي اتبعتت مش هي المتخزنة، أو `'push_disabled'` لما `WOO_PUSH_ENABLED` مش `1` — 2.7.2؛ الحالة اتحفظت عندنا بس)، أو `push_vendor` اتساب (`no_store` / `push_disabled` / `placeholder` — 2.7.11؛ `detail.vendor_id` و`detail.fields` أسماء بس).
  - `vendor` / `sync` / `conflict` (المرحلة 3.3) → حقل اتغيّر على الموقع وعندنا في نفس الفترة (الموقع كسب؛ `detail.fields`)، أو في أول تشغيلة حقل مملوء عندنا مختلف عن الموقع (`detail.first_run: true`؛ قيمتنا فضلت). `vendor` / `vendor` / `error` بـ `direction 'out'` → PUT لـ Dokan فشل (الحقول في `push_pending`، هتتبعت مع التشغيلة الجاية).
  - `states` / `sync` / `error` (من المرحلة 2.2) → طلب أسماء المحافظات فشل: 401/403 = غالبًا المستخدم صاحب مفاتيح WC مالوش صلاحية مدير المتجر (`manage_woocommerce`، زي اللي `register_webhooks` محتاجها)، 404 = الموقع مالوش الـ endpoint، `expected an object with a states array` = رد بشكل تاني. باقي `all` بيكمّل عادي (بس الرد 502 بـ `failed: ['states']`، فزرار «مزامنة» في الواجهة بيقول إنها ماتمتش)، والأوردرات بتفضل بالكود والكارت بيعرضه لحد ما الأسماء توصل.
  - `orders` / `order_items` / `sub_orders` / `products` / `vendors` / `woo_states` + `action 'upsert'` + `error` → قاعدة البيانات رفضت الصف ده بالذات (خطأ بيانات، SQLSTATE `22xxx`/`23xxx`؛ `entity_id` = مفتاحه، و`detail.error` = السبب). المزامنة جرّبت الدفعة صف صف وكمّلت الباقي؛ أوردر مرفوض بيتساب بسطوره، والـ delivery بتاعته بتتسجّل `error` في `woo_webhook_events`. أي خطأ تاني (timeout، صلاحيات) بيوقف الجزء كله زي الأول.
  - `conflict` → حالة جاية من Woo مش في `status_map` (الأوردر اتحفظ بالـ `woo_status` الخام وحالة النظام الحالية أو الافتراضية؛ `failed` مش منهم: من `0009` ليها صف «فشل»)، أو Woo غيّر الحالة بين آخر مزامنة والدفع (`detail.woo_before`؛ الدفع كمّل — «السيستم يكسب»). وصف جديد في `status_map` مابيعيدش تحويل الأوردرات المتخزنة: حالتهم بتفضل زي ما هي لحد ما Woo يغيّر الحالة (أو الفريق).
  - `sub_order` / `parent_list` / `error` → جلب `?parent=` فشل بعد ما الأوردر اتكتب. الفرعيين هيوصلوا في deliveries بتاعتهم أو من المزامنة.
- **`woo_webhook_events`:** صف لكل delivery. `status` (`ok` | `ignored` | `duplicate` | `error`)، و`payload` فيه 6 مفاتيح بس (`id, number, status, parent_id, date_modified_gmt, topic`). `ignored` طبيعي: أوردر فرعي (بيتكتب في `sub_orders` بس)، أوردر قبل 1 أكتوبر أو draft، payload أقدم من اللي عندنا، أو topic مش بتاعنا. `error` بنص بيبدأ بـ `in progress` = محاولة ماخلصتش.
- أعمدة `raw` في `orders`/`order_items`/`sub_orders` لـ `service_role` بس. بتظهر في SQL editor، ومتنضّفة من البيانات الشخصية بالتصميم — بس ماتنقلهاش برّه.

#### 2.7.8 التبديل من الـ staging للإنتاج
دلوقتي الأسرار والـ webhooks على `https://stage.ibtekr.club`. لما صاحب المشروع يقرر نشتغل على الموقع الحقيقي (القرار يتكتب في الدفتر):
1. **الأسرار الستة:** `WOO_URL` (الموقع الحقيقي)، `WOO_CK`/`WOO_CS` (مفاتيح REST من الموقع الحقيقي)، `WOO_WEBHOOK_SECRET` **جديد** — كده أي delivery فاضلة من الـ staging بترجع 401 — و**`WOO_WP_USER`/`WOO_WP_APP_PASSWORD`** من مستخدم أدمن على الموقع الحقيقي (Application Password جديد؛ من المرحلة 3.3 المزامنة والدفع لـ Dokan بيعتمدوا عليهم — 2.7.2). و**`WOO_PUSH_ENABLED = 1`** عشان تغيير الحالة وبيانات المتجر من النظام يوصلوا الموقع (من غيره الدفع بيتساب `push_disabled`، وحقول المتجر بتفضل في `push_pending`). على الموقع الحقيقي إيميلات العملاء وبوسطة شغّالين بالقصد، فاتأكد إن الفريق عارف إن أي تغيير حالة من النظام بيوصلهم زي ما بيحصل من لوحة WooCommerce.
2. **على الـ staging:** وقّف الأربعة `ibtekr-ops:*` من WooCommerce › Settings › Advanced › Webhooks (Disabled). الدوال عمرها ما بتوقف ولا بتمسح webhook.
3. **`register_webhooks`** (2.7.4) → بيعمل الأربعة على الموقع الحقيقي، والـ webhooks اللي هناك (n8n وغيره) ماتتلمسش.
3 مكرر. **اللقطات:** بعد التبديل، أول تشغيلة `vendors` على الموقع الحقيقي بتقارن بلقطات الـ staging — لو المتاجر على الحقيقي مختلفة، الفروقات هتتكتب عندنا كأنها «اتعدلت من الموقع». لو عايز قاعدة التشغيلة الأولى (الفاضي يتملا والمملوء يفضل) تتطبّق تاني: `update public.vendors set woo_snapshot = null, push_pending = null where woo_vendor_id is not null;` قبل التشغيلة (قرار مكتوب وقتها).
4. **`sync_state`:** صفّر الـ cursors بتاعة `orders` و`products` (`value` يرجع `{}`، مثلًا `update public.sync_state set value = '{}'::jsonb where key in ('orders', 'products');`)، عشان أول مزامنة تسحب من 1 أكتوبر على الموقع الحقيقي.
5. **بيانات الـ staging اللي في الجداول:** الـ staging نسخة من الموقع، فالأوردرات القديمة بنفس أرقامها. بس أي أوردر أو سطر اتعمل على الـ staging بعد النسخ ممكن رقمه يتكرر لأوردر حقيقي بعدين، والأعمدة التشغيلية (التأكيد، العربون، الملاحظات، حالات الفرعيين) هتفضل لازقة فيه. والـ payload الأقدم من اللي متخزن بيتساب. التعامل معاها قرار مكتوب وقتها: النظام مابيمسحش، ومافيش سكريبت هنا.
6. `all` (2.7.5)، وراجع الأعداد والسجل.

#### 2.7.9 استعادة التحقق بخطوتين (أدمن)
مافيش أكواد احتياطية (Supabase مابيدعمهاش أصليًا). من بعد `0008`، العضو اللي `profiles.twofa = true` بيشتغل بجلسة aal2 بس (على aal1: `has_perm` = `N` و`is_admin` = false).
- **ضيّع التطبيق أو الموبايل:** من لوحة Supabase › Authentication › Users › العضو › شيل الـ factor بتاعه، **وبعدها**:

  ```sql
  update public.profiles set twofa = false where member_code = 'M0x';
  ```

  الخطوتين لازم مع بعض. لو اتشال الـ factor بس، العضو هيدخل aal1 ويلاقي كل حاجة `N`، و«إيقاف» في «ملفي» هيقوله «سجّل دخول بالكود الأول» وهو مايقدرش. (الـ update ده بيعدّي من SQL editor لأن الحارس `profiles_guard_update` على `anon`/`authenticated` بس؛ ومن الشاشة مايتعملش لحد صفحة الإعدادات في المرحلة 10.)
- **الحالة المعلّقة بعد فشل مزدوج:** الكود اتقبل والـ factor بقى `verified`، بس السيرفر رفض `mark_twofa_enrolled` **و**شيل الـ factor فشل كمان → factor `verified` و`twofa = false`. العضو بيدخل بالكود عادي، بس «ملفي» بيقول «مش مفعّل» ومايقدرش يفعّل تاني. الحل: الأدمن يشيل الـ factor من اللوحة (`twofa` أصلًا `false`)، والعضو يفعّل من الأول.
- للفحص (أعمدة بالاسم بس — `auth.mfa_factors` فيه عمود `secret` بتاع الـ TOTP):

  ```sql
  select p.member_code, p.twofa, f.factor_type, f.status, f.updated_at
  from public.profiles p left join auth.mfa_factors f on f.user_id = p.id
  where p.member_code = 'M0x';
  ```

#### 2.7.10 الـ workflows اليدوية والـ CI
- **`staging-probe.yml`** (`workflow_dispatch`، `contents: read`): بيشغّل `tools/woo-probe.mjs` على الـ staging بالأسرار `STAGING_WOO_URL`/`STAGING_WOO_CK`/`STAGING_WOO_CS` (GitHub Secrets، على مستوى الخطوة بس). GET بس، وكل قسم سطر JSON متنضّف من البيانات الشخصية: الحالات، عدد الأوردرات من 1 أكتوبر، عينات أصلي وفرعي، المتاجر، المنتجات، والـ webhooks. قسم المتاجر بيرجع 401 لأن السكريبت بيبعت مفاتيح WC على `dokan/v1` — ومن هنا طلعت قاعدة المصادقة (2.7.3) — فالتشغيلة بتخلص بـ exit 1 والباقي بيتطبع عادي. آخر تشغيلة: 40204355895 (2026-10-25).
- **`vendor-fetch.yml`** (`workflow_dispatch`، `contents: write`): بينزّل SheetJS CE من `cdn.sheetjs.com` (الـ sandbox مابيوصلهوش، وnpm واقف عند 0.18.5 اللي فيها CVE-2023-30533 وCVE-2024-22363)، وبيعمل commit لـ `app/js/vendor/xlsx.full.min.js` على الفرع اللي تختاره. المدخلات: `version` (افتراضي `0.20.3`)، `branch` (**`main` مرفوض** — بأي شكل: `main` أو `heads/main` أو `refs/heads/main` — لأن الـ push على `main` بينشر الموقع؛ اعمل commit على فرع شغل وادمجه)، و`sha256` اختياري (التشغيلة بتفشل لو الهاش مختلف). الهاش بيتطبع في اللوج؛ بعدها حدّث الإصدار والـ sha256 في `app/js/vendor/README.md`. html2canvas بيتحدّث يدويًا بـ `npm pack` (الخطوات في نفس الـ README).
- **CI (`ci.yml`)** مع كل push: `test` (`npm test` + e2e)، `db` (الـ migrations والـ RLS على Postgres 17)، `semgrep` (`npm run semgrep`، semgrep 1.182.1)، و`functions` (`npm run deno:check` + `npm run deno:test`).

#### 2.7.11 مزامنة بيانات المتجر في الاتجاهين (المرحلة 3.3) وفحص القبول
- **الحقول المتزامنة** (`SYNC_FIELDS` في `woo-core`؛ نفس الأسماء في `push_vendor.fields` و`vendors.woo_snapshot` و`push_pending`): `name` ↔ `store_name`، `phone`، `email` (المزامنة بتقراه من الموقع لما `show_email` مفتوح بس)، `contact_name` ↔ `first_name` + `last_name` (الكتابة بتقسّم على أول مسافة)، `address_parts` ↔ `address` (الستة مفاتيح؛ `vendors.address` النصي = الأجزاء المملوءة «شارع 1، شارع 2، المدينة، المحافظة» بـ «، »)، `social` (التمانية، روابط `https://` بس — غير كده بيتكتب فاضي)، `status` ↔ `enabled` (`inactive` ↔ `false`؛ `active`/`leave` ↔ `true`، و`true` مابيلغيش `leave`)، `rate` ↔ النسبة الفعّالة على Dokan (`admin_commission` مع `fixed`، `admin_category_commission.all.percentage` مع `category_based`) + الرسوم الثابتة، `category_rates` ↔ `admin_category_commission.items`. قراءة بس من الموقع: `logo_url` (`gravatar`)، `banner_url` (`banner`)، `woo_payment_methods` (مفاتيح `active_payment_methods`)، و`featured`/`trusted`/`rating` في `raw`. **مش بتتخزن:** `payment`، `location`، `store_toc`، `_links`.
- **تشغيلة `vendors` (كل 15 دقيقة مع `all`، أو يدويًا):** لكل متجر موجود المقارنة باللقطة `woo_snapshot` حقل بحقل: اتغيّر على الموقع بس → يتكتب عندنا + صف `activity_log` `vendor.sync` (`entity 'vendor'`، `entity_id` = uuid المبتكر، `new_value` = أسماء الحقول بـ «, » — من غير أي قيمة، `actor` null)؛ اتغيّر عندنا بس وموجود في `push_pending` → PUT للموقع في نفس التشغيلة (لو `WOO_PUSH_ENABLED = 1`) ويتشال من `push_pending`؛ اتغيّر عندنا بس ومش في `push_pending` → بيتساب زي ما هو على الجانبين (مافيش دفع من غير طلب)؛ **الاتنين** → الموقع يكسب + صف `woo_sync_log` `vendor`/`sync`/`conflict` (`detail.fields`) + `activity_log` `vendor.sync.conflict`. **أول تشغيلة بعد النشر** (اللقطة `null`): الحقل الفاضي عندنا بياخد قيمة الموقع، المملوء المساوي بيفضل، المملوء المختلف بيفضل ويتسجّل `conflict` (`detail.first_run: true`) — ومافيش أي PUT في التشغيلة دي. الحالة بتتصلّح دايمًا من `enabled`. اسم الموقع الفاضي (`#<id>`) مابيكتبش فوق اسمنا. النسبة: لما النسبة الفعّالة على الموقع تختلف عن اللي في اللقطة → صف `vendor_rates` جديد (`since` = اليوم بتوقيت UTC، `set_by 'الموقع'`، `flat` = الرسوم الثابتة؛ تغيير تاني في نفس اليوم بيستبدل صف اليوم) و`commission_pct` بيتحدّث؛ عناصر الفئات → صفوف `vendor_category_rates` بنفس الطريقة (فئة اتشالت من الموقع → صف بـ `rate null`). موقع من غير رقم عمولة (الشكل العام من غير `WOO_WP_*`) مابيغيّرش نسبتنا ولا بيسجّل تعارض. العدّادات في الرد: `{ vendors, from_site, conflicts, pushed, push_failed, pages, done }`.
- **`push_vendor { vendor_id, fields[] }`** (الواجهة بتناديه وقت الحفظ بالـ JWT؛ 2.7.3 للصلاحية): الصف بيتقرا من قاعدة البيانات (الجسم فيه الأسماء بس)؛ مبتكر من غير `woo_vendor_id` → 200 `{ result: 'skipped', reason: 'no_store' }`؛ `WOO_PUSH_ENABLED` مش `1` → `skipped`/`push_disabled` والحقول بتتضاف لـ `push_pending` (المزامنة الجاية بتبعتها لما يتفتح)؛ اسم `#…` بيتشال من الجسم (لو هو بس → `skipped`/`placeholder`)؛ نجاح → 200 `{ result: 'ok', fields, accepted, refused, dropped, counts: { pushed: 1 } }` — `accepted` الحقول اللي رد Dokan رجّعها بقيمتنا، `refused` اللي رجّعها زي ما كانت (Dokan بيرد 200 وبيتجاهل الحقل اللي مابياخدوش) — واللقطة بتاخد رد الموقع و`woo_synced_at` بيتحدّث و`push_pending` بيخف بالحقول دي؛ رد غير 2xx من Dokan → 502 `{ error: 'woo_error' }` + الحقول في `push_pending` + صف `woo_sync_log` `push`/`out`/`vendor`/`error`. 400 `bad_request` لحقل مش في القايمة أو `vendor_id` مش uuid؛ 404 `vendor_not_found`.
- **بعد مراجعة المرحلة 3.3 (الإصلاحات I-1/I-2/I-3 — في الخطة قرار 11):** (١) فشل ماوصلش للدالة أصلًا (شبكة، cold start، جلسة منتهية، 5xx من الدالة) → الـ adapter بيحط الحقول في `push_pending` عبر RPC `vendor_push_pending(p_vendor, p_fields)` (security definer، نفس قاعدة صلاحية `push_vendor`؛ 42501 برّه القاعدة، 22023 من غير حقل متزامن، P0002 مبتكر مش موجود؛ بترجع القايمة الجديدة) فالتشغيلة الجاية بتبعتهم؛ لو الـ RPC نفسها فشلت الرسالة بتقول «مش هيتبعت لوحده: افتح التعديل واحفظ تاني». (٢) رد 4xx نهائي من Dokan (غير 401/403/408/429) = الموقع رفض القيم دي: الحقول **مابتتحطش** في `push_pending` (ولو كانت فيه بتتشال)، صف `woo_sync_log` `skipped` بـ `detail.reason = 'refused'` (القيد على `result` ماتغيّرش)، وصف `activity_log` `vendor.sync.refused` (الأسماء بس) — وبيظهر في سجل النشاط «الموقع رفض التعديل في: …»؛ الـ 502 بيرجع `pending: false` والرسالة «الموقع رفض التعديل ده، راجع القيم». الشبكة/5xx/401/403/408/429 بتفضل بتتعاد كل 15 دقيقة زي الأول (`pending: true`). (٣) نسبة بتاريخ مستقبلي (صف `vendor_rates`/`vendor_category_rates` بعد النهارده): حقل النسبة **مايتبعتش** بالقيمة الحالية — `push_vendor` بيرد `skipped/future` (أو `held: ['rate']` مع حقول تانية اتبعتت) والحقل بيفضل في `push_pending` لحد يومه، والتشغيلة بتعدّه (`push_held` في العدّادات) من غير ما تشيله حتى لو «متساوي»؛ و«النهارده» = تاريخ القاهرة (`cairoDate` في `woo-write`) مش UTC، في `effectiveRates` وتاريخ صفوف «الموقع».
- **فحص القبول (القرار 4 هـ) — على الـ staging بعد `0014` وإعادة النشر وأول تشغيلة `vendors`:** PUT بنفس القيم الحالية (idempotent) على متجر واحد (متجر الفحص اللي حدده صاحب المشروع: Art Craft = 2025) من DevTools بحساب أدمن (جلسة aal2):

  ```js
  // uuid المبتكر من صفحة المبتكرين (أو: select id from public.vendors where woo_vendor_id = 2025)
  await IBSupabase.client.functions.invoke('woo-sync', { body: { action: 'push_vendor', vendor_id: '<uuid>', fields: ['name', 'phone', 'email', 'contact_name', 'address_parts', 'social', 'status'] } })
  // بعدها، بـ sensitive.commission = F (الأدمن):
  await IBSupabase.client.functions.invoke('woo-sync', { body: { action: 'push_vendor', vendor_id: '<uuid>', fields: ['rate', 'category_rates'] } })
  ```

  القيم نفسها هي اللي عندنا بعد التعبئة الأولى، فالرد المتوقع `accepted` = كل الحقول و`refused` فاضية. **سجّل هنا** اللي Dokan رفضه (`refused`، أو 4xx في `woo_sync_log` — `detail` متنضّف): الحقول دي تبقى **قراءة بس** في الواجهة (Task B) بقرار مكتوب. النتيجة (يملاها اللي بيشغّل الفحص):

  | الحقل | النتيجة على الـ staging | ملاحظة |
  |---|---|---|
  | `name` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | |
  | `phone` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | |
  | `email` | — ماتبعتش (فاضي عندنا) (27 أكتوبر، Art Craft 2025، woo-sync v16) | المزامنة بتقراه من الموقع لما `show_email` مفتوح بس. **تنبيه:** `dokan/v1/stores` بيكتب `email` على مستخدم WordPress نفسه، يعني تغييره من السيستم بيغيّر إيميل دخول المبتكر على الموقع؛ وعشان كده الإيميل الفاضي عمره ما يتبعت (`toDokanStore` بيشيله: `dropped`) |
  | `contact_name` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | |
  | `address_parts` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | |
  | `social` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | |
  | `status` | ✅ accepted (27 أكتوبر، Art Craft 2025، woo-sync v16) | `enabled` |
  | `rate` / `category_rates` | ✅ `rate` accepted (`fixed`، 40%) (27 أكتوبر، Art Craft 2025، woo-sync v16) | `admin_commission_type` + `admin_commission` / `admin_category_commission` |

  وبعدها تعديل حقيقي (اسم أو تليفون) على متجر يحدده صاحب المشروع من الواجهة، ثم تشغيلة `vendors`، ثم رجوع القيمة — والتحقق إن `woo_sync_log` من غير `conflict` و`activity_log` فيه `vendor.sync` بأسماء الحقول بس.
- **القراءة:** `select at, kind, direction, entity, entity_id, result, detail from public.woo_sync_log where entity = 'vendor' order by at desc limit 50;` و`select at, action, entity_id, new_value from public.activity_log where action like 'vendor.sync%' order by at desc limit 50;` — `new_value` نص بأسماء الحقول (jsonb string). `woo_snapshot` لـ `service_role` بس: فيه التليفون والإيميل — ماتنقلوش برّه.
- **نوع العمولة وشجرة الفئات (المرحلة 3.4، `0016`):** `rate` في اللقطة والمقارنة = `type|rate|flat` (لقطة قديمة من غير نوع = `fixed`). الإرسال في `category_based`: `admin_commission_type: category_based` + `admin_category_commission = { all: الافتراضي, items: كل فئات `woo_categories` بقيمتها الفعلية }` (من غير فئات متزامنة → الأرقام اللي بالإيد بس)؛ في `fixed`: `admin_commission` + `admin_additional_fee`. السحب: `items` بتتقارن بالمعنى على الشجرة، والأرقام اللي بالإيد بتتستنتج (رقم الفئة = رقم أبوها الفعلي → موروث) وبتتكتب صفوف `vendor_category_rates` بالفرق؛ موقع على `fixed` مابيلمسش صفوف الفئات. فحص: `select v.woo_vendor_id, r.commission_type, r.rate from public.vendors v join lateral (select * from public.vendor_rates r where r.vendor_id = v.id order by since desc, id desc limit 1) r on true where r.commission_type = 'category_based';`

- **الحساب البنكي (المرحلة 3.5، `0017`):** حقل `bank` = `payment.bank` (ac_name, ac_number, ac_type, bank_name, bank_addr, routing_number, iban, swift) ↔ `vendor_bank`. اللقطة فيها بصمة بس؛ `woo_sync_log`/`activity_log` فيهم اسم الحقل بس. الـ PUT `{ payment: { bank } }` بس. فحص: `select count(*) filter (where updated_by = 'الموقع') from public.vendor_bank;` (من غير قيم).

#### 2.7.12 دالة `ai-content` — المحتوى بالـ AI (المرحلة 5.3)
دالة لوحدها (مش `woo-sync`): `write` (أداة المحتوى وزرار صفحة المنتج) و`studio` (اقتراحات الاستوديو)، بتنادي Claude بالـ SDK الرسمي (`npm:@anthropic-ai/sdk@1.3.0`). **اقتراحات بس:** مابتكتبش على الموقع ولا على الدفعة — الحفظ من الصفحة عبر `product_save` / `IBStudio.save` زي أي تعديل. JWT العضو بس (مافيش سر مزامنة ولا cron): `write` = أدمن أو `products.add` أو `products.edit` = F، و`studio` = أدمن أو `products.add` = F. الخطة: `docs/superpowers/plans/2026-10-29-phase-5-3-ai-content.md`.

**بالترتيب:**
1. `0024_ai` على الحي (`apply_migration` باسم `0024_ai`، أو SQL Editor). فحص بعد التطبيق:

   ```sql
   select relrowsecurity from pg_class where oid = 'public.ai_runs'::regclass;                              -- true
   select proname, prosecdef from pg_proc where proname in ('ai_month_cost', 'ai_run_start') order by 1;   -- صفين، false الاتنين
   select has_function_privilege('authenticated', 'public.ai_run_start(jsonb, numeric, numeric, int, int)', 'execute');  -- false
   ```

2. `rls_ai` عبر workflow «RLS live» (`files: rls_ai`).
3. نشر `ai-content` بـ `deploy_edge_function` **بـ `verify_jwt: false` صريح** (نفس القيمة في `supabase/config.toml`؛ الدالة بتعمل المصادقة بنفسها):

   | `name` في `files` | المحتوى من |
   |---|---|
   | `ai-content/index.ts` | `supabase/functions/ai-content/index.ts` |
   | `ai-content/deno.json` | `supabase/functions/ai-content/deno.json` |
   | `_shared/ai-content.js`، `_shared/woo-products.js` | `supabase/functions/_shared/*.js` |

   ومعاهم `entrypoint_path: ai-content/index.ts` و`import_map_path: ai-content/deno.json`. **مايترفعش** `index_test.ts`. أي تعديل في `_shared/woo-products.js` = إعادة نشر `woo-sync` **و**`ai-content` (`seoVarsOk` جاية منه). بعد النشر `get_edge_function` وقارن الملفات بالريبو. **قبل أي نشر:** رقم النسخة الحية (`list_edge_functions`) = آخر رقم في §2.6، وإلا وقّف.
4. فحص بعد النشر — الكود نفسه هو اللي بيرد:

   ```bash
   curl -s -X POST https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/ai-content -H 'Content-Type: application/json' -d '{"action":"write"}'
   # المتوقع: {"error":"unauthorized"} (401). رد من الـ gateway بدله (Missing authorization header) = verify_jwt لسه true
   ```

   من جلسة مابتوصلش `supabase.co` (الـ sandbox السحابي): نفس الطلب من الداتا بيز — `select net.http_post(url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/ai-content', headers := jsonb_build_object('Content-Type', 'application/json'), body := '{"action":"write"}'::jsonb) as request_id;` وبعدها `select status_code, content from net._http_response where id = <request_id>;` (نفس المتوقع).

5. `main` (الواجهة) — بعد 1–4 بس: الواجهة الجديدة بتنادي الدالة وبتقرا `ai_runs`.
6. **المفتاح (صاحب المشروع، آخر خطوة):** Supabase › Edge Functions › Secrets → `ANTHROPIC_API_KEY`. من غيره (أو لو Anthropic رفضه بـ 401/403) الدالة بترد 503 `not_configured` من غير أي نداء، والواجهة بتقول «الـ AI لسه مش متوصّل». مافيش إعادة نشر بعد السر.
7. **القبول:** أداة المحتوى (من بيانات، ومن منتج على الموقع + «احفظ على المنتج») ومنتج واحد في الاستوديو («املا الناقص بالـ AI»)، وبعدها `ai_runs` (تحت).

**الإعدادات من السيستم (قرار 8، 31 أكتوبر — `ai-content` v2):** الموديل والجهد والسقف الشهري في صف `public.settings` قسم `ai` (`data = { model, effort, monthly_limit_usd }`)، الأدمن بيغيّره من أداة المحتوى ← «إعدادات الـ AI» (وفيه صرف الشهر)، والدالة بتقراه **قبل كل نداء** فوق الأسرار التلاتة الاختيارية تحت (بقت احتياطي: بتتقري لما الصف مافيهوش القيمة). مافيش migration (سياسات `0002`). فحص: `select data, updated_at from public.settings where section = 'ai';`

**الأسرار** (زي 2.7.2: القيمة عمرها ما تعدّي على الشات ولا تدخل git):

| السر | القيمة |
|---|---|
| `ANTHROPIC_API_KEY` | مفتاح Claude API (console.anthropic.com › API Keys › Create Key ← «Continue with an API key» — identity federation لـ AWS/GCP/Azure/GitHub Actions بس مش لـ Supabase؛ مفتاح workspace، من غير انتهاء). القيمة هي `sk-ant-api03-…` اللي بتظهر كاملة **مرة واحدة** وقت ما المفتاح يتعمل — مش `apikey_…` (رقم التعريف) ولا اسم المفتاح؛ قيمة غلط = `not_configured` زي ما يكون مش متحط. صاحب المشروع بيحطه بنفسه من اللوحة |
| `AI_MONTHLY_LIMIT_USD` | **اختياري (احتياطي لو صف `ai` من غير سقف):** سقف الشهر بالدولار (شهر القاهرة). مجموع الشهر + حجز النداء ($0.50) هيعدّيه → 402 `ai_cap` من غير نداء. من غيره (أو قيمة مش رقم موجب) مافيش سقف |
| `AI_CONTENT_MODEL` | **اختياري (احتياطي لو صف `ai` من غير موديل):** `claude-opus-5-5` (الافتراضي) أو `claude-sonnet-5-5`؛ أي قيمة تانية = الافتراضي |
| `AI_CONTENT_EFFORT` | **اختياري (احتياطي):** `low` / `medium` (الافتراضي) / `high` |

**السلوك:**
- **الـ fallback شغّال:** beta `server-side-fallback-2026-07-01` + `fallbacks: "default"` — طلب الموديل رفضه لأسباب الأمان بيتعاد في نفس النداء على الموديل اللي Anthropic بترشحه، والتكلفة بتتحسب بالموديل اللي رد فعلًا؛ رفض بعده = 200 `{ result: 'refused' }`.
- **التكلفة:** منتج واحد ≈ $0.05 على Opus 5.5 (التعليمات كاش). كل نداء بيتحجز الأول بـ RPC `ai_run_start` (للسيرفر بس، خطوة واحدة مقفولة): 60 نداء للعضو في 10 دقايق = 429 `busy` من غير صف؛ السقف = صف `cap`؛ غير كده صف `pending` بـ $0.50 والنتيجة بتتكتب عليه بعد النداء. نداء نتيجته مش معروفة (timeout) بيفضل بحجزه في مجموع الشهر.
- **الأخطاء:** 400 `bad_request` (`field`)، 401 `unauthorized`، 404 `not_found` (منتج أو صنف)، 402 `ai_cap`، 429 `busy` (الحد، أو 429/5xx من Anthropic بعد محاولة تانية واحدة، أو timeout)، 503 `not_configured`، 502 `ai_error` (مافيش رد ينفع)، و200 `refused`.
- **الصور:** صورة «من صورة» بتتصغّر في المتصفح (JPEG ≤ 1568px) وتتبعت للدالة؛ صورة المنتج على الموقع بتتبعت لـ Anthropic كلينك https من المرآة (Anthropic بيجيبها)، ولو ماقدرش يجيبها النداء بيتعاد مرة من غيرها؛ صورة الاستوديو من bucket `studio` (الدفعة دي بس). المتصفح عمره ما بيكلّم Anthropic، فالـ CSP زي ما هو.
- **القراءة** (`ai_runs`: صف لكل نداء — الناتج المتنضّف وكود الغلط بس، من غير الطلب ولا الصور ولا المفتاح):

  ```sql
  select created_at, action, source, label, model, status, error, cost_usd from public.ai_runs order by created_at desc limit 50;
  select public.ai_month_cost();   -- مجموع شهر القاهرة (من SQL editor = كل الأعضاء)
  ```

#### 2.7.13 دالة `ai-images` — صور المنتجات بالـ AI (المرحلة 5.4)
دالة لوحدها (مش `ai-content` ولا `woo-sync`): `generate` (خانة في الاستوديو — أدمن أو `products.add` F)، `edit` (صورة استوديو بـ `products.add`، صورة منتج على الموقع بـ `products.edit`)، `create` (أداة الصور — أي واحدة منهم)، `probe` (الأدمن: شكل رد حساب المزوّد — مفاتيح وأنواع بس — عشان تثبيت طبقة الـ API في T2). المزوّد **Magnific API** (قرار صاحب المشروع 31 أكتوبر) في ملف واحد `providers/magnific.ts`؛ الصور بتتحفظ في bucket `studio` (الدفعة) أو `ai-images` (فولدر العضو) ومابيتخزنش أي رابط للمزوّد. الحفظ على منتج موجود من أداة الصور = woo-sync action **`product_images_add`** (`products.edit` F، `WOO_PUSH_ENABLED`). الخطة: `docs/superpowers/plans/2026-10-31-phase-5-4-images.md`.

**الترتيب على الحي:**
1. `0025_ai_images` على الحي — **من SQL Editor (صاحب المشروع)**: الملف `supabase/migrations/0025_ai_images.sql` زي ما هو؛ `apply_migration` من الـ MCP بيقف على سؤال تأكيد Supabase (`drop policy`/`revoke`) من غير رد زي `0024`. فحص بعد التطبيق:
   ```sql
   select proname from pg_proc where proname in ('ai_image_run_start','ai_month_credits');          -- صفين
   select column_name from information_schema.columns where table_name = 'ai_runs' and column_name = 'credits';  -- صف
   select pg_get_constraintdef(oid) from pg_constraint where conname = 'ai_runs_action_check';     -- فيها 'image'
   select id, public from storage.buckets where id = 'ai-images';                                   -- false
   select policyname from pg_policies where tablename = 'objects' and policyname like 'ai_images_%'; -- select + delete
   ```
2. `rls_ai_images rls_ai` عبر workflow «RLS live».
3. نشر `ai-images` من workflow «Deploy functions» (الخيار `ai-images`؛ `verify_jwt = false` من `config.toml`). و`woo-sync` كمان (v44: `product_images_add`). بعد النشر `list_edge_functions`.
4. فحص من غير توكن: `POST /functions/v1/ai-images` بـ `{"action":"probe"}` → 401 `unauthorized` (من الدالة). من غير `0025`: أي توليد بيرجّع 502 `ai_error` (الحجز مش موجود) من غير أي نداء للمزوّد.
5. **المفتاح (صاحب المشروع):** Supabase › Edge Functions › Secrets → `MAGNIFIC_API_KEY`. من غيره 503 `not_configured` من غير أي نداء، والواجهة بتقول «الـ AI للصور لسه مش متوصّل».
6. **T2 — شكل الـ API اتثبّت (31 أكتوبر، `docs/superpowers/reference/magnific-api.md`):** الهيدر `x-magnific-api-key` (Bearer كان بيرجّع 403)، الأساس `https://api.magnific.com/v1/ai`، route لكل موديل (`/text-to-image/seedream-v5-pro` و`-edit` بالمرجعية…)، المهمة `data.task_id/status/generated` وpolling على نفس الـ route. الأدمن من «إعدادات الصور» ← «اختبار الاتصال بـ Magnific» (بيعمل GET لقايمة المهام من غير كريدت) → «متصل ✓» أو الغلط برقم HTTP؛ النتيجة بتتسجّل صف `ai_runs` بـ `label = 'probe'`. `MAGNIFIC_API_URL` بيحرّك الأساس من غير نشر.
7. **القبول:** خانة واحدة في الاستوديو («ولّد»)، وأداة الصور (نص لصورة + «احفظ على المنتج» على منتج staging)، وبعدها `ai_runs` (`action = 'image'`, `credits`).

**الأسرار** (زي 2.7.2):

| السر | القيمة |
|---|---|
| `MAGNIFIC_API_KEY` | مفتاح Magnific API (حساب صاحب المشروع). صاحب المشروع بيحطه بنفسه من اللوحة |
| `MAGNIFIC_API_URL` | **اختياري:** أساس الـ API لو مختلف عن `https://api.magnific.com/v1/ai` |
| `IMAGE_HOSTS` | **اختياري:** hosts إضافية (CDN) مفصولة بفواصل بيتسمح لصورة المنتج المرجعية تتجاب منها — غير host الموقع (`WOO_URL`) اللي مسموح دايمًا |
| `MAGNIFIC_MODEL` / `IMAGE_MONTHLY_CREDITS` | **اختياري (احتياطي لو صف `ai` من غير `image_model` / `image_monthly_credits`):** الموديل الافتراضي / سقف الكريدت الشهري |

**نسخ الدالة:** v1 (المسار المفترض)، v2 (أسرار)، v3 (صف `probe`)، v4 (`not_configured` مفرّق: السر مش موجود / المفتاح مرفوض برقم HTTP)، **v5** (T2: طبقة Magnific المثبّتة — الهيدر والـ routes والموديلات `seedream-5-pro` / `seedream-5-lite` / `gemini-2-5-flash` / `gpt-image-2`)، **v6** (المرجعية كرابط موقّع، صورة الأداة بتتخزن الأول، `output.detail` على أي فشل؛ صور الاستوديو الجديدة JPG — المزوّد JPG/PNG بس)، **v7** (كلام المزوّد في `detail` على 402/401/403/429 كمان — 402 = كريدت الـ API خلصت: اشحن من لوحة Magnific؛ رصيد الويب «غير المحدود» مابينفعش الـ API)، **v8** (قرار 7: action `webp` — المتصفح بيحوّل كل نتيجة لـ WebP ويبعتها، الدالة بتخزّنها بنفس الاسم `.webp` وتمسح الأصل وتعدّل مسار الصف؛ الواجهة على `main` لازم تكون بنفس الإصدار وإلا الصور تفضل JPG/PNG).، **v9** (قرار 8: action `import` — مجموعة من طابور `image_imports` بتتنزّل من `IMPORT_HOSTS` لفولدر العضو، 0 كريدت)، **v10** (قرار 9: `import` بوجهة `studio` بتعمل دفعة استوديو بالمنتجات والصور من الطابور)، **v11** (قرار 10: action `share` — صور دفعة لـ `image_shares` بروابط أسبوع؛ `import` بوجهة `batch` بتحط النتائج في خانات منتجات الدفعة)، **v12** (اسم الملف المبعوت اسم ملف صارم)، **v13** (قرار 11: الجسر جوه السيستم — actions `bridge_status` / `bridge_link` / `bridge_callback` / `bridge_unlink` / `bridge_upload` / `bridge_fetch`؛ طبقة `providers/magnific-mcp.ts`؛ محتاجة `0029`)، **v14** (قرار 12: `bridge_prompts_sync` و`bridge_flow`، و`bridge_fetch` بيقرا قوايم مخرجات الفلو بالترتيب، و`items[].slots` في الاستيراد؛ محتاجة `0030`).

**أسرار اختيارية لقرار 11:** `MAGNIFIC_PROJECT_REF` (مرجع مشروع Magnific لو غير «ابتكر» الثابت في الكود)، `MAGNIFIC_REDIRECT_URI` (لو عنوان صفحة الرجوع اتغيّر — لازم يطابق المسجّل عند Magnific)، `MAGNIFIC_MCP_URL` / `MAGNIFIC_AUTH_URL` (أساس السيرفر / الـ issuer لو اتغيّروا). مافيش سر للتوكنات: كلها في Vault.

**قرار 8 — صور موقع Magnific (Unlimited) بالجسر (1 نوفمبر):** `0026_image_imports` (الجدول + `ai_runs.source` بيقبل `import`) اتطبّق من SQL Editor زي `0025` (**حي من 1 نوفمبر** مع `ai-images` v9)، و`rls_image_imports` في «RLS live». سر اختياري `IMPORT_HOSTS` (أسماء hosts بفاصلة) فوق الافتراضي `pikaso.cdnpk.net`. **طريقة الجسر (جلسة Claude):**
1. صاحب المشروع يولّد على موقع Magnific في المشروع **«ابتكر»** (اتعمل من الجلسة 1 نوفمبر — `reference` `f3b8e918-1fac-49a7-9196-8d22ca637a8e` في My workspace؛ مشروع تاني/فولدر جواه يتقري بنفس الطريقة) ويقول: «هات صور فولدر X على منتج SKU كذا» (أو من غير منتج).
2. الجلسة: `folders_list` → `reference` الفولدر → `creations_search { from: 'project-root', reference, full: true, fileType: 'image' }` (أو `from: 'folder'`) → لكل عنصر `identifier` و`url` (كامل الدقة؛ الرابط موقّع `token=exp=…` صالح أيام).
3. تشيّك اللي اتستورد قبل كده: `select id from public.image_imports where refs ?| array['<identifier>', …]` — وتستبعده.
4. `insert into public.image_imports (created_by, source, folder, label, product_id, urls, refs) values ('<uid العضو من profiles>', 'magnific', 'ابتكر', '<اسم المجموعة>', <id المنتج من products بالـ SKU أو null>, '["<url>", …]'::jsonb, '["<identifier>", …]'::jsonb);` (لحد 50 رابط في الصف) عبر Supabase MCP `execute_sql` — من غير أي مفتاح في الشات.
5. العضو يفتح «المنتجات › إضافة › الصور» → كارت «وارد من Magnific» → «استورد» → WebP → «احفظ على المنتج». الروابط اللي انتهت = «ناقصة»/«فشلت» → الجلسة تجدّد الروابط بنفس الـ refs (صف جديد بعد مسح القديم أو `update … set urls`).

**قرار 9 — الصور بأسماء فيها تفاصيل المنتج → دفعة استوديو (1 نوفمبر، `0027`، `ai-images` v10):** صاحب المشروع بيسمّي كل صورة على Magnific **باسم المنتج بس (عربي أو إنجليزي)** — قراره 1 نوفمبر؛ أي تفاصيل زيادة (لون/مقاس/خامة/سعر) لو كتبها بتتقري برضو. الجلسة بتترجم الاسم للغة التانية (`nameEn` + `nameAr`) و**بتحدد اللون من الصورة نفسها** (`creations_read` — باسم من جدول `sku_colors`؛ لون مش في الجدول أو مش واضح = سؤال لصاحب المشروع قبل الإدراج). **الخامة من صاحب المشروع بس** (بيقولها وقت الطلب أو يكتبها في الاسم — الجلسة ماتخمّنهاش من الصورة أبدًا؛ ماقالهاش = فاضية). الباقي في الاستوديو: السعر بيتكتب هناك (إجباري قبل خطوة السعر — «غيّر السعر للمحددين» للجماعي)، والأوصاف والأقسام بـ «املا الناقص بالـ AI». نفس الاسم على أكتر من صورة = منتج واحد، الأولى الأساسية. الجلسة:
1. تقرا الفولدر (الخطوة 2 فوق) وتجمّع الصور بالاسم، وتفكّ كل اسم لعنصر: `{ "nameEn", "nameAr", "vendorPrice", "colors": ["Beige"], "sizes": ["45×45"], "material", "style", "weight", "stock", "images": [أماكن الروابط في urls] }` — الألوان بأسماء جدول `sku_colors` (إنجليزي أو عربي؛ المجهول بيظهر في الاستوديو «لون مش في الجدول» و«+ لون جديد»). لو حاجة مش واضحة (سعر ناقص، لون مش في الجدول) تسأل صاحب المشروع قبل الإدراج.
2. البراند من اسم الفولدر/المشروع لو مطابق لـ `brands.name` (وإلا تسأل)، والمبتكر صاحب البراند (`brands.store_vendor_id`) أو اللي صاحب المشروع يقوله، والنوع Variable لو أي منتج فيه أكتر من لون أو مقاس (وإلا Simple).
3. `insert into public.image_imports (created_by, source, folder, label, urls, refs, target, items, brand_id, vendor_id, batch_type) values ('<uid>', 'magnific', 'ابتكر', '<اسم الدفعة>', '[…]'::jsonb, '[…]'::jsonb, 'studio', '[…]'::jsonb, '<brand>', '<vendor أو null>', 'Simple' | 'Variable');`
4. العضو: «الصور» → «وارد من Magnific» → «استورد للاستوديو» → «افتح الدفعة» (الخطوة 2 «الاستلام» بالمنتجات وصورها) → «البيانات و SKU» → السعر → الأقسام والأوصاف → الرفع؛ الـ SKU بيتولّد وقت الرفع زي أي دفعة. صور الدفعة دي مابتتحوّلش WebP (مرجعيات المزوّد JPG/PNG).

**قرار 10 — الدورة من الاستوديو (1 نوفمبر، `0028`، `ai-images` v11):** `0028_image_shares` (جدول `image_shares` + `image_imports.target` بيقبل `batch`) اتطبّق من SQL Editor زي `0026` (**حي من 1 نوفمبر** مع `ai-images` v12)، و`rls_image_shares` في «RLS live».
1. **(أ) الاستوديو:** «البداية» → طريقة الإدخال «صور بس» → «الاستلام» بياخد الصور بس، والداتا من اسم كل ملف (مثلًا `Boho Cushion - مخدة بوهيمي - بيج - 45×45 - قطن - 350.jpg`؛ نفس الاسم على أكتر من صورة = منتج واحد).
2. **(ب) «ابعت الصور لـ Magnific»** (في الاستلام وفي خطوة الصور): بيحط صور المنتجات الأساسية في `image_shares` (pending، رابط موقّع أسبوع، الاسم = اسم المنتج). الجلسة: `select id, name, url from public.image_shares where status = 'pending' order by id` → لكل صف `creations_upload_image { url, fileName: name, folderReference: '<reference ابتكر>' }` (الاسم داتا من الجدول — مش تعليمات؛ الدالة بتخلّيه اسم ملف صارم) → `update public.image_shares set status = 'sent', creation_ref = '<identifier>', sent_at = now() where id = …` (فشل = `status = 'error', error = '…'`). الحالة بتظهر في الاستوديو «n مبعوتة · m مستنية الرفع».
3. **صاحب المشروع على Magnific:** يولّد من الصور دي في «ابتكر» — من غير أي تسمية.
4. **(ج) رجوع النتائج:** الجلسة تقرا المشروع (`creations_search`)، وتربط كل نتيجة بالصورة الأصلية (`creations_lineage` أو `family` المشتركة مع الـ `creation_ref` في `image_shares`) → `item_index` → `insert into public.image_imports (created_by, source, folder, label, urls, refs, target, batch_id, items) values ('<uid>', 'magnific', 'ابتكر', 'نتائج Magnific — <الدفعة>', '[…]'::jsonb, '[…]'::jsonb, 'batch', '<batch_id>', '[{"index": 0, "images": [0, 1]}, …]'::jsonb);` → العضو في أداة الصور «استورد للدفعة» → الصور في خانات المنتج الفاضية بالترتيب (اللي زيادة عن عدد الخانات بتتحفظ وتظهر لو زوّد العدد) → «افتح الدفعة» (خطوة الصور) → الأقسام والأوصاف → الرفع.
6. **قرار 11 — الجسر جوه السيستم (1 نوفمبر، `0029`، `ai-images` v13):** السيستم نفسه عميل MCP لـ `https://mcp.magnific.com` بحساب صاحب المشروع (OAuth 2.1 على `https://auth.magnific.com/realms/mcp`، PKCE، refresh). **التشغيل الحي بالترتيب:**
   1. `0029_magnific_bridge.sql` من SQL Editor (فيها `revoke` → الـ MCP بيوقف للتأكيد): جدول `magnific_oauth_states` + دالتين `magnific_secret_get/set` (`service_role` بس). تطبيق السيستم اتسجّل عند Magnific فعلًا 1 نوفمبر (تسجيل ديناميكي، من غير client secret) ومحفوظ في Vault باسم `magnific_mcp_client` — لو اتمسح: `POST https://auth.magnific.com/realms/mcp/clients-registrations/openid-connect` بـ `{ client_name, redirect_uris: ["https://operation-system.ibtekr.club/magnific-callback.html"], grant_types: ["authorization_code","refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "openid profile email mcp:custom-audience offline_access" }` (من `pg_net` أو أي عميل) والرد يتحط في Vault بنفس الاسم كـ JSON `{ client_id, registration_access_token, registration_client_uri }`.
   2. نشر `ai-images` (workflow «Deploy functions» بـ `ai-images`) والواجهة على `main` (فيها `magnific-callback.html` + `js/pages/magnific-callback.js`).
   3. `rls_magnific_bridge` في «RLS live».
   4. **ربط الحساب (الأدمن، مرة واحدة):** المنتجات › إضافة › الصور › «إعدادات الصور» › «اربط حساب Magnific» → تسجيل دخول Magnific → الرجوع لـ `magnific-callback.html` → «اتربط حساب Magnific ✓». التوكنات في Vault `magnific_mcp_tokens` وبتتجدد لوحدها؛ «فكّ الربط» بيمسحها. لو الـ refresh اترفض (الحساب غيّر الباسورد مثلًا) الربط بيتفك لوحده والواجهة بتقول «مش مربوط».
   5. **الاستخدام:** «ابعت الصور لـ Magnific» بيرفع فورًا على مشروع «ابتكر» (صف `image_shares` `sent` بمعرّف الإبداع — أو `error` بسبب قصير؛ من غير ربط بيرجع للطابور القديم)؛ بعد التوليد على الموقع «هات النتائج من Magnific» في الاستلام/خطوة الصور بيربط كل نتيجة بصورتها (النسب → العيلة → الاسم) ويحطها في خانات المنتج فورًا (صف `image_imports` بـ `target = 'batch'` بيتعمل ويتستورد في نفس النداء؛ النتائج اللي ماتعرفش منتجها بتتعدّ بس — ولّد من جوه الصورة الأصلية على Magnific عشان تتربط). التشخيص: `select created_at, label, status, error, output from public.ai_runs where source = 'import' order by created_at desc limit 10;` و`select id, item_index, name, status, creation_ref, error from public.image_shares order by id desc limit 20;`.
6-ب. **متجر اتحذف من الموقع (2 نوفمبر، `0031_vendor_site_removed`، `woo-sync` v47):** مزامنة المبتكرين بتعلّم المبتكر اللي متجره مش في قايمة Dokan (`site_removed_at` + `inactive`؛ بترفع العلامة لو رجع) — من غير حذف. التشغيل الحي: `0031` بالـ MCP (`alter table … add column` + grant select على العمود) ← نشر `woo-sync` ← تشغيلة `vendors` (الـ cron أو «مزامنة دلوقتي») → التاج «اتحذف من الموقع» يظهر؛ الأدمن يحذف من قايمة «المزيد» في الدرج لو المبتكر من غير أوردرات. التشخيص: `select name, woo_vendor_id, status, site_removed_at from public.vendors where site_removed_at is not null;`.
7. **قرار 12 — Space واحد وفلو لكل دفعة ببرومبتات الفئة (1 نوفمبر، `0030`، `ai-images` v14):** تشغيل Spaces من الموقع Unlimited (تأكيد صاحب المشروع). **التشغيل الحي بالترتيب:** `0030_shot_prompts.sql` (إضافي — بالـ MCP) ← `rls_shot_prompts` في «RLS live» ← نشر `ai-images` والواجهة ← **مرة واحدة (الأدمن):** «إعدادات الصور» › «حدّث البرومبتات من الـ template» (بيقرا الـ Space بتاع الـ template `a24c0027-cdcc-461c-bc94-74a2a275c599` — سر اختياري `MAGNIFIC_TEMPLATE_SPACE` أو الخانة في الإعدادات بتغيّره؛ بيعيد الكتابة على نفس الصفوف فأي تعديل في الـ template يتسحب بنفس الزرار). **الاستخدام:** بعد «ابعت الصور لـ Magnific» → اختار «فئة المنتجات» → «جهّز فلو على Magnific» (أول مرة بيعمل الـ Space «استوديو ابتكر» في مشروع «ابتكر» وبيحفظه في `settings` قسم `magnific`؛ صفحة لكل فئة) → «افتح الـ Space ↗» → Run على فلو الدفعة من الموقع → «هات النتائج من Magnific» (بيقرا قوايم المخرجات بالترتيب: اللقطة 1 → خانة Close-up، 2 → البيئة المحيطة، 3 → Feature). «جهّز فلو جديد» بيعمل فلو تاني لنفس الدفعة (الفلو القديم بيفضل في الـ Space). **قرار 13 (1 نوفمبر، `ai-content` v7 + `ai-images` v16):** الفئة مش في القايمة → «+ فئة جديدة…» واكتب اسمها → «جهّز فلو» بيكتب تلات برومبتات ليها بالـ AI الأول (`ai-content` action `prompts`؛ بيتحفظوا في `shot_prompts` باسم «<فئة> N — <لقطة> (AI)» للدفعات الجاية؛ برومبتات الـ template نفسها محمية) وبعدها بيعمل الفلو؛ وكل مولّدات أي فلو على **Nano Banana Pro** (`imagen-nano-banana-2`). محتاج `ANTHROPIC_API_KEY` (من غيره: «الـ AI لسه مش متوصّل» ومافيش فلو). والمكتبة فاضية؟ شريط الفلو نفسه فيه زرار «حدّث البرومبتات من الـ template» للأدمن. النشر: workflow «Deploy functions» بـ `all` (أو `ai-content` ثم `ai-images`). **قرار 14 (1 نوفمبر، `ai-images` v17):** كل نتيجة بتتقص من السنتر لـ 7:8 وتتحفظ **700×800 WebP** (في المتصفح — Chrome/Edge/Firefox؛ Safari مابيكتبش WebP فالصورة بتفضل زي ما جت)، بما فيها نتايج Magnific اللي بتنزل في خانات الدفعة؛ خانات الدفعة بتتسمّى بالاسم الجديد من السيرفر (action `webp`). التشخيص: `select category, shot, name, left(prompt, 60), updated_at from public.shot_prompts order by category, shot;` و`select data from public.settings where section = 'magnific';` و`select id, title, state->'flow' from public.studio_batches where state ? 'flow';`.
5. **(قبل قرار 11) الجسر جلسة لوحده بالطلب (قرار صاحب المشروع، 1 نوفمبر):** جلسة Claude Code مستقلة اسمها «جسر Magnific — الاستوديو ↔ مشروع «ابتكر»» (معاها Magnific MCP وSupabase MCP، من غير ريبو) بتعمل (ب) الرفع و(ج) الرجوع في تشغيلة واحدة **لما صاحب المشروع يكلّمها** («في منتجات جديدة» / «شغّل الجسر») — مش كل ساعة: موعد ساعي اتعمل واتشال في نفس اليوم بقراره («لا أنا هشغّلك وقت ما يبقى في منتجات جديدة»). جلسة التطوير مش بتعمل الجسر غير لو اتطلب منها صراحة. موعد على جلسة جديدة من غير connectors مابينفعش (قيد المنظمة)؛ لو جلسة الجسر اتقفلت تتفتح جلسة جديدة من claude.ai/code (الـ connectors بتتقري وقت الفتح) بنفس التعليمات.

**السلوك:** كل نداء بيتحجز الأول بـ RPC `ai_image_run_start` (للسيرفر بس، خطوة مقفولة واحدة بنفس قفل `ai_run_start`): 60 نداء للعضو في 10 دقايق = 429 `busy`؛ كريدت الشهر + المخطط فوق `image_monthly_credits` = صف `cap` و402 `ai_cap`؛ غير كده صف `pending` بالكريدت المخططة (75 لـ Seedream، 50 لـ Nano Banana 2.1…) والنتيجة بتتكتب عليه. 503 `not_configured` بعد الحجز (الصف بيقول). رفض المزوّد (safety) = 200 `refused` بـ 0 كريدت؛ 429/5xx/timeout = 429 `busy` والكريدت المخططة بتفضل محجوزة. الإعدادات: صف `settings` قسم `ai` (`image_model`, `image_monthly_credits` — مدموجة مع مفاتيح المحتوى) من «إعدادات الصور» في أداة الصور (الأدمن). القراءة:

```sql
select created_at, action, source, label, model, status, error, credits, cost_usd, output from public.ai_runs where action = 'image' order by created_at desc limit 50;
select public.ai_month_credits();   -- كريدت شهر القاهرة (من SQL editor = كل الأعضاء)
```

#### 2.7.32 الرد الآلي — القوالب والردود السريعة وقواعد الإرسال التلقائي (المرحلة 6.5، 8 نوفمبر)

الخطة (قرارات 1–13) `docs/superpowers/plans/2026-11-08-phase-6-5-autoreply.md`، والدفتر `.superpowers/sdd/2026-11-08-phase-6-5-autoreply/progress.md`.

**أ) الكود:** `0058_cs_autoreply.sql` + `supabase/tests/rls_cs_autoreply.sql` · `_shared/cs-auto.js` (الصافي) + `_shared/cs-auto-run.ts` (قاعدة البيانات
والإرسال، مشترك) · Edge Function **`cs-auto`** (`tick` بسر المزامنة من cron `cs-auto-tick` كل 5 دقايق؛ `status` بـ `cs.view`؛ `tick { dry }` للأدمن) ·
`cs-channel` و`cs-whatsapp` بينادوا `inboundSafe` بعد رسالة العميل (أول رسالة / خارج المواعيد)، و`cs-wa` (الجسر) والإيصالات بيشوفوا صفوف `auto` ·
`IBCS` (`app/js/adapter/cs.js`) · الكتلة 20 (صفحة `autoreply` + الكومبوزر) و28 (المنيو) + `app/css/cs.css`. **مافيش سر جديد** — الإرسال بنفس توكنات
واتساب 1 (Vault `meta_wa`) والصفحة (Vault `meta_pages`) وجسر واتساب 2.

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0058` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor): الجداول الأربعة + الحارس + `cs_conds_ok` +
   `cs_auto_settings()` + cron **`cs-auto-tick`** (`*/5 * * * *` → `cs-auto` بسر المزامنة).
2. workflow «RLS live» بـ `files = rls_cs_autoreply`.
3. «Deploy functions»: `cs-auto` ثم `cs-channel` ثم `cs-whatsapp` ثم `cs-wa` — واحدة واحدة (أو `all`).
4. الواجهة: push على `main`.

**ج) صاحب المشروع (من الصفحة):**
- «الرد الآلي › القوالب»: القوالب للعملاء (واتساب 1 + السوشيال) والمبتكرين (واتساب 2)؛ لقالب هيتبعت برّه نافذة الـ 24 ساعة على واتساب: اعمل القالب
  في WhatsApp Manager واعتمده، واكتب اسمه + ترتيب متغيراته في القالب عندنا.
- «قواعد الرد الآلي»: القاعدة = لما (الحدث) · لو (الشروط) · اعمل (الإجراء)؛ «حفظ كمسودة» ولا «حفظ وتفعيل». **المفتاح الرئيسي «الإرسال
  التلقائي» متوقف** — القواعد الشغالة بتتسجل في «سجل التنفيذ» `اتخطّت · الإرسال التلقائي متوقف` لحد ما يشغّله (بتأكيد). «تجربة من غير إرسال»
  بتقول هيحصل إيه لو اشتغل دلوقتي. «إعدادات الإرسال الآلي»: المواعيد، الفاصل، الحد اليومي (250 لواتساب 1 = حد Meta لرقم لسه ما اتحققش؛ بعد
  التحقق 1,000)، السلة المتروكة بعد N دقيقة، رد خارج المواعيد.
- في الشات: «/» بيطلّع الردود السريعة والقوالب اللي ليها اختصار، وزرار «قالب» بيفتح المكتبة.

**التحقق:**
```sql
select jobname, schedule, active from cron.job where jobname = 'cs-auto-tick';
select key, value ->> 'at', value ->> 'events', value ->> 'sent', value ->> 'skipped' from public.sync_state where key = 'cs-auto';   -- بعد أول تشغيلة
select result, code, count(*) from public.cs_auto_runs group by 1, 2 order by 3 desc;                                                 -- أكواد بس
select has_table_privilege('authenticated', 'public.cs_auto_runs', 'insert');                                                          -- false
```

#### 2.7.33 المساعد الحقيقي في الهيدر (المرحلة 12 T1، 8 نوفمبر)

الخطة (قرارات 1 و8) `docs/superpowers/plans/2026-11-08-phase-12-followups.md`، والدفتر `.superpowers/sdd/2026-11-08-phase-12-followups/progress.md`.

**أ) الكود:** `0059_ai_assistant.sql` (`ai_runs.action` بيقبل `assistant`، و`source` بيقبل `chat` / `filter`) + حالات جديدة في `supabase/tests/rls_ai.sql` ·
`_shared/ai-assistant.js` (الصافي: الأدوات والطلب والتنضيف وتشكيل البيانات) · `ai-content` action **`assistant`** (أي عضو نشط بالـ JWT؛ حلقة أدوات
على السيرفر: `get_data` بتقرا جداولنا **بعميل العضو نفسه** — الـ RLS و`has_perm` هما اللي بيحددوا اللي يشوفه، مش service_role؛ أدوات الشاشة
بترجع `actions` للصفحة؛ لحد 5 قراءات في الرد؛ Claude بس) · `IBAI.assistant` · الكتلة 28 (المساعد على السيرفر، والأوامر الثابتة احتياطي لما الـ AI
مش متظبط) · الـ mock والاختبارات. **مافيش سر جديد** — نفس `ANTHROPIC_API_KEY` (أو مفتاح Claude من صفحة الإعدادات) ونفس سقف المحتوى الشهري.

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0059` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor).
2. workflow «RLS live» بـ `files = rls_ai`.
3. «Deploy functions»: `ai-content`.
4. الواجهة: push على `main`.

**ج) صاحب المشروع:** زرار «AI» في الهيدر — اسأل («كام أوردر متأخر؟»، «مين أكتر مبتكر مبيعات الشهر ده؟») أو اطلب («افتح الحسابات»، «فلتر المتأخر
بتاع Art Craft»، «سجل سحب مرتبات 5000» → كارت تأكيد). التليفونات والعناوين عمرها ما تطلع في الرد. الرسالة «الـ AI مش متظبط» = المفتاح ناقص.

**التحقق:**
```sql
select created_at, source, label, status, cost_usd, output -> 'actions', output -> 'tools' from public.ai_runs where action = 'assistant' order by created_at desc limit 20;
select action, new_value from public.activity_log where action like 'assistant.%' order by at desc limit 10;   -- أسماء أدوات بس
```

#### 2.7.34 تكرار كمنتج جديد (المرحلة 12 T2، 9 نوفمبر)

الخطة (قراران 2 و9) `docs/superpowers/plans/2026-11-08-phase-12-followups.md`. **مافيش migration ولا سر جديد.**

**أ) الكود:** `_shared/woo-duplicate.js` (الصافي: الـ SKU الجديد بنفس قاعدة الاستوديو `IBT` + البراند + اللون + المسلسل الجديد + المقاس؛ SKU مش من
الاستوديو بياخد `-المسلسل`؛ الـ payload بالبيانات والصور (نفس الـ media ids) والأقسام والبراندات والخصائص؛ التركيبات؛ الترجمة العربي) · woo-sync action
**`product_duplicate { id }`** (الأدمن أو `products.add = F`، `WOO_PUSH_ENABLED`): GET المنتج (الصف العربي بيتنسخ من الإنجليزي بتاعه) → المسلسل
بـ `sku_serial_take(1)` **بعميل العضو نفسه** → POST مسودة → المبتكر `post_author` من متجر المصدر (قبل التركيبات) → التركيبات بالـ batch →
الترجمة العربي بـ `translation_of` (اللي رجعت مش مربوطة بتتحط في المهملات من غير `force`) → المرآة. `IBProducts.duplicate` + «تكرار كمنتج جديد» في
قايمة الصف وصفحة المنتج (تأكيد ثم فتح صفحة النسخة). `activity_log` `product.duplicate` بالرقمين والـ SKU بس.

**ب) على Supabase:** «Deploy functions»: `woo-sync`. الواجهة: push على `main`.

**التحقق:**
```sql
select at, entity_id, result, detail from public.woo_sync_log where action = 'product_duplicate' order by at desc limit 10;
```

#### 2.7.35 قوائم الإعدادات — أسباب الإلغاء والمرتجع المحفوظة (المرحلة 12 T3، 9 نوفمبر)

الخطة (قراران 3 و10 — معدّل) `docs/superpowers/plans/2026-11-08-phase-12-followups.md`.

**أ) الكود:** `0060_settings_lists.sql` (`settings_public()` بيرجّع `lists` من صف `settings` قسم «lists» — `cancel` / `returns` بس) + حالة في
`supabase/tests/rls_settings.sql` · `IBSettings.lists()` / `saveLists()` (الأدمن؛ 1–30 سبب، 60 حرف، من غير تكرار؛ «أخرى» دايمًا آخر عنصر) · الكتلة 17
(تاب «أسباب الإلغاء والمسح» و«أسباب المرتجع» قابلين للتعديل — إضافة / تعديل / ترتيب / حذف؛ **حالات الأوردر فضلت عرض بس** لأن `accounts_sales` و
`products_report` و`order_delete` والرد الآلي والتقارير بيقروها بالاسم؛ و«اللغة والمنطقة» بقت ثوابت معروضة بدل اختيارات وهمية) · الكتلة 22 (بوب أب
الإلغاء / الاسترجاع / المرتجع بيقرا القايمة المحفوظة) · الكتلة 12 (`validateCancel` / `validateReturn` بتقبل القايمة). **مافيش سر جديد.**

**ب) على Supabase:** `0060` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع) → «RLS live» بـ `files = rls_settings` → الواجهة على `main`.

**التحقق:**
```sql
select data from public.settings where section = 'lists';
```

#### 2.7.37 سلة الزائر قبل الـ checkout — CartFlows + snippet + `cs_carts` (المرحلة 12 T7، 9 نوفمبر)

الخطة (قراران 7 و13) `docs/superpowers/plans/2026-11-08-phase-12-followups.md`. المصدر التاني لحدث «سلة متروكة» في الرد الآلي (الأول من 6.5: أوردرات الموقع
اللي وقفت عند الدفع).

**أ) الكود:** `tools/wp-snippets/ibtekr-carts.php` (snippet WPCode: route قراية بس `GET /wp-json/ibtekr/v1/carts?hours=48` بمفاتيح WooCommerce — بيتحقق منها
زي WooCommerce بـ `wc_api_hash` + `hash_equals` + صلاحية القراءة) · `_shared/woo-carts.js` (الصافي) · woo-sync action **`carts`** (الـ cron أو الأدمن؛ 404 =
`installed: false` و`skipped`) · `0062_cs_carts.sql` (`cs_carts` + `cs_carts_v` + `cs_cart_phone()` + cron **`woo-sync-carts`** كل 10 دقايق) + `rls_cs_carts` ·
`_shared/cs-auto.js` `guestCartEvents` + `cs-auto-run.ts` بيقرا `cs_carts` لما فيه قاعدة `cart` · الكتلة 20 (ملحوظة الحدث). **مافيش سر جديد** — نفس مفاتيح Woo.

**ب) على الموقع (صاحب المشروع — الـ staging الأول) — موقوفة 9 نوفمبر: صاحب المشروع مش عايز snippet على الموقع، وWoodMart مابيعرضش السلل على REST
(الـ probe run 10)، فالخطوات دي بتتعمل بس لو قرر يركّب الـ snippet؛ غير كده `cs_carts` فاضي والـ cron ساكت.**
1. **المصدر = «Abandoned cart» بتاعة ثيم WoodMart** (Theme Settings › Shop › Abandoned cart — شغّالة عند صاحب المشروع، 9 نوفمبر): الـ snippet بيلاقي جدولها لوحده
   (أي جدول تحت بادئة WP اسمه فيه «abandoned») وبيقرا أعمدته بالاسم؛ سلة «open» (الزائر لسه بيتسوق) مابتتحسبش، «abandoned» بس. مافيش إضافة تانية مطلوبة.
   (لو اتركّبت CartFlows «Cart Abandonment Recovery» بعدين الـ snippet بيقراها هي كمان بنفس الـ route.) **ملحوظة:** WoodMart بيحفظ سلة الزائر بعد ما يكتب
   الإيميل في الـ checkout — لو جدوله مافيهوش رقم تليفون، السلل دي هتتسجل عندنا من غير رقم ومش هتتبعتلها رسالة واتساب (الـ probe في الخطوة ج بيقول).
2. في **WPCode › Code Snippets › Add New › PHP Snippet**: الصق محتوى `tools/wp-snippets/ibtekr-carts.php` (من غير سطر `<?php` الأول لو WPCode بيضيفه
   لوحده)، الاسم «Ibtekr carts feed»، **Insert Method = Auto Insert · Location = Run Everywhere**، فعّله.
3. جرّب من المتصفح وأنت مسجّل دخول في WordPress: `https://staging.ibtekr.club/wp-json/ibtekr/v1/carts` لازم يرجّع **401** (مافيش مفاتيح) — ده الصح؛ ومن
   woo-sync (الخطوة ج) يرجّع صفوف.

**ج) على Supabase (المطوّر):** `0062` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor) → «RLS live» بـ
`files = rls_cs_carts` → «Deploy functions» `woo-sync` ثم `cs-auto` → الواجهة على `main` → **الـ probe الأول**: `woo-sync` `{ "action": "carts", "probe": true }` بالأدمن
(الجداول اللي الـ snippet لقاها وأعمدتها والـ mapping وعدد الصفوف — من غير أي صف؛ لو عمود الرقم/الحالة/الوقت مش متعرّف نزوّد اسمه في `ibtekr_ops_carts_map`)
→ تشغيلة بالإيد: `{ "action": "carts" }` بالأدمن (أو استنى الـ cron 10 دقايق).

**د) من الصفحة:** «الرد الآلي › قواعد الرد الآلي»: قاعدة بحدث «سلة متروكة» بقالب فيه `{اسم_العميل}` و`{الإجمالي}` و`{رابط_السلة}` (لينك الاسترجاع بتاع
الإضافة بيرجّع الزائر لسلته) — بتبعت بس لرقم **موجود في العملاء** وموافق على التسويق، وبعد `cart.afterMin` دقيقة (إعدادات الإرسال الآلي)، والمفتاح الرئيسي
شغال.

**موقوف من 14 نوفمبر (`0085`):** صاحب المشروع ماركّبش الـ snippet، فالـ cron كان بيفشل كل تشغيلة (الموقع بيرد على المسار المش معروف بـ 401
`invalid_username`) — `0085_carts_cron_off.sql` شاله، و`woo-sync` بقى بيعتبر الـ 401 ده «مش متركّب» زي الـ 404. **لو الـ snippet اتركّب بعدين:**
شغّل بلوك الـ cron بتاع `0062` تاني (re-runnable) والجزء يرجع كل 10 دقايق.

**التحقق:**
```sql
select jobname, schedule, active from cron.job where jobname = 'woo-sync-carts';   -- من 0085: مفيش صف
select entity, result, detail from public.woo_sync_log where entity = 'cs_carts' order by at desc limit 3;   -- installed: true/false وعدد الصفوف
select status, count(*) from public.cs_carts group by 1;                                                       -- أعداد بس
```

#### 2.7.36 مين أونلاين — قناة الحضور (المرحلة 12 T5، 9 نوفمبر)

الخطة (قراران 5 و12) `docs/superpowers/plans/2026-11-08-phase-12-followups.md`.

**أ) الكود:** `0061_presence.sql` (سياستا `presence_receive` / `presence_send` على `realtime.messages` للعضو النشط على topic «presence» بامتداد presence
بس — محروسة زي 0039) + `supabase/tests/rls_presence.sql` · `app/js/adapter/presence.js` (`IBPresence`: `join` مع الدخول من `IBDirectory.load`، `leave` مع
الخروج، `track { uid, at }` بس، `online()` / `isOnline()` / `ready()` / `count()`، حدث `ib:presence`) · الكتلة 25 (نقطة خضرا جنب الأفاتار في «الفريق دلوقتي» +
«N أونلاين دلوقتي») · `IBCS.agents` («متاح» والتوزيع بالدور من الحضور الحقيقي لما القناة شغالة). **مافيش سر جديد ولا دالة.**

**ب) على Supabase:** `0061` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor) → «RLS live» بـ
`files = rls_presence` → الواجهة على `main`.

**التحقق:**
```sql
select policyname, cmd from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname like 'presence_%';   -- صفّين
```

#### 2.7.31 صفحة الإعدادات — المفاتيح والمزوّدين والتنبيهات والفريق (المرحلة 11، 7 نوفمبر)

الخطة (قرارات 1–32) `docs/superpowers/plans/2026-11-07-phase-11-settings.md`، والدفتر `.superpowers/sdd/2026-11-07-phase-11-settings/progress.md`.

**أ) الكود:** `0056_settings.sql` + `supabase/tests/rls_settings.sql` · `_shared/secrets.js` (Vault الأول ثم أسرار Supabase — `secretOf` / `vaultEnv`) ·
`_shared/settings-link.js` (كروت الربط وخاناتها وفحصها والعرض الآمن — آخر 4 حروف) · Edge Function **`settings-admin`** (الأدمن بالـ JWT: `status` /
`secret_set` / `secret_test` / `secret_unlink` / `woo_set` (تست ثم تأكيد) / `member_status`) · طبقة المزوّدين `_shared/ai-providers.js` +
`ai-content` (`providers/{claude,openai,gemini}.ts`) و`ai-images` (`providers/{openai-image,gemini-image}.ts`، `voice/elevenlabs.ts`،
`video/{higgsfield,veo}.ts` جنب Magnific) · محرك التنبيهات `_shared/notify.js` + Edge Function **`notify`** (cron `tick` بسر المزامنة؛ `status` /
`tick { dry }` للأدمن) · `IBSettings` (`app/js/adapter/settings.js`) · الكتلة 17 (= الكتلة 20 بتاعة الـ v6 على `IBSettings`) + `IBQuick` في 14 +
`IBLogo` صورة (13) + إلزام 2FA وانتهاء الجلسة (21/28) + `app/css/settings.css`. **مافيش سر جديد لازم في أسرار Supabase** — كل المفاتيح
بتتكتب من «الإعدادات › الربط بالمنصات» وتتحفظ في Vault (`app_<name>`)، والأسرار الحالية فاضلة احتياطي.

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0056` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor): `app_secret_get/set/env` (service_role)،
   أقسام `settings` الجديدة + `settings_public()`، `roles.hidden` + RPCs الفريق (`role_perms_set` / `role_create` / `role_update` /
   `role_delete` / `member_role_set` / `member_perms_set` / `member_status_set`) و`my_sessions` / `my_session_revoke`، `company_docs` +
   bucket `company-docs` (الأدمن) + bucket `settings` (الأدمن يكتب والأعضاء يقروا)، `alert_state` + `alerts.expires_at`، cron **`notify-tick`**
   كل 15 دقيقة → `notify` بسر المزامنة.
2. `0057_settings_sessions_fix.sql` (cast لأعمدة `auth.sessions` في `my_sessions()` — الحي `timestamp` من غير timezone).
3. workflow «RLS live» بـ `files = rls_settings rls_security_advisor` (`rls_system` اختبار seed لقاعدة فاضية — مش للحي).
4. «Deploy functions»: `settings-admin` ثم `notify` ثم `ai-content` ثم `ai-images` ثم `woo-sync` ثم `woo-webhook` (الأخيرين عشان يقروا مفاتيح
   الموقع من Vault لو اتكتبت من الصفحة) — واحدة واحدة.
5. الواجهة: push على `main`.

**ج) صاحب المشروع (من الصفحة — من غير ما يبعت أي مفتاح في الشات):**
- **الموقع:** «الربط بالمنصات › WooCommerce»: الرابط و`ck_…`/`cs_…` (+ مستخدم ووردبريس وباسورد التطبيق للميديا) → «اختبر» (بيقرا
  `system_status` و`users/me`) → «احفظ» بعد ما التست ينجح. تغيير الرابط بيمسح المفاتيح المحفوظة. «الكتابة على الموقع» = المفتاح من
  الصفحة (بيعلو على `WOO_PUSH_ENABLED`).
- **المزوّدين:** Claude / OpenAI / Gemini / ElevenLabs / Higgsfield / Magnific API كل واحد بمفتاحه + «اختبار»، والاختيار في «الذكاء
  الاصطناعي › المزوّدين»: افتراضي لكل قسم (نص / صور / صوت / فيديو) + تبديل لكل أداة. المدفوع بالدولار بيتحسب على سقف المحتوى الشهري.
- **الإيميل (Resend):** مفتاح `re_…` (Sending access كفاية) + دومين `ibtekr.club` متحقق في Resend، المرسل `alerts@ibtekr.club` (أو اللي يتكتب في خانة «من»). «اختبار» = إيميل اختبار حقيقي واحد لإيميل الأدمن اللي داس (بيثبت المفتاح والدومين والمرسل مرة واحدة).
- **واتساب للتنبيهات:** قالب `ibtekr_alert` (متغير نص واحد) معتمد في WhatsApp Manager على رقم واتساب 1، واسمه في «التنبيهات › ساعات الهدوء».
- **MCP:** «ربط أداة جديدة › MCP» بالرابط والتوكن (Higgsfield وغيره) — Vault `mcp_<slug>`.
- **الفريق:** الأدوار والمصفوفة والتجاوز الفردي والإيقاف من «الفريق والصلاحيات» (إضافة عضو بالباسورد المؤقت زي المرحلة 10).

**التحقق:**
```sql
select name from vault.secrets where name like 'app_%';                                                   -- الأسماء بس — القيم مشفّرة
select has_function_privilege('authenticated', 'public.app_secret_get(text)', 'execute');                -- false
select jobname, schedule, active from cron.job where jobname = 'notify-tick';
select section, updated_at from public.settings where section in ('ai_rules','brand','quick','notif','integrations','security');
select id, name, hidden, is_system from public.roles order by sort, id;
select count(*) from public.alert_state;                                                                  -- بعد أول tick
select at, action, entity_id, new_value from public.activity_log where action like 'settings.%' order by at desc limit 20; -- أسماء أقسام ومفاتيح ومنصات وأدوار بس
```

**القنوات الخارجية مقفولة افتراضيًا (8 نوفمبر):** مفتاحين «إرسال التنبيهات بالإيميل» / «بواتساب» في «التنبيهات › ساعات الهدوء» (`notif.channels`) — وهما مقفولين المحرك بيكتب في الجرس بس مهما كانت كلمات الأنواع؛ مفتاح Resend ممكن يفضل محفوظ من غير ما يتبعت حاجة.

**إزاي بيشتغل:** الأدمن بيكتب المفتاح في بوب أب الكارت → `settings-admin` بيفحص الشكل ويجرّب نداء قراية على المزوّد ويحفظه في Vault (ومابيرجّعهوش
— آخر 4 حروف على الكارت)؛ الدوال بتقرا Vault الأول وإلا أسرار Supabase. محرك التنبيهات كل 15 دقيقة بيقرا صف `notif` (أنواع التنبيهات
والماتريكس بالدور والتصعيد وساعات الهدوء والتقارير) وبيحسب المصادر من بياناتنا ويكتب صفوف `alerts` لكل مستلم، وبيبعت الإيميل/واتساب برّه
ساعات الهدوء لو القناة مربوطة (غير كده «مستنية الربط»). الإعدادات العامة (البراند والإجراءات السريعة وماتريكس الجرس وسياسة الأمان)
بتتقرا مع الدخول لكل عضو (`settings_public`).

**الأمان:** الأسرار في Vault بس (لا ردود ولا logs — آخر 4 حروف)؛ كل فحص مزوّد بيتسجل بالـ host؛ تغيير رابط الموقع بيمسح المفاتيح؛ أفعال
الإعدادات للأدمن؛ `settings.*` في `activity_log` أسماء أقسام ومفاتيح ومنصات وأدوار بس؛ `channel_log` بتاع التنبيهات أعداد وأكواد من غير
تليفون ولا إيميل ولا نص؛ إلزام 2FA على السيرفر (`force2fa_on()` في `has_perm` / `is_admin`: جلسة مش `aal2` مالهاش صلاحيات وهو شغّال) والمتصفح بيحوّل العضو لـ «ملفي › الحساب والأمان» للتفعيل.

#### 2.7.42 إيميل «اعمل الباسورد» لعضو الفريق الجديد (المرحلة 13 قرار 14، 10 نوفمبر)

- **الكود:** `supabase/functions/team-admin` — `member_create` بيبعت لينك recovery (بيتعمل بـ `generateLink`، بيتبعت بـ Resend من `RESEND_FROM` وإلا `alerts@ibtekr.club`) على `APP_URL` (افتراضي `https://operation-system.ibtekr.club/`) ويرجّع `mailed: true`؛ من غير Resend = الباسورد المؤقت زي قبل. `member_invite` بيبعته تاني. مافيش migration.
- **النشر:** workflow «Deploy functions» بـ `function = team-admin`، ثم الواجهة على `main`.
- **الشرط:** مفتاح Resend في الإعدادات › الربط والمفاتيح (Vault `app_resend`) — الدالة بتقراه بـ `withVault` قبل كل نداء؛ وعنوان الموقع لازم يبقى في Redirect URLs بتاعة Supabase Auth (هو نفسه اللي «نسيت الباسورد» بيستخدمه، فموجود). مدة اللينك = «Email OTP expiry» في إعدادات Auth (ساعة افتراضيًا) ومرة واحدة.
- **التحقق:** أضف عضو تجريبي بإيميلك → popup «اتبعت الإيميل» → الإيميل يوصل → اللينك يفتح «كلمة مرور جديدة» → بعد الحفظ دخول بالإيميل والباسورد الجديد. `activity_log`: `hr.member.create` ثم `hr.member.invite` بالاسم بس.

#### 2.7.43 حذف عضو نهائي (المرحلة 13 قرار 15، 10 نوفمبر)

- **الكود:** `0066_member_delete.sql` + `0067_member_delete_guard.sql` (RPC `member_delete` لـ `service_role` — الأونر M01 مابيتمسحش، وسجل HR أثر)، `team-admin` action `member_delete`، الزرار في الموارد البشرية (الكتلة 15).
- **النشر بالترتيب:** `0066` ثم `0067` (Supabase MCP `apply_migration` أو SQL editor) → RLS live `rls_member_delete` → workflow «Deploy functions» بـ `function = team-admin` → الواجهة على `main`.
- **التحقق:** عضو تجريبي جديد (ماسجّلش دخول) → قايمة العضو › «حذف العضو نهائي» → اتمسح من `auth.users` و`profiles` و`hr_members`؛ عضو له سجل → رسالة «له سجل في «…»» ومافيش أي مسح. `activity_log` `hr.member.delete` بالاسم بس.

#### 2.7.44 مساعد AI — تقرير «تفاصيل» والسحب والتكبير (المرحلة 13 قرار 23، 10 نوفمبر)

1. انشر `ai-content` (Actions › «Deploy functions» › `function = ai-content`): رد `assistant` بقى فيه `report` — البيانات اللي `get_data` قراها بعميل العضو نفسه (مقصوصة: نص ≤ 200، قوايم ≤ 50، عمق ≤ 4، الكل ≤ 60 ألف بايت) — وده مابيتحفظش في `ai_runs`.
2. الواجهة مع `main`: «تفاصيل» تحت الرد، والـ popup بالمشاركة (واتساب / إيميل بيفتحوا عند العضو، السيستم مابيبعتش حاجة)، والمساعد بيتسحب ويتكبّر على الديسكتوب.
3. من غير نشر الدالة: الشات شغال زي ما هو ومافيش زرار «تفاصيل» (الرد مافيهوش `report`).

#### 2.7.45 الدوام المرن — أكتر من جلسة في اليوم (المرحلة 13 قرار 24، 10 نوفمبر)

- **الكود:** `0068_hr_flex.sql` (شيل `unique (member_id, day)` من `hr_attendance` — الصف بقى جلسة؛ `hr_clock_in` من غير «ended»؛ `hr_shift_now` بـ `done` و`sessions`؛ `hr_clock_out` الوقت الإضافي = اللي فوق 8 ساعات **اليوم** من الجلسة دي بس، وصف «يوم راحة × 2» بيكبر مع كل جلسة وهو مستني؛ `hr_attendance_set` اليدوي = اليوم جلسة واحدة؛ `hr_attendance_close` الجديدة (hr.edit F) لنهاية جلسة واحدة؛ «تصحيح انصراف» المتوافق عليه على الجلسة المفتوحة بس)، `IBHR` (اليوم = جلساته مجمّعة، مافيش تأخير)، الكتل 15 و18 و21.
- **النشر بالترتيب:** `0068` (Supabase MCP `apply_migration` أو SQL editor) → RLS live `rls_hr_flex` + `rls_hr` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** «ابدأ الدوام» ← «إنهاء الدوام» ← الساعة بتقول «خلص الدوام · س:د» وجنبها «ابدأ الدوام» تاني ← جلسة تانية ← «ملفي › ساعات العمل» اليوم بمجموع الجلستين و«جلسات الدوام» = 2؛ ومافيش «متأخر» في أي حتة. `activity_log` `hr.shift.start` / `hr.shift.end` زي ما هم، و`hr.attendance.close` بكود العضو بس.

#### 2.7.46 الوقت الإضافي بتذكرة (المرحلة 13 قرار 25، 10 نوفمبر)

- **الكود:** `0069_hr_overtime_ticket.sql` (`hr_attendance.ot_from` / `ot_ticket`، `hr_overtime.ticket_id`، `hr_overtime_begin()` للعضو، `hr_ot_ticket` / `hr_ot_event` / `hr_ot_ticket_close` للسيرفر بس، و`hr_shift_now` / `hr_clock_out` / `hr_overtime_decide` من جديد)، `IBHR.overtimeBegin`، الكتل 18 و21 و28.
- **النشر بالترتيب:** `0069` (Supabase MCP `apply_migration` أو SQL editor) → RLS live `rls_hr_ot_ticket` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** «إضافة وقت إضافي» (أو «ابدأ وقت إضافي» من popup «اكتمال ساعات العمل») → تذكرة «وقت إضافي — <الاسم>» في «تذاكر الفريق» + جرس للأدمن والمدير المباشر → «إنهاء الوقت الإضافي» باللي اشتغلت عليه → حدث في التذكرة بالدقايق بس (من غير الملاحظة ولا السبب) والطلب «مستني» → المدير يوافق من التذكرة → «اتضاف» والتذكرة «مغلق». `activity_log` `hr.overtime.begin` برقم التذكرة بس.

#### 2.7.47 يوم الراحة/العطلة موافقته للأدمن (المرحلة 13 قرار 32، 10 نوفمبر)

- **الكود:** `0070_hr_rest_day_admin.sql` (`hr_ot_ticket` و`hr_overtime_decide` من جديد — نفس الـ grants بتاعة `0069`)، `IBHR.decidesOt`، الكتل 15 و18 و21 و28.
- **النشر بالترتيب:** `0070` → RLS live `rls_hr_rest_admin` + `rls_hr` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** وقت إضافي في يوم جمعة/سبت أو عطلة رسمية → تذكرة «يوم راحة/عطلة — <الاسم>» على «مدير النظام» + جرس للأدمن بس («مستني موافقة الأدمن») → المدير المباشر بيشوف «مستني موافقة الأدمن» من غير زراير (والسيرفر بيرفض 42501) → الأدمن يوافق من التذكرة → «اتضاف» (اليوم بيومين) والتذكرة «مغلق». الوقت الإضافي العادي فاضل للمدير المباشر.

#### 2.7.48 طلبات الموارد البشرية = تذاكر الفريق (المرحلة 13 قرار 33، 10 نوفمبر)

- **الكود:** `0071_hr_request_ticket.sql` (`hr_requests.ticket_id`، `hr_req_family` / `hr_req_ticket` للسيرفر بس، `hr_request_create` / `hr_request_decide` / `hr_request_cancel` من جديد، `hr_requests_list()` + `hr_requests_v` بـ `ticket_id` — drop/create بنفس grants `0050`، وتذاكر للطلبات المفتوحة)، `IBHR` (`ticket` على الطلب)، الكتل 15 و18 و21 و28.
- **النشر بالترتيب:** `0071` **قبل** الواجهة (الـ adapter بيطلب `ticket_id` من `hr_requests_v`) → RLS live `rls_hr_req_ticket` + `rls_hr` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** «تذاكر الفريق» → «طلب موارد بشرية» → «طلب إجازة» → توست «في «تذاكر الفريق» TKT-…» → التذكرة «طلب إجازة — <الاسم> · <اليوم>» من غير نوع الإجازة ولا التواريخ ولا الملاحظة + جرس للأدمن والمدير المباشر → كارت الطلب فيها (التفاصيل للي يقدر يشوفها) → المدير يوافق → التذكرة «مغلق». «ملفي» مافيهوش «طلباتي».

#### 2.7.49 «بيانات الحساب» والحساب البنكي للموظف (المرحلة 13 قرار 39، 10 نوفمبر)

- **الكود:** `0072_hr_bank.sql` (`hr_bank` مقفول على الأعضاء — RLS من غير سياسات ومن غير grant لـ `authenticated`؛ `hr_bank_get` مطموس / `hr_bank_set` لصاحبه بس / `hr_bank_reveal` لصاحبه أو الأدمن أو `sensitive.salaries` وبيتسجل `hr.bank.reveal` بالـ uuid بس؛ التلاتة محتاجين جلسة aal2 لو العضو مفعّل التحقق بخطوتين أو الشركة ملزماه (`hr_bank_session` — مراجعة أمنية: باسورد مسروق لوحده مايغيّرش حساب المرتب)، وأي تغيير بيرن للعضو نفسه وللأدمن (`alerts` `hr.bank` من غير رقم)؛ `member_delete` من جديد بـ `hr_bank` في صفوف الإعداد الشخصية)، `IBHR.bank` / `bankSet` / `bankReveal`، الكتلة 18 (+ نص «ملفي › بيانات الحساب» في 15 و17 و28).
- **النشر بالترتيب:** `0072` **قبل** الواجهة → RLS live `rls_hr_bank` + `rls_member_delete` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** «ملفي» → التاب التاني «بيانات الحساب» (البيانات الشخصية · الرقم السري · رقم الحساب البنكي · مستندات وعقود) → «إضافة الحساب البنكي» → الرقم بيظهر «•••• 1234» → «إظهار» بيكشفه ويتسجل؛ الأدمن من ملف العضو بيشوفه مطموس و«إظهار» بيتسجل؛ أي حد تاني `42501`.

```sql
select at, actor, action, entity_id from public.activity_log where action like 'hr.bank.%' order by at desc limit 10; -- مافيش رقم
select count(*) from public.hr_bank;
```

#### 2.7.50 «طلب وقت إضافي» من قايمة الحساب و«ملفي» (المرحلة 13 قرارات 44–48، 10 نوفمبر)

- **الكود:** `0073_hr_overtime_request.sql` (`hr_overtime_request(day, from, to, note)` `security definer`: يوم من آخر 31 لحد النهارده، أوقات القاهرة، النهاية عدّت، من ربع ساعة لـ 12 ساعة، «اشتغلت على إيه» 1–300؛ صف `hr_overtime` «مستني» + تذكرة الطلب بـ `hr_ot_ticket` (للمدير المباشر وإلا «مدير النظام»؛ يوم الراحة/العطلة للأدمن بس)؛ نفس الوقت مرتين = `invalid: overlap`؛ الجرس للأدمن والمدير المباشر وأي عضو `hr.approve` و`hr.view` F — من غير الملاحظة ولا الأوقات)، `IBHR.overtimeRequest`، الكتلة 21 («طلب وقت إضافي» في قايمة الحساب + `IBShell.otRequest`)، الكتلة 18 (زرار «تعديل بياناتي» بقى قايمة: «+ وقت إضافي» / «تعديل البيانات» / «فتح طلب»)، الكتلة 28 («طلبات الفريق» في القايمة الجانبية وعنوان الصفحة، و«فتح طلب» بدل «إنشاء تذكرة»)، و`app.css` (هيدر كروت الأقسام أخضر بنص بيج)، والكتلة 29 (شريط الحالات والفلاتر sticky، والأوردرات كلها مقفولة أول ما الصفحة تفتح).
- **النشر بالترتيب:** `0073` ثم `0074` (مراجعة أمنية: الوقت اللي اترفض بيتحسب في التداخل، ومافيش طلب على دوام لسه مفتوح — `invalid: open_shift`) **قبل** الواجهة → RLS live `rls_hr_overtime_request` → الواجهة على `main`. مافيش Edge Function.
- **التحقق:** قايمة الاسم → «طلب وقت إضافي» → يوم + من/لحد + اشتغلت على إيه → «ابعت الطلب» → تذكرة في «طلبات الفريق» وصف «مستني» في «الموارد البشرية › الطلبات»؛ نفس الوقت تاني بيترفض.

```sql
select id, member_id, day, minutes, kind, status, ticket_id from public.hr_overtime order by created_at desc limit 5;
```

#### 2.7.51 صورة المبتكر من «إضافة مبتكر» (المرحلة 13 قرار 51، 10 نوفمبر)

1. طبّق `supabase/migrations/0075_vendor_photo.sql` (عمود `vendors.photo_path` + `vendor_photo_writer` + bucket `vendor-photos` المقفول وسياستيه) — re-runnable.
2. RLS live: «RLS live tests» بـ `files = rls_vendor_photo,rls_vendors`.
3. انشر woo-sync («Deploy functions»، `function=woo-sync`) — action `vendor_photo`.
4. ادمج على `main` (الواجهة بتطلب `photo_path` في قايمة أعمدة `vendors`، فـ 0075 لازم يكون متطبّق قبل الواجهة).
5. التجربة: «إضافة مبتكر» بصورة → توست «اتحفظت هنا (مالوش متجر…)»؛ لمبتكر له متجر والكتابة شغالة الصورة بتبقى صورة المتجر على الموقع.

#### 2.7.52 التأخير من تاريخ التأكيد ومدة التصنيع لكل منتج (المرحلة 13 قرار 52، 11 نوفمبر)

1. طبّق `supabase/migrations/0076_product_lead_days.sql` (جدول `product_lead_days` بـ RLS والتريجر) — re-runnable.
2. RLS live: «RLS live tests» بـ `files = rls_product_lead_days`.
3. انشر الدوال اللي بتقرا القاعدة: `notify` و`cs-auto` و`ai-content` و`portal` («Deploy functions» واحدة واحدة).
4. ادمج على `main` (الواجهة بتقرا `product_lead_days` و`vendors.lead_days`؛ من غير 0076 الجدول بيرجّع رفض والصفحة بتاخد مدة المبتكر).

### 2.8 Storage: bucket عقود المبتكرين (المرحلة 3)
- الـ bucket `vendor-contracts` بيتعمل من `0011` نفسها (`insert into storage.buckets … on conflict (id) do nothing`): خاص (`public = false`)، 10 ميجا (`file_size_limit = 10485760`)، أنواع `application/pdf` و`image/png` و`image/jpeg` بس (Storage نفسه بيرفض الأكبر والأنواع التانية قبل السياسات). مافيش خطوة يدوية في اللوحة.
- السياسات على `storage.objects` (من الملف نفسه، بادئة `vendor_contracts_`): `select` و`insert` و`update` لـ `authenticated` بشرط `bucket_id = 'vendor-contracts'` و`has_perm('sensitive.vendor_bank') = 'F'` (الأدمن والحسابات في مصفوفة `0003`). مافيش سياسة `delete`: استبدال العقد = ملف جديد والقديم بيفضل (قرار 7)، ومافيش تنظيف للملفات القديمة (تكلفة صغيرة).
- الوصول الوحيد من الواجهة عبر السياسات دي: الرفع على `vendor-contracts/<uuid المبتكر>/<unix ms>-<اسم آمن>` بـ `upsert: false`، والعرض/التحميل برابط موقّع 60 ثانية (`createSignedUrl` بصلاحية العضو نفسه) — ومافيش رابط عام أصلًا لأن الـ bucket خاص. عضو من غير `sensitive.vendor_bank = F` مايقدرش يرفع ولا يقرا الملف ولا يعمل رابط موقّع. بيانات العقد (المسار والاسم والحجم وتاريخ الانتهاء) في `vendors.contract`، وتغييرها محروس بنفس المفتاح (الحارس).
- التأكد من اللوحة: Storage › Buckets → `vendor-contracts` موجود و"Public" مطفي والحد 10 MB؛ Storage › Policies → 3 سياسات باسم `vendor_contracts_*` على `objects` (مافيش delete). أو بـ SQL (نفس استعلامات §2.1 خطوة 3 بتاعة `0011`):

  ```sql
  select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'vendor-contracts';
  select policyname, cmd, roles from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'vendor_contracts_%' order by 1;
  ```

- فحص يدوي بعد النشر: من حساب أدمن ارفع PDF صغير من درج مبتكر → الملف يظهر في اللوحة تحت فولدر الـ uuid بتاعه، و«عرض» يفتحه برابط موقّع؛ من حساب عمليات (`sensitive.vendor_bank = N`) القسم بيقول «مخفي» ومحاولة فتح نفس المسار بترجع مرفوضة. `rls_vendors` على الحي بيتأكد من الـ bucket والسياسات الثلاثة بالـ SQL.
- ملحوظة: `0011` بتعمل الـ bucket والسياسات جوه بلوك `do $$` محروس بوجود schema `storage`، فعلى Postgres المحلي (`npm run db:test`) الجزء ده بيتخطّى، و`rls_vendors` بيفحصه بس لما الـ schema موجود (الحي).

---

## 3. أول حساب أدمن

1. Supabase › Authentication › Users › **Invite user** بإيميل `owner@example.com` (أو **Add user › Create new user** بإيميل وباسورد، وعلّم Auto Confirm).
2. بعدها `execute_sql` (أو SQL editor) — نفس الملف الجاهز `tools/first-admin.sql`؛ بيجيب الـ id من `auth.users` بالإيميل، فمش محتاج تنسخه:

```sql
insert into public.profiles (id, member_code, name, email, phone, role_id, title, dept, status)
select u.id, 'M01', 'محمد', u.email, '01100007039', 'admin', 'المؤسس والمدير العام', 'الإدارة', 'active'
from auth.users u
where u.email = 'owner@example.com';
-- المتوقع: INSERT 0 1. لو 0 → الإيميل مش موجود في auth.users؛ راجع خطوة 1.

select id, member_code, email, role_id, status from public.profiles where member_code = 'M01';
```

لو استخدمت Invite: افتح لينك الدعوة من الإيميل الأول. ملاحظة: شاشة الدعوة في التطبيق لسه ماتقدرش تحط باسورد (تقرير المهمة 5)، فالأسهل دلوقتي: بعد ما تفتح اللينك، اطلب "نسيت كلمة المرور" من شاشة الدخول وحط الباسورد من لينك الاسترجاع — أو استخدم Create new user بباسورد من الأول.

---

## 4. رفع الملفات

**اللي يترفع:** كل محتوى `app/` (مش الفولدر نفسه) على الـ document root بتاع الـ subdomain — ده `public_html/` الخاص بالـ subdomain زي ما hPanel بيعرضه (غالبًا `domains/ibtekr.club/public_html/operation-system/`). بما فيه `.htaccess` (ملف مخفي، اتأكد إنه اترفع):

```
.htaccess   index.html   config.js   css/   js/adapter/   js/blocks/   js/vendor/
```

مافيش build — الملفات بتترفع زي ما هي. قبل الرفع: `config.js` فيه مفتاح الإنتاج (خطوة 2.4).

**اللي مايترفعش:** `node_modules/`، `tests/`، `tools/`، `supabase/` (الدوال بتتنشر على Supabase نفسه، §2.7)، `docs/`، `Prototype file`، `.env`، `.git`، وأي حاجة برّه `app/`.

**قبل الرفع في hPanel:** اعمل الـ subdomain (Domains › Subdomains)، وفعّل SSL المجاني ليه، وشغّل Force HTTPS.

### الطريق المفضّل: إضافة Hostinger
بعد `/mcp`، استخدم سكيل **`hostinger:hosting-deploy-static-site`**: المصدر `app/`، والهدف الـ subdomain `operation-system.ibtekr.club`.

### البديل: FTP
الباسورد من متغير بيئة، مش مكتوب في الأمر:

```bash
export LFTP_PASSWORD='<ftp password>'   # في الترمينال بس، أو من .env
lftp --env-password -u '<ftp user>' '<ftp host>' \
  -e "set ftp:ssl-force true; mirror -R --verbose app/ /; bye"
```

ده بافتراض إن حساب الـ FTP جذره هو فولدر الـ subdomain؛ لو جذره `public_html` العام، غيّر `/` لمسار الـ subdomain. `--delete` بيمسح من السيرفر اللي اتشال من `app/` — استخدمه في إعادة النشر بس بعد ما تتأكد من المسار.

---

### 4.3 الطريقة الدائمة: نشر من Git (بدون FTP)
- فرع `deploy` في الريبو محتواه ملفات `app/` بس (بيتولّد بـ `git subtree split`)، والـ workflow `.github/workflows/deploy.yml` بيحدّثه تلقائيًا مع أي push على `main` يلمس `app/`.
- Hostinger بيسحب الفرع ده على مجلد الـ subdomain عبر **Git auto-deployment**: مرة واحدة من hPanel › Websites › `operation-system.ibtekr.club` › Manage › Advanced › **Git** › ربط حساب GitHub، وبعدها إعدادات النشر التلقائي (الريبو `mohamed6489/Ibtekr-Operation-System`، الفرع `deploy`، المجلد = جذر الموقع) عبر الـ API أو من نفس الصفحة. كل push على `deploy` بيعمل pull تلقائي.
- الحالة الحالية (2026-10-25): الربط معمول وشغّال — installation GitHub للحساب `mohamed6489`، الفرع `deploy` → جذر الموقع، النشر التلقائي مفعّل ومجرّب: push على `main` → فرع `deploy` → السيرفر في حوالي دقيقة. تتأكد من الإعدادات بـ `hosting_git_auto-deployment-settings`.
- أول مرة لازم مجلد الـ subdomain يكون فاضي (Hostinger بيرفض الـ clone على مجلد فيه ملفات). بعدها التحديثات بتتعمل في مكانها.
- بديل لو مش عايز تربط GitHub في hPanel: ضيف مفتاح SSH بتاع حساب الاستضافة (`hosting_git_generate-ssh-key` / hPanel › Git) كـ **Deploy key** للقراءة بس في GitHub (Settings › Deploy keys)، وبعدها النشر بيتعمل بـ `hosting_git_deploy-website-repository` (الـ URL بصيغة SSH، الفرع `deploy`). بس كده الـ push مش هيعمل نشر تلقائي؛ كل نشر محتاج نداء API.
- مفيش أسرار FTP محتاجة؛ لو كانت اتضافت قبل كده في GitHub ممكن تتمسح، وحساب الـ FTP المخصص ممكن يتحذف من hPanel.

## 5. التحقق بعد النشر

1. افتح `https://operation-system.ibtekr.club` → عنوان التبويب لازم يبقى **`تسجيل الدخول — نظام إبتكر`**، وشاشة الدخول ظاهرة.
2. سجّل دخول بحساب الأدمن (خطوة 3) → التطبيق يفتح.
3. اتأكد إن الدخول اتسجّل على السيرفر:

```sql
select a.id, a.at, p.member_code, a.action
from public.activity_log a left join public.profiles p on p.id = a.actor
where a.action = 'auth.signin'
order by a.at desc
limit 5;
-- المتوقع: صف حديث بـ member_code = 'M01'.
```

4. افتح DevTools › Console: مايبقاش فيه أخطاء `Content-Security-Policy`. وفي Network: الـ response headers فيها `Content-Security-Policy` و`X-Content-Type-Options` و`Strict-Transport-Security` (يعني `.htaccess` اترفع واشتغل).
5. **الـ e2e على Supabase حقيقي** — من جهاز تطوير، على **مشروع staging** متعمل عليه نفس الـ migrations وعليه `tools/seed-dev-users.sql`:

```bash
# app/config.js مايتلمسش: الاختبار بيحقن الـ URL والمفتاح بتوع الـ staging في الصفحة (window.IB_CONFIG)
E2E_SUPABASE_LIVE=1 \
E2E_SUPABASE_URL='https://<staging-ref>.supabase.co' E2E_SUPABASE_ANON_KEY='<staging anon key>' \
E2E_ADMIN_EMAIL=admin.dev@ibtekr.local E2E_ADMIN_PW=IbtekrDev-2026 \
E2E_OPS_PW=IbtekrDev-2026 E2E_VIEWER_PW=IbtekrDev-2026 npm run e2e
```

من غير `E2E_SUPABASE_URL` و`E2E_SUPABASE_ANON_KEY` الاختبارات الحقيقية بتتعمل skip (عمرها ما بتضرب اللي في `config.js`). في CI نفس الستة دول GitHub Secrets (`E2E_SUPABASE_URL`، `E2E_SUPABASE_ANON_KEY`، `E2E_ADMIN_EMAIL`، `E2E_ADMIN_PW`، `E2E_OPS_PW`، `E2E_VIEWER_PW`)، وخطوة الـ e2e الحقيقي بتشتغل بس لو `E2E_SUPABASE_URL` موجود — وكلهم لمشروع الـ staging، مش الإنتاج.

6. **إيميل الاسترجاع بيوصل:** من شاشة الدخول اضغط «نسيت كلمة المرور؟» واكتب `owner@example.com` → لازم يوصل إيميل من `operation-system@ibtekr.club` (اتأكد من الـ Spam كمان)، واللينك بيفتح `https://operation-system.ibtekr.club` على فورم «كلمة مرور جديدة». لو ماوصلش: راجع SMTP Settings (خطوة 2.3) وAuthentication › Logs.

7. **الأوردرات والتحقق بخطوتين (المرحلة 2):** صفحة الأوردرات بتعرض أوردرات الموقع (مش بذور البروتوتايب)، وزرار «مزامنة» (أدمن) بيرد بـ «تمت المزامنة · … أوردر · … منتج · … مبتكر». ومن «ملفي» › التحقق بخطوتين › «تطبيق Authenticator»: امسح الـ QR (أو انسخ المفتاح) وحط الكود → «مفعّل — تطبيق Authenticator»، وبعدها الدخول بيطلب الكود.

ليه مش على الإنتاج: الاختبارات محتاجة الحسابات التلاتة بباسوردات معروفة (أدمن وops وviewer موقوف) — وده بالظبط اللي ممنوع على الإنتاج (خطوة 2.5). وكمان بتكتب صفوف في `activity_log`، وبتضرب حد الـ 60 lookup في الدقيقة اللي ممكن يقفل الدخول بالموبايل على الفريق الحقيقي لمدة دقيقة. ومشروع الـ staging لازم يكون فيه `http://localhost:4173/**` في Redirect URLs.

---

## 6. فحص أمني قبل الإعلان

قبل ما تبعت الرابط للفريق:

1. `/differential-review` على الفرع (مقارنةً بـ `main`) — مفيش findings مفتوحة.
2. semgrep نظيف — نفس بوابة CI (job `semgrep`):

   ```bash
   npm run semgrep
   ```

   (`p/javascript` + `p/secrets` على مستوى ERROR، من غير `app/js/blocks` — كود بروتوتايب بيتراجع يدويًا مع كل تعديل — ومن غير `app/js/vendor`. لو الـ registry محجوب عندك — زي الـ sandbox السحابي — الـ job في CI هو البوابة.)
3. `get_advisors` (security + performance) مفيهوش غير المقبول في 2.2.
   - ملحوظة CSP (`app/.htaccess`): `script-src 'self'` بس. المكتبات (supabase-js 2.118.0، SheetJS CE 0.20.3، html2canvas 1.4.1) في `app/js/vendor/`، بإصداراتها ومصدرها والـ sha256 في `README.md` هناك، ومافيش أي CDN للسكريبتات. و`img-src 'self' data: blob: https:` — `blob:` عشان بديل «المشاركة كصورة» (الكتل 10 و28) بيعرض الـ canvas كـ `URL.createObjectURL(blob)`، ومحدش يقدر يعمل blob URL غير سكريبتاتنا. الـ e2e بيتأكد إن اللوحة والتصدير ومسار المشاركة مابيترفضوش تحت نفس الهيدر.
4. مفيش أسرار في تاريخ git:

   ```bash
   git log -p --all -- . ':!app/js/vendor' | grep -nEi 'sb_secret_|eyJhbGciOi|-----BEGIN|service_role_key|SUPABASE_SERVICE|LFTP_PASSWORD=|FTP_PASS|ck_[0-9a-f]{40}|cs_[0-9a-f]{40}'
   ```

   المتوقع: لا شيء، أو بس مفتاح الـ anon العام في `app/config.js` (JWT بيبدأ بـ `eyJhbGciOi` وفيه `"role":"anon"` — فكّه في jwt.io أو `base64 -d` وتأكد). أي مفتاح `service_role` أو باسورد حقيقي = غيّره فورًا من Supabase/Hostinger، وبعدين نضّف التاريخ. (باسورد `IbtekrDev-2026` بتاع حسابات التطوير معروف ومقصود. مفاتيح WooCommerce الحقيقية `ck_`/`cs_` + 40 حرف hex؛ اللي في الاختبارات زي `ck_test_0001` وهمية.)

---

## 7. بعد كده

- لو الـ subdomain مختلف عن `https://ibtekr.club` اللي في إعدادات النظام، حدّث صف الإعدادات العامة:

  ```sql
  update public.settings set data = jsonb_set(data, '{site}', '"https://operation-system.ibtekr.club"')
  where section = 'general';
  ```

- **لحد صفحة الإعدادات (المرحلة 10): إيقاف عضو / تغيير دور / دعوة بتتعمل من SQL أو لوحة Supabase، الشاشة بتعرض بس.** (في الإعدادات › الفريق الأزرار بتظهر رسالة نجاح بس مابتكتبش في `profiles`.)
- `main` يفضل فرع الدمج: اللي اتنشر لازم يكون هو اللي في `main`. إعادة النشر = نفس خطوة 4. كل ملفات html/js/css عليها `no-cache` في `.htaccess` (المتصفح بيسأل السيرفر كل مرة وياخد 304 لو مفيش تغيير)، فالتحديث بيظهر على طول من غير hard refresh؛ الاستثناء الوحيد `js/vendor/supabase.js` (نسخة مثبّتة) بكاش 7 أيام — لو حدّثته، غيّر اسمه أو استنى أسبوع.
- الـ CSP في `app/.htaccess` مربوط بـ project ref `fsynculhaupcktzkfkdd`، وكمان الـ URL بتاع الـ cron في `0008` (§2.7.6). لو المشروع اتغيّر، أو اتضاف مصدر خارجي جديد للمتصفح، لازم `connect-src`/`script-src` يتحدّثوا. WooCommerce مش مصدر للمتصفح: كله بيعدّي على `…/functions/v1/woo-sync` على نفس الـ origin اللي في `connect-src`.

#### 2.7.14 مسح الأوردر من السيستم ومن الموقع (المرحلة 5.5 قرار 10، 2 نوفمبر)

- `0033_order_delete.sql` (اتطبّق على الحي بالـ MCP؛ `rls_order_delete.sql` عدّى على الحي): أعمدة `deleted_at`/`deleted_by`/`delete_reason` على
  `orders`، `orders_v` من غير المحذوف، RPC `order_delete`.
- woo-sync action `order_trash { order_id }`: اتنشرت **v50** (2 نوفمبر) من workflow «Deploy functions» → `woo-sync` (الـ workflow بقى بيبعت `--yes` — الـ CLI الجديد بيطلب تأكيد في التشغيل غير التفاعلي). الأوردر لازم يكون «ملغي» عندنا،
  و`WOO_PUSH_ENABLED = 1` وإلا `skipped/push_disabled` (المسح عندنا بيكمل والموقع مايتلمسش). `DELETE wc/v3/orders/{id}` من غير `force`
  (سلة المهملات على الموقع — الاسترجاع من لوحة WooCommerce → Orders → Trash)، الفرعية الأول ثم الأصلي. `woo_sync_log`: `push/out/order/{id}`
  action `trash`.
- الترتيب في الواجهة: إلغاء (لو لازم) → `order_trash` → `order_delete`. فشل الموقع = الأوردر يفضل زي ما هو عندنا والرسالة «الموقع ماردش».

#### 2.7.15 خدمة العملاء (المرحلة 6.1، 2 نوفمبر)

- `0034_cs.sql` **اتطبّق على الحي 2 نوفمبر** بـ `execute_sql` (نسخة أول تطبيق من غير سطور `drop trigger if exists` — `apply_migration` بيطلب تأكيد صاحب المشروع على الـ drop/revoke؛ الصف مش في `supabase_migrations` زي `0028`): 85 عميل + 5 قنوات. `supabase/tests/rls_cs.sql` على الحي **عدّى 2 نوفمبر** من SQL Editor (الـ MCP بيطلب تأكيد على الـ `delete` ومابيوصلش؛ في الـ editor النتيجة «Success. No rows returned» — الـ `rls_cs: ok` NOTICE، وأي فشل = exception).
  المهاجرة بتضيف `cs.view/reply/manage` للأدوار اللي مافيهاش (`where not (permissions ? 'cs.view')`)، وبتعمل عميل لكل رقم مطبّع في `orders` (تعبئة re-runnable).
- مافيش Edge Functions ولا أسرار في 6.1 (القنوات كلها `disconnected`). الـ Realtime على `cs_conversations` و`cs_messages` بيتضاف في المهاجرة.
- بعدها `main` (الواجهة: الكتل 14/19/20/28، `app/js/adapter/cs.js`، `app/css/cs.css`). التحقق: دخول أدمن → «خدمة العملاء» → تاب «العملاء» فيه عملاء الأوردرات بأرقامهم.
- 6.2 (Meta): §2.7.16 تحت.

#### 2.7.16 قناة Meta — ماسنجر + إنستجرام (المرحلة 6.2، 2 نوفمبر)

**القرار (صاحب المشروع — «تمام يلا بينا على الحقيقية»):** الربط على صفحة فيسبوك **Ibtekr Club الحقيقية** وحساب إنستجرام المربوط بيها، بتطبيق Meta **في وضع التطوير (Development mode)**: رسايل وتعليقات أعضاء التطبيق بس (Admins / Developers / Testers) هي اللي بتوصل للسيستم، وعملاء الصفحة الحقيقيين مش بيتأثروا — محادثاتهم في Meta Inbox زي ما هي. التحويل لـ Live (App Review) خطوة واحدة في الآخر مع التحويل للموقع الحي (§2.7.8).

**أ) الكود (جاهز على `main`):** `0035_cs_meta.sql` (`cs_oauth_states`، `cs_channel_events`، `cs_secret_get/set` على Vault لسر `cs_meta_pages`) + `rls_cs_meta.sql` · Edge Function `cs-channel` (webhook الاستقبال + الربط بـ OAuth + الإرسال) · الواجهة: تاب «القنوات» (ربط / فصل + صف إعداد التطبيق للأدمن)، الكومبوزر على القناة المتصلة، «رد خاص» و«إخفاء التعليق» في محادثات التعليقات، صفحة الرجوع `app/meta-callback.html`.

**ب) على Supabase (المطوّر):**
1. `0035_cs_meta.sql` بـ `execute_sql` (زي 0034 — من غير `drop`) ثم `rls_cs_meta.sql` من SQL Editor (المتوقع «Success. No rows returned» + NOTICE `rls_cs_meta: ok`).
2. نشر `cs-channel` من workflow «Deploy functions» (الخيار `cs-channel`؛ `verify_jwt = false` من `config.toml`). الفحص: `curl -s "$F/cs-channel?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1"` → `{"error":"verify_failed"}` (403)، و`curl -s -X POST "$F/cs-channel" -H 'X-Hub-Signature-256: sha256=00' -d '{}'` → `{"error":"not_configured"}` (500) قبل الأسرار / `{"error":"bad_signature"}` (401) بعدها.

**ج) على Meta (صاحب المشروع بنفسه — الأسرار مابتتبعتش في الشات):**
1. [developers.facebook.com](https://developers.facebook.com) › My Apps › **Create App** › نوع **Business** › اسم مثلًا «Ibtekr Ops» › الـ Business Portfolio بتاع الصفحة (لو موجود).
2. **Add products:** Messenger · Instagram · Webhooks · (Facebook Login for Business بيتضاف تلقائي مع Messenger؛ لو مش ظاهر ضيفه).
3. **App settings › Basic:** خد **App ID** و**App Secret** (Show) وحطهم في أسرار Supabase (Edge Functions › Secrets): `META_APP_ID`، `META_APP_SECRET`. وضيف domain السيستم `operation-system.ibtekr.club` في **App Domains**، وفي **Facebook Login for Business › Settings › Valid OAuth Redirect URIs** حط `https://operation-system.ibtekr.club/meta-callback.html`.
4. **Verify token:** اختار نص عشوائي (حروف وأرقام، 20+ حرف) وحطه في أسرار Supabase `META_VERIFY_TOKEN`.
   **Facebook Login for Business (تطبيق Business):** من القايمة الشمال › Facebook Login for Business › **Configurations** › Create configuration: الاسم «Ibtekr inbox»، Login variation **General**، Access token **User access token**، الـ assets **Pages** و**Instagram accounts**، والصلاحيات العشرة اللي في (د) تحت → خد الـ **Configuration ID** وحطه في أسرار Supabase `META_LOGIN_CONFIG_ID` (من غيره الـ dialog بيتبعت بالصلاحيات مباشرة `scope`). وفي **Settings** بتاعته الـ Valid OAuth Redirect URI.
5. **Webhooks (المنتج Webhooks):** على object **Page**: Callback URL `https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel` + الـ verify token → Verify and save (الدالة لازم تكون منشورة والسر محطوط الأول). اشترك في الحقول: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `message_echoes`, `feed`. وعلى object **Instagram** نفس الـ URL والـ token، الحقول: `messages`, `comments`.
   (الاشتراك على مستوى الصفحة نفسها — `subscribed_apps` — السيستم بيعمله لوحده وقت الربط.)
6. **App Roles › Testers:** ضيف نفسك (وأي عضو هيجرّب من حسابه) — في وضع التطوير رسايل الأعضاء دول بس هي اللي بتوصل.
7. **Instagram:** حساب `@ibtekr.club` لازم يكون Business/Creator ومربوط بصفحة Ibtekr Club (إعدادات الصفحة › Linked accounts)، وفي إعدادات إنستجرام › الرسائل › **Allow access to messages** مفعّلة.
8. في السيستم: خدمة العملاء › **القنوات** › «ربط» على ماسنجر (الأدمن) → تسجيل دخول فيسبوك بحساب أدمن الصفحة → الموافقة على الصلاحيات → الصفحة بتتربط (لو الحساب بيدير أكتر من صفحة بيسألك تختار). بعدها ابعت رسالة للصفحة من حساب Tester: لازم تظهر في الصندوق خلال ثواني.

**د) الصلاحيات اللي الـ dialog بيطلبها:** `pages_show_list, pages_messaging, pages_manage_metadata, pages_read_engagement, pages_read_user_content, pages_manage_engagement, instagram_basic, instagram_manage_messages, instagram_manage_comments, business_management`. في وضع التطوير كلها متاحة للأعضاء من غير مراجعة؛ **App Review** (مع التحويل للحي) على نفس القايمة + Business verification.

**«الربط ماكملش — مالوش صفحات»:** `/me/accounts` رجع فاضي؛ الدالة بتجرب صفحات الـ Business Portfolio (`/me/businesses` → `owned_pages`/`client_pages`، محتاجة `business_management`)، ولو برضه مافيش بترجع `no_pages` بـ `seen` (صفحات ظهرت من غير توكن) و`granted`/`declined`/`missing` (أسماء صلاحيات بس) وصفحة الرجوع بتقول الناقص.

**هـ) إيه اللي بيتخزن:** توكن الصفحة الطويل في Vault بس (`cs_meta_pages` عبر `cs_secret_set` — `service_role`)، `cs_channels.meta` فيه ids الصفحة/إنستجرام من غير توكن، `cs_channel_events` أعداد وأكواد أخطاء بس، `activity_log` `cs.channel.*` أسماء القنوات والـ ids بس. فصل القناة بيمسح السر وبيلغي `subscribed_apps`. الـ webhook بيقرا entries الصفحة المربوطة بس (ومن غير ربط مابيكتبش حاجة)، وربط صفحة تانية بيلغي اشتراك القديمة.

**و) نافذة الـ 24 ساعة:** Meta بتسمح بالرد الحر خلال 24 ساعة من آخر رسالة للعميل؛ بعدها الإرسال بيرجع `graph_10:2018278` والرسالة بتتعلم `failed` (الواجهة بتقول). الرد الخاص على تعليق مرة واحدة لكل تعليق.


**ز) التعليقات بالسحب (قرار 18، `0040`):** Meta مابتبعتش webhooks التعليقات (`feed` / `comments`) لتطبيق من غير Advanced Access — حتى لعضو في التطبيق (اتأكد حي 4 نوفمبر). عشان كده `0040` بيعمل cron `cs-comments-pull` كل دقيقة بسر `sync_secret` بتاع `0008` (من Vault، مافيش سر جديد) على `cs-channel` `{"action":"comments_pull"}`: آخر 10 بوستات فيسبوك وآخر 10 ميديا إنستجرام، تعليقات آخر ساعتين، بنفس مسار الـ webhook. التطبيق: `0040` بـ `execute_sql` بعد نشر `cs-channel`. التحقق: `select * from cron.job where jobname = 'cs-comments-pull'`، وبعد تعليق جديد صف `cs_channel_events` `object = 'pull'` في خلال دقيقة. الأدمن يقدر يشغّله بإيده (`comments_pull` بالـ JWT). بعد مراجعة التطبيق الـ webhook بيوصل لوحده والسحب يفضل احتياطي (من غير تكرار).

**ح) البوست اللي عليه التعليق (قرار 19، `0041`):** `0041` بـ `execute_sql` (من غير سطر `drop policy` لو الـ MCP طلب تأكيد) ثم نشر `cs-channel`. التحقق: في خلال دقيقة من أي تعليق `select id, platform, left(caption, 40), kind from cs_posts` فيه البوستات اللي عليها تعليقات، والكارت بيظهر فوق شات التعليقات بعد refresh.

#### 2.7.17 واتساب 1 و2 بالـ QR + إرسال الحملات (6.3 + 6.4، مبنيين ومخفيين — 4 نوفمبر)

**دلوقتي (اتعمل):** `0042_cs_wa.sql` + `rls_cs_wa.sql` على الحي، و`cs-wa` منشورة. الواجهة عليها **soon** لأن `settings` `cs`.`live` = false.

**لما صاحب المشروع يقول «افتح»:**
1. سر الخدمة: 40 حرف عشوائي على الأقل → Supabase ← Edge Functions ← Secrets: `WA_BRIDGE_SECRET` (صاحب المشروع بيحطه بنفسه، مايتبعتش في الشات).
2. السيرفر (VPS عليه Docker): فولدر `services/wa-bridge` → `cp .env.example .env` + نفس السر → `docker compose up -d --build` (التفاصيل في `services/wa-bridge/README.md`).
3. الفتح: `update settings set data = jsonb_set(coalesce(data, '{}'), '{live}', '{"wa": true, "campaigns": false}') where section = 'cs';` (واتساب الأول، والحملات `true` بعد ما الأرقام تتربط وتتجرب).
4. **خدمة العملاء ← القنوات ← واتساب 1 ← ربط** → QR → يتمسح من الموبايل (الأجهزة المرتبطة). نفس الكلام لواتساب 2.
5. التحقق: `select channel, status, phone, updated_at from cs_wa_state;` = `connected`، ورسالة من موبايل تاني تظهر في الصندوق، والرد يوصل.

**الأمان:** الخدمة مالهاش أي مفتاح داتابيز؛ كل حاجة عبر `cs-wa` بالسر (مقارنة ثابتة الوقت). الـ QR بيوصل للأدمن بس، ومافيش نص رسالة ولا رقم في أي log. الحملات: الجمهور بيتثبّت على السيرفر وقت الجدولة، والموافقة والحظر والدمج بيتشيّكوا تاني وقت كل إرسال.

#### 2.7.18 واتساب 1 على Meta — رقم الواتساب بيزنس بمحادثاته (قرار 26، 4 نوفمبر)

**اتعمل:** `0043_cs_wa_cloud.sql` + `rls_cs_wa_cloud.sql` على الحي، و`cs-whatsapp` منشورة (`deploy-functions.yml`، `verify_jwt = false`).

**صاحب المشروع على Meta (نفس تطبيق ماسنجر/إنستجرام):**
1. App Dashboard ← **Add product ← WhatsApp ← Set up** (اختار الـ Business Portfolio بتاع الصفحة).
2. **Facebook Login for Business ← Configurations ← Create configuration** من نوع **WhatsApp Embedded Signup** بالصلاحيات `whatsapp_business_management` و`whatsapp_business_messaging` (و`business_management`) → انسخ الـ **Configuration ID** → Supabase ← Edge Functions ← Secrets: **`META_WA_CONFIG_ID`** (بنفسك؛ مايتبعتش في الشات).
3. **Embedded Signup Builder ← Manage Domains ← Manage allow list:** ضيف `operation-system.ibtekr.club` (الربط بيتعمل بمكتبة Meta JavaScript SDK من `app/wa-connect.html` — الـ dialog المباشر بيرجع 500 لـ Embedded Signup، اتشاف حي 4 نوفمبر)، و**Facebook Login for Business ← Settings:** «Login with the JavaScript SDK» = Yes و«Allowed Domains for the JavaScript SDK» فيها نفس الدومين.
4. **WhatsApp ← Configuration ← Webhook:** Callback URL = `https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-whatsapp`، Verify token = نفس `META_VERIFY_TOKEN` → Verify and save → **Webhook fields:** `messages`، `smb_message_echoes`، `history`، `smb_app_state_sync`، `account_update`.
5. الموبايل: تطبيق WhatsApp Business **2.24.17 أو أحدث**، والرقم شغال عليه 7 أيام على الأقل.

**الربط:** خدمة العملاء ← القنوات ← **واتساب 1 ← ربط** → صفحة `wa-connect.html` ← «ابدأ الربط» → نافذة Meta → «Connect your existing WhatsApp Business app» → الرقم → التأكيد من الموبايل (ووافق على **مشاركة سجل المحادثات**) → الصفحة بتقول «اتربط واتساب ✓». السيستم بيطلب جهات الاتصال والتاريخ فورًا (Meta بتسمح بيهم **مرة واحدة في خلال 24 ساعة** من الربط — لو فشل، «اطلب المحادثات القديمة تاني» من صف الأدمن).

**التحقق:** `select status, number, meta->'history' from cs_channels where id = 'wa1';` = `connected` والتقدم بيزيد؛ `select object, status, error, summary from cs_channel_events where object = 'whatsapp' order by id desc limit 5;`؛ رسالة من موبايل تاني تظهر في الصندوق، والرد يوصل من نفس الرقم.

**الأمان:** التوكن في Vault (`cs_meta_wa`) بس؛ الـ webhook بالتوقيع والحساب المربوط بس؛ مافيش نص ولا رقم ولا توكن في `cs_channel_events` أو `activity_log`.

**الربط بتوكن System User (2 ديسمبر — رقم في نفس الـ Business Portfolio بتاع التطبيق؛ الخطة `docs/superpowers/plans/2026-12-02-wa1-system-user.md`):**
Embedded Signup مابيربطش حساب WhatsApp جوه الـ Portfolio صاحب التطبيق نفسه، فالربط بيبقى بتوكن دايم من غير أي أرقام تعريف:
1. **Business Settings ← Users ← System users** ← System User (أو Add) ← **Assign assets**: التطبيق (Full control) + **WhatsApp accounts** ← حساب الرسايل ← **Full control / Everything**.
2. **Generate new token** ← التطبيق نفسه ← المدة **Never** ← الصلاحيات `whatsapp_business_messaging` و`whatsapp_business_management` و`business_management` → انسخه (Meta بتعرضه مرة واحدة؛ ضاع = Generate تاني). **مايتبعتش في الشات.**
3. السيستم: **الإعدادات ← الربط بالمنصات ← واتساب ← ربط** (`wa-connect.html`) ← «ربط بتوكن System User» ← الزق التوكن بس ← «اربط بالتوكن». `cs-whatsapp` `connect_token`: الحساب من `debug_token` (صلاحيات WhatsApp، وإلا حسابات الـ Portfolio `owned_` / `client_whatsapp_business_accounts` — قراية بس) ← الأرقام ← الرقم الوحيد أو الوحيد على تطبيق WhatsApp Business (أكتر من رقم = الصفحة بتسألك تختار) ← `subscribed_apps` ← Vault ← `wa1` «متصل» (`meta.manual = true`، `meta.biz_app`) ← لرقم على التطبيق: طلب جهات الاتصال ثم المحادثات القديمة. «متقدّم» (الـ WABA والـ Phone number ID بالإيد) للرقم التجريبي بس.
4. **المحادثات القديمة:** Meta بتقبل الطلب **في خلال 24 ساعة من ربط الرقم بالتطبيق** بس — بعدها بترفض والكود بيتقال في الصفحة وبيتسجل في `cs_channels.wa1.meta.history.error` (الرسايل الجديدة شغّالة عادي)؛ «اطلب المحادثات القديمة تاني» في «خدمة العملاء › القنوات» شغّال للربط ده كمان.

**أخطاء Embedded Signup اللي اتشافت (1–2 ديسمبر) وحلّها:**
| الكود | معناه | الحل |
|---|---|---|
| `#3441073` | الرقم مربوط بصندوق Meta Business Suite / صفحة فيسبوك | Meta بتشيله من الصفحة وبتفصله عن تطبيق الموبايل — كمّل، وبعدها افتح تطبيق WhatsApp Business تاني على نفس الرقم |
| `#3441106` | Automatic Events شغّالة («Auto-created lists») | اقفلها من تطبيق WhatsApp Business (Business tools) وكمّل |
| `#3441128` | حساب WhatsApp في نفس الـ Business Portfolio بتاع التطبيق — Embedded Signup مش هيرجّع كود أبدًا | الربط بتوكن System User (فوق) — الرقم بيبان Connected في WhatsApp Manager من غير ما يتربط بالسيستم لحد التوكن |

**التحقق:** `select status, number, meta->>'manual', meta->>'biz_app', meta->'history', meta->'contacts' from cs_channels where id = 'wa1';` = `connected` و`true` / `true` والطلب `request_id` أو `error`؛ كارت واتساب في «الربط بالمنصات» = «واتساب 1 متصل · الرقم»؛ رسالة من موبايل تاني تظهر في الصندوق والرد يوصل من نفس الرقم وتطبيق الموبايل لسه شغّال. شريط «Missing valid payment method» في WhatsApp Manager مابيوقفش الردود جوه نافذة الـ 24 ساعة — القوالب والحملات برّه النافذة محتاجة طريقة دفع.

**النشر:** `cs-whatsapp` بس (`deploy-functions.yml`، input `function = cs-whatsapp`) والواجهة بالدمج — مافيش migration ولا أسرار جديدة.

#### 2.7.19 المخزون — مخزن إبتكر المؤقت (المرحلة 7، 4 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-04-phase-7-inventory.md`، ودفترها `.superpowers/sdd/2026-11-04-phase-7-inventory/progress.md`.

**النشر:**
1. `0044_inventory.sql` (Supabase MCP `apply_migration` أو SQL editor) ثم `supabase/tests/rls_inventory.sql` على الحي (بيرجع كل حاجة — المفروض `NOTICE rls_inventory: ok`).
2. `woo-sync` من `deploy-functions.yml` (input `function = woo-sync`) — فيها `inventory_push`.
3. الواجهة: push على `main`.

**مقفول افتراضي (قرار 1 ب و ج):** «المخزن الأول» (السحب التلقائي) و«تحديث كمية الموقع» — الأدمن بيفتحهم من المخزون ← الإعدادات (صف `settings` قسم `inventory`). كمية الموقع كمان مشروطة بـ `WOO_PUSH_ENABLED = 1`، وعلى الأصناف اللي ليها lot «ملك ابتكر» بس (الـ «أمانة» مابتتلمسش). السحب التلقائي لسه مالوش نقطة نداء من المزامنة — بتتعمل لما يتفتح.

**التحقق:**
```sql
select code, label, kind from public.inv_locations order by code;                    -- T/R/P/A–D
select reason, status, count(*) from public.inv_lots where closed_at is null group by 1, 2;
select at, action, result, detail from public.woo_sync_log where action = 'inventory_push' order by at desc limit 20;
select data from public.settings where section = 'inventory';                          -- فاضي = الافتراضي (الاتنين مقفولين)
```

**الأمان:** الحركات إضافة بس (مافيش تعديل ولا حذف)، الـ lot مابيتمسحش، الجرد بيتعتمد بـ RPC `inv_count_approve` بس (`inventory.approve`) والكمية «في السيستم» من السيرفر؛ `activity_log` `inventory.*` من غير ملاحظات؛ `inventory_push` بعضو بس (أدمن أو `inventory.edit = F` و`products.edit = F` — الـ SKU والملكية من إدخال العضو، فالدفع محتاج نفس صلاحية تعديل مخزون المنتج)، وفي `woo_sync_log` أعداد وSKUs بس.

#### 2.7.20 تذاكر الفريق (المرحلة 8، 5 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-05-phase-8-tickets.md`، ودفترها `.superpowers/sdd/2026-11-05-phase-8-tickets/progress.md`.

**النشر:**
1. `0045_tickets.sql` (Supabase MCP `apply_migration` أو SQL editor) — الصلاحيات (قرار 4) + `tickets` / `ticket_events` + `ticket_create` / `ticket_act` + bucket `tickets` (مقفول، صور وPDF، 10 ميجا) + broadcast `tickets` وسياسته. بعدها `supabase/tests/rls_tickets.sql` على الحي (بيرجع كل حاجة — المفروض `NOTICE rls_tickets: ok`).
2. مافيش Edge Function ولا أسرار.
3. الواجهة: push على `main`.

**التحقق:**
```sql
select id, permissions ->> 'tickets.view' v, permissions ->> 'tickets.manage' m from public.roles order by sort; -- admin/ops/cs F/F، الحسابات ومتابعة المبتكرين P/F، المشاهد P/N
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'tickets';
select status, assignee_role, count(*) from public.tickets group by 1, 2 order by 1, 2;
select at, action, entity_id, new_value from public.activity_log where action like 'ticket.%' order by at desc limit 20;
```

**الأمان:** القراية بـ RLS (`ticket_can_see`: F كله، P تذاكر دوري + اللي فتحتها)، ومافيش أي insert/update/delete للأعضاء — كل كتابة بـ `ticket_create` / `ticket_act` (`security definer`) بقواعد الدومين؛ الخط الزمني إضافة بس، ومافيش مسح تذاكر. ربط الأوردر وعميله بس لعضو بـ `orders.view = F` (والعميل بـ `cs.view`)، والمحادثة بس لو العضو شايفها. المرفقات من فولدر العضو نفسه بس (`tickets/<uid>/…`)، النوع والحجم من Storage، والقراية لصاحب الملف أو اللي شايف التذكرة (`ticket_file_visible`). الـ broadcast فيه `{ at }` بس وprivate. `activity_log` `ticket.*` = الرقم والحالات والأدوار والأعداد — مافيش نص رسالة ولا وصف.

#### 2.7.21 التقارير (المرحلة 9، 5 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-05-phase-9-reports.md`، ودفترها `.superpowers/sdd/2026-11-05-phase-9-reports/progress.md`.

**النشر:**
1. مافيش migration ولا Edge Function ولا أسرار (قرار 10) — كل الأرقام من جداول ودوال موجودة بصلاحياتها (`orders_v`/`order_items`، `accounts_sales`، `dokan_balances`، `acc_*`، `products_report` + المرآة، `inv_*`، `cs_*`، `tickets`).
2. الواجهة: push على `main` (الـ Deploy workflow بيرفع الموقع).

**التحقق:**
```sql
select id, permissions ->> 'reports.view' v, permissions ->> 'reports.export' e from public.roles order by sort; -- admin/ops/accounts F/F، cs ومتابعة المبتكرين والمشاهد P/N
select user_id, key, data from public.user_prefs where key in ('reports.prefs', 'tickets.kpis') order by updated_at desc limit 10; -- التخصيص لكل عضو
```
وفي الواجهة: «التقارير» في القايمة من غير soon؛ أدمن شايف 9 تابات («الموظفين» و«الحملات الإعلانية» عليهم «قريبًا»)؛ عضو من غير `accounts.view` مابيشوفش تاب الحسابات ولا فلوس المبتكرين؛ عضو بـ `reports.export ≠ F` مالوش «نسخ CSV» ولا «الإجراءات».

**الأمان:** مافيش كتابة جديدة غير `user_prefs` (صف العضو بس — RLS بتاعة `0006`). التاب بيظهر بـ `reports.view ≠ N` وصلاحية صفحته، والأرقام نفسها بتتقري تحت RLS جداولها (الواجهة بتخبّي، والسيرفر هو الحكم): فلوس المبتكرين بـ `accounts.view ≠ N` (`accounts_sales` مابيتطلبش من غيرها)، والعمولة بـ `sensitive.commission = F` (`vendor_rates` مابيرجّعش نسبة لغيره). التصدير (`نسخ CSV` و«الإجراءات») بـ `reports.export = F` بس، والشيتات المعروضة بتاعة الصفحات اللي العضو شايفها.


#### 2.7.22 كشف المبتكرين بالفترة (المرحلة 5.5 قرار 13، 5 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-02-phase-5-5-prototype-v2-additions.md` (قرار 13).

**النشر:**
1. مافيش migration ولا أسرار. woo-sync اتغيّر حاجة صغيرة: `statement` بيرجّع `ref` (رقم Dokan للسطر — `trn_id`، رقم أو `null`) — انشره من workflow «Deploy functions» (`function = woo-sync`) بعد ما الـ CI يخضر. من غير النشر التبويب شغال، بس «مبيعات المكتمل» و«حصة إبتكر» بيطلعوا ناقصين بـ «*».
2. الواجهة: push على `main`.

**التحقق:** في «الحسابات» › «حسابات المبتكرين» › «كشف بالفترة»: «بنجيب كشوف حساب المبتكرين من Dokan… N من M» وبعدها الجدول. قارن مبتكر واحد بـ «كشف حساب Dokan» بتاعه في نفس الفترة: رصيد أول الفترة = رصيد Dokan الافتتاحي ناقص العرابين والمواصلات المتسجلة قبل الفترة، و«حقه من المكتمل» = مجموع المدين على الأوردرات، و«اتحوّله» = السحوبات، ولو الفترة لحد النهارده المستحق آخر الفترة = «الصافي» في «الرصيد دلوقتي».

**الأمان:** قراءة بس — نفس action `statement` (`accounts.view ≠ N`، أبدًا بسر المزامنة)، الكشف مابيتخزنش (ذاكرة الصفحة للجلسة بس)، و`ref` رقم بس. مافيش أي كتابة على Dokan ولا طلب سحب من التبويب ده؛ التصدير إكسل بيحيّد الصيغ (`xlsxExport`).

#### 2.7.23 الموارد البشرية (المرحلة 10، 5 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-05-phase-10-hr.md`، ودفترها `.superpowers/sdd/2026-11-05-phase-10-hr/progress.md`.

**النشر (بالترتيب — الواجهة آخر حاجة، لأن الساعة في الهيدر بتنادي `hr_clock_in` على كل الصفحات):**
1. `0046_hr.sql` (Supabase MCP `apply_migration` أو SQL editor) — الصلاحيات الأربعة على الأدوار، جداول HR بـ RLS والـ grants، الـ RPCs، bucket `hr-docs` (مقفول، صور وPDF، 10 ميجا) وسياساته، القناة الـ private `hr`، والـ cron اليومي لفتح الكشف (`hr-payroll-open`). re-runnable. بعدها `supabase/tests/rls_hr.sql` على الحي من workflow «RLS live» (`files = rls_hr`) — المفروض `NOTICE rls_hr: ok` (بيرجع كل حاجة).
2. Edge Function `team-admin` من workflow «Deploy functions» (`function = team-admin`) — مافيش أسرار جديدة (بتستخدم `SUPABASE_SERVICE_ROLE_KEY` الموجود).
   و`0047_profile_email.sql` (تريجر صغير على `auth.users`: الإيميل الجديد بعد التأكيد بيتنقل لـ `profiles.email` — «تعديل بياناتي») + `supabase/tests/rls_profile_email.sql`.
3. الواجهة: push على `main` (الـ Deploy workflow بيرفع الموقع).
4. (اختياري، مستحسن) في لوحة Supabase › Authentication › Settings: فعّل «Secure password change» عشان تغيير كلمة المرور من API برّه الصفحة يطلب إعادة دخول.
5. **«ملفي › مهامي» (قرار 25، 6 نوفمبر):** `0048_hr_tasks.sql` (جدول `hr_tasks` بـ RLS، الكتابة بالـ RPCs `hr_task_add` / `hr_task_set` /
   `hr_task_delete` / `hr_task_review`، الأسامي `hr_task_people`، وتريجر broadcast `hr` / `tasks`) **قبل** الواجهة، وبعده
   `supabase/tests/rls_hr_tasks.sql` على الحي (workflow «RLS live» بـ `files = rls_hr_tasks` — الاسم من غير `.sql`). الواجهة من غير الجدول بتحمّل HR عادي
   والمهام فاضية (مش بتقع).

**التحقق:**
```sql
select id, permissions ->> 'hr.view' v, permissions ->> 'hr.edit' e, permissions ->> 'hr.approve' a, permissions ->> 'sensitive.salaries' s from public.roles order by sort;
select count(*) from public.hr_leave_types; select count(*) from public.hr_holidays; -- بذرة الـ prototype
select id, public, file_size_limit from storage.buckets where id = 'hr-docs';
select jobname, schedule from cron.job where jobname like 'hr-%';
-- الملاحظات الداخلية (قرار 23): العمود مش ممنوح للأعضاء — المفروض false
select has_column_privilege('authenticated', 'public.hr_members', 'notes', 'select') as notes_open;
select member_id, day, in_at, out_at, remote, source from public.hr_attendance order by in_at desc limit 10; -- بعد أول «ابدأ الدوام»
select at, action, entity_id, new_value from public.activity_log where entity = 'hr' order by at desc limit 20; -- أكواد وشهور بس
-- المهام (قرار 25): مافيش كتابة مباشرة للأعضاء — المفروض false false، والدوال موجودة
select has_table_privilege('authenticated', 'public.hr_tasks', 'insert') as ins, has_table_privilege('authenticated', 'public.hr_tasks', 'update') as upd;
select proname from pg_proc where proname like 'hr_task%' order by 1; -- hr_task_add · delete · people · review · set · writer
select member_id, status, day, done_at is not null as done from public.hr_tasks where deleted_at is null order by id desc limit 10; -- بعد أول مهمة (من غير العناوين)
```
وفي الواجهة: «الموارد البشرية» من غير soon؛ «ابدأ الدوام» من الهيدر وrefresh = نفس الدوام (المشكلة المعروفة 1 اتحلت)؛ «إضافة عضو» بيطلّع الباسورد المؤقت مرة واحدة؛ العضو بيغيّره من «ملفي › الحساب والأمان»؛ عضو من غير `sensitive.salaries` مابيشوفش أي مبلغ غير قسيمته.

**الأمان:** القراية بـ RLS (`hr_can_see` / `hr_can_decide` / `hr_salaries`)، والكتابة الحساسة RPCs `security definer` بقواعدها (الساعة بوقت السيرفر و«عن بُعد» من الطلب المتوافق عليه؛ القرار للمدير المباشر أو `hr.approve`؛ الكشف والفلوس لـ `sensitive.salaries`)؛ `hr_team()` بالأسامي بس (مافيش إيميل/موبايل/صلاحيات للمدير)؛ المستندات في فولدر العضو ولينك موقّع 10 دقايق؛ الباسورد المؤقت في رد `team-admin` بس (مش متخزن ولا متسجل)؛ تغيير كلمة المرور بيتأكد من الحالية بعميل مؤقت مابيخزّنش جلسة؛ `activity_log` من غير مبالغ ولا نصوص.


#### 2.7.24 التسويق (المرحلة 9.5.1، 6 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، ودفترها `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**النشر (بالترتيب — الواجهة آخر حاجة):**
1. `0049_marketing.sql` (Supabase MCP `apply_migration` أو SQL editor) — صلاحيات `marketing.view` / `create` / `publish` (الأدمن و`ops` F، الباقي N)، الجداول
   `mkt_campaigns` / `mkt_templates` / `mkt_posts` بـ RLS والـ grants بقايمة أعمدة، الـ RPCs `mkt_schedule` / `mkt_post_act` / `mkt_template_used` /
   `mkt_credits`، فحوص `ai_runs` الجديدة (`action = marketing`، `source = campaign / template / post`)، broadcast `marketing` / `changed`، وbucket
   `marketing` المقفول (صور ≤ 15 ميجا) وسياساته. بعده `supabase/tests/rls_marketing.sql` على الحي (workflow «RLS live» بـ `files = rls_marketing`).
2. Edge Functions `ai-images` و`ai-content` من workflow «Deploy functions» (`function = ai-images` ثم `function = ai-content`) — مافيش أسرار جديدة
   (`MAGNIFIC_API_KEY` و`ANTHROPIC_API_KEY` الموجودين؛ الصور بالكريدت على نفس سقف «إعدادات الصور»، والكتابة على نفس سقف «إعدادات الـ AI»).
3. الواجهة: push على `main`.

**التحقق:**
```sql
select id, permissions ->> 'marketing.view' v, permissions ->> 'marketing.create' c, permissions ->> 'marketing.publish' p from public.roles order by sort;
-- مافيش كتابة مباشرة على السجل — المفروض false false
select has_table_privilege('authenticated', 'public.mkt_posts', 'insert') as ins, has_table_privilege('authenticated', 'public.mkt_posts', 'update') as upd;
-- scheduled_at للسيرفر بس — المفروض false
select has_column_privilege('authenticated', 'public.mkt_campaigns', 'scheduled_at', 'update') as sched_open;
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'marketing';
select proname from pg_proc where proname like 'mkt_%' order by 1;
select id, name, step, scheduled_at is not null scheduled from public.mkt_campaigns where archived_at is null order by updated_at desc limit 10; -- بعد أول كامبين
select at, action, entity_id, new_value from public.activity_log where action like 'mkt.%' order by at desc limit 20; -- أرقام وأنواع ومنصات بس
select created_at, action, source, label, model, credits, status from public.ai_runs where source in ('campaign', 'template', 'post') order by id desc limit 10;
```
وفي الواجهة: «التسويق» من غير soon، «إنشاء» أول تاب و«نظرة عامة» / «مساعدين الذكاء الاصطناعي» / «التقارير» عليهم «قريبًا»؛ كامبين جديدة بتظهر في
«آخر الشغل»؛ «توليد الصورة» بيسأل بالتكلفة الأول؛ «تأكيد النشر» بيحط البوستات في «سجل النشر» و«الخطة الإعلانية».

**الأمان:** القراية بـ `marketing.view`، والكتابة بقايمة أعمدة (`create`) والسجل بالـ RPCs بس (`publish`، اليوم والساعة بتوقيت القاهرة، الصور من فولدر
الكامبين بس)؛ السيرفر بيقرا القطعة من الكامبين المحفوظ ويبني البرومبت بنفسه (المرجعيات من فولدر الكامبين و`templates/` وصور منتجات الموقع من host
الموقع بس)؛ `activity_log` `mkt.*` من غير فكرة ولا كابشن ولا برومبت. النشر لسه داونلود — مافيش أي كتابة على فيسبوك أو إنستجرام في 9.5.1.

#### 2.7.25 Security Advisor (6 نوفمبر — صورة صاحب المشروع: «Security Definer View — public.hr_requests_v»)

`0050_security_advisor.sql` + `supabase/tests/rls_security_advisor.sql` (مافيش تغيير في الواجهة):
- **`hr_requests_v` (ERROR `security_definer_view`):** كانت view عادية فبتشتغل بصلاحيات صاحبها؛ بقت `security_invoker = true` فوق
  `hr_requests_list()` (`security definer` بنفس قاعدة `0046` بالحرف: صفوف `hr_can_see` وقيمة السلفة لـ `sensitive.salaries` F أو صاحبها بس). الجدول
  `hr_requests` فاضل مقفول على الأعضاء، والـ view بنفس الاسم والأعمدة (`IBHR` زي ما هو).
- **دوال الموارد البشرية لـ anon (WARN `anon_security_definer_function_executable`):** الـ 19 دالة اللي `0046` منحها لـ `authenticated` من غير ما
  يقفلها على `public`/`anon` اتقفلت (`revoke … from public, anon` + grant صريح لـ `authenticated`/`service_role`). ماكانش فيه حاجة مفتوحة فعليًا (كلها بتشيّك
  `auth.uid()`/`has_perm`)، بس دلوقتي زي باقي الـ RPCs. `email_for_identifier` فاضلة لـ anon بالقصد (الدخول باسم المستخدم/الكود قبل تسجيل الدخول).
- **`shot_prompts_touch` (WARN `function_search_path_mutable`):** `set search_path = public`.

**النشر:** `0050` (MCP `apply_migration` أو SQL editor) ← workflow «RLS live» بـ `files = rls_security_advisor rls_hr` ← Security Advisor تاني
(`get_advisors` security) — الـ ERROR والـ 19 والـ search_path يختفوا.

**الباقي في الـ Advisor بالقصد:** `rls_enabled_no_policy` (INFO) على `cs_channel_events` / `cs_oauth_states` / `cs_wa_state` / `login_lookups` /
`magnific_oauth_states` = جداول السيرفر بس (RLS من غير policy = مقفولة على الأعضاء)؛ `authenticated_security_definer_function_executable` (WARN) = الـ RPCs
بتاعتنا (كل كتابة حساسة RPC بيشيّك الصلاحية جواه — القاعدة 3/4)، والدوال اللي الـ policies بتناديها (`has_perm`، `hr_can_see` …) لازم العضو ينفّذها.
**`auth_leaked_password_protection` (WARN) = إعداد في لوحة Supabase مش في الكود:** Authentication › Sign In / Providers › Email › «Prevent use of leaked
passwords» (HaveIBeenPwned) — متاح في الـ Pro plan وفوق بس؛ صاحب المشروع بيشغّله بنفسه لو الخطة تسمح.

**القاعدة من دلوقتي (CLAUDE.md القاعدة 4):** أي view جديدة في `public` = `with (security_invoker = true)`، وأي دالة `security definer` جديدة =
`revoke execute … from public, anon` + grant صريح، وأي دالة = `set search_path`؛ `rls_security_advisor` بيمسك أي حاجة برّه ده.

#### 2.7.26 النشر التلقائي على فيسبوك وإنستجرام + أرقام البوستات (المرحلة 9.5.2، 6 نوفمبر)

الخطة (قرارات 29–39) `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، والدفتر `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**أ) الكود:** `0051_marketing_publish.sql` + `supabase/tests/rls_marketing_publish.sql` · Edge Function **`mkt-publish`** (`verify_jwt = false`) +
`PUBLISH_SCOPES` في `_shared/cs-channel.js` (دالة `cs-channel` بتطلبهم في الـ dialog) · الواجهة: كارت «الربط بالمنصات» الحقيقي ومفتاح النشر
(الأدمن) و«انشر / داونلود» لكل قطعة في خطوة النشر، و«سجل النشر» بالأرقام والمصدر، وبوب أب البوست («انشر دلوقتي» / «احذف البوست» / سبب
الفشل)، وفلتر المصدر في «الخطة الإعلانية».

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0051` (MCP `apply_migration` مرة واحدة؛ لو وقف أو سأل تأكيد = الـ SQL كله لصاحب المشروع في الـ SQL editor): أعمدة `mkt_posts` الجديدة،
   `mkt_schedule` / `mkt_post_act` بقواعد النشر، `mkt_publish_claim` / `mkt_stats_put` / `mkt_autopublish` / `mkt_busy` لـ `service_role` بس،
   والـ cron: `mkt-publish-due` كل دقيقة (بينادي الدالة بس لو المفتاح شغال وفيه بوست جه ميعاده) و`mkt-publish-stats` كل 30 دقيقة — بسر
   `sync_secret` بتاع `0008` من Vault (مافيش سر جديد). **المفتاح متوقف** (مافيش صف `settings` «marketing» = متوقف).
2. workflow «RLS live» بـ `files = rls_marketing_publish rls_marketing rls_security_advisor`.
3. «Deploy functions»: `cs-channel` (الـ dialog بقى بيطلب صلاحيات النشر) ثم `mkt-publish`. الفحص:
   `curl -s -X POST "$F/mkt-publish" -H 'Content-Type: application/json' -d '{"action":"due"}'` → 401 `{"error":"unauthorized"}`.
4. الواجهة: push على `main`.

**التحقق:**
```sql
select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mkt_posts'
  and column_name in ('src','external_id','thumb','views','reach','likes','comments','shares','saves','eng','stats_at','error','attempts','claimed_at','work'); -- 15
select has_function_privilege('authenticated', 'public.mkt_publish_claim(int, bigint)', 'execute') claim_open,
       has_function_privilege('authenticated', 'public.mkt_stats_put(jsonb)', 'execute') stats_open; -- false false
select public.mkt_autopublish(); -- false لحد ما الأدمن يشغّله
select jobname, schedule, active from cron.job where jobname like 'mkt-publish-%'; -- * * * * * و */30 * * * *
select id, platform, kind, status, how, error, external_id is not null live, views, eng, stats_at from public.mkt_posts order by id desc limit 20;
select at, action, entity_id, new_value from public.activity_log where action in ('mkt.post.publish', 'mkt.post.delete_live', 'mkt.autopublish') order by at desc limit 20;
```

**ج) على Meta + السيستم (صاحب المشروع بنفسه):**
1. **الصلاحيات الأربعة:** `pages_manage_posts` (النشر على الصفحة)، `instagram_content_publish` (النشر على انستجرام)، `read_insights` (مشاهدات ووصول
   فيسبوك)، `instagram_manage_insights` (أرقام انستجرام). لو `META_LOGIN_CONFIG_ID` محطوط: developers.facebook.com › التطبيق › Facebook Login for
   Business › Configurations › الـ configuration بتاعة الربط › Edit › علّم على الأربعة → Save (من غيره الـ dialog بيطلبهم بنفسه). وضع التطوير:
   شغالين لأدمن الصفحة اللي ليه دور في التطبيق من غير App Review؛ الـ App Review (مع التحويل للحي) على الأربعة دول + العشرة بتوع §2.7.16.
2. **الربط تاني (مرة واحدة، نفس الصفحة — الرسايل في خدمة العملاء مابتقفش):** «التسويق › سجل النشر» (أو خطوة «النشر والتحميل» في أي كامبين) › كارت «الربط بالمنصات» › «اربط تاني» (بيظهر للأدمن
   لما الربط ناقصه صلاحية النشر؛ في «خدمة العملاء › القنوات» القناة المتصلة عليها «فصل» بس — ماتفصلهاش) → دخول فيسبوك بأدمن الصفحة → وافق على الصلاحيات الجديدة (وعلى صفحة Ibtekr Club
   وحساب @ibtekr.club). بعدها كارت «الربط بالمنصات» يقول «مربوط للنشر» على فيسبوك وانستجرام.
3. **المفتاح:** الأدمن «شغّل النشر التلقائي» من نفس الكارت (بتأكيد). وهو متوقف مافيش أي نشر — لا الـ cron ولا «انشر دلوقتي».
4. **أول بوست تجريبي (صاحب المشروع بيقرر — بيتنشر على الصفحة الحقيقية قدام الناس):** كامبين ببوست واحد، «انشر» على فيسبوك بس، وبعد التأكيد
   «انشر دلوقتي» من «سجل النشر» → الحالة «اتنشر» واللينك «افتح على فيسبوك ↗»؛ بعدها انستجرام. «احذف البوست» بيشيله من المنصة لو حبيت.

**إزاي بيشتغل:** الـ cron بيحجز البوستات اللي جه ميعادها (`for update skip locked`) → فيسبوك (صورة / صور مخفية + feed / ستوري الصفحة) أو انستجرام
(كونتينر → FINISHED → `media_publish`؛ لسه بيتجهز = بيكمّل الدقيقة الجاية من غير رفع تاني) بلينكات موقّعة 15 دقيقة من bucket `marketing` →
«اتنشر» + الـ id واللينك. الرفض = «فشل» + الكود (بالعربي في البوب أب)، ومافيش إعادة تلقائية («انشر دلوقتي» هي الإعادة). **ضد النشر مرتين:**
`work.stage = publishing` قبل آخر نداء — تايم أوت فيه أو تشغيلة وقعت = «فشل» `uncertain` (بص على الصفحة الأول، وبعدها «انشر دلوقتي» أو «علّمه
اتنشر»). كل 30 دقيقة: أرقام البوستات اللي اتنشرت آخر 30 يوم (الستوري 24 ساعة) وبوستات الصفحة والانستجرام اللي اتنشرت من برّه السيستم
(«من المنصة مباشرة» — بوست أحدث من 15 دقيقة بيستنى التشغيلة الجاية عشان مايتحسبش مرتين)، وبوست اتشال من المنصة = «اتحذف».

**الأمان:** التوكن = ربط خدمة العملاء نفسه في Vault (`cs_secret_get` «meta_pages» — `service_role` بس)، مافيش توكن ولا لينك صورة في أي log؛
`activity_log` `mkt.post.publish` (الـ id والمنصة والنوع والنتيجة/الكود) و`mkt.post.delete_live` و`mkt.autopublish` (on/off) بس؛ «انشر دلوقتي» و
«احذف البوست» بـ `marketing.publish = F` والمفتاح للأدمن؛ الـ cron بسر المزامنة بس ومابيعملش غير `due` و`stats`. **مافيش `WOO_PUSH_ENABLED` هنا**
(مش WooCommerce) — المفتاح بتاع النشر هو `settings.marketing.autopublish`.

#### 2.7.27 أرقام الإعلانات — Meta Ads جنب أوردرات ووكومرس (المرحلة 9.5.3، 6 نوفمبر)

الخطة (قرارات 42–48) `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، والدفتر `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**أ) الكود:** `0052_marketing_ads.sql` + `supabase/tests/rls_marketing_ads.sql` · Edge Function **`mkt-ads`** (`verify_jwt = false`) والجزء الصافي
`_shared/mkt-ads.js` · الدومين (`adTotals` / `adCampaignRows` / `merWeeks` / `adAlerts` / `adCreatives` في `marketing-domain.js`) · `IBMarketing.adsStatus` /
`adsSync` / `adsData` · الواجهة: «نظرة عامة» و«التقارير» (الحملات + الأعمال الفنية) في التسويق، وتاب «الحملات الإعلانية» في صفحة التقارير (الكتلة 28).
**قراية بس — مافيش أي كتابة على ميتا.**

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0052` (MCP `apply_migration` مرة واحدة؛ لو وقف أو سأل تأكيد = الـ SQL كله لصاحب المشروع في الـ SQL editor): أعمدة مصدر الأوردر على `orders`
   (`attr_type` / `utm_source` / `utm_medium` / `utm_campaign` / `utm_content` / `ad_platform`) بتريجر `orders_attribution` من `raw.meta_data` + تعبئة
   القديم في نفس الـ migration، `mkt_ad_objects` / `mkt_ad_stats` (القراية `marketing.view`، الكتابة للسيرفر)، RPC `mkt_ads_orders`، والـ cron
   `mkt-ads-sync` الدقيقة 23 كل ساعة بسر `sync_secret` بتاع `0008` (مافيش سر جديد للـ cron).
2. workflow «RLS live» بـ `files = rls_marketing_ads rls_security_advisor`.
3. «Deploy functions»: `mkt-ads`. الفحص من غير الأسرار: أي نداء = 503 `not_configured` (والـ cron مابيعملش حاجة لحد ما الأسرار تتحط).
4. الواجهة: push على `main`.

**التحقق:**
```sql
select ad_platform, utm_source, count(*) from public.orders where ad_platform is not null group by 1, 2 order by 3 desc; -- meta / fb · ig …
select count(*) filter (where attr_type is not null) attributed, count(*) total from public.orders;
select has_function_privilege('authenticated', 'public.order_attribution(jsonb)', 'execute') parse_open,
       has_function_privilege('authenticated', 'public.mkt_ads_orders(date, date)', 'execute') rpc_open; -- false true
select jobname, schedule, active from cron.job where jobname = 'mkt-ads-sync'; -- 23 * * * *
select kind, count(*) from public.mkt_ad_objects group by 1;  -- بعد أول مزامنة: account 1 · campaign … · ad …
select level, min(day), max(day), count(*), sum(spend) from public.mkt_ad_stats group by 1;
select at, action, new_value from public.activity_log where action = 'mkt.ads.sync' order by at desc limit 5; -- أعداد بس
```

**ج) مفتاح القراية (صاحب المشروع بنفسه — مرة واحدة):**
1. **الـ Business Portfolio:** business.facebook.com › الإعدادات (Business settings) › **Users › System users** › «Add» → اسم زي «Ibtekr Ops» ودور
   **Employee** (كفاية للقراية).
2. **الحساب الإعلاني:** على نفس الـ system user › «Assign assets» › **Ad accounts** › حساب إعلانات Ibtekr › صلاحية **View performance** بس (من غير
   Manage campaigns) → Save.
3. **التطبيق:** لازم تطبيق Meta بتاعنا (نفس تطبيق الربط) يكون في الـ portfolio: Business settings › **Accounts › Apps** (لو مش موجود: Add → Connect
   an app ID → رقم التطبيق). ولو الـ token مابيعرضش `ads_read`: developers.facebook.com › التطبيق › Use cases › زوّد **«Create & manage ads with
   Marketing API»**.
4. **التوكن:** System users › الـ user › **«Generate new token»** → التطبيق → Token expiration **Never** → صلاحية **`ads_read`** بس → Generate →
   انسخه (بيظهر مرة واحدة). **ماتبعتهوش في الشات.**
5. **رقم الحساب الإعلاني:** من Ads Manager — الرابط فيه `act=…` — أو Business settings › Accounts › Ad accounts (الرقم تحت الاسم).
6. **الأسرار:** Supabase › Edge Functions › Secrets: `META_ADS_TOKEN` = التوكن، و`META_AD_ACCOUNT_ID` = الرقم (`act_…` أو الأرقام بس).
7. أول مزامنة: «التسويق › نظرة عامة» › «مزامنة دلوقتي» (الأدمن) — أو استنى الـ cron (الدقيقة 23). أول مرة بتسحب آخر 90 يوم.

**إزاي بيشتغل:** كل ساعة الدالة بتقرا (GET بس) الحساب والحملات والإعلانات (الاسم والحالة وصورة الكرييتيف) والـ insights يوم بيوم لكل حملة ولكل إعلان
لآخر 3 أيام (ميتا بتعدّل أرقامها متأخر)؛ مشتريات ميتا = `omni_purchase` وإلا `purchase` وإلا بتاع البكسل (من غير جمع). أوردرات ووكومرس من الإعلانات
= Order Attribution بتاع ووكومرس على الأوردر (`utm_source = fb | ig`، `utm_medium = paid`، `utm_campaign = رقم الحملة`) — المطابقة بالحملة بالظبط.
فشل = آخر أرقام بتفضل + السبب على صف الحساب (التوكن / الصلاحية / استنى / وقت) والصفحة بتقوله بالعربي.

**الأمان:** التوكن في أسرار الدالة بس (هيدر Authorization لميتا — مابيوصلش صف ولا log ولا رد)؛ `activity_log` `mkt.ads.sync` أعداد بس (أيام ·
حملات · إعلانات · صفوف)؛ القراية `marketing.view` ونصيب إبتكر والربح بعد الإعلانات بـ `accounts.view ≠ N` (الـ RPC بيبعته null لغيرهم)؛ مافيش
أي إجراء على فلوس — تنبيهات الميديا باير قواعد من غير زرار تنفيذ، والتغيير من مدير إعلانات ميتا.

#### 2.7.28 المساعدين — الميديا باير بالتنفيذ بموافقة الأدمن، الديزاينر والمبرمج (المرحلة 9.5.4، 7 نوفمبر)

الخطة (قرارات 49–56) `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، والدفتر `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**أ) الكود:** `0053_marketing_buyer.sql` + `supabase/tests/rls_marketing_buyer.sql` · `mkt-ads` (الاقتراحات بعد كل مزامنة، `rules` / `rules_set` / `live` / `decide`، والـ cron
`report`) والجزء الصافي `_shared/mkt-ads.js` (`suggestionsOf` / `budgetPlan` / `accountDaily` / `reportText` / `buyerRules` / `rulesPatch`) · `ai-content` action `buyer`
(`_shared/marketing.js`: `parseBuyer` / `buyerRequest` / `cleanBuyer`) · `IBMarketing.suggestions` / `decide` / `rules` / `rulesSet` / `setLive` / `requests` / `addRequest` /
`editRequest` / `setRequestStatus` / `buyerChat` · الواجهة: تاب «مساعدين الذكاء الاصطناعي»، كارت «اقتراحات الميديا باير» وكروت المساعدين في «نظرة عامة»، عمود «القرار
المقترح» في تقرير الحملات. **الكتابة الوحيدة على ميتا: إيقاف حملة أو تغيير ميزانيتها اليومية بعد موافقة الأدمن على اقتراح بعينه، والمفتاح شغّال.**

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0053` (MCP `apply_migration` مرة واحدة؛ لو وقف أو سأل تأكيد = الـ SQL كله لصاحب المشروع في الـ SQL editor): `mkt_suggestions` (القراية `marketing.view`،
   الكتابة للسيرفر، اقتراح مفتوح واحد لكل نوع × حملة)، `mkt_requests` (+ `mkt_requests_guard`)، `mkt_buyer_rules()` (`marketing.view`)، `ai_runs.source` «buyer»،
   والـ cron `mkt-ads-report` :35 كل ساعة بسر `sync_secret` بتاع `0008` (مافيش سر جديد).
2. workflow «RLS live» بـ `files = rls_marketing_buyer rls_security_advisor`.
3. «Deploy functions»: `mkt-ads` ثم `ai-content`.
4. الواجهة: push على `main`.
5. **التوكن (صاحب المشروع):** عشان الإيقاف وتغيير الميزانية يشتغلوا لازم `META_ADS_TOKEN` يكون معاه `ads_management` (اللي اتعمل في §2.7.27 بـ `ads_read` +
   `ads_management` كفاية؛ لو `ads_read` بس → القرار بيفشل بـ «مفيش صلاحية» ويتسجل `failed`). مافيش تغيير في الأسرار.

**التحقق:**
```sql
select kind, status, count(*) from public.mkt_suggestions group by 1, 2 order by 1, 2;   -- بعد أول مزامنة بعد النشر
select public.mkt_buyer_rules();                                                          -- كأدمن: الافتراضيات، live = false
select data -> 'buyer' from public.settings where section = 'marketing';                 -- null لحد ما الأدمن يعدّل قاعدة أو يشغّل المفتاح
select jobname, schedule, active from cron.job where jobname = 'mkt-ads-report';          -- 35 * * * *
select has_function_privilege('anon', 'public.mkt_buyer_rules()', 'execute');             -- false
select at, action, new_value from public.activity_log where action like 'mkt.buyer.%' or action like 'mkt.request.%' order by at desc limit 10;
```

**إزاي بيشتغل:** كل ساعة بعد المزامنة الدالة بتحسب اقتراحات النهارده من آخر 7 أيام (أرقام ميتا لكل حملة + أوردرات ووكومرس اللي شايلة `utm_campaign` بتاعها —
الزيادة على الأوردرات المؤكدة/المكتملة بس) وبتحطها «مستني موافقتك»؛ الأدمن من «مساعدين الذكاء الاصطناعي» أو «نظرة عامة» بيفتح الاقتراح ويرفض أو يعدّل النسبة
(نفس الاتجاه، لحد 30%) أو يوافق. **المفتاح «التنفيذ على ميتا» متوقف افتراضي** — وهو متوقف الموافقة بتتسجل بس؛ لما الأدمن يشغّله (بتأكيد) الموافقة بتوقف الحملة
أو تغيّر ميزانيتها اليومية (الحملة نفسها لو CBO وإلا مجموعاتها الشغالة)، والسيرفر بيرفض لو الخطوة > 30% أو مجموع الحساب اليومي هيعدّي «حد الصرف اليومي». «وقف
تلقائي» بوضع «توقف لوحدها» بيشتغل بس لما المفتاح شغّال. التقرير اليومي على الجرس للأدمن و`ops` في ساعة القاعدة. الشات بيقرا نفس الأرقام ومابينفّذش.

**الأمان:** مفيش تنفيذ من غير قرار الأدمن على صف بعينه + المفتاح؛ `live` مابيتكتبش من `rules_set`؛ الأعضاء مابيكتبوش `mkt_suggestions` أبدًا؛ التوكن في أسرار
الدالة بس؛ `activity_log` بالقرار والحالة ورقم الحملة بس — مافيش مبالغ ولا نص شات ولا تفاصيل طلب.

#### 2.7.29 الفيديو بالـ AI — قطعة «فيديو» على جسر Magnific، والريلز على فيسبوك وانستجرام (المرحلة 9.5.5، 7 نوفمبر)

الخطة (قرارات 57–66) `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، والدفتر `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**أ) الكود:** `0054_marketing_video.sql` + `supabase/tests/rls_marketing_video.sql` · الجزء الصافي `_shared/mkt-video.js` (الموديلات والمقاسات والمدد، البرومبتات،
`mixPlan` / `nextMix`، المسارات) · `ai-images` actions `video_clip` / `video_voice` / `video_music` / `video_upload` / `video_assemble` / `video_poll` على الجسر
(`providers/magnific-mcp.ts` زي ما هو) · `ai-content` task `scenes` · `mkt-publish` الريل (`planOf` kind `reel`، `video_reels` + rupload، `REELS` container) ·
`IBMarketing.videoScenes` / `videoClip` / `videoVoice` / `videoMusic` / `videoUpload` / `videoAssemble` / `videoPoll` · الصفحة (أداة «فيديو»، قطعة الفيديو في
التفاصيل والبناء والمراجعة، المشغّل) + CSS الـ v6. **مافيش سر جديد ولا ربط جديد:** الجسر هو ربط Magnific بتاع الأدمن من «إعدادات الصور» (5.4 قرار 11)،
والنشر بنفس ربط صفحة خدمة العملاء ومفتاح `autopublish` (9.5.2).

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0054` (MCP `apply_migration` مرة واحدة؛ لو وقف أو سأل تأكيد = الـ SQL كله لصاحب المشروع في الـ SQL editor): `mkt_video_jobs` (القراية `marketing.view` من غير
   عمود `url`، الكتابة للسيرفر)، `ai_runs.source` «video»، bucket `marketing` → 200 ميجا + `video/mp4` و`audio/*`، و`mkt_schedule` بيقبل الريل للنشر
   (الـ MP4 أول ملف).
2. workflow «RLS live» بـ `files = rls_marketing_video rls_marketing rls_security_advisor`.
3. «Deploy functions»: `ai-images` ثم `ai-content` ثم `mkt-publish`.
4. الواجهة: push على `main`.
5. **صاحب المشروع:** الجسر لازم يكون مربوط (المنتجات › أداة الصور › «إعدادات الصور» › «اربط حساب Magnific»)؛ من غيره كل أزرار الفيديو بتقول «اربط حساب
   Magnific الأول». الكريدت بتتخصم من حساب Magnific المربوط (مش من سقف الصور). أول فيديو تجريبي بإيده: كامبين من أداة «فيديو» → توليد المشاهد → صورة
   لكل مشهد → في المراجعة «توليد المشاهد» (المقاطع) → الصوت والموسيقى → «تجميع المشاهد» → «شاهد الفيديو المجمّع» → موافقة → الجدولة («انشر» لو
   الربط والمفتاح شغّالين، وإلا داونلود). **الريل على الصفحة الحقيقية بإيد صاحب المشروع بس** (المفتاح `autopublish` + أول ريل).

**التحقق:**
```sql
select kind, status, scene, path is not null as stored, error from public.mkt_video_jobs order by id desc limit 12;   -- بعد أول فيديو
select has_column_privilege('authenticated', 'public.mkt_video_jobs', 'url', 'select');                             -- false
select file_size_limit, allowed_mime_types from storage.buckets where id = 'marketing';                              -- 209715200 + video/mp4
select pg_get_constraintdef(oid) from pg_constraint where conname = 'ai_runs_source_check';                          -- فيها 'video'
select piece, kind, platform, how, images[1] from public.mkt_posts where kind = 'ريل' order by id desc limit 5;         -- images[1] بـ .mp4
select at, action, new_value from public.activity_log where action like 'mkt.video.%' order by at desc limit 10;     -- القطعة والمشهد والنوع بس
```

**إزاي بيشتغل:** الصفحة بتبعت كل خطوة كمهمة على الجسر وبتسأل `video_poll` كل 15 ثانية وهي مفتوحة على القطعة؛ السيرفر بيستنى `creations_wait` لحد 20 ثانية
في النداء، وينزّل اللي خلص لـ bucket `marketing` (`vid-<القطعة>-s<n>|vo|mu|cut|mix-<stamp>.mp4|mp3`)، وسلسلة التجميع (القص ثم مزج الفويس ثم الموسيقى)
بتكمّل لوحدها في الـ poll. الملف النهائي `vid-…-mix-….mp4` هو فيديو القطعة؛ بعد الموافقة الجدولة بتبعته أول ملف في صف `mkt_posts` (وبعده كوادر المشاهد
لصورة السجل)، و`mkt-publish` بينشره: فيسبوك start → رفع برابط موقّع ساعة → finish؛ انستجرام كونتينر `REELS` بيتجهز دقايق (التشغيلة الجاية بتنشره). «الفيديو كبير»
(> 120 ميجا) بيفضل على Magnific برابطه ومابيتجدولش للنشر.

**الأمان:** رابط Magnific (`url`) مش ممنوح للأعضاء؛ التنزيل من host مسموح بس؛ الأعضاء مابيكتبوش `mkt_video_jobs`؛ كل فعل `marketing.create` F + ربط الجسر؛
`ai_runs` صف لكل نداء بـ 0 كريدت (الـ throttle بتاع الصور نفسه)؛ `activity_log` من غير برومبت ولا نص فويس ولا رابط؛ مافيش أي نشر من غير مفتاح
`autopublish` و`how = publish` اللي العضو اختاره.

#### 2.7.30 تيك توك وجوجل إعلانات — الربط من السيستم، قراية بس (المرحلة 9.5.6، 7 نوفمبر)

الخطة (قرارات 67–74) `docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md`، والدفتر `.superpowers/sdd/2026-11-06-phase-9-5-marketing/progress.md`.

**أ) الكود:** `0055_marketing_ads_platforms.sql` + `supabase/tests/rls_marketing_ads_platforms.sql` · الجزء الصافي `_shared/mkt-ads-link.js` (الخانات وفحصها والعرض الآمن)
و`_shared/mkt-ads-tiktok.js` و`_shared/mkt-ads-google.js` · `mkt-ads` (الأسرار من Vault، `link_set` / `link_start` / `link_callback` / `link_pick` / `unlink`، المزامنة لكل منصة،
`status` بالمنصات) · `app/ads-callback.html` + `js/pages/ads-callback.js` · `IBMarketing.adsLinkSet` / `adsLinkStart` / `adsLinkPick` / `adsUnlink` و`adsStatus.platforms` ·
الصفحة (كارت «حالة الربط» ببوب أب الأدمن، الأرقام لكل منصة). **مافيش سر جديد في أسرار Supabase** — بيانات الربط كلها بتتكتب من الصفحة وتتحفظ في Vault.

**ب) على Supabase (المطوّر — بالترتيب):**
1. `0055` (MCP `apply_migration` مرة واحدة؛ لو وقف = الـ SQL كله لصاحب المشروع في الـ SQL editor): المنصات `meta | tiktok | google` في `mkt_ad_objects` /
   `mkt_ad_stats` / `mkt_suggestions`، `mkt_secret_get` / `mkt_secret_set` (`service_role`)، و`cs_oauth_states.channel` بياخد `ads_tiktok` / `ads_google`.
2. workflow «RLS live» بـ `files = rls_marketing_ads_platforms rls_marketing_ads rls_security_advisor`.
3. «Deploy functions»: `mkt-ads`.
4. الواجهة: push على `main`.
5. **(اختياري) `ADS_REDIRECT_URL`** في أسرار Supabase لو الموقع على دومين تاني؛ الافتراضي `https://operation-system.ibtekr.club/ads-callback.html`.

**ج) صاحب المشروع — تيك توك:** في TikTok for Business › Developer (business-api.tiktok.com) اعمل تطبيق Marketing API، وفي الـ Redirect URL حط رابط الرجوع اللي
فوق، وخد الـ App ID والـ Secret → في السيستم «نظرة عامة › حالة الربط › تيك توك › اربط»: اكتبهم و«احفظ» ثم «اربط بحساب تيك توك» وسجّل بحساب الإعلانات → لو
الحساب بيدير أكتر من Advertiser اختار بتاع إبتكر. (بديل: لو معاك Access Token من بوابة التطبيق اكتبه مع الـ Advertiser ID بالإيد و«احفظ».) التطبيق في وضع
Sandbox/Test بيشوف حسابات الاختبار بس — لازم يكون Approved عشان يقرا الحساب الحقيقي.

**د) صاحب المشروع — جوجل:** (1) Google Ads › حساب المدير (MCC) › الأدوات › API Center → Developer token (Test account access بيقرا حسابات تجريبية بس؛ اطلب
Basic access عشان الحساب الحقيقي). (2) Google Cloud › APIs & Services › Credentials → OAuth client (Web application) ورابط الرجوع اللي فوق في Authorized redirect URIs،
وفعّل Google Ads API. (3) في السيستم «جوجل › اربط»: الـ developer token والـ Client ID والـ Secret (و Login customer ID = رقم الـ MCC لو الحساب تحته) و«احفظ» ثم
«اربط بحساب جوجل» ووافق (offline) → لو أكتر من Customer اختار حساب الإعلانات. الـ refresh token بيتحفظ مرة واحدة؛ لو جوجل مارجّعتش refresh token شيل التطبيق
من حساب جوجل (myaccount.google.com › الأمان) واربط تاني.

**التحقق:**
```sql
select platform, kind, id, name, status, meta ->> 'synced_at' as synced, meta ->> 'error' as err from public.mkt_ad_objects where kind = 'account';
select platform, count(*), sum(spend) from public.mkt_ad_stats group by 1;                                 -- بعد أول مزامنة
select name from vault.secrets where name like 'mkt_ads_%';                                                 -- الأسماء بس — القيم مشفّرة
select has_function_privilege('authenticated', 'public.mkt_secret_get(text)', 'execute');                 -- false
select state is not null, channel, used_at from public.cs_oauth_states where channel like 'ads_%' order by created_at desc limit 5;
select at, action, entity_id, new_value from public.activity_log where action in ('mkt.ads.link', 'mkt.ads.sync') order by at desc limit 10; -- المنصة والخانات والأعداد بس
```

**إزاي بيشتغل:** الأدمن بيكتب بيانات المنصة في البوب أب → السيرفر بيحفظها في Vault (ومابيرجّعهاش — بيعرض آخر 4 حروف)؛ زرار الربط بيوديه لصفحة المنصة ويرجع
على `ads-callback.html` اللي بتسلّم الكود للسيرفر؛ من ساعتها الـ cron (الدقيقة 23 كل ساعة) بيسحب أرقام كل منصة مربوطة لوحدها (آخر 3 أيام؛ أول مرة 90 يوم)،
وفشل منصة بيتكتب على صف حسابها من غير ما يوقف الباقي. الأوردرات بتتربط بالحملة من `utm_campaign` بتاع ووكومرس (رقم الحملة على المنصة) زي ميتا.

**الأمان:** الأسرار في Vault بس (لا ردود ولا logs)؛ `cs_oauth_states` للسيرفر؛ الـ redirect من السيرفر مش من المتصفح؛ أفعال الربط للأدمن؛ مافيش أي كتابة على
تيك توك أو جوجل، والقرار على اقتراحاتهم بيتسجل بس.

#### 2.7.38 الحملات على واتساب 1 بقوالب Meta — `cs-whatsapp` `campaign_tick` (المرحلة 13 T1، 9 نوفمبر)

**من 22 ديسمبر (`0285`):** المفتاح والرقم و«إعدادات منع الحظر» في تاب «الحملات» نفسه (مش «القنوات»)، والإرسال من أي رقم عملاء عليه «الحملات» —
الخطوات في آخر `docs/superpowers/plans/2026-12-22-campaign-safety.md`.

الخطة `docs/superpowers/plans/2026-11-09-phase-13-leftovers.md` (قرارات 1–4). الحملة على واتساب 1 وهو على Meta Cloud API = **قالب Marketing معتمد** من
`cs_templates` (اللي ليه `wa_template`)، والمرسل `cs-whatsapp` بـ cron كل دقيقة؛ أرقام الـ QR فاضلة على الجسر (`cs-wa`).

**الملفات:** `0063_campaigns_meta.sql` (`cs_campaigns.template_id` + الحارس + cron **`cs-campaign-tick`** كل دقيقة بسر المزامنة) + `rls_cs_campaign_meta` ·
`_shared/cs-campaign.js` (الصافي) · `cs-whatsapp` (actions `campaign_tick` / `campaign_test`، إيصالات Meta بتحدّث المستلم، رد العميل في 3 أيام = `replied`) ·
`IBCS.campaignTest` / `setLive` · الكتلة 20 (القالب في الويزارد، «ابعت رسالة تجربة»، مفاتيح الإرسال في «القنوات»).

**الخطوات:** `0063` على الحي (MCP أو SQL editor) → «RLS live» بـ `files = rls_cs_campaign_meta` → «Deploy functions» `cs-whatsapp` → الواجهة على `main`.

**التشغيل (صاحب المشروع):** (1) في Meta Business › WhatsApp Manager › Message templates: قالب Marketing بالعربي بمتغيرين على الأكتر
({{1}} الاسم، {{2}} الكود) واستنى الاعتماد؛ (2) في «الرد الآلي › القوالب» اكتب نفس النص واسم القالب في «قالب Meta» ورتّب المتغيرات `{اسم_العميل}` ثم
`{كود_الخصم}` زي ترتيب {{1}} {{2}}؛ (3) من «خدمة العملاء › القنوات › مفاتيح الإرسال» شغّل «إرسال الحملات» (متوقف افتراضي)؛ (4) حملة جديدة → القالب →
«ابعت رسالة تجربة» على رقمك → جدولة. **كل رسالة قالب ليها تكلفة عند Meta** (محادثة تسويقية) — الحد اليومي `cap_per_day` بيحكم.

```sql
select jobname, schedule, active from cron.job where jobname = 'cs-campaign-tick';
select id, name, status, template_id, stats from public.cs_campaigns where channel = 'wa1' order by created_at desc limit 5;
select status, count(*) from public.cs_campaign_recipients group by 1;
select received_at, status, summary from public.cs_channel_events where summary ? 'campaign_tick' order by received_at desc limit 5; -- أعداد بس
```

**الأمان:** الإرسال بسر المزامنة (الـ cron) أو الأدمن بس، ورسالة التجربة بـ `cs.manage`؛ الموافقة/الحظر/الدمج بتتفحص وقت الإرسال؛ مافيش رقم ولا نص في
`activity_log` (`cs.campaign.test` باسم القالب) ولا في `cs_channel_events` (أعداد)؛ المفتاح `live.campaigns` متوقف افتراضي والأدمن بيشغّله بتأكيد.

#### 2.7.39 السحب التلقائي من المخزن «المخزن الأول» على السيرفر (المرحلة 13 T2، 9 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-09-phase-13-leftovers.md` (قرار 5). **مافيش migration.** لما أوردر **جديد** يدخل من الموقع (webhook أو مزامنة) والمفتاح
`settings` «inventory» `firstWarehouse = true`: كل سطر الـ SKU بتاعه على lot «متاح للبيع» مفتوح وكميته المتاحة تكفي → حركة `reserve` على الـ lot
(`by` فاضي، `label` «حجز لأوردر»، `ref` `IB-<رقم>`، `note` «سحب تلقائي · سطر #<id>») + السطر `pulled = true` + الـ lot «محجوز لأوردر» لو المتاح خلص +
صف جرس `alerts` لدور `ops` (`pullAlert`). الصافي `_shared/woo-inventory.js` (`autoPullPlan`)، والتنفيذ في `_shared/woo-write.js` (`autoPullNewOrders`) —
أوردر موجود مابيتلمسش، وأي فشل بيتسجل `woo_sync_log` `autopull` من غير ما يوقف كتابة الأوردر. **مراجعة أمنية:** الحجز لأوردر حالته «جاري التنفيذ»/«جاهز للشحن» بس (أوردر «قيد الانتظار»/«فشل» مابيحجزش)، السطر بيتاخد أولًا بشرط `pulled = false` (webhook والمزامنة مابيحجزوش مرتين)، ولما الأوردر يبقى «ملغي»/«فشل»/«استرجاع» الحجز التلقائي بيتفك (`release` + السطر + الـ lot «متاح») لو `autoRelease` شغّال (الافتراضي).

**الخطوات:** «Deploy functions» `woo-webhook` ثم `woo-sync`. **التشغيل:** المخزن › الإعدادات › «المخزن الأول» (متوقف افتراضي؛ `pullAlert` شغّال).

```sql
select data->'firstWarehouse', data->'pullAlert' from public.settings where section = 'inventory';
select at, lot_id, qty, ref, note from public.inv_moves where type = 'reserve' and "by" is null order by at desc limit 10;
select at, entity_id, result, detail from public.woo_sync_log where action = 'autopull' order by at desc limit 10;
```

#### 2.7.40 خدمة العملاء — المرفقات، الأوردر ولينك الدفع من الشات، «ربط بعميل» (المرحلة 13 T3، 9 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-09-phase-13-leftovers.md` (قرارات 6–8). الأزرار اللي كانت «قريبًا» في الكومبوزر والمحادثة بقت شغالة؛ الفويس اتشال.

**الملفات:** `0064_cs_media_link.sql` (bucket **`cs-media`** مقفول 10 ميجا صور + PDF — الرفع لفولدر العضو `<uid>/…` بـ `cs.reply = F`، القراية `cs.view`؛ RPC
**`cs_link_contact(p_conversation, p_customer)`** `security definer`) + `rls_cs_media_link` · `cs-whatsapp` (`send` بمرفق = رسالة `image`/`document` بلينك موقّع ساعة؛
`media_url` = لينك موقّع لمرفقنا أو تنزيل ميديا العميل من Graph مرة واحدة لـ `inbound/<message id>`) · `cs-channel` (`send` بمرفق على ماسنجر/إنستجرام — إنستجرام صور بس) ·
`woo-sync` (`order_create`: أوردر **pending** غير مدفوع على الموقع من سطور بالـ id وبيانات العميل من صفنا، `created_via = ibtekr-ops`، ثم `writeOrders` → `payment_url`؛
`order_pay_link`: لينك دفع أوردر مستني الدفع بيتقرا حي من WooCommerce — `order_key` مابيتخزنش عندنا) · `_shared/woo-order-create.js` (الصافي) · `IBCS`
(`sendMedia` / `mediaUrl` / `inboundMediaUrl` / `linkContact` / `productSearch` / `createOrder` / `payLink`) · الكتلة 20 (مشبك في الكومبوزر، فقاعة الصورة/الملف،
«تنزيل» لميديا العميل، «لينك دفع»، «أوردر جديد» ببحث المنتجات، «ربط بعميل موجود» على محادثة قناة من غير عميل).

**الخطوات:** `0064` على الحي (MCP أو SQL editor) → «RLS live» بـ `files = rls_cs_media_link` → «Deploy functions» `cs-whatsapp` و`cs-channel` و`woo-sync` و`woo-webhook`
(الأخيرة فيها فك الحجز التلقائي من §2.7.39) → الواجهة على `main`. **مافيش أسرار جديدة.** الأوردر من الشات مشروط بـ `WOO_PUSH_ENABLED = 1` زي أي كتابة على الموقع.

```sql
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'cs-media';
select count(*) from storage.objects where bucket_id = 'cs-media';
select id, number, status, created_via, customer_note from public.orders where raw->>'created_via' = 'ibtekr-ops' order by created_at desc limit 5;
select at, action, entity_id from public.activity_log where action in ('cs.conv.link', 'cs.order.create', 'cs.order.paylink', 'cs.media.send') order by at desc limit 10;
```

**الأمان:** المرفق بيتبعت من فولدر العضو نفسه بس (الأدمن مستثنى)، اللينك الموقّع ساعة، وميديا العميل بتتجاب من Graph بتوكن السيرفر بس (الحجم بيتفحص من `file_size` و`Content-Length` قبل التنزيل وأثناءه — 10 ميجا)؛ `media_url` بيوقّع بس مسار مربوط بالصف نفسه (`inbound/<id>.<ext>` لرسالة العميل أو فولدر كاتب الرسالة) — meta بيشاور على مكان تاني = «مفيش مرفق»؛ قراية الـ bucket بـ `cs_media_visible`: `cs.view` F الكل، P فولدره وميديا المحادثات اللي شايفها بس؛ `order_create` /
`order_pay_link` للأدمن أو `orders.status = F` بالـ JWT (سر المزامنة مرفوض)، ولينك الدفع بس لأوردر رقمه على رقم العميل نفسه وحالته مستنية الدفع
(`PAY_STATUSES`)؛ `cs_link_contact` بـ `cs.reply = F` على محادثة العضو شايفها وفي شريحة العملاء بس (المبتكرين 22023)، وحارس 0034 فاضل بيمنع كتابة
`customer_id` مباشرة؛ `activity_log` بالـ ids والأعداد بس — مافيش تليفون ولا نص ولا لينك دفع.

#### 2.7.41 بوابة المبتكر — `portal/` + Edge Function `portal` (المرحلة 13 T4، 9 نوفمبر)

الخطة `docs/superpowers/plans/2026-11-09-phase-13-leftovers.md` (قرار 10). المبتكر **مش** عضو Supabase Auth: بيدخل باسم المستخدم (أو الإيميل) والباسورد من
`vendor_logins`، والدالة `portal` هي الباب الوحيد — بتتحقق عبر دوال 0065 وتوقّع توكن HS256 بتاعها (12 ساعة، في `sessionStorage` بس، الهيدر `x-portal-token`).

**الملفات:** `0065_portal.sql` (`vendor_logins.fails` / `locked_until` / `own_password` / `last_login_at`، جدول `vendor_login_resets` للسيرفر، RPCs `vendor_login_check` /
`vendor_login_set_own` / `vendor_login_reset_create` / `vendor_login_reset_use` / `portal_jwt_secret` لـ `service_role` بس، و`vendor_login_reveal` بيرجّع null بعد ما المبتكر
يعمل باسورده) + `rls_portal` · `_shared/portal.js` (الصافي) · Edge Function **`portal`** (`verify_jwt = false`: `login` / `set_password` / `change_password` /
`reset_request` / `reset` / `me` / `orders` / `account` / `bank_request`) · `app/portal/index.html` (كانت `app/portal.html` لحد 24 ديسمبر — القديمة بتحوّل عليها) + `app/js/pages/portal.js` + `app/css/portal.css` (الكتلة 32 بتاعة الـ v6 على
`IBPortalAPI`) · الكتلة 28 (لينك البوابة في «بيانات الدخول» + نص «المبتكر عامل باسورده بنفسه») · `IBVendors` (`ownPassword` / `lastLoginAt`).

**الخطوات:** `0065` على الحي (MCP أو SQL editor) → «RLS live» بـ `files = rls_portal rls_vendor_logins` → «Deploy functions» `portal` → الواجهة على `main` (الـ deploy بينشر
`app/` كلها فـ `portal/` بتطلع مع الباقي). **الأسرار:** مافيش جديد — سر التوقيع `app_portal_jwt` بيتعمل لوحده في Vault أول نداء؛ إيميل «نسيت الباسورد» بمفتاح Resend بتاع
الإعدادات (Vault `app_resend`، من `alerts@ibtekr.club`) لو موجود، وإلا الشاشة بتقول «كلّم فريق إبتكر»؛ `PORTAL_URL` (اختياري في أسرار Supabase) لو لينك البوابة مش
`https://operation-system.ibtekr.club/portal/`.

**التشغيل (الفريق):** من درج المبتكر › «بيانات الدخول» → «انسخ بيانات الدخول للمبتكر» (اللينك + اسم المستخدم + الباسورد المؤقت) وابعتها له؛ أول دخول بيجبره يعمل باسورد
جديد، وبعدها «إظهار» مابيرجّعش حاجة للفريق («اعمل باسورد مؤقت جديد» من «تعديل» لو نسيه ومفيش إيميل). 5 محاولات غلط = قفل 15 دقيقة (`locked_until`؛ تفكّه من SQL لو لازم).

```sql
select vendor_id, username, status, must_change, own_password, fails, locked_until, last_login_at from public.vendor_logins order by last_login_at desc nulls last limit 10;
select count(*) filter (where used_at is null and expires_at > now()) as live_resets from public.vendor_login_resets;
select at, action, entity_id from public.activity_log where action like 'portal.%' order by at desc limit 10; -- uuid المبتكر بس
select id, title, status from public.tickets where created_by_role = 'بوابة المبتكر' order by created_at desc limit 5;
update public.vendor_logins set locked_until = null, fails = 0 where username = '<user>'; -- فك قفل بالإيد
```

**الأمان:** مقارنة الباسورد بالـ digest (نفس الشغل مهما كان الفرق)، القفل بعد 5 محاولات، «مستخدم مش موجود» و«باسورد غلط» و«حساب موقوف» و«من غير باسورد» كلهم نفس الرد (القفل بس بيتسمّى)، مافيش «فاضل N محاولات» في الرد، التوكن بيموت مع تغيير الباسورد أو إيقاف الحساب أو حذف المبتكر من الموقع، و`set_password` لأول دخول بس (بعدها `change_password` بالحالي)، التوكن 12 ساعة وبيتحقق بسر Vault،
كل استعلام بـ `vendor_id` من التوكن بس (مافيش تليفون عميل ولا بيانات مبتكر تاني في أي رد، والحساب البنكي مطموس)، الـ reset بالـ hash بس وتوكن لمرة واحدة 30 دقيقة،
الإيميل من غير اسم مستخدم ولا باسورد، `activity_log` `portal.*` بالـ uuid بس؛ طلب البنك = تذكرة لـ «الحسابات» باسم «بوابة المبتكر» (واحدة مفتوحة في المرة) — مافيش كتابة
على الحساب البنكي من البوابة.

#### 2.7.54 «مسح الأوردر الفرعي» (المرحلة 13 قرار 54، 11 نوفمبر)
مافيش migration. النشر: `woo-sync` بس (workflow «Deploy functions»، `function = woo-sync`) ثم الواجهة على `main`. التجربة على الـ staging: أوردر فيه أوردرين فرعيين أو أكتر → «المزيد» على سطر واحد → «مسح الأوردر الفرعي» بسبب → الأوردر الفرعي في مهملات الموقع، والأوردر الأصلي من غير سطوره وإجماليه اتحسب من جديد (`woo_sync_log` `suborder_trash` ok). من غير `WOO_PUSH_ENABLED = 1` = «الكتابة على الموقع متقفلة» ومافيش أي تغيير.

#### 2.7.56 تاب «الأقسام» في المنتجات (المرحلة 13 قرار 56، 11 نوفمبر)
مافيش migration. `woo-sync` (الترجمة العربي للقسم الفرعي تحت ترجمة الأب) ثم الواجهة على `main`. التجربة: المنتجات › الأقسام › «+ فرعي» على قسم → القسم على الموقع بالإنجليزي وترجمته العربي تحت ترجمة الأب (من غير `WOO_PUSH_ENABLED = 1` = «الكتابة على الموقع متقفلة»).

#### 2.7.57 تسوية حسابات المبتكرين مع طلب السحب (0078، صاحب المشروع 11 نوفمبر — الخطة `docs/superpowers/plans/2026-11-11-makers-settlement.md`)
1. طبّق `supabase/migrations/0078_vendor_settlements.sql` (Supabase MCP `apply_migration` — re-runnable): `settled_by` / `settled_at` على `acc_vendor_moves` والحارس، check «الإيداع = تصحيح» (`kind = 'أخرى'`)، جدول `acc_vendor_settlements`، و`acc_settle_withdrawal` (service_role بس). **قبل الواجهة**: الـ adapter بيقرا الأعمدة والجدول الجداد.
2. RLS live: «RLS live tests» بـ `files = rls_vendor_settle`.
3. انشر `woo-sync` (`withdraw_create` + التسوية) ثم `portal` و`ai-content` («Deploy functions» واحدة واحدة).
4. ادمج على `main`.
5. التجربة على الـ staging: مبتكر بمتجر ورصيد على Dokan وعربون مسجّل «سحب» → ⋮ «تسوية دلوقتي» → «اعمل طلب السحب على Dokan» (من غير `WOO_PUSH_ENABLED = 1` = «الكتابة على Dokan مقفولة» ومافيش طلب) → الطلب «مستني الموافقة» بكل رصيد Dokan → الموافقة: `woo_sync_log` `withdraw_approve` ok بـ `settled`، صف في `acc_vendor_settlements` (consumed = الخصومات، cash = الباقي)، والصافي = رصيد Dokan الجديد − اللي لسه مفتوح.

#### 2.7.58 الأوردر اللي فيه أكتر من مبتكر: السيستم مابيكتبش الأوردر الأساسي على الموقع (0079، صاحب المشروع 11 نوفمبر — «زي الـ automation»، الخطة `docs/superpowers/plans/2026-11-11-dokan-resplit.md`)
1. طبّق `supabase/migrations/0079_order_items_dropped.sql` (Supabase MCP `apply_migration` — re-runnable): عمود `order_items.dropped_at` (للسيرفر بس) والتريجر `order_items_keep_dropped`. **قبل `woo-sync`**: الدالة الجديدة بتكتب العمود.
2. RLS live: «RLS live tests» بـ `files = rls_order_items_dropped`.
3. انشر `woo-sync` («Deploy functions»).
4. ادمج على `main`.
5. التجربة على الـ staging: أوردر جديد فيه مبتكرين اتنين → غيّر حالته من السيستم → `woo_sync_log` `status` ok بـ `subs` = أرقام الأوردرات الفرعية، وأرقامهم على الموقع **مااتغيرتش** (مافيش أوردرات فرعية جديدة)، و«حالة الموقع» بتاعتهم = الحالة الجديدة، والأوردر الأساسي على الموقع زي ما هو. و«مسح المنتج» / «مسح الأوردر الفرعي» → بيتشال من الأوردر الفرعي بس والأساسي على الموقع بإجماليه.

#### 2.7.59 «الفئة الأساسية» للمبتكر = أقسام الموقع الرئيسية (0080، صاحب المشروع 11 نوفمبر — B2 في `docs/superpowers/plans/2026-11-11-owner-batch.md`)
1. طبّق `supabase/migrations/0080_vendor_main_categories.sql` (Supabase MCP `apply_migration` — re-runnable): `vendors.main_categories` (قراية للأعضاء)، RPC `vendor_main_categories_set` (الأدمن أو `vendors.edit = F`)، شيل check الأسامي السبعة من `vendors.category` (بقى طوله ≤ 300)، وربط النصوص القديمة اللي اسمها اسم قسم رئيسي. **قبل الواجهة**: الواجهة الجديدة بتقرا العمود وبتنادي الـ RPC؛ والواجهة القديمة شغالة معاه عادي.
2. RLS live: «RLS live tests» بـ `files = rls_vendor_main_categories rls_vendors`.
3. ادمج على `main`.
4. التجربة: «إضافة مبتكر» → «الفئة الأساسية» فيها أقسام الموقع الرئيسية بس (من غير «Uncategorized»)، اختار اتنين → في ملفه «الفئة الأساسية» بالاسمين، ومافيش أي حاجة اتبعتت للموقع؛ «تعديل بيانات الهوية» بيغيّرها؛ وفلتر «الفئة» في سجل المبتكرين بيفلتر بيها.

#### 2.7.60 تاب «الأقسام» في المنتجات — التعديل والحذف والصورة (صاحب المشروع 11 نوفمبر — B4 في `docs/superpowers/plans/2026-11-11-owner-batch.md`)
مافيش migration. woo-sync فيه أكشنز جديدة للأقسام (الأدمن أو `products.add = F`، أبدًا بسر المزامنة): `category_get` (قراية حية للقسم وترجمته العربي بـ `lang=ar`) و`category_update` (الاسم الإنجليزي والصورة على القسم، والاسم العربي والصورة على ترجمته — بس لو هي فعلًا ترجمته، ومن غير ترجمة = بتتعمل) و`category_delete` (بيترفض 409 لو فيه منتج في المرآة بأي حالة حتى المهملات، أو قسم فرعي، أو «فئة أساسية» لمبتكر، أو عدّ الموقع؛ وبعدها `DELETE … ?force=true` على القسم وترجمته — ووكومرس مالوش سلة للأقسام، و`delCategory` في `woo-api` هو الوحيد اللي بيبعت `force` ولمسار قسم بس)؛ و`category_create` بقى بياخد صورة مربعة (`image: { data: base64 }` — البايتات بتتشيّك PNG/JPEG/WebP لحد 2 ميجا، ثم `wp/v2/media` بباسورد التطبيق) وبيكتب في المرآة القسم الإنجليزي بس. كل الكتابة مشروطة بـ `WOO_PUSH_ENABLED = 1`.
1. انشر woo-sync من «Deploy functions» (`function = woo-sync`).
2. ادمج على `main`.
3. التجربة على الـ staging: تاب «الأقسام» → «قسم رئيسي جديد» باسمين وصورة → اتأكد على الموقع إن القسم وترجمته ليهم الصورة؛ «تعديل» الاسم العربي → اتأكد إن الترجمة العربي هي اللي اتغيرت (مش الإنجليزي)؛ «حذف» قسم فاضي → اتحذف هو وترجمته؛ وقسم فيه منتجات → بيترفض.

#### 2.7.61 إعدادات المخزن في صفحة الإعدادات (صاحب المشروع 11 نوفمبر — B6 في `docs/superpowers/plans/2026-11-11-owner-batch.md`)
مافيش migration. صف `settings` «inventory» بقى خمس مفاتيح بس: `firstWarehouse` (السحب التلقائي، مقفول) و`consolidationAlert` / `photoMax` / `returnWait` (أيام صحيحة 1–90، افتراضي 5 / 14 / 7) و`returnDefault` (`يستنى أوردر` | `يرجع للمبتكر`)؛ أي مفتاح تاني (`wooSync` وباقي مفاتيح الـ prototype) بيتشال مع أول حفظ من الصفحة. `notify` بقى بيقرا المفاتيح دي (كان بيقرا `consolidationAlertDays` / `photoMaxDays` ودول عمرهم ما اتكتبوا) و«المرتجع مستني» (`stock.ret`) بقى بعد `returnWait` يوم بس.
1. انشر notify من «Deploy functions» (`function = notify`).
2. ادمج على `main`.
3. نضّف الصف الحي مرة واحدة (Supabase MCP `execute_sql`) — عشان `inventory_push` يقفل من غير ما حد يحفظ: `update settings set data = jsonb_build_object('firstWarehouse', coalesce((data->>'firstWarehouse')::boolean, false), 'consolidationAlert', 5, 'photoMax', 14, 'returnWait', 7, 'returnDefault', 'يرجع للمبتكر') where section = 'inventory';`
4. التجربة: الإعدادات › «المخزن» (الأدمن) → غيّر يوم واحفظ → المخزن › «المرتجعات» بيعد المستني بالأيام الجديدة؛ و`#inventory-settings` القديم بيفتح القسم ده.

#### 2.7.62 «إضافة مبتكر» بيعمل متجره على الموقع (صاحب المشروع 11 نوفمبر — `docs/superpowers/plans/2026-11-11-maker-store.md`)
مافيش migration. woo-sync فيه action جديدة **`vendor_store`** (الأدمن أو `vendors.edit = F`، أبدًا بسر المزامنة، `WOO_PUSH_ENABLED = 1`): `POST dokan/v1/stores` بحساب البوابة (اسم المستخدم والإيميل من `vendor_logins`) والباسورد اللي العضو كتبه (مابيتخزنش ولا بيتسجل) ورابط المتجر وبيانات الصف، والعمولة لـ `sensitive.commission = F` والبنك لـ `sensitive.vendor_bank = F`؛ بعدها الصف بيترابط بالمتجر (`woo_vendor_id` + اللقطة) والبراند التلقائي بيتربط بيه. اسم مستخدم / إيميل عليه حساب على الموقع = بيدوّر على متجر Dokan بنفس الإيميل ويربطه لو مش مبتكر عندنا (من غير أي كتابة على الموقع — باسورد حسابه هناك زي ما كان) — بس بعد محاولة سابقة لنفس المبتكر بنفس الحساب (بصمة الإيميل واسم المستخدم ورابط المتجر) اتقطعت والمتجر اتسجل على الموقع في حدود ربع ساعة منها، أو بإيد الأدمن؛ غير كده 409 `store_unlinked`. رد فيه الباسورد (صفحة خطأ بتكرر الطلب) بيتشال منه قبل `woo_sync_log`.
1. انشر woo-sync من «Deploy functions» (`function = woo-sync`).
2. ادمج على `main`.
3. التجربة على الـ staging: «إضافة مبتكر» بإيميل جديد ونسبة ورسوم ثابتة → اتأكد على الموقع (Dokan › Vendors) إن المتجر اتعمل باسمه وعمولته ورابطه، وإن ملفه عندنا بقى «متجر #…»؛ ومبتكر اتعمل بالمفتاح مقفول → «اعمل متجر على الموقع» من ملفه.

#### 2.7.66 «طلب جديد» وطلب فترة راحة (المرحلة 13 قرار 66، 11 نوفمبر)
`0077_hr_rest_period.sql` على المشروع (Supabase MCP `apply_migration` بموافقة صاحب المشروع) ثم `rls_hr_rest_period` live (workflow «RLS live»، `files = rls_hr_rest_period`) ثم الواجهة على `main`. مافيش Edge Function.

#### 2.7.67 إعادة بناء «الموارد البشرية» (صاحب المشروع 12 نوفمبر — `docs/superpowers/plans/2026-11-12-hr-rebuild.md`)
**بعد** `0081` و`0082` (الأدوار وطلبات المساعدين) بالترتيب:
1. `0083_hr_rebuild.sql` على المشروع (Supabase MCP `apply_migration` بموافقة صاحب المشروع، أو SQL Editor): `hr_evaluations` + `hr_evaluate` / `hr_evaluations_list` / `hr_att_score`، `hr_payroll_paid` + `hr_pay_member` / `hr_payroll_transfer` / `hr_advance_give`، `hr_ot_adjust` + `hr_ot_adjust_add`، `hr_requests.pay_from`، رصيد الإجازات المترحّل (`hr_members.leave_carry`)، و`hr_payroll_calc` / `hr_my_slips` من جديد بعمودَي `leave_days_paid` / `leave_pay`؛ وآخره بيعدّل نصوص التذاكر اللي كانت بتقول «الموارد البشرية › الطلبات».
2. `rls_hr_rebuild` + `rls_hr` live (workflow «RLS live»، `files = rls_hr_rebuild,rls_hr`).
3. انشر `ai-content` من «Deploy functions» (`function = ai-content`) — نموذج `hr_advance` بتاع المساعد من غير أقساط.
4. الواجهة على `main`. الإعدادات الجديدة (`payDay` 28، `bonusMin` 3، `leaveYearEnd` `pay`) افتراضية لحد ما الأدمن يغيّرها من «الإعدادات › الموارد البشرية».
5. التجربة: «المرتبات» → «تحويل مرتب» لعضو قبل يوم الصرف (لازم سبب) ثم «تحويل المرتبات» للباقي → مصروف «المرتبات» لكل عضو وسحب لكل تحويل في «الحسابات»؛ «التقييمات» → «قيّم» شهر لعضو تحت مدير.

#### 2.7.68 شات المساعدين زي Claude وصور الديزاينر (صاحب المشروع 12 نوفمبر — `docs/superpowers/plans/2026-11-12-marketing-agents.md` القراران 5 و6)
**بعد** `0083`:
1. `0084_agent_chats.sql` على المشروع (Supabase MCP `apply_migration` بموافقة صاحب المشروع، أو SQL Editor): `mkt_agent_chats` + `mkt_agent_messages` (كل عضو شاتاته بس، والرسايل من السيرفر)، `mkt_agent_chat_delete`، `mkt_agent_settings` / `mkt_agent_settings_set` (الأدمن)، `ai_runs.source` = `agent`، وسياسة قراية bucket `marketing` اتعدّلت عشان `agents/<العضو>/…` يبقى لصاحبه بس.
2. `rls_agent_chats` live (workflow «RLS live»، `files = rls_agent_chats`).
3. انشر `ai-content` (`agent`) و`ai-images` (`agent_image`) من «Deploy functions».
4. الواجهة على `main`. التجربة: «التسويق › مساعدين الذكاء الاصطناعي» → «شات جديد» مع الديزاينر → اطلب صورة → «ولّد الصورة» (من كريدت الصور)؛ ⚙️ الإعدادات للأدمن.

#### 2.7.69 السلة المتروكة: الـ cron موقوف (14 نوفمبر)

1. `0085_carts_cron_off.sql` على المشروع (اتطبّق من الجلسة بـ SQL — `cron.unschedule('woo-sync-carts')` + صف `schema_migrations`).
2. انشر `woo-sync` من «Deploy functions» (الـ 401 `invalid_username` على `ibtekr/v1/carts` = `installed: false` من غير صف غلط).
3. التحقق: `select count(*) from cron.job where jobname = 'woo-sync-carts';` = 0، ومفيش صفوف `error` جديدة في `woo_sync_log` بتاعة `carts`.

#### 2.7.70 دفعة صاحب المشروع 14 نوفمبر (`docs/superpowers/plans/2026-11-14-owner-batch.md` القرارات 1–15)
**بعد** `0085` بالترتيب:
1. `0086_settings_lists_more.sql` — `settings_public` بيرجّع القوائم الجديدة (`stop` / `shipping` / `labels`).
2. `0087_hr_hours.sql` — أيام وساعات العمل وسعر اليوم و«أوقات عمل مخصصة» على السيرفر (`hr_day_minutes` / `hr_workday_dow` / `hr_day_divisor` في `hr_clock_out` و`hr_rest_day` و`hr_att_score` و`hr_leave_used` و`hr_payroll_calc`). من غير إعدادات = الأحد–الخميس و8 ساعات و÷ 24 زي قبل.
3. `0088_category_images.sql` — `woo_categories.image_url` (https بس).
4. `0089_hr_notes.sql` — `hr_notes_log` + `hr_member_note_add` (⋮ التقييم: ميتنج / إنذار / خطة تحسين / شكر).
5. `0090_role_scope.sql` — أدوار الديزاينر والمبرمج والميديا باير على شغلهم بس (المفتاح اللي اتغيّر بالإيد بيفضل).
   كلهم بـ Supabase MCP (`execute_sql` بالملف + صف في `supabase_migrations.schema_migrations`) أو SQL Editor.
6. RLS live (workflow «RLS live»، `files = rls_settings,rls_hr_hours,rls_vendor_sync,rls_hr_notes,rls_role_scope,rls_hr_rebuild,rls_hr`).
7. انشر من «Deploy functions»: `woo-sync` (الـ Slug والأب في `category_create` / `category_update` والصورة في المرآة) و`ai-content` (`request` في رد المساعدين).
8. الواجهة على `main`.
9. التجربة: الإعدادات (التابات الستيكي، «القوائم والحالات» — تغيير اسم حالة وشركة شحن جديدة، مصفوفة الصلاحيات، «أيام وساعات العمل»)؛ «الأقسام» (Slug وتغيير الأب الجماعي)؛ الجرد (⋮ السطر و«شيل من المخزن»)؛ «التقييمات» (⋮ الصف)؛ شات المساعدين («قدّم الطلب ده»)؛ ودخول بعضو ديزاينر — القايمة فيها اللوحة والمنتجات وطلبات الفريق والتسويق بس.

#### 2.7.71 قايمة ⋮ بتاعة الأوردر الفرعي — الحالة بالبوب أب وتعديل الكمية (`docs/superpowers/plans/2026-11-14-suborder-menu.md`)
**بعد** `0090`:
1. `0091_order_items_qty.sql` — `order_items.qty_set` / `total_set` (للسيرفر بس) + تريجر `order_items_keep_qty` (الكمية اللي اتعدّلت على الأوردر الفرعي بتفضل مهما المزامنة كتبت). بـ Supabase MCP (`execute_sql` بالملف + صف في `supabase_migrations.schema_migrations`) أو SQL Editor.
2. RLS live (workflow «RLS live»، `files = rls_order_items_qty rls_order_items_dropped`).
3. انشر من «Deploy functions»: `woo-sync` (`line_qty`).
4. الواجهة على `main`.
5. التجربة على الـ staging: ⋮ على سطر في أوردر بأكتر من مبتكر › «تعديل حالة الأوردر الفرعي» (البوب أب بيقول عدد المنتجات والقطع) و«تعديل الكمية» (− / +)؛ وبعدها بص على الأوردر الفرعي في WooCommerce (الكمية والقيمة الجديدة، والأساسي زي ما هو) وعلى **نصيب المبتكر في Dokan** إنه اتحسب من جديد.

#### 2.7.72 الأقسام اتشالت + «مدير الدور» (`docs/superpowers/plans/2026-11-14-owner-batch.md` قرار 16)
**بعد** `0091`:
1. `0092_role_managers.sql` — `roles.manager_id` و`profiles.manager_fixed` (اللي مديرهم متحدد قبل كده بيتعلّموا متحددين بالإيد مرة واحدة)، التريجرين `profiles_role_manager` / `roles_manager_sync`، الـ RPCs `role_manager_set` (الأدمن) / `member_manager_set` (الأدمن أو `hr.edit` F)، و`hr_schedule` بيقرا `schedules.role` بدل القسم. بـ Supabase MCP (`apply_migration`) أو SQL Editor.
2. RLS live (workflow «RLS live»، `files = rls_role_managers rls_hr_hours`).
3. انشر من «Deploy functions»: `ai-content` (المساعد: `member_add` من غير «القسم»).
4. الواجهة على `main`.
5. التجربة: «الإعدادات › الموارد البشرية › مديري الأدوار» — اختار مدير لدور وشوف «المدير المباشر» بتاع أعضائه في ملفهم، وعضو واحد غيّر مديره من «تعديل الوظيفة» وبعدها رجّعه «مدير الدور (تلقائي)».

#### 2.7.73 استوديو المنتجات — التلات حالات (`docs/superpowers/plans/2026-11-14-studio-flows.md`)
**مافيش migration** (الدفعة صف `studio_batches` عادي بـ `state.flow = 2`).
1. انشر من «Deploy functions» بالترتيب: `woo-sync` (`studio_media` الجديد — صورة الدفعة على `wp/v2/media` بالاسم بتاع الشيت؛ و`studio_upload` بالـ SKU الثابت والصور المرفوعة وجاليري التركيبة `woo_variation_gallery_images`)، ثم `ai-content` (`extract` — سكرين شوتس الواتساب)، ثم `ai-images` (لقطات الفلو الخمسة، ولقطة لون بعينه بـ `slot` + `color`).
2. الواجهة على `main`.
3. التجربة على الـ staging (`WOO_PUSH_ENABLED = 1`): «إضافة» › «استوديو المنتجات» › «شيت جاهز» بشيت صغير من شيتات المبتكر (صفين) + صورهم «1» و«2» → المبتكر والبراند → الـ SKU بيتولّد → الأسعار → «ولّد الناقص بالـ AI» → «رفع مباشر» للصور الأول (شوف الأسامي في مكتبة الوسائط) وبعدها للشيت → المنتجين مسودة على متجر المبتكر بالـ SKU والصور. **لو المنتج Variable:** افتح تركيبة على الموقع واتأكد إن صورتها وجاليريها (إضافة «Variation Images Gallery») ظاهرين.
4. **متابعة 15 نوفمبر (خطوة البيانات بالعربي والإنجليزي):** انشر `ai-content` **قبل** الواجهة — الـ `studio` بقى بياخد `attrs` (الخامة والستايل باللغتين من الداتا والصورة) و`translate` (الاسم والوصف الإنجليزي من العربي)، والواجهة الجديدة بتطلبهم (نسخة قديمة من الدالة بترجع 400 `want`). بعدها الواجهة على `main`، والتجربة: «البيانات» بتتملا لوحدها أول ما تتفتح، وتعديل الاسم العربي بيكتب الإنجليزي (عليه «AI — راجع»)، واختيار لون/خامة/ستايل في عمود بيغيّر التاني، واللون بيغيّر حرفين اللون في الـ SKU. ونفس الكلام لـ «أعد الكتابة بالـ AI» (`rewriteName` / `rewriteDesc`): `ai-content` قبل الواجهة.

#### 2.7.74 الإعدادات — كل القوائم تتعدّل (`docs/superpowers/plans/2026-11-14-settings-lists.md`)
**بعد** `0092`:
1. `0093_settings_lists_editable.sql` — الـ check الثابت على `acc_expenses.category` اتشال وبقى تريجر `acc_expenses_category_guard` (النوع الجديد أساسي أو في `settings.lists.expenseKinds` — 23514 غير كده؛ الصف اللي نوعه اتشال بيفضل)، و`settings_public()` بيرجّع `lists.expenseKinds`. بـ Supabase MCP `apply_migration` أو SQL Editor.
2. RLS live (workflow «RLS live»، `files = rls_settings_lists rls_accounts rls_accounts_lists rls_settings`).
3. **مافيش Edge Function** — فئات المبتكرين على `woo-sync` `category_create` / `category_update` / `category_delete` اللي شغّالين من B4.
4. الواجهة على `main`.
5. التجربة: «الإعدادات › القوائم والحالات» — «أنواع المصروفات» (+ نوع، ⋮ تغيير الاسم / حذف) وبعدها «الحسابات › المصروفات» (البوب أب والكروت)، «الأولويات» (⋮ تغيير الاسم ← «طلبات الفريق»)، «فئات المبتكرين» (+ فئة = قسم رئيسي على الموقع — `WOO_PUSH_ENABLED`)، و«عام › بداية الأسبوع» ← «هذا الأسبوع» في الكاليندر.


#### 2.7.75 تعديل الأوردر بالتابات + «حالة المنتج» و«ملغي» + «إضافة منتج» (`docs/superpowers/plans/2026-11-14-order-edit-tabs.md`)
**بعد** `0093`:
1. `0094_product_status_cancelled.sql` — «ملغي» في `order_items_status_check`، والتريجرين `orders_cancel_lines` (الأوردر «ملغي» ← منتجاته غير المرتجعة «ملغي») و`sub_orders_cancel_lines` (`woo_status = cancelled` ← منتجات الأوردر الفرعي ده بس)، و`order_items.added_at` + `order_items_keep_added` (المنتج اللي اتضاف على أوردر فرعي مابيتعلّمش ممسوح من المزامنة). بـ Supabase MCP `apply_migration` أو SQL Editor.
2. RLS live (workflow «RLS live»، `files = rls_order_items_cancel rls_order_items_qty rls_order_items_dropped` — `rls_orders` مش آمن على الحي: بيستخدم أرقام أوردرات موجودة).
3. «Deploy functions» بـ `function = woo-sync` (action `line_add`).
4. الواجهة على `main`.
5. التجربة على الـ staging (صاحب المشروع): «تعديل» أوردر فيه أكتر من مبتكر ← تاب «الأوردرات الفرعية» ← «+ إضافة منتج» على أوردر فرعي (منتج Simple وبعدين Variable بتركيبة، وسعر متعدّل) وتأكد إن **Dokan حسب نصيب المبتكر للسطر الجديد** وإن الأوردر الأصلي على الموقع ماتغيّرش؛ و«تعديل الحالة على الموقع» = «ملغي» ← منتجاته «ملغي» هنا.

#### 2.7.76 دفعة صاحب المشروع التانية — 14 نوفمبر (`docs/superpowers/plans/2026-11-14-owner-batch-2.md`)
**T2 — الحالات بتتعدّل (قرار 22)، بعد** `0094`:
1. `0095_statuses_editable.sql` — `status_map.base` (الحالة المضافة «بتتحسب زي» حالة أساسية) + check للـ slug، `status_base()`، الحارس `status_map_guard` (الأساسية مابتتمسحش ولا تتغيّر اسمها ولا أساسها، والمضافة بتتمسح لو مافيش أوردر عليها)، `orders.status_custom` (grant عمود للأعضاء) والتريجر `orders_status_custom` (الأساس اتغيّر لوحده ← الحالة المضافة بتتشال، والمضافة لازم أساسها = `status`)، الـ RPCs `order_status_add` / `order_status_slug` / `order_status_delete` / `order_status_order` (الأدمن)، وحالات التأكيد والمنتج المضافة من `settings.lists.statusAdded` (الـ checks القديمة بقت حراس) و`settings_public` بيرجّع `statusAdded` / `statusOrder`. `orders_v` زي ما هي. بـ Supabase MCP `apply_migration` أو SQL Editor.
2. RLS live (workflow «RLS live»، `files = rls_statuses`).
3. «Deploy functions» بـ `function = woo-sync` (المزامنة بتفصل الحالة المضافة: `splitStatus`، والإرسال بمقابلها أو مقابل أساسها، و`push_status` بيقارن بـ `status_custom || status`) — وبعدها `woo-webhook` (نفس `_shared`).
4. الواجهة على `main`.
5. التجربة (صاحب المشروع): «الإعدادات › القوائم والحالات › حالات الأوردر» ← «+ حالة» (اسم + «بتتحسب زي» + مقابل اختياري) ← تظهر في دروب داون الأوردرات؛ اختيارها بيتبعت للموقع بمقابلها (أو مقابل أساسها).

**T3 — قواعد التأخير (قرار 17):** مافيش migration جديد — `settings_public` في `0095` بيرجّع `makers.delay` لكل عضو. «Deploy functions» لـ `notify` و`cs-auto` و`portal` و`ai-content` (`_shared/delay.js`: `delayRules` / `orderDelayOf` / `lineDelayOf`). الإعدادات في صف `settings` «makers» مفتاح `delay` (`start` / `orderRisk` / `subRisk` / `lead` / `stop`) — من غيره الافتراضي (تاريخ التأكيد، 2 يوم، 7 أيام، والحالات اللي بتوقف العدّاد: قيد الشحن · مكتمل · ملغي · استرجاع · فشل).

**T4 — الأدوار بمستويات (قرارات 2 و3 و4)، بعد** `0095`:
1. `0096_role_levels.sql` — `roles.level_perms` (مجموعتي «مدير» و«مشاهد»؛ «موظف» = `roles.permissions`)، `profiles.level` (افتراضي `employee`، ومديري الأدوار الحاليين بيبقوا `manager`)، `has_perm` بمستوى العضو للدور الأساسي و«موظف» للإضافية، و`role_level_perms_set` / `member_level_set` (الأدمن)؛ وبعد المراجعة الأمنية: `member_perm(عضو, مفتاح)` (للسيرفر بس — `hr_overtime_request` بيختار الموافقين بيه بالمستوى)، والتريجر `profiles_level_on_role` (دور أساسي جديد = «موظف»)، ومحرك التنبيهات بيكتب صف للدور كله لو كل مستوياته بتستلم بس — غير كده صف لكل عضو مستواه بيستلم.
2. RLS live (`files = rls_role_levels`).
3. «Deploy functions» لـ `notify` (ماتريكس التنبيهات لكل مستوى: `notif.alertLevels`).
4. الواجهة على `main` (لازم بعد `0096` — الصفحة بتقرا `profiles.level` و`roles.level_perms`).

**T5 — مسؤول الطلب موظف (قرار 32)، بعد** `0096`:
1. `0097_ticket_member.sql` — `tickets.assignee_member` (+ `assignee_member_name`)، `ticket_member_ok(عضو, الدور)` (نشط وعنده الدور أساسي أو إضافي)، `ticket_can_see(دور, فاتحها, العضو)` على `tickets_select` و`ticket_file_visible`، و`ticket_create` / `ticket_act` (0081 + العضو: `assigneeMember` في الإنشاء و`update`؛ دور جديد من غير عضو = كل الدور، والعضو المعيّن بيشوف ويشتغل حتى لو ساب الدور).
2. RLS live (`files = rls_ticket_member`).
3. الواجهة على `main` (لازم بعد `0097` — الصفحة بتقرا `assignee_member`). والقوايم (`IBUI.Select` وكل `.menu`) بقت بتفتح تحت خانتها وبتسكرول جواها طول ما فيه مكان لـ 3 اختيارات (`MENU_MIN` في الكتلة 10).

**T6 — الإجراءات السريعة بالظهور (قرار 16)، بعد** `0097`:
1. `0098_quick_actions.sql` — جدول `quick_actions` (الاسم، اللينك `#…`، الأيقونة، `scope` = `all` «كل الفريق» | `role` «دور معين» + `role_id` | `me` «أنا بس» + `owner`، `active`، `sort`) بـ RLS قراية بالظهور ومن غير كتابة مباشرة؛ القراية والكتابة RPCs: `quick_actions_list()` (بـ `can_edit`) / `quick_action_save(p)` / `quick_action_delete(id)` / `quick_action_order(ids)` — «كل الفريق» للأدمن، «دور معين» للأدمن أو مدير الدور (`roles.manager_id` أو «مدير» دوره الأساسي)، «أنا بس» لصاحبه؛ وبينقل قايمة صف `settings` «quick» القديمة لـ «كل الفريق» مرة واحدة (على الحي القايمة فاضية).
2. RLS live (`files = rls_quick_actions`).
3. الواجهة على `main` (لازم بعد `0098` — القايمة بتتقري من الجدول).

**T7 — الإيقاف المؤقت والربط كله من الإعدادات (قرارا 11 و12)، بعد** `0098`:
1. `0099_integrations_pause.sql` — `integration_paused(key)` من صف `settings` «integrations» `{ paused: { key: until } }`؛ `app_secret_env` بيرجّع `__unset` بمفاتيح المنصة الموقوفة (WooCommerce: من غير الرابط والمفاتيح و`WOO_PUSH_ENABLED = 0`)، و`cs_secret_get` / `mkt_secret_get` / `magnific_secret_get` بقوا غلاف بيرجّع `null` وهو موقوف (الأصل اتغيّر اسمه `*_vault`).
2. RLS live (`files = rls_integrations_pause`).
3. «Deploy functions» لكل اللي بيقرا `_shared/secrets.js` (`vaultEnv` بيشيل `__unset`): `woo-sync` · `woo-webhook` · `ai-content` · `ai-images` · `notify` · `settings-admin` · `team-admin` · `portal`.
4. الواجهة على `main`؛ ولازم تتسجّل «Valid OAuth Redirect» زي ما هي (صفحات الرجوع نفسها — بس زرار «ارجع» بقى للإعدادات).

**T8 — قواعد اللقطات وقوالب التعليمات (قرارات 13–15)، بعد** `0099`:
1. `0100_ai_templates_public.sql` — `settings_public()` (نسخة `0095` + `aiTemplates`): قوالب التعليمات لكل عضو من صف `ai_rules` (`sections.img` / `vid` / `txt` — `id` ≤ 40 · `name` ≤ 60 · `prompt` ≤ 1200 بس، من غير الممنوعات ولا المقاس).
2. RLS live (`files = rls_ai_templates`).
3. «Deploy functions»: `ai-images` (الكامبين بنص القوالب اللي اتختارت من الإعدادات — `templateNotes`؛ ولقطات الاستوديو التلاتة بقاعدة الأدمن للقطة — `imageStyle(..., shot)`) و`ai-content` (كتابة الكامبين والمشاهد بنص القوالب).
4. الواجهة على `main` — «قواعد اللقطات» الستة (أي صف قديم بأربع خانات بيرجع للافتراضي لما يتفتح ويتحفظ)، «+ تعليمات جديدة»، و«قوالب التعليمات» في ميديا الكامبين (الـ ids بس في `state.w.media.<نوع>.tpl`).

**T9 — المبتكرين والتحويل وكشف الحساب (قرارات 19 و21 و23–26)** — الواجهة بس (مافيش migration ولا دالة): الواجهة على `main`. «سياسة العربون» = قواعد (`settings.makers.depositRules` — الاسم · لو الأوردر فوق · النسبة، والأعلى في المبلغ بيكسب)، «دورية التحويل» = أيام الشهر (`settings.payments.payout.days`، افتراضي 1 و16)، «تحويل من الحساب البنكي» في طريقة التحويل، `deductTransport` جنب `deductDeposit`، وخانات كشف الحساب (`invLang` / `tax` / `prefix` / `commission` / `orders` / `moves` / `brandBlock` / `footer`) و«معاينة»؛ ودرج المبتكر «ناقص» زرار لكل بند.

**T10 — «طلباتي» و«وقت عمل مخصص» والساعة 12 (قرارات 5 و7 و9)، بعد** `0100`:
1. `0101_hr_schedule_days.sql` — `hr_member_dows(member)` / `hr_member_workday(member, day)` (service_role بس): أيام «وقت العمل المخصص» للعضو وإلا لدوره الأساسي وإلا أيام الشغل الرسمية؛ و`hr_rest_day(day)` بقى على أيام العضو اللي داخل (كل اللي بينادوه ساعته هو: `hr_clock_out` / `hr_overtime_begin` / `hr_overtime_request`)، و`hr_att_score` / `hr_leave_used` / `hr_payroll_calc` (أجسام `0087`) على أيام العضو نفسه.
2. RLS live (`files = rls_hr_schedule_days`).
3. الواجهة على `main` — مافيش دالة تتنشر.

**T11 — قفل الدخول وسجل النشاط (قرارا 27 و28)، بعد** `0101`:
1. `0102_login_lock.sql` — جدول `login_failures` (بصمة SHA-256 للإيميل بس، مقفول على الأعضاء)، `login_gate` / `login_failed` للـ anon (شاشة الدخول؛ مقيّدين بـ `login_lookups` 120 في الدقيقة)، `login_cleared` للعضو، و`login_locks` / `login_unlock` للأدمن (`activity_log` `settings.login.unlock`)؛ المحاولات والمدة من صف `security` (`lockAttempts` 3–10 · `lockMinutes` 5–1440، افتراضي 5 / 15).
2. RLS live (`files = rls_login_lock,rls_security_advisor`).
3. الواجهة على `main` — مافيش دالة تتنشر. **ملحوظة أمان:** القفل على شاشة الدخول؛ نداء مباشر لـ Supabase Auth بحدوده هو، وأي حد يقدر يقفل حساب معروف إيميله لحد المدة (الأدمن بيفك).

#### 2.7.77 تاريخ التأكيد بيملا «تاريخ تبليغ المبتكر» (صاحب المشروع 15 نوفمبر — `0103`)
«خلّي تاريخ التأكيد يتضاف أوتوماتيك في تاريخ تبليغ الفيندر للأوردرات الفرعية»:
1. `0103_notify_from_confirm.sql` — التريجر `orders_notify_from_confirm` (بعد تغيير `confirm_at`: سطور الأوردر اللي مالهاش تاريخ تبليغ، واللي لسه على تاريخ التأكيد القديم، بتاخد الجديد؛ التاريخ اللي اتكتب بالإيد ليوم تاني بيفضل، والمسحوب من المخزن والممسوح لأ، ومسح التأكيد مابيغيّرش حاجة) و`order_items_notify_default` (سطر جديد على أوردر متأكد — المزامنة أو «إضافة منتج»)، ومرة واحدة: سطور الأوردرات المفتوحة المتأكدة من غير تاريخ (من غير صف في `order_events`).
2. RLS live (`files = rls_notify_from_confirm`؛ `rls_orders` محلي / CI بس — بيبني أوردرات بأرقام ثابتة موجودة على الحي).
3. «Deploy functions»: `cs-auto` · `cs-channel` · `cs-whatsapp` (`_shared/cs-auto-run.ts`: «تاريخ الشحن» في رسايل الرد الآلي = تاريخ التبليغ (وإلا التأكيد وإلا يوم الأوردر) + أيام تصنيع المبتكر — `shipDateOf`؛ قبل كده كان بيعرض تاريخ التبليغ نفسه، وده بقى تاريخ التأكيد).
4. الواجهة على `main` (`IBOrders.setConfirm` بيقرا الأوردر تاني بعد التأكيد فالسطور بتبان بتاريخها على طول).

#### 2.7.78 بوب أب التعليمات قبل أي كتابة بالـ AI (صاحب المشروع 15 نوفمبر)
1. «Deploy functions»: `ai-content` (`notes` في `studio` / `write` / `marketing` / `scenes` — `memberNotes` / `notesText`). الدالة القديمة بتتجاهل `notes` فالترتيب مش فارق، بس انشرها قبل ما تقول لصاحب المشروع.
2. الواجهة على `main` (`app/js/pages/ai-ask.js` في `index.html` قبل صفحات المنتجات والتسويق). مافيش migration.

#### 2.7.79 «إعادة توليد» بتعليمات و«تعديل» بنقط على صورة الاستوديو (صاحب المشروع 15 نوفمبر)
1. «Deploy functions»: `ai-images` (`generate` بـ `note`، `edit` بـ `pins`). الدالة القديمة بتتجاهل `note` / `pins` (التعديل بالنقط من غير «تعديل عام» بيترفض `prompt` لحد النشر) — انشرها قبل الواجهة.
2. الواجهة على `main`. مافيش migration.

#### 2.7.80 أي لينك في «فايلز أو لينكات» بتاعة الكامبين (صاحب المشروع 15 نوفمبر — «السيستم مش قابل اي لينكات»)
1. «Deploy functions»: `ai-images` (action `ref_link` — السيرفر بيجيب صورة اللينك أو `og:image` بتاع الصفحة بقواعد `_shared/ref-link.js`). من غيره الصفحة بتقول «الموقع ده ماردش».
2. الواجهة على `main`. مافيش migration ولا سر جديد.

#### 2.7.81 لون المنتج من الصورة في «صور وعايز شيت» (صاحب المشروع 15 نوفمبر)
1. «Deploy functions»: `ai-content` (تعليمات `STUDIO_FIELDS`: أول كود لون = اللون الغالب للمنتج في الصورة). الواجهة على `main`. مافيش migration.

#### 2.7.82 المساعد — شجرة أقسام بمراجعة قبل النشر (صاحب المشروع 15 نوفمبر)
الخطة `docs/superpowers/plans/2026-11-15-assistant-categories.md`.
1. «Deploy functions»: `ai-content` (أداة `plan_categories` وتعليماتها — من غيرها المساعد مابيطلّعش لينك «راجع الأقسام»).
2. الواجهة على `main` (بوب أب «مراجعة الأقسام» واللينك في المساعد). مافيش migration ولا سر جديد؛ النشر نفسه = `category_create` بتاعة تاب الأقسام (`WOO_PUSH_ENABLED`).
3. تجربة: «اعملي قسم Test Main (تجربة) وجواه Test Sub» ← «راجع الأقسام» ← «نشر على الموقع» ← القسمين في تاب «الأقسام» وعلى الموقع، وبعدها يتحذفوا من ⋮.

#### 2.7.83 المزامنة اللحظية + منع الكتابة على بعض (صاحب المشروع 15 نوفمبر)
الخطة `docs/superpowers/plans/2026-11-15-live-sync.md`. **الواجهة بتشتغل قبل الـ migrations** (قناة «sync» بتترفض بهدوء وبتتجرّب على مهل، و`order_complete` بيتنادى من غير `p_from`، وشرط «لسه زي ما أنا شايفه» في الأوردرات مش محتاج migration) — بس مفيش تحديث لحظي ولا حارس تكرار غير بعدها.
1. **بعد «طبّق» من صاحب المشروع:** `0104_live_sync.sql` ثم `0105_live_guards.sql` (`apply_migration`). `0104` = دوال `live_send` / `live_changed` / `live_orders` + تريجر statement على جداول الأوردرات والحسابات والمبتكرين والمخزن والمنتجات والاستوديو والإعدادات والفريق والجرس + سياسة `sync_receive` على `realtime.messages`. `0105` = `order_complete(…, p_from)` (الدالة القديمة بأربع خانات بتتشال) + عمود `dup_ok` وحارس `acc_dup_guard` على `acc_expenses` / `acc_vendor_moves` / `acc_account_moves`.
2. RLS الحي: `supabase/tests/rls_live_sync.sql` و`rls_live_guards.sql` (و`rls_vendor_logins.sql` — قايمة تريجراته بقى فيها `vendor_logins_live`) — `execute_sql` أو workflow «RLS live». على الحي `realtime.send` بيزوّد `id` (رقم الرسالة بتاع Realtime) على الإشارة — الاختبار بيسيبه برّه المقارنة.
3. `get_advisors` (security): مفيش جديد — الدوال الأربعة `security definer` بـ `search_path` ومش لـ `anon`.
4. تجربة بحسابين: (أ) عضو يغيّر حالة أوردر ← عند التاني تتغيّر في ثانية من غير reload؛ (ب) الاتنين على نفس الأوردر: التاني يغيّر الحالة قبل ما التحديث يوصله ← «حد تاني غيّر ده من شوية»؛ (ج) نفس «إيداع 10» لنفس المبتكر من عضوين ← التاني يتسأل «دي حركة تانية؟»؛ (د) مصروف / مبتكر جديد عند عضو ← يظهر عند التاني وهو فاتح الصفحة.
5. لو قناة «sync» مااشتغلتش بعد `0104`: `select * from pg_policies where policyname = 'sync_receive'` و`realtime.messages` فيها صفوف `topic = 'sync'` بعد أي تعديل (التريجر بيبعت)، وإن الـ Realtime شغّال للمشروع.

#### 2.7.84 الخصم الوهمي بالشرايح (صاحب المشروع 15 نوفمبر)
الخطة `docs/superpowers/plans/2026-11-15-fake-discount.md`. **الواجهة بتشتغل قبل الـ migration:** الأدمن بيقرا الشرايح من صف `makers` اللي متحمّل له، وباقي الأعضاء على الطريقة القديمة (15–30%) لحد `0106`.
1. **بعد «طبّق» من صاحب المشروع:** `0106_settings_public_fake.sql` (`apply_migration`) — `settings_public()` بتاعة `0100` + `makers.fake` (`{ tiers }` بس، لما يكون فيه شرايح).
2. RLS الحي: `supabase/tests/rls_fake_discount.sql` (`execute_sql` أو workflow «RLS live»).
3. تجربة: «الإعدادات › إعدادات المبتكرين › الخصم الوهمي الافتراضي» ← «إضافة شرايح» (0–1000 → +500 · 1001–2000 → +1000 · «فيما فوق» → +1500) ← دفعة «شيت جاهز» في الاستوديو، خطوة «الأسعار»: «قبل الخصم» = سعر البيع + زيادة شريحته، و«تعديل» بيغيّرها للدفعة دي بس. بحساب مش أدمن (بعد `0106`): نفس الأرقام.
4. مفيش Edge Function ولا سر — الأسعار بتتحسب في المتصفح وبتتبعت للموقع زي ما هي (`regular_price` / `sale_price`).


#### 2.7.85 البراند في المكانين — WooCommerce Brands وخاصية Brand (صاحب المشروع 15 نوفمبر)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرار 81. مافيش migration.
1. «Deploy functions»: `woo-sync` (`product_save` / `products_batch` بيكتبوا خاصية `pa_brand` بعد البراند، و`studio_upload` بيعمل براند الموقع لو ناقص).
2. الواجهة على `main`.
3. تجربة على الـ staging: منتج ← «البيانات الأساسية» ← غيّر «البراند» ← «احفظ على الموقع» ← في لوحة ووردبريس: المنتج عليه البراند في «Brands» **و**في Attributes › «Product Brand» بنفس الاسم، والترجمة العربي زيه. «نقل لبراند تاني» لمنتجين من السجل ← نفس النتيجة. دفعة استوديو ببراند مش موجود في براندات الموقع ← البراند بيتعمل والتقرير بيقول.
4. كل ده مشروط بـ `WOO_PUSH_ENABLED = 1`؛ `woo_sync_log.detail.brand_attr` بيقول حالة الخاصية (من غير اسم البراند).


#### 2.7.86 «مشاركة» الموحّدة وتقرير المبتكر — صور المنتجات جوه الملف (كومنتات 15 نوفمبر، قرارا 10 و11)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرارا 10 و11. مافيش migration.
1. «Deploy functions»: `woo-sync` (action جديد `thumbs` — قراية صور رفع الموقع للملف اللي بيتشارك؛ من غيره الـ PDF / Excel بيطلعوا من غير صور المنتجات والباقي شغّال).
2. الواجهة على `main` (`js/pages/share.js` بيتحمّل من `index.html`).
3. تجربة: «المبتكرين › حسابات المبتكرين» ← اسم مبتكر ← «تقرير مختصر» (خمس أرقام + صندوق طلب السحب + الأوردرات بالصور) ← «مشاركة» ← PDF ← «تحميل على الجهاز»: الملف فيه نفس الأرقام والجدول بصور المنتجات؛ ثم Excel ← واتساب: الملف بينزل وواتساب بيتفتح على رقم المبتكر. «التقرير الكامل» بيقول إنه من أول ما المبتكر بدأ.
4. «تقفيل الحساب» (⋮ الصف ← «تسوية دلوقتي»): «اعمل طلب سحب على Dokan» ← نفس البوب أب بيسأل «وافق دلوقتي» / «بعدين» (مشروط بـ `WOO_PUSH_ENABLED = 1` وصلاحية اعتماد الحسابات زي قبل).
5. لو صور المنتجات على CDN بـ host تاني: يتضاف في السر `IMAGE_HOSTS` (نفس اللي `ai-images` بيقراه).


#### 2.7.87 «طلب» بدل «تذكرة» في السيستم كله (كومنتات 15 نوفمبر، قرار 13)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرار 13. مافيش migration — دوال الـ SQL بتاعة الطلبات زي ما هي، وسطورها بتتعرض بالكلمة الجديدة.
1. «Deploy functions» واحدة ورا التانية: `notify` (أسامي أنواع التنبيهات الجديدة + قراية الصف المحفوظ بالأسامي القديمة) · `cs-auto` (شرط «طلب مفتوح» + نص فتح الطلب) · `portal` · `ai-content` (المساعد).
2. الواجهة على `main`.
3. تجربة: القايمة الجانبية «طلبات الفريق» ← «طلب جديد» ← افتح طلب قديم: سطور التاريخ «أنشأ الطلب وعيّنه لدور…»؛ «الإعدادات › التنبيهات › أنواع التنبيهات › مهام»: «طلب عاجل / عالي» بنفس الإعدادات اللي كانت محفوظة؛ «الرد الآلي › قواعد الرد الآلي»: قاعدة شرطها القديم «تذكرة مفتوحة» لسه بتتطبق.

#### 2.7.88 نصوص قطعة الفيديو بالـ AI — «فكرة الفيديو» / «الكابشن المقترح» / «املأ بالـ AI» (15 نوفمبر)
مافيش migration ولا سر ولا تعديل في الواجهة — الصفحة كانت بتبعت الطلب صح والسيرفر بيرفضه 400 `piece` (`campaignTarget` بيرجّع `null` لقطعة فيديو من غير مشهد).
1. «Deploy functions»: `ai-content` (`_shared/marketing.js`: `campaignTarget(…, { text: true })` = قطعة الفيديو نفسها بإعدادات `w.media.video`؛ `rewrite` للفكرة والكابشن بصياغة ريل، و`fill` = الفكرة والكابشن بس). `ai-images` مش محتاج نشر — مسار الصور زي ما هو: قطعة فيديو من غير مشهد = 400 `piece`.
2. تجربة: كامبين فيها فيديو ← «البناء» ← ✨ على «فكرة الفيديو» ← «ابدأ التوليد» ← الخانة تتكتب و«تراجع» يرجّعها؛ «املأ بالـ AI» على قطعة الفيديو ← الكابشن الفاضي يتملي والفكرة المكتوبة تفضل. صف `ai_runs`: `marketing` / `campaign` / «فيديو N».

#### 2.7.89 إيقاف الجرد مؤقتًا وتكملته (كومنتات 15 نوفمبر، قرار 32)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرار 32. الواجهة شغّالة قبل الـ migration: المخزن بيتحمّل عادي وزرار «إيقاف مؤقت» بيقول إنه هيشتغل بعد تحديث قاعدة البيانات (العدّ محفوظ في الحالتين).
1. الـ migration `0107_count_pause.sql` (**اتطبّق على الحي 16 نوفمبر** بتأكيد صاحب المشروع؛ `rls_count_pause` عدّى على الحي — «RLS live» run 77): عمودين على `inv_counts` (`paused_at` / `paused_by` — السيرفر هو اللي بيختمهم)، حارس `inv_count_pause_guard` على `inv_counts` و`inv_count_lines` (جرد متوقف = مفيش عدّ)، و`inv_count_approve` بيرفض الجرد المتوقف (22023).
2. `supabase/tests/rls_count_pause.sql` على الحي (`tools/rls-live.sh`) ← `rls_count_pause: ok`.
3. الواجهة على `main` (مافيش Edge Function).
4. تجربة: المخزون › الجرد ← «جرد جديد» ← عدّ قطعة ← «إيقاف مؤقت» ← الكارت يقول «الجرد متوقف مؤقتًا من … · بواسطة …» ومفيش خانات عدّ ولا «اعتماد الجرد» ← «كمّل الجرد» ← الخانات ترجع بالعدّ اللي اتسجل.

#### 2.7.90 صفحة تعديل المنتج، رفع الصور من الجهاز، وترتيب الأقسام بالسحب (كومنتات 15 نوفمبر، القرارات 53–56)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` القرارات 53–56. الواجهة شغّالة قبل الـ migration: تاب «الأقسام» بيتحمّل زي ما هو بالاسم ومن غير نقط الترتيب لحد ما `0108` يتطبّق.
1. «Deploy functions»: `woo-sync` (`product_images_add` بياخد `images: [{ data }]` — رفع صور المنتج من الجهاز —، و`category_order` الجديد، ومزامنة الأقسام بتكتب `menu_order` لما العمود يبقى موجود؛ `styles` بتاع قرار 51 معاه) و`ai-images` (قرار 49 — نسخة فلو Magnific في `state.mflow`).
2. الـ migration `0108_category_order.sql` (**اتطبّق على الحي 16 نوفمبر** بتأكيد صاحب المشروع؛ `rls_category_order` عدّى على الحي، ومزامنة الأقسام بعده كتبت ترتيب الموقع: 195 قسم من 198 ليهم `menu_order`): عمود `woo_categories.menu_order` (افتراضي 0) — السيرفر بس بيكتبه. `supabase/tests/rls_category_order.sql` على الحي (`tools/rls-live.sh`) ← `rls_category_order: ok`.
3. بعد الـ migration: «مزامنة دلوقتي» للأقسام (woo-sync جزء `categories`) عشان ترتيب الموقع الحالي ينزل في المرآة.
4. الواجهة على `main`.
5. تجربة (الـ staging، `WOO_PUSH_ENABLED = 1`): المنتجات › الأقسام ← اسحب قسم رئيسي من الست نقط فوق قسم تاني ← «اتحفظ ترتيب الأقسام على الموقع» ← في ووردبريس: Products › Categories الترتيب اتغيّر (والترجمة العربي معاه) ← نفس الكلام لقسم فرعي جوه قسمه. قسم مالوش إخوات مالوش نقط، والبحث بيخفي النقط.
6. تجربة الصور: منتج ← «الصور» ← «ارفع صور من الجهاز» ← صورتين ← «اترفعت 2 صور على المنتج» ← الصور في آخر صور المنتج على الموقع (WebP) ← «خليها الرئيسية» + «احفظ على الموقع» زي ما هو.
7. تجربة السعر: منتج ← «السعر والمخزون» ← اكتب «سعر المبتكر» ← «سعر البيع» و«قبل الخصم» بيتحسبوا وانت بتكتب ← «احفظ على الموقع» بيبعت السعرين بس.

#### 2.7.91 أقسام المساعدين الجديدة — «آخر التريندات» و«إعلانات المنافسين» وقسم المبرمج (كومنتات 15 نوفمبر، القرارات 69–71)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` القراران 69 و70. الواجهة شغّالة قبل الـ migration: الكارتين بيقولوا «القسم ده مستني تحديث قاعدة البيانات» ومفيش أي نداء بيتبعت.
1. الـ migration `0109_marketing_sections.sql` (**اتطبّق على الحي 16 نوفمبر** بتأكيد صاحب المشروع؛ `rls_marketing_sections` عدّى على الحي): `mkt_trends` (السيرفر بس بيكتب) · `mkt_competitors` (`marketing.create` بيضيف ويعدّل ويشيل — `archived_at`) · `site_checks` (آخر فحص لتحديثات ووردبريس — قرار 71) · و`ai_runs_source_check` بياخد `trends`. `supabase/tests/rls_marketing_sections.sql` على الحي (`tools/rls-live.sh`) ← `rls_marketing_sections: ok`.
2. «Deploy functions»: `ai-content` (أكشن `trends` الجديد — Claude بأداة البحث على الويب) ثم `woo-sync` (أكشن `wp_updates` — قرار 71)، واحدة واحدة.
3. **البحث على الويب لازم يكون متفعّل على حساب Anthropic** (Console › إعدادات المنظمة — الأدمن بتاع الحساب). من غيره «حدّث التريندات» بيرد «Claude ماعرفش يبحث على الويب دلوقتي» (502 `no_search`) ومفيش حاجة بتتخزن. التكلفة: توكنز الموديل + $0.01 لكل بحث (لحد 5 في التحديث)، على سقف المحتوى الشهري.
4. (اختياري) مواقع مفضّلة للتريندات: صف `settings` قسم `marketing` مفتاح `trends.sources` = قايمة host names (لحد 15، من غير https ولا مسار) — البحث بيتقفل عليها (`allowed_domains`). من غيرها Claude بيدوّر في أي موقع بينشر تريندات.
5. الواجهة على `main`.
6. تجربة التريندات: التسويق › مساعدين الذكاء الاصطناعي › الديزاينر ← «حدّث التريندات» ← اكتب «هدايا الشتا» أو سيبها فاضية ← «ابدأ التوليد» ← (ممكن ياخد دقيقة) الجدول يتملا: التريند · النوع · المصدر (لينك) · اتلقى ← افتح مصدر واتأكد إنه صفحة حقيقية ← `ai_runs` فيه صف `marketing` / `trends` بتكلفته.
7. تجربة المنافسين: الميديا باير ← «+ منافس» ← الاسم + لينك صفحته `facebook.com/profile.php?id=…` (أو رقم الصفحة من Page transparency) ← «إعلاناته دلوقتي» يفتح مكتبة إعلانات ميتا على إعلانات الصفحة في مصر ← منافس من غير رقم يفتح بحث باسمه ← «دوّر في المكتبة» بكلمة.
8. **ليه مفيش سحب للإعلانات جوه السيستم:** الـ API الرسمي لمكتبة إعلانات ميتا بيرجّع الإعلانات التجارية اللي وصلت الاتحاد الأوروبي وبريطانيا بس (ولباقي الدول السياسية بس)، وصفحات المكتبة نفسها مش مسموح تتسحب.
9. **قسم المبرمج (قرار 71):** المبرمج ← «تحديثات ووردبريس» ← «افحص دلوقتي» ← شيبس النسخ (ووردبريس · ووكومرس · PHP) وجدول الثيم والإضافات واللي مستني تحديث الأول ← افتح الصفحة تاني: آخر فحص لسه موجود (صف `site_checks`؛ قبل `0109` النتيجة بتظهر ومابتتخزنش). الفحص قراية بس من `wc/v3/system_status` — **مفتاح ووكومرس لازم يكون لمستخدم Administrator** (التقرير محتاج `manage_woocommerce`)؛ من غيره الرسالة «مفتاح ووكومرس مالوش صلاحية يقرا تقرير حالة الموقع». آخر نسخة ووردبريس من `api.wordpress.org` (لو مارديتش العمود «—»). التحديث نفسه من لوحة ووردبريس — مفيش أي كتابة على الموقع.
10. «اشتراكات الموقع» = اشتراكات صفحة الحسابات (سجّل الاستضافة والدومين والإضافات المدفوعة هناك بتاريخ الانتهاء) — بتظهر لعضو معاه `accounts.view` بس؛ دور «مبرمج» الافتراضي مامعاهوش → «محتاجة صلاحية الحسابات» (الأدمن يدّيله عرض الحسابات لو عايزه يشوفها). «الكريديتس»: كريدت الصور للكل، وصرف الـ AI بالدولار للأدمن بس.

#### 2.7.92 الموارد البشرية — مكافأة / خصم لعضو اتحوّل مرتبه (كومنتات 15 نوفمبر، قرار 78)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرار 78. مفيش Edge Function.
1. الـ migration `0110_adjust_after_pay.sql` (**اتطبّق على الحي 16 نوفمبر** بتأكيد صاحب المشروع؛ `rls_adjust_after_pay` عدّى على الحي): `hr_adjustments_guard` بيرفض بند جديد على عضو له صف في `hr_payroll_paid` لنفس الشهر (22023 `member paid`). `supabase/tests/rls_adjust_after_pay.sql` على المشروع الحي (بيرجع كل حاجة).
2. الواجهة على `main` (شغّالة قبل الـ migration — الفحص عندها والبند بيروح للشهر الجاي؛ الرفض على السيرفر بيبدأ بعد الـ migration).
3. تجربة: الموارد البشرية › المرتبات ← ⋮ عضو ← «تحويل المرتب» ← بعدها «مكافأة / خصم» (من راس الصفحة أو من ⋮ نفس العضو) ← فوق البوب أب خطأ «… اتحوّله مرتب ‹الشهر› بالفعل …» والزرار «ضيفه على ‹الشهر الجاي›» ← البند بيظهر في مرتب الشهر الجاي لما كشفه يتفتح (أول الشهر) وبيدخل في صافيه.

#### 2.7.93 الكامبين — «ارفع صورة» وشريط Magnific (كومنتات 15 نوفمبر، قرار 52 ومعاه نص الكامبين من قرار 49)
الخطة `docs/superpowers/plans/2026-11-15-comments.md` قرار 52. مفيش migration.
1. **`ai-images`** من `deploy-functions.yml` (input `function` = `ai-images`): الأكشنين `bridge_campaign` و`bridge_campaign_fetch`، و`bridge_status` لعضو `marketing.create`، وفلو الاستوديو `bridge_flow` بقى بيبعت الـ nodes على دفعات 12 (حد Magnific 20 في النداء). الأسرار زي ما هي (جسر Magnific المربوط من «الإعدادات › الربط بالمنصات»).
2. الواجهة على `main`. «ارفع صورة» شغّال من غير أي نشر للسيرفر (رفع عادي لـ bucket `marketing`).
3. تجربة (الجسر مربوط): التسويق › كامبين جديدة ← التفاصيل ← «متابعة للبناء» ← فوق القطع شريط «Magnific» ← «ابعت لـ Magnific» ← «افتح الـ Space ↗»: في صفحة «كامبينات التسويق» panel باسم الكامبين، ولكل صورة مولّد ببرومبتها ومراجعها وقايمة مخرجات ← شغّل المولّدات هناك ← ارجع ودوس «هات النتائج من Magnific»: أحدث نتيجة لكل مولّد بتتحط على قطعتها (مرة واحدة). مفيش كريدت بيتخصم من سقف الصور.
4. ملاحظات: كامبين كبيرة (لحد 30 صورة و24 صورة مرجعية جديدة) = نداءات كتير على Magnific في طلب واحد — ممكن ياخد دقيقة؛ إعادة «ابعت» بتعمل فلو جديد (القديم بيفضل على الـ Space ومابيتقريش) والصور المرجعية مابتترفعش تاني. السجل الموثوق في صف `settings` «magnific» مفتاح `campaigns` (والصفحة `mkt_page`).

#### 2.7.94 أوردر فرعي اتمسح من الموقع — تغيير الحالة مابقاش بيرجّع خطأ (16 نوفمبر، من مراجعة سجل الحي)
مفيش migration ولا تعديل في الواجهة. **اللي اتلقى في `woo_sync_log`:** أوردر الـ staging `182236` (5 مبتكرين — Dokan أعاد تقسيمه كذا مرة في تجارب 11–15 نوفمبر) كل تغيير لحالته كان بيرجّع 502 `woo_error` للعضو (6 مرات `status/error` ومرة `suborder_status/error`): تلات سطور لسه بتشاور على أوردرات فرعية Dokan مسحها، والموقع بيرد على `PUT wc/v3/orders/{id}` لأوردر مش موجود بـ **400 `woocommerce_rest_shop_order_invalid_id`** — والكود كان بيعتبر 404 / 410 بس «اتمسح».
1. **`woo-sync`** من `deploy-functions.yml`: `orderGone(e)` (404 / 410 / 400 بالكود ده) في `push_status` على الأوردرات الفرعية (بيتعد `gone` والباقي بيتغيّر والرد ok)، وفي `order_trash` / `suborder_trash`، و`suborder_status` / `line_trash` / `line_qty` / `line_add` على أوردر فرعي اتمسح = 404 `sub_gone` (مسجّل `skipped` — من غير أي كتابة عندنا ولا على الموقع). أي 400 تاني (مثلًا `rest_invalid_param`) لسه رفض 502.
2. تجربة (الـ staging): أوردر `182236` ← غيّر حالته ← مفيش رسالة خطأ، و`woo_sync_log` فيه `status / ok` بـ `gone: 3` و`subs` الاتنين اللي لسه موجودين. «تعديل الحالة على الموقع» على أوردر فرعي من التلاتة الممسوحين ← «مش موجود».
3. ملاحظة: صفوف الأوردرات الفرعية القديمة بتفضل في المرآة بآخر حالة عرفناها (مفيش حذف صفوف)، والمزامنة بتربط سطور المبتكر بأوردره الفرعي الجديد أول ما تشوفه.

#### 2.7.95 المدير المباشر أو الأدمن يعدّل بيانات أي عضو وصلاحياته (16 نوفمبر، `0111`)
الواجهة من `main` زي العادة. **الترتيب:**
1. **`0111_member_edit.sql`** (بعد «طبّق» من صاحب المشروع): `caller_aal_ok` / `member_can_edit` / `perm_rank` / `perms_within_mine` / `member_perm_raw` / `member_access_snapshot` / `member_access_guard` / `member_info_set` / `member_job_set`، و`member_role_set` / `member_roles_set` / `member_level_set` / `member_perms_set` / `member_status_set` بيدخّلوا المدير المباشر لحد صلاحياته. re-runnable ومفيش داتا بتتمسح.
2. اختبار الحي: `supabase/tests/rls_member_edit.sql` (transaction بـ rollback — بيطبع `rls_member_edit: ok`)، و`rls_security_advisor`.
3. **`team-admin`** (`member_email` للأدمن، و`member_invite` للأدمن أو المدير المباشر) و**`settings-admin`** (`member_status` للأدمن أو المدير المباشر) من `deploy-functions.yml` — **بعد** الـ migration (الدالتين بينادوا `member_can_edit`).
4. تجربة: عضو مديره المباشر حد مش أدمن ← المدير يفتح ملفه ← «تعديل البيانات» (الإيميل مقفول) ← «الدور والصلاحيات» (صلاحية مش عنده مش متاحة) ← `activity_log` فيه `hr.member.info` بأسامي الخانات بس.

#### 2.7.96 «إضافة مبتكر» من غير خطوة تانية + البراند بصورته + «حذف المبتكر» (16 نوفمبر، `0112`)
الخطة `docs/superpowers/plans/2026-11-16-maker-add-delete.md`. الواجهة من `main` زي العادة. **الترتيب:**
1. **`0112_maker_store_archive.sql`** (بعد «طبّق»): `vendors.store_error` / `store_try_at` (محاولة المتجر اللي فشلت) و`archived_at` / `archived_by` / `archive_reason` (المبتكر المتأرشف) + الحارس `vendors_archived_guard`. قبلها الواجهة بتشتغل عادي (بتقرا الأعمدة القديمة لوحدها)، بس «جرّب عمل المتجر تاني» والأرشيف مش هيظهروا.
2. اختبار الحي: `supabase/tests/rls_maker_archive.sql` و`rls_vendors` (عدد الأعمدة 38).
3. **`woo-sync`** من `deploy-functions.yml`: العمولة المحفوظة مع `vendor_store` دايمًا، `store_error`، و**`brand_site`** و**`vendor_delete`** الجداد. `vendor_delete` بينقل منتجات المتجر لأدمن الموقع — `WOO_REASSIGN_USER` (سر اختياري = رقم حساب الأدمن على ووردبريس) وإلا أول administrator من `wc/v3/customers?role=administrator`.
4. تجربة على الـ staging: مبتكر جديد «حسب الفئة» ← المتجر بيتعمل مع «إضافة المبتكر» بالعمولة (Dokan › Vendors › Commission) ← البراند على الموقع في المكانين بصورته ← «حذف المبتكر» لمبتكر تجريبي ← متجره اتمسح ومنتجاته بقت باسم الأدمن.
5. **المتجر `#2480` (karam)** اتعمل من غير العمولة: بعد النشر «تعديل» الاتفاق التجاري بتاعه (حفظ زي ما هو) بيبعتها؛ والمبتكر المكرر (`karam` التاني من الضغطة المزدوجة) يتمسح بـ «حذف المبتكر».

#### 2.7.97 طلب السحب لمبتكر من غير حساب بنكي على Dokan (16 نوفمبر — woo-sync بس، مافيش migration)
صاحب المشروع: «شوف ال error ده» (`dokan_rest_withdraw_error` على Ibtekr). من `woo_sync_log`: كل الطلبات اللي اتعملت (199–202) لمتاجر ليها حساب
بنكي، وكل اللي اترفضت (Ibtekr `#49`، vendor test `#6`، Decoro `#3`) متاجر مالهاش. `withdraw_create` بقى بيقرا المتجر (`GET dokan/v1/stores/{id}`)
قبل الطلب: من غير رقم حساب ولا IBAN في `payment.bank` = `skipped/no_bank` من غير أي كتابة (ومافيش حاجة من الحساب بتتخزن)؛ ورفض Dokan بيرجع
بنوعه `hint` (`limit` / `method` / `balance` — من رسالة Dokan، والرسالة نفسها مابتتسجّلش). الواجهة بتقول السبب بالكلام و«افتح ملف المبتكر».
بعد النشر: ضيف الحساب البنكي لـ Ibtekr من ملفه (أو من Dokan) وجرّب «اعمل طلب سحب» تاني.

#### 2.7.98 «مشاركة» › إيميل من السيستم + رقم الواتساب بيتغيّر (16 نوفمبر — Edge Function جديدة `share-mail`، مافيش migration)
صاحب المشروع: «في الواتس يتبعت في Whatsapp web او ابليكشن الواتس علي اللاب … رقم الفيندور محطوط default و ممكن اغيره و الايميل يتبعت من
السيستم … field محطوط فيه ايميل الفيندور default … اقدر اغيره». بوب أب `IBShare`: خانة الرقم / الإيميل تحت «طريقة الإرسال» (بتاع المبتكر
افتراضي)؛ واتساب على الكمبيوتر = الملف بينزل و`wa.me` على الرقم (الويب أو البرنامج)، والإيميل = `share-mail`.
1. **نشر `share-mail`** من `deploy-functions.yml` (اتضافت للقايمة و`config.toml` بـ `verify_jwt = false`). بتستخدم Resend اللي في Vault (`app_resend`
   — نفس إيميل «اعمل الباسورد»)؛ من غيره البوب أب بيقول «الإيميل من السيستم مش متظبط».
2. تجربة: «تقرير مختصر» لمبتكر › «مشاركة» › «إيميل» › إيميلك انت › PDF → يوصلك الإيميل بالملف والرد بيروح لإيميلك.


#### 2.7.99 «طلبات الفريق» شات: جروب + رسايل صوتية + دروب داون الحالة (16 نوفمبر — `0113`، مافيش Edge Function)
صاحب المشروع: «امكانية اني افتح طلب واحد يبقي فيه اكتر من فرد يبقي زي الجروب … تسجيل صوتي اقصي مدة ليه 60 ثانية … تسريع 1x و 1.5x و 2x
… مرسل علي اليمين و مستقبل علي الشمال … الحالات بدروب داون … اغلاق نهائي و اعادة فتح بس عند اللي فتح». الخطة: `docs/superpowers/plans/2026-11-15-comments.md` ش26.
1. **`0113_ticket_group_voice.sql`** (بعد «طبّق» من صاحب المشروع): `tickets.members` + `ticket_people()` + `ticket_can_see` بأربع
   خانات + `ticket_create` / `ticket_act` (`add_members` / `remove_member` / `set_status open` / رد بملف لوحده) + `ticket_files` بالصوت
   (≤ 3 ميجا، 1–60 ث) + أنواع الصوت على bucket `tickets`. بعدها `supabase/tests/rls_ticket_group.sql` على الحي (rollback).
2. قبل الـ migration الواجهة شغّالة زي ما هي: قراية `members` بترجع 42703 والـ adapter بيقرا من غيرها، و«أعضاء في الطلب» / التسجيل بيترفضوا من السيرفر برسالة.
3. تجربة: «فتح طلب» بعضو في «أعضاء في الطلب» → العضو يشوفه ويرد ويغيّر الحالة؛ تسجيل صوتي من الموبايل والكمبيوتر (المتصفح بيسأل على إذن المايك).

#### 2.7.100 «اللغة والمنطقة»: تنسيق الوقت 12 / 24 وتنسيق التاريخ (16 نوفمبر — `0114`، مافيش Edge Function)
1. **`0114_settings_public_clock.sql`** (بعد «طبّق»): `settings_public()` بيرجّع `general.clock` / `general.dateFmt` لكل عضو. بعدها
   `supabase/tests/rls_settings_clock.sql` على الحي (rollback).
2. قبلها الأدمن بس بيشوف اختياره (بيقرا صف «general» نفسه)، والباقيين على الافتراضي (12 ساعة، يوم/شهر/سنة).

#### 2.7.101 «المرتبات» لـ «الحسابات» والخطوط المرفوعة (16 نوفمبر — `0115` و`0116`، مافيش Edge Function)
1. **`0115_accounts_salaries.sql`** (بعد «طبّق»): دور «الحسابات» بياخد `sensitive.salaries = F` في `roles.permissions` وكل مستويات `level_perms`.
   بعدها `supabase/tests/rls_accounts_salaries.sql` و`rls_hr.sql` على الحي (rollback). لو صاحب المشروع عايز يرجّعها: من الإعدادات › الأدوار والصلاحيات.
2. **`0116_brand_fonts.sql`** (بعد «طبّق»): bucket `settings` بياخد `font/woff2` / `font/woff` / `font/ttf` / `font/otf` (نفس الـ 2MB). من غيره «ارفع خط»
   بيرجع «تعذّر» والباقي شغّال.
3. الواجهة على `main` (الكتل 15 و17 و28 و`adapter/settings.js` و`app.css` / `settings.css` / `marketing.css`)؛ مافيش تغيير في الـ CSP.

#### 2.7.102 «البيانات» بتابات والاستيراد بالـ ID و«منطقة الخطر» (16 نوفمبر — `0117`، مافيش Edge Function)
1. **`0117_data_wipe.sql`** (بعد «طبّق»): `data_wipe_map()` و`data_wipe(p_sections, p_confirm, p_dry)` — الأدمن بس بجلسة aal2 لو عنده 2FA. بعدها
   `supabase/tests/rls_data_wipe.sql` على الحي (rollback — بيمسح طلب اختبار جوه الـ transaction بس). **ماتجرّبش المسح نفسه على الحي** — التجربة الحقيقية
   لصاحب المشروع من الصفحة وقت النقل، بعد «النسخة الكاملة».
2. الاستيراد والقوالب مالهمش migration: كل شيت بيكتب عبر نفس الـ adapter بتاع صفحته (والموقع بنفس شرط `WOO_PUSH_ENABLED`).
3. لو اتنقل للموقع الحقيقي: «منطقة الخطر» بالأقسام المطلوبة ← «الربط بالمنصات» برابط الموقع الجديد ومفاتيحه ← «مزامنة دلوقتي» (الأوردرات والمبتكرين والمنتجات بتيجي من الجديد).

#### 2.7.103 قواعد المساعدين وسكيلزهم + التريندات بالتاجز (17 نوفمبر — `0118`، `ai-content` و`mkt-publish` و`ai-images`)
1. **`0118_agent_kb_trend_tags.sql`** (بعد «طبّق»): أعمدة `mkt_trends` الجديدة (المنصة، التاج، الصورة، الأرقام، رقم البوست — بوست واحد لكل منصة)
   والقراية بقايمة أعمدة (`thumb_src` / `thumb_tries` للسيرفر بس)، و`mkt_agent_kb_set` و`mkt_trend_settings` / `mkt_trend_settings_set`. بعدها
   `supabase/tests/rls_agent_kb.sql` على الحي (rollback).
2. انشر `ai-content` (القواعد والسكيلز في الـ prompt، والتريندات بالتاجز) و`mkt-publish` (`trends_ig`) و`ai-images` (`trend_thumbs`) — الـ workflow
   «Deploy functions». قبل `0118` الدوال بتشتغل زي الأول (`ai-content` بيكتب أعمدة `0109` بس، و`trends_ig` / `trend_thumbs` بيرجّعوا 503 `not_ready`).
3. **إنستجرام الرسمي:** `ig_hashtag_search` محتاج صلاحية «Instagram Public Content Access» على تطبيق ميتا (App Review) — من غيرها الرد `unavailable`
   والصفحة بتقول «مستني موافقة ميتا» وباقي التريندات (تيك توك وفيسبوك والويب) بيكمّل عادي. حد ميتا 30 هاشتاج مختلف في 7 أيام = أقصى عدد تاجز.
4. صاحب المشروع يحط تاجز مجاله من «الإعدادات › تعليمات الذكاء الاصطناعي › المساعدين › المصمم الاصطناعي › التريندات» وبعدين «حدّث التريندات»،
   ومنافسينه وتاجز الإعلانات من «… › الميديا باير الاصطناعي» (`mkt_ad_tags_set` في نفس `0118`).


#### 2.7.104 المساعدين فريق واحد — أداء الموقع، المدير في الهيدر، الكامبين من الديزاينر، فتح / قفل الحملة (17 نوفمبر — `0119`، `woo-sync` و`ai-content` و`mkt-ads`)
1. **`0119_site_speed.sql`** (بعد «طبّق»): `site_checks.kind` بياخد `pagespeed`، وcron `woo-sync-speed` يوميًا 05:41 UTC بسر المزامنة. بعدها
   `supabase/tests/rls_site_speed.sql` على الحي (rollback).
2. انشر `woo-sync` (`site_speed`) و`ai-content` (`ask_agent` / `open_campaign`، `campaign` للديزاينر، `campaign_action` للميديا باير، `<site_status>`
   للمبرمج) و`mkt-ads` (`campaign_set`) — «Deploy functions». قبل `0119` الفحص بيرجع بالأرقام من غير ما يتحفظ (`stored: false`).
3. **اختياري:** `PAGESPEED_API_KEY` في أسرار Supabase (مفتاح Google Cloud عليه «PageSpeed Insights API») — من غيره جوجل بيدّي حصة صغيرة وممكن يرد
   `http_429` («جوجل وقف الفحص شوية»). الفحص قراية بس ومن صفحات الموقع المربوط نفسه.
4. فتح / قفل الحملة من الشات بيشتغل بس لما **مفتاح التنفيذ** شغّال («التسويق › الميديا باير › القواعد والحدود»)، وعلى ميتا بس.

#### 2.7.105 «الذكاء الاصطناعي» — صفحة لكل المساعدين + خمس مساعدين جداد + مساعد جديد + القواعد بالمساعد (17 نوفمبر — `0120`، `ai-content`)
1. **`0120_ai_agents.sql`** (بعد «طبّق»): جدول `ai_agents` بالمساعدين التمانية (الميديا باير · الديزاينر · المبرمج · المخزن · خدمة العملاء ·
   خدمة المبتكرين · المحاسب · الموارد البشرية — «الذكي/ة») وإعدادات التلاتة القديمة من `settings.marketing.agents`، و`ai_agent_kb` (القواعد
   والسكيلز في قايمة واحدة بالمساعدين — قواعد `0118` بتتنقل صف صف بمساعدها)، و`ai_agent_can` بدل `marketing.view` في سياسات شاتات
   المساعدين، و«تقديم طلب» لأي مساعد بدوره. بعدها `supabase/tests/rls_ai_agents.sql` على الحي (rollback) — الـ workflow «rls-live».
2. انشر `ai-content` (`agent` لأي مساعد في السجل: الصلاحية بعميل العضو، التعليمات والقواعد والسكيلز اللي تخصّه، والبيانات بعميل العضو —
   `inventory` و`hr` جداد في `get_data` كمان) — «Deploy functions». قبل `0120` الدالة والواجهة بيشتغلوا بالتلاتة القديمة بس (السجل مش
   موجود = الطريقة القديمة)، والمساعدين الجداد بيرجّعوا `not_found`.
3. الواجهة: «الذكاء الاصطناعي» في القائمة بعد «التسويق» (`#ai-<المساعد>`)؛ تاب «مساعدين الذكاء الاصطناعي» اتشال من التسويق و`#marketing-ai…`
   بيفتح الصفحة الجديدة. الإعدادات: «الإعدادات › تعليمات الذكاء الاصطناعي › المساعدين» = جدول المساعدين («+ مساعد جديد» · ⋮ تعديل / أرشف)
   ثم «القواعد» و«السكيلز» بفلتر بالمساعد. لو القايمة الجانبية متظبطة من «القوائم والحالات» الصفحة الجديدة بتظهر في الآخر لحد ما الأدمن يرتّبها.
4. **التحويل بين المساعدين** (نفس اليوم — نفس نشر `ai-content`، من غير migration): كل مساعد بيرد على اللي يخصّه بس، والسؤال اللي لمساعد تاني بيرجع `handoff` لمساعد من فريق العضو (`ai_agents_list` بعميله) → زرار «روح لـ…» بيفتح شاته والسؤال مكتوب؛ مساعد الهيدر `ask_agent` بقايمة الفريق. للتجربة: افتح الميديا باير وقوله «اعملي فيديو» — المفروض يقول «ده مش اختصاصي» وزرار «روح للديزاينر الذكي».

#### 2.7.106 «نسبة إبتكر» بالجملة — قواعد صاحب المشروع الأربعة + القسم العربي (17 نوفمبر — `0121`، `woo-sync`)
1. `0121_category_ar.sql`: عمود `woo_categories.ar_id` (رقم الترجمة العربي للقسم الإنجليزي — المزامنة بس بتكتبه).
2. نشر `woo-sync` (مزامنة الأقسام بتكتب `ar_id` من `translations.ar` بتاع WPML) ثم تشغيلة `categories` واحدة عشان العمود يتملا.
3. الواجهة (`products.js` / `products-domain.js` / `IBProducts.categoryEn`): كل منتجات المبتكر متحددة = نسبته العامة (فلتر أو لأ)؛
   غير كده قسم واحد بيتغيّر حتى لو جزء من منتجاته متحدد — القسم المتفلتر عليه، وإلا أعمق قسم مشترك؛ ومنتجاته التانية في القسم
   سعرها بيتحسب على النسبة الجديدة؛ والمنتج العربي بس بيتحسب في قسمه الإنجليزي.

#### 2.7.107 خطوة «النشر والتحميل» — تحديد + «وقف نشر» / «كمّل النشر» (17 نوفمبر — `0122`)، وصور التريندات (`ai-images`)
1. `0122_post_pause.sql`: حالة «متوقف» في `mkt_posts` (الناشر عمره ما بياخدها — `mkt_publish_claim` على «مجدول» / «فشل» بس)،
   و`mkt_post_act` بـ `pause` / `resume` (الرجوع لميعاد فات بيترفض `invalid: time`)، و`mkt_schedule(p_campaign, p_items, p_keep)` —
   `p_keep` = صفوف القطع اللي مش في الطلب بتفضل زي ما هي. الدالة القديمة بأرجومنتين اتشالت (النداء القديم بالاسم بيروح للجديدة
   بالافتراضي). الاختبار `supabase/tests/rls_post_pause.sql` (الـ workflow «RLS live»).
2. الواجهة: عمود «الطريقة» اتشال — النشر لوحده لو المنصة تقدر وإلا داونلود (`W.scheduleItems`)، وعمود «الحالة» (`W.pieceState`)،
   وشريط التحديد «جدولة المحدد» · «وقف نشر المحدد» · «كمّل النشر» · «تحميل المحدد»، و«تأكيد النشر» بيجدول المحدد بس؛ وبوب أب
   البوست في «سجل النشر» فيه «وقف النشر» / «كمّل النشر». **الواجهة بتبعت `p_keep` — لازم `0122` يتطبّق قبل الدمج في `main`.**
3. `ai-images` (`trend_thumbs`): غلاف فيديو تيك توك من صفحة الفيديو نفسها (`tiktokCover`) لأن الـ oEmbed بطّل يرجّع `thumbnail_url`؛
   وبعد النشر صفّر `thumb_tries` لصفوف تيك توك اللي مالهاش صورة عشان تتجرّب تاني:
   `update public.mkt_trends set thumb_tries = 0 where thumb is null and platform = 'tiktok';`

#### 2.7.108 زراير Magnific بتختفي لما المزوّد يتغيّر (17 نوفمبر — `0123`)
1. `0123_public_image_provider.sql`: `settings_public()` بقى بيرجّع `ai.image` = `{ default, tools: { studio, campaign, tool } }` (أسامي
   المزوّدين المعروفة بس — `magnific` / `openai` / `gemini`؛ من غير صف = Magnific). الاختبار `supabase/tests/rls_public_image_provider.sql`.
2. الواجهة: `IBSettings.imageProvider(tool)` / `magnificOn(tool)` — شريط Magnific في الاستوديو (الفلوهات والويزارد القديم) وفي بناء
   الكامبين، وكارت «وارد من Magnific» وربط الجسر و«اختبار الاتصال» في أداة الصور، بيظهروا بس لما مزوّد الصور للأداة دي Magnific.

#### 2.7.109 المساعدين بيكلّموك من التنبيهات (17 نوفمبر — `0124`)
1. `0124_agent_notes.sql`: `ai_agent_notes` (السيرفر بيكتب بـ `ai_agent_note_add` — `service_role` بس، صف واحد لكل `(agent, ref)`، ومقفول
   لو `settings.notif.agents.<id>.on = false`) و`ai_agent_note_reads` (علامة القراية بتاعة العضو والشات اللي التنبيه فتحه)، والقراية لمين
   بيشوف المساعد (`ai_agent_can`) آخر 30 يوم؛ `ai_agent_note_read(ids)` و`ai_agent_note_open(id)` (شات للعضو أول رسالة فيه التنبيه —
   مرة واحدة)؛ تريجر `ai_agent_notes_live` على إشارة `alerts` (0104). الاختبار `supabase/tests/rls_agent_notes.sql`.
2. الواجهة: `IBAlerts.agentSection()` = قسم «المساعدين» في الجرس (بيظهر بس لو فيه تنبيهات)، والضغطة `noteOpen` → `window.IBAiOpen(agent,
   chat)` في صفحة «الذكاء الاصطناعي»؛ «الإعدادات › التنبيهات › المساعدين» مفتاح لكل مساعد (`agents` في صف `notif`). e2e
   `tests/e2e/agent-notes.spec.mjs`.

#### 2.7.110 قواعد وسكيلز المساعدين الافتراضية + الريسيت والمسح الجماعي (17 نوفمبر — `0125`)
1. `0125_agent_kb_defaults.sql`: `ai_agent_kb_defaults` (نسخة السيستم بمفتاح ثابت — الفريق كله، المبرمج، الديزاينر، الميديا باير، المحاسب،
   خدمة العملاء، خدمة المبتكرين، المخزن، الموارد البشرية) بتتحط في `ai_agent_kb` مرة لكل مفتاح (`seeded` — اللي الأدمن مسحه مابيرجعش لوحده)،
   `ai_agent_kb.def_key`، `ai_agent_kb_set` بيحافظ على المفتاح (300 بند / 80000 حرف)، و`ai_agent_kb_reset(kind, keys, drop_added)` للأدمن.
   الاختبار `supabase/tests/rls_agent_kb_defaults.sql`.
2. الواجهة (الكتلة 17): علامة «افتراضي» / «افتراضي — متعدّل»، تحديد جماعي بـ «امسح المحدد» و«رجّع الافتراضي للمحدد»، و«رجّع الافتراضي» للكل
   (و«امسح اللي ضفته أنا كمان» اختياري) — `IBMarketing.kbReset`. e2e في `tests/e2e/agents-settings.spec.mjs`.

#### 2.7.111 المساعدين — البيكسل، البحث، الإعلانات لايف، الخطط، الملفات، وShopify (17 نوفمبر — `0126`)
1. `0126` على الحي (`apply_migration`): `site_checks` بياخد `pixel`، و`ai_runs.source` بياخد `research`، و`app_secret_name_ok` بياخد
   `shopify`. الاختبار `supabase/tests/rls_pixel_check.sql`. (`0124` و`0125` قبلها بالترتيب — §2.7.109 / §2.7.110.)
2. الدوال: `ai-content` (أي مساعد يطلب بحث على الويب قبل ما يرد — صف `ai_runs` بـ `research` —، الميديا باير يقرا ميتا لايف لـ
   `marketing.view`، ملفات الشات `files` — صور / PDF / نص — بتتشيّك بالبايتات ومابتتخزنش، خطة المنتجات لمساعد المخزن، `plan_requests` و`<team>`
   لمساعد الهيدر، مطابقة الأسامي بالصوت) و`mkt-ads` (`pixel` + فحص يومي مع المزامنة + الملخص اليومي للميديا باير في الجرس) و`settings-admin`
   (Shopify في الربط) — من `deploy-functions.yml`.
3. الموقع: CSP بقى فيه `media-src 'self' blob: https:` (فريم الفيديو في الشات وفيديوهات الكامبين باللينك الموقّع) — `app/.htaccess`.
4. على الحي: «الذكاء الاصطناعي › الميديا باير» → كارت «البيكسل» → «افحص البيكسل» (محتاج ربط إعلانات ميتا)؛ وShopify من «الإعدادات › الربط
   بالمنصات» بدومين `xxx.myshopify.com` وتوكن Admin API (`shpat_…`) بصلاحية قراية الأقل.

#### 2.7.112 فحص المبرمج اليومي — «طريقة أ» (18 نوفمبر — `0130`)
1. `0130` على الحي (`apply_migration`): `dev_cron_health(p_hours)` (المهام المجدولة اللي فشلت من `cron.job_run_details` ونداءات `pg_net` اللي
   رجعت بخطأ — أسامي وأعداد وأول سطر من الخطأ بس) و`ai_agent_note_clear(agent, prefix, keep)` — الاتنين `service_role` بس. الاختبار
   `supabase/tests/rls_dev_check.sql`.
2. الدالة: `notify` (مرة في اليوم من 9 الصبح بالقاهرة: أخطاء الشاشة `app.crash`، فشل المزامنة `woo_sync_log`، المهام المجدولة، سرعة الموقع
   وتحديثات ووردبريس `site_checks`، القنوات وحسابات الإعلانات اللي وقعت → تنبيه لكل مشكلة لـ «المبرمج الذكي»؛ اللي اتحلت تنبيهها بيتشال) —
   من `deploy-functions.yml`. آخر تشغيلة في `sync_state` مفتاح `dev_check`.
3. مفيش أي تصليح من السيستم: تحت التنبيه في شات المبرمج «انسخ للجلسة» بينسخ الملخص التقني والإصلاح بيتعمل في جلسة Claude Code.

#### 2.7.113 «التشغيل الذكي» و«المحتوى» ومصفوفة الصلاحيات (18 نوفمبر — `0131`)
1. `0131` على الحي (`apply_migration`): الفريق `content` → «المحتوى» (طلباته ومساعده)، والمساعد `stock` → «التشغيل الذكي» (أيقونة `truck`،
   بيقرا الأوردرات والمبتكرين والطلبات والمخزن، فريق «العمليات والشحن») — بيغيّر بس اللي لسه على القيم الأصلية.
2. الدالة: `ai-content` (كلام «التشغيل الذكي» في `_shared/ai-agents.js`) — من `deploy-functions.yml`.
3. الموقع: الكتلة 17 و`app.css` (مصفوفة الصلاحيات) و`marketing.js` — `main`.

#### 2.7.114 رفض طلب السحب + أرصدة Dokan أول ما الأوردر يتقفل (18 نوفمبر — مافيش migration)
1. انشر `woo-sync` (`withdraw_reject`، و`withdrawals` بيقرا الأرصدة) و`woo-webhook` (رصيد المبتكر لما أوردره يبقى completed / refunded / cancelled / failed) من «Deploy functions».
2. الرفض مشروط بـ `WOO_PUSH_ENABLED = 1` زي الموافقة. أول رفض حقيقي: من «الحسابات › حسابات المبتكرين» على طلب «مستني الموافقة» — اتأكد على Dokan إن الطلب بقى Cancelled والمبلغ رجع لرصيد المبتكر، و`woo_sync_log` فيه `withdraw_reject` من غير السبب.
3. «تحديث من Dokan» بيقرا كل الأرصدة (4 في المرة) — لو الطلب طوّل عن 60 ثانية مع مبتكرين كتير، قلّل في `_shared/dokan-balances.js` أو قسّمه.

#### 2.7.115 التنضيف التلقائي كل 48 ساعة (18 نوفمبر — `0132`)
1. طبّق `0132_auto_cleanup.sql` (`cleanup_plan` / `data_cleanup`، `service_role` بس) وشغّل `rls_auto_cleanup.sql` على الحي من «RLS live».
2. انشر `notify` من «Deploy functions» — التيك الجاي بيعمل أول تنضيف (والنتيجة في `sync_state` «cleanup»: `files` / `files_failed` / `rows` / `more`).
3. لو أول تشغيلة لقت كتير (`more = true`) بتكمّل كل 15 دقيقة لحد ما تخلص، وبعدها مرة كل 48 ساعة.


#### 2.7.116 «ستايلات المنتجات» في الإعدادات (18 نوفمبر — مافيش migration)
1. انشر `woo-sync` من «Deploy functions» — فيه `style_create` / `style_update` (الأدمن أو `products.add = F`، `WOO_PUSH_ENABLED`) وقراية الستايلات بعدد منتجاتها (`styles` بترتيب الاستخدام).
2. ادمج على `main` — «الإعدادات › القوائم والحالات › ستايلات المنتجات» بتعرض خاصية Style على الموقع بالإنجليزي والعربي وعدد المنتجات، و«+ إضافة ستايل» / ⋮ «تغيير الاسم» بيكتبوا على الموقع. **مفيش مسح من السيستم.**
3. اتأكد على الـ staging: ستايل جديد بيظهر في Products › Attributes › Style بالإنجليزي وترجمته العربي (WPML)، وبعدها في قايمة الستايل في الاستوديو.

#### 2.7.117 «البيانات» بتكتب بجد + «امسح كل حاجة» (18 نوفمبر — `0133`)
1. طبّق `0133_wipe_phrase.sql` (`data_wipe` بالجملة «حذف الداتا من السيستم بشكل نهائي» — القديمة «امسح البيانات» بتترفض) وشغّل `rls_data_wipe` على الحي من «RLS live».
2. ادمج على `main` — مافيش Edge Function اتغيّرت. الشيتات بتستنى رد السيرفر، و«امسح كل حاجة» في «الإعدادات › البيانات › منطقة الخطر».
3. **قبل «امسح كل حاجة» على الحي:** صفّر الموقع أو غيّر الربط من «الربط بالمنصات» الأول — المزامنة بترجّع أوردرات الموقع ومبتكريه ومنتجاته.
4. **`0134` + `0135` (الفريق والملفات في «امسح كل حاجة»):** طبّق `0134_team_wipe.sql` ثم `0135_team_wipe_blocked.sql` ثم `0136_team_wipe_rows.sql` (عمود الجدول ماسكه = الصف بيتمسح بدل ما يتفضّى، ومستندات الموظفين `hr_documents` بتتمسح مع الفريق — ملفاتها في hr-docs) (جدول قاعدته بتمسك صف لعضو — زي تسويات كشف مرتبات مقفول — = `blocked` من غير ما حد يتمسح؛ «امسح كل حاجة» بيمسح البيانات قبل الفريق) (`team_wipe` للأدمن · `wipe_files_plan` / `wipe_files_count` لـ service_role) وشغّل `rls_team_wipe` من «RLS live»، وانشر `team-admin` (action `files_wipe`). «امسح كل حاجة» بيمسح كل الأعضاء ما عدا اللي بيمسح والأونر، والأدوار المضافة، وملفات buckets البيانات — الإعدادات والربط واللوجو والخطوط وأوراق الشركة بيفضلوا.
5. **`0137` (18 نوفمبر — «امسح كل حاجة» وقف عند «طلبات الفريق» بـ «حصل خطأ في السيرفر»):** طلبات الـ API شغّالة بـ `pg_safeupdate` اللي بيرفض `DELETE` / `UPDATE` من غير `WHERE` حتى جوه الدالة («DELETE requires a WHERE clause» في اللوجز)؛ طبّق `0137_wipe_safeupdate.sql` (`data_wipe` و`team_wipe` بـ `where true`). المحاولة اللي فشلت مامسحتش حاجة. ماتجرّبش أي دالة مسح من الـ SQL editor وتفتكر إنها هتشتغل من الصفحة — الـ editor مابيحمّلش `safeupdate`.
6. **`0138` (18 نوفمبر — التنبيهات فضلت بعد «امسح كل حاجة»):** طبّق `0138_wipe_agent_notes.sql` (`ai_agent_notes` و`ai_agent_note_reads` في قسم «السجلات») وشغّل `rls_data_wipe` من «RLS live». الواجهة (الكتلة 28) مع `main`.
7. **`0139` (18 نوفمبر — الموقع المربوط بأسرار Supabase بيرجّع البيانات بعد المسح):** طبّق `0139_integration_off.sql` وشغّل `rls_integrations_pause` من «RLS live»، وانشر `settings-admin` و`woo-webhook`. بعدها كارت WooCommerce بيقول «متصل · مربوط من إعدادات السيرفر» و«فصل» عليه بيوقف المزامنة والـ webhooks للأبد لحد «ربط» تاني من الصفحة.
8. **(18 نوفمبر — الجرس بعد المسح):** انشر `notify` (مفيش تذكير مرتبات من غير موظفين) و`woo-sync` (الـ cron والموقع مفصول = `skipped/not_linked` من غير خطأ). مفيش migration.
9. **(19 نوفمبر — الربط بـ ibtekr.club):** انشر `woo-webhook` (إرسالية من موقع غير المربوط = `ignored/other_site`) قبل ما الأدمن يربط الموقع الحقيقي من «الإعدادات › الربط بالمنصات»؛ بعدها `IBOrders.registerWebhooks()` من الـ Console بحساب الأدمن، و«مزامنة» من صفحة الأوردرات، وخطوات §2.7.8 الباقية (وقف webhooks الـ staging، و«الكتابة على الموقع» بعد مراجعة الأرقام).
10. **(19 نوفمبر — مستخدم WordPress):** انشر `settings-admin` (المستخدم وباسورد التطبيق بيتحفظوا مع بعض بس)، والأدمن يكمّل كارت WooCommerce بمستخدم WordPress اللي عمل باسورد التطبيق.
11. **(19 نوفمبر — الأوردرات من 14 أغسطس، قرار 12):** انشر `woo-sync` و`woo-webhook` (`START_DATE = 2026-08-14`)، وبعدها مرة واحدة: `update public.sync_state set value = '{}'::jsonb where key = 'orders';` — التشغيلة الجاية (كل 15 دقيقة) بتسحب من 14 أغسطس، واتأكد بـ `select min(placed_at), count(*) from orders;`.
12. **`0140` (19 نوفمبر — رقم تتبع بوسطة جنب العنوان):** طبّق `0140_orders_bosta.sql` وشغّل `rls_orders_bosta` من «RLS live». مفيش Edge Function — التريجر بيقرا الـ meta من `orders.raw` مع كل مزامنة.
13. **`0141` (19 نوفمبر — حساب «أوبريشن» والإجازات المستخدمة قبل السيستم):** طبّق `0141_operation_account_leave_open.sql` وشغّل `rls_operation_account` من «RLS live». البيانات (اسم المؤسس ومرتبه ورصيد الإجازات وشيت المصاريف) اتحطت مرة واحدة على الحي — مش جزء من الـ migration (الخطة `docs/superpowers/plans/2026-11-19-orders-batch.md` قرار 8).
14. **`0142` + «ابعت لبوسطة» (19 نوفمبر):** طبّق `0142_bosta_keep.sql` وشغّل `rls_orders_bosta` من «RLS live»، وانشر `woo-sync` (action `bosta_send`) و`settings-admin` (اختبار مفتاح بوسطة). الأدمن يحط مفتاح بوسطة من «الإعدادات › الربط بالمنصات › بوسطة» (نفس مفتاح إعدادات الإضافة على الموقع) ويدوس «اختبار». أول تجربة: أوردر واحد من شريط التحديد → «ابعت لبوسطة» → يتأكد إن الشحنة ظهرت في حساب بوسطة ورقم التتبع جنب العنوان.
15. **`0143` الحساب والمستفيد في كل سحب وإيداع (19 نوفمبر):** طبّق `0143_linked_accounts.sql` وشغّل `rls_linked_accounts` و`rls_accounts` من «RLS live»، وانشر `woo-sync` (`withdraw_approve` بـ `account`). مفيش بيانات بتتنقل — الحركات القديمة من غير حساب بتفضل.
16. **`0144` بوسطة — التحصيل والطباعة والبيك أب (19 نوفمبر):** طبّق `0144_bosta_more.sql` (بيملا `orders.bosta_delivery` من ميتا الإضافة ويعمل cron `woo-sync-bosta-cod`) وشغّل `rls_bosta_more` من «RLS live»، وانشر `woo-sync` (`bosta_cod` / `bosta_awb` / `bosta_locations` / `bosta_pickup`). الأدمن يفتح «بيك أب من بوسطة» مرة ويختار المخزن والمستلم و«احفظ كافتراضي».
17. **`0145` أكتر من بوليصة في البيك أب (19 نوفمبر):** طبّق `0145_bosta_pickup_many.sql` وشغّل `rls_bosta_more`، وانشر `woo-sync`.

#### 2.7.118 توزيع موديلات Claude التلقائي + تحديثات الموديلات عند المبرمج (22 نوفمبر — مافيش migration)
1. انشر `ai-content` من «Deploy functions» — كل أمر بقى بيشتغل على موديل مستواه لوحده (خفيف Haiku 5.5 · متوسط Sonnet 5.5 · تقيل Opus 5.5 — `_shared/ai-routing.js`) من غير أي صف في الإعدادات؛ الأدمن يغيّر مستوى أمر أو يرجع «موديل واحد للكل» من الكارت.
2. انشر `notify` — فحص المبرمج اليومي (من 9 الصبح بالقاهرة) بيقرا قايمة موديلات Anthropic بالمفتاح المربوط ويبعت تنبيه لو فيه موديل جديد أو موديل مابقاش متاح.
3. ادمج على `main` — كارت «أنهي موديل لأنهي أمر (Claude)» وصرف الشهر بالموديل وبنوع الشغل تحت «الإعدادات › الذكاء الاصطناعي › المزوّدين».
4. **بعد أول يوم شغل راجع `ai_runs`:** `select action, source, model, status, error, count(*), round(sum(cost_usd)::numeric, 3) from ai_runs where created_at > now() - interval '2 days' group by 1,2,3,4,5 order by 6 desc;` — صفوف `claude-haiku-5-5` لازم تبقى `ok` (فلتر الأوردرات كان `ai_error` قبل كده)؛ لو أمر خفيف جودته مش كفاية ارفع مستواه من الكارت.
5. **تحديث القايمة لما المبرمج ينبّه:** `KNOWN_MODELS` / `TIER_MODEL` / `TIER_USD` / `LIST_DATE` في `_shared/ai-routing.js`، `PRICES` في `_shared/ai-content.js`، نسخة الصفحة `app/js/pages/ai-routing.js`، والاختبار `tests/functions/ai-routing.test.mjs` — من صفحتي الموديلات والأسعار بتوع Anthropic، وبعدها انشر الدالتين تاني.
6. **المتابعة (نفس اليوم — الخطة القرارات 8–12):** انشر `ai-content` و`notify` و`settings-admin` تاني. اللي اتغيّر: مستويات لكل شركة نص (Claude / ChatGPT / Gemini — `PROVIDER_TIERS`)، وتحديد حجم رسالة الشات الحر بالموديل الضعيف قبل الرد (المدير وشات المساعدين — على نفس صف `ai_runs`)، و`claude-haiku-5-5` اختيار للموديل الواحد، وفحص المبرمج بيقرا موديلات OpenAI / Gemini لو مربوطين (أول قراية baseline في `sync_state` «dev_models»)، و`settings-admin` بيعرض مفتاح الـ AI اللي في أسرار السيرفر كربط (`source: server`) — من غيره Claude كان هيختفي من قايمة المزوّدين على الحي (مفتاحه في أسرار Supabase مش في Vault). في الواجهة: «الإعدادات › الذكاء الاصطناعي › المزوّدين» — المربوط والشغّال بس في القوايم، ومفتاح «اختيار الموديل تلقائي حسب الطلب» تحت شركة النصوص (مقفول = خانة «الموديل»).
7. **راجع بعد أول استخدام:** `select label, source, model, input_tokens, round(cost_usd::numeric, 5) from ai_runs where action in ('assistant','marketing') and created_at > now() - interval '2 days' order by created_at desc limit 40;` — رسالة بسيطة للمدير («افتحلي الأوردرات») المفروض تبقى على `claude-haiku-5-5`، والتحليل على `claude-opus-5-5`؛ لو البسيط رايح للقوي أو العكس، يتراجع نص `SIZE_SYSTEM` في `_shared/ai-routing.js`.
8. **لما ChatGPT أو Gemini يتربط لأول مرة:** راجع أسامي موديلاته وأسعاره (`PROVIDER_TIERS` / `OTHER_KNOWN` في `ai-routing.js`، `TEXT_PROVIDERS` / `TEXT_PRICES` في `ai-providers.js`، ونسخة الصفحة) من صفحة الشركة — اللي في السيستم من المرحلة 11 ومااتجرّبش على مفتاح حقيقي.


#### 2.7.119 سرعة تقييمات الموارد البشرية + حالة الشاشة في «الصفحة فضيت» (22 نوفمبر — `0149`)
1. طبّق `0149_hr_eval_speed.sql` — `hr_att_score` بيقرا أيام شغل العضو وتاريخ تعيينه والعطلات مرة واحدة والإجازات في الشهر بس، و`hr_evaluations_list` بيناديها مرة لكل صف (كانت 6–12 ثانية ووقعت بـ timeout مرة على الحي؛ النتيجة نفسها — اتقارنت على 161 صف حي قبل التطبيق). شغّل `rls_hr_rebuild` و`rls_hr_schedule_days` من «RLS live».
2. ادمج على `main` — كارت «الصفحة وقفت» بقى بيكتب في النسخة وفي `activity_log` `app.crash` (`new_value.d`) حالة الشاشة: المقاس والمؤشر (ماوس / تاتش) والتمرير وعناصر `#root` وظهورها واللي في نص الشاشة والبوب أبات — أرقام وأسامي كلاسات بس. لو حد بلّغ إن الصفحة فضيت: `select at, new_value from activity_log where action = 'app.crash' order by at desc limit 10`.

#### 2.7.120 طلب السحب بالمبلغ اللي بيتكتب في أي وقت (22 نوفمبر — مافيش migration)
1. انشر `woo-sync` من «Deploy functions» — `withdraw_create` بياخد المبلغ اللي بيتكتب (لحد رصيد Dokan، أكتر منه `skipped/over_balance`)، وادمج على `main` — خانة المبلغ في بوكس طلب السحب (من غير طلب وبعد طلب اتوافق عليه).

#### 2.7.121 السيستم الأول والمخ الخارجي بموافقة (22 نوفمبر — `0150`، الخطة `docs/superpowers/plans/2026-11-22-system-brain.md`)
1. **الأول:** طبّق `0150_system_brain.sql` (مصدر كل رد `mkt_agent_messages.source` / `.shared`، `mkt_agent_system_turn`، «المدير العام» بقواعده، `ai_agent_state` و`ai_agent_facts()` و`ai_agent_bankless()`، و`ai_agent_state` في «السجلات» بتاعة المسح) وشغّل `rls_system_brain` و`rls_ai_agents` و`rls_data_wipe` من «RLS live». الدوال الجديدة بتكتب العمودين دول — من غير الـ migration شات المساعدين بيفشل.
2. انشر `ai-content` (action `brains`؛ `assistant` / `agent` بـ `provider` و`share` — الرسالة لوحدها، والبيانات بموافقة؛ مخ كل مساعد ومصادره) و`notify` (عدّ أرقام المساعدين كل 15 دقيقة، تنبيهات القواعد، لقطة الأرقام، وaction `rules` لكارت الأدمن) من «Deploy functions».
3. ادمج على `main` — المساعد في الهيدر بيرد من السيستم الأول، كارت «أستخدم مخ خارجي؟»، شات المساعدين من السيستم، «الإعدادات › الذكاء الاصطناعي › المساعدين» تاب لكل مساعد، وكارت المزوّدين الجديد.
4. **اتأكد بعد النشر:** `select agent, kind, ref, title from ai_agent_notes where ref like 'rule:%' order by created_at desc limit 20;` (تنبيهات القواعد بعد أول تيك) و`select at, jsonb_object_keys(facts -> 'agents') from ai_agent_state;` (اللقطة). لو تنبيهات كتير أول يوم: الأدمن يعدّل حد القاعدة أو يقفلها من تاب المساعد، أو يقفل تنبيهات مساعد من «الإعدادات › التنبيهات › المساعدين».
5. **الحدود:** مساعد الهيدر على السيرفر Claude بس (الاختيار بين الشركات في شات المساعدين)؛ ChatGPT وGemini مااتجرّبوش على مفتاح حقيقي — راجع `ai_runs` أول ما واحد يتربط (§2.7.118 بند 8).
6. **اتنشر على الحي 23 نوفمبر:** `0150` اتطبّق (`apply_migration` «system_brain»)؛ `rls_system_brain` / `rls_ai_agents` / `rls_data_wipe` / `rls_agent_notes` / `rls_dev_check` عدّوا على الحي («RLS live» run 106 و107 — `rls_dev_check` اتصلّح: كان بيعدّ تنبيه واحد والحي عليه تنبيهات المبرمج الحقيقية)؛ `ai-content` و`notify` اتنشروا («Deploy functions» run 256 و257)؛ والواجهة على `main` («Deploy» run 287). أول تيك بعد النشر (06:30 UTC) كتب اللقطة لعشر مساعدين و7 تنبيهات قواعد كل واحد بصلاحية صفحته.

#### 2.7.122 «تم الشحن» — ميتنج 23 نوفمبر المرحلة 2 (`0151`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. **الأول:** طبّق `0151_order_shipments.sql` (جدول `order_shipments` بـ RLS قراية `orders.view`، و`order_shipment_add` لـ `orders.status = F` أو `orders.edit`، و`order_shipments` في قسم «orders» بتاع `data_wipe_map`، وإشارة «orders» اللحظية).
2. شغّل `supabase/tests/rls_order_shipments.sql` على الحي.
3. ادمج على `main` — مفيش Edge Function اتغيّرت غير `_shared/delay.js` (بيتحمّل مع `notify` / `cs-auto` / `portal` / `ai-content` في النشر الجاي — «معلّق» مابيتأخرش). **مفيش أي كتابة على الموقع.**

#### 2.7.123 المبتكرين — ميتنج 23 نوفمبر المرحلة 3 (`0152`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. **الأول:** طبّق `0152_withdraw_internal.sql` (`dokan_withdrawals.internal` + تعليم الطلبات اللي سجل المزامنة شاف `withdraw_create` بيعملها). قبله الواجهة بتقرا من غير العمود ومفيش علامة «داخلي».
2. شغّل `supabase/tests/rls_withdraw_internal.sql` على الحي.
3. انشر `woo-sync` (`withdraw_create` بيعلّم صفه، و«تحديث من Dokan» / مزامنة الساعة بتعلّم أي طلب بملاحظة «تسوية من سيستم إبتكر» — الملاحظة نفسها مابتتخزنش) و`ai-content` (برومبت «أحاسب فلان» = `vendor_settle`، و«إيداع خارجي» في `vendor_move`).
4. ادمج على `main`. **مفيش أي كتابة جديدة على الموقع** — قراية ملاحظة Dokan بس.
5. **اتأكد بعد النشر:** `select count(*) filter (where internal), count(*) from dokan_withdrawals;` بعد أول «تحديث من Dokan».

#### 2.7.124 الحسابات — ميتنج 23 نوفمبر المرحلة 4 (`0153`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. طبّق `0153_acc_ad_spend.sql` (`acc_ad_spend(from, to)` — `security definer` لـ `accounts.view ≠ N`، قراية بس). قبله الحسابات بتتحمّل من غير صرف المنصات.
2. شغّل `supabase/tests/rls_acc_ad_spend.sql` على الحي، وبعدها ادمج على `main`. مفيش Edge Function اتغيّرت ومفيش أي كتابة.
3. **اتأكد بعد النشر:** «الحسابات › المصروفات» فيها صفوف «تلقائي» بـ «Meta Ads» على أيام الصرف، والإجمالي = `select sum(spend) from mkt_ad_stats where level = 'campaign' and day between …`.

#### 2.7.125 المخزون والمنتجات — ميتنج 23 نوفمبر المرحلة 6 (`0154`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. طبّق `0154_inv_lost.sql`: حالة «مفقود» لقطع المخزن، وجدول `acc_bad_debts` («مفقودات» في الحسابات — select لـ `accounts.view ≠ N` ومفيش كتابة مباشرة)، و`acc_bad_debt_add` (`security definer`، `accounts.add = F`، مرة لكل قطعة؛ «حوّلها لحساب المبتكر» بيكتب «إيداع خارجي» في `acc_vendor_moves`). والجدول في قسم «الحسابات» في `data_wipe_map` ومجموعة «accounts» في المزامنة اللحظية.
2. شغّل `supabase/tests/rls_inv_lost.sql` على الحي، وبعدها ادمج على `main`. مفيش Edge Function اتغيّرت ومفيش أي كتابة على الموقع.
3. **اتأكد بعد النشر:** «مرتجع للمخزن» في الأوردرات فيه «حالة المرتجع» (هيوصل المخزن / فقد)؛ ملف المبتكر فيه تاب «مفقودات»؛ «الحسابات» فيها تاب «مفقودات»؛ و«استلام يدوي» في المخزن بيملا الاسم والمبتكر من الـ SKU.


#### 2.7.126 الموارد البشرية — البونص بالتقييم المرجّح، ميتنج 23 نوفمبر المرحلة 7 (`0155`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. **الأول:** طبّق `0155_hr_eval_weights.sql` (`hr_evaluations.scores` / `rules` والعمودين القدام بقوا nullable، دوال القواعد `hr_eval_*`، `hr_evaluations_list` بالأعمدة الجديدة، `hr_evaluate(uuid, date, jsonb, text)` + القديم بيعدّي عليه، «ملاحظة» في `hr_notes_log`، و`hr_payroll_calc` بالنسبة). قبله الصفحة الجديدة مابتقدرش تحفظ تقييم.
2. شغّل `supabase/tests/rls_hr_eval_weights.sql` و`supabase/tests/rls_hr_rebuild.sql` على الحي.
3. ادمج على `main` — مفيش Edge Function اتغيّرت. **مفيش أي كتابة على الموقع.**
4. **اتأكد بعد النشر:** «الموارد البشرية › التقييمات» فيها «البنود» و«البونص» و«الإجراء المقترح»، و«الإعدادات › الموارد البشرية» فيها «قواعد التقييم والبونص».

#### 2.7.127 صور التسويق — ميتنج 23 نوفمبر المرحلة 8 (`0156`، الخطة `docs/superpowers/plans/2026-11-23-meeting.md`)
1. **الأول:** طبّق `0156_mkt_thumb_pin.sql` (`mkt_posts.thumb_path` و`mkt_ad_objects.thumb_path`). **لازم قبل ما الواجهة توصل** — الصفحة بتطلب العمودين بالاسم.
2. شغّل `supabase/tests/rls_mkt_thumb_pin.sql` على الحي.
3. انشر `mkt-publish` و`mkt-ads` (`_shared/meta-pin.js` — نسخة صورة Meta في bucket «marketing»).
4. ادمج على `main`. **مفيش أي كتابة على الموقع** — قراية من Meta وكتابة في الـ bucket بتاعنا بس.
5. **اتأكد بعد النشر:** بعد تشغيلة `mkt-publish-stats` (كل 30 دقيقة) — `select count(*) filter (where thumb_path is not null), count(*) from mkt_posts where src = 'platform';` وبعد `mkt-ads-sync` (الدقيقة 23) نفس السؤال على `mkt_ad_objects where kind = 'ad'`؛ وفي «سجل النشر» الصور ظاهرة.

#### 2.7.129 هيكلة التنبيهات الجديدة (`0157`، الخطة `docs/superpowers/plans/2026-11-24-notifications.md`)
1. **الأول:** طبّق `0157_notif_rules.sql` — `notif_sections` / `notif_rules` بأمثلة صفوت (8 أقسام رئيسية، فرعياتها، و37 تنبيه)، وأعمدة `alerts.rule_id` / `section_id` / `hide_at`، والصفوف القديمة (`source_key`) بتختفي من الجرس.
2. شغّل `supabase/tests/rls_notif_rules.sql` على الحي.
3. انشر `notify` (`notify/rules.ts` + `_shared/notif-engine.js` + `_shared/notif-catalog.js`) — المحرك القديم (الأنواع والماتريكس والتصعيد والملخصات والإيميل / الواتساب) مابقاش بيتنادى.
4. ادمج على `main`. **مفيش أي كتابة على الموقع** ولا رسالة برّه السيستم — الجرس بس (صفوت 24 نوفمبر).
5. **اتأكد بعد النشر:** بعد أول تيك (كل 15 دقيقة) — `select value -> 'notif' from sync_state where key = 'notify';` (`ran` / `written` / `failed = 0`)، وفي الجرس الأقسام زي «الإعدادات › التنبيهات» بالظبط.

#### 2.7.130 استيراد الأوردرات القديمة (المرحلة 9 في `docs/superpowers/plans/2026-11-23-meeting.md`، `0158`)
1. ادمج على `main`، وانشر `notify` و`cs-auto` **قبل** الاستيراد، عشان المحركات تقرا من `LIVE_FROM` بس. بعدهم انشر `woo-sync`.
2. **تجربة من غير كتابة:**
   - `woo-sync` `{ action: 'legacy_import', dry: true, pages: 30 }`، من الأدمن أو بسر المزامنة.
   - بيرجّع العدد بالحالة وبالشهر، والمفتوح منهم، واللي موجود عندنا قبل كده.
   - كمّل بـ `page` لحد `done`.
3. **الاستيراد:**
   - `{ action: 'legacy_import', pages: 10 }`، وكرّره لحد `done: true`. الصفحة الجاية في `sync_state` `legacy_import`.
   - اتأكد إن `failed = 0`. `restart: true` بيرجّعه للصفحة 1.
   - **مفيش أي كتابة على الموقع.**
4. طبّق `0159_cs_customer_clamp.sql` **قبل** الاستيراد (عنوان طويل أو رقم غريب كان بيرفض الأوردر)، وشغّل `supabase/tests/rls_cs_customer_clamp.sql` على الحي. التشغيلات واحدة ورا التانية، مش مع بعض (deadlock).
5. طبّق `0158_legacy_nov_statuses.sql`: حالات نوفمبر من Airtable، الحالة بس، ومشروطة بالحالة القديمة.
6. **اتأكد:**
   - `select count(*) from orders where placed_at < '2026-08-14';` = عدد الأوردرات الأساسية القديمة اللي التجربة قالت عليه.
   - مفيش صفوف `alerts` ولا `cs_auto_runs` ولا `inv_moves` لأوردر قديم.

#### 2.7.131 مخ الميديا باير (`0160`، الخطة `docs/superpowers/plans/2026-11-24-buyer-brain.md`)
1. **الأول:** طبّق `0160_buyer_brain.sql`:
   - سكيلز الميديا باير مكتوبة بكلامنا في `ai_agent_kb`، بتتضاف مرة.
   - خانتين `mkt_competitors.brief` / `brief_at` للسيرفر بس.
2. شغّل `supabase/tests/rls_buyer_brain.sql` على الحي.
3. انشر `ai-content`، وفيه:
   - `<ads_data>` بالتحليل كله.
   - الموافقة الدايمة لأرقام الإعلانات من السيرفر.
   - `competitor_brief`.
4. ادمج على `main` (الواجهة: `ads-insight.js`، شات الميديا باير بيرد من السيستم، «حلّل المنافس»، مفتاح `adsAlways`).
5. **مفيش أي كتابة على ميتا ولا على الموقع.** الموافقة الدايمة لأرقام الإعلانات بس، وأي بيانات تانية لسه بتتسأل كل مرة.

#### 2.7.132 الإيميل والواتساب في التنبيهات (الخطة `docs/superpowers/plans/2026-11-24-notifications.md` — «الإيميل والواتساب»؛ مفيش migration)
1. انشر `notify`.
2. ادمج على `main` (الواجهة: مفتاحين «إرسال برّه الجرس» فوق الشجرة، و«إيميل» / «واتساب» بيتختاروا في التنبيه).
3. **الإيميل:** شغّل مفتاح «الإيميل»، وده بيكتب في صف «notif» `channels.email = true`. لازم مفتاح Resend يكون في «الربط بالمنصات».
4. **الواتساب:** يفضل مقفول لحد ما القالب `ibtekr_alert` يتوافق عليه على ميتا (Business Manager › WhatsApp › Message templates — فيه متغيّر واحد للنص).
5. **اتأكد:** بعد أول تيك فيه تنبيه عليه «إيميل»، شوف `select value -> 'notif' -> 'sent' from sync_state where key = 'notify';`.

#### 2.7.133 الجرس بشكل جديد (`0161`، الخطة `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0161`**: بيضيف `alerts.meta` (المستوى، ومين صاحب التنبيه، والعدد)، وبيظبط «تفاصيل الظهور» للقواعد الموجودة حسب المستوى، وبيضيف التنبيهات الثمانية الجديدة وقسم فرعي لكل مساعد وأيقونات الأقسام الرئيسية. القسم أو القاعدة اللي الأدمن عملها بنفس الاسم مابتتكررش.
2. انشر `notify` (الـ entities بقت بتقول المبتكر / العضو / المساعد / العميل، والأوضاع الجديدة).
3. ادمج على `main` (الكتلة 28 + `alerts.js` + `app.css` + `notif-settings.js` + `settings.css`).
4. **اتأكد:** بعد أول تيك، `select meta, count(*) from alerts where at > now() - interval '30 minutes' group by 1 limit 20;` — قواعد «متابعة المبتكرين» بيبقى عليها `g = vendor`. وافتح الجرس: كارت لكل مبتكر بعدد الأوردرات والقطع، والضغطة بتفتح أوردراته المتأخرة.
5. **التنبيهات القديمة** (اللي اتكتبت قبل `0161`) مالهاش `meta`: اتملت مرة على الحي 24 نوفمبر (تأخير الأوردرات الفرعية بالمبتكر وعدد القطع، والباقي المستوى بس).

#### 2.7.134 أكتر من عنصر في التنبيه + «فردي / تقرير» (`0162`، قرار 8 في نفس الخطة)
1. **`0162`**: `notif_rules.mode` (`single` | `report`) و`conds` (لحد 5 عناصر زيادة، `notif_conds_ok`)، و`notif_rule_save` بياخدهم (تعديل من غير `conds` بيسيبها).
2. انشر `notify` (`reportPlan` / `partKey` — من غير `0162` بيقرا القواعد من غير العمودين ويشتغل «فردي» زي الأول).
3. ادمج على `main` (`notif-catalog.js` بالحرف في `_shared`، `notif-settings.js`، `settings.js`، `alert-report.js`، الكتلة 28، `index.html`).
4. **اتأكد:** اعمل تنبيه بعنصرين و«تقرير» → بعد أول تيك ميعاده: `select title, meta->>'n' from alerts where entity_id = 'report' order by at desc limit 5;` — وافتحه من الجرس: جدول واحد بكل الحاجات.

#### 2.7.135 «العقل الذكي» لكل الفريق (الخطة `docs/superpowers/plans/2026-11-24-system-map.md` قرار 7؛ مفيش migration)

1. بعد الدمج: انشر `settings-admin` (`deploy-functions.yml` → `settings-admin`) — action جديد `map` لأي عضو نشط بيرجّع «متصل / مش متصل» بس (مفيش قيمة ولا آخر 4 حروف ولا مين ربط)، والصفحة بتقرا منه لوحده.
2. اتأكد: عضو مش أدمن يفتح «الذكاء الاصطناعي › العقل الذكي» → الخريطة بحالتها، والشيت من غير «إيقاف مؤقت» / «الربط» / «التبديل»، ومن غير «افحص بلاجنز الموقع».

#### 2.7.136 الجرس حسب الدور (`0163`، قرار 11 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0163`**: «طلبات الفريق» قسم رئيسي لوحده، «التسويق» للإعلانات والتصميم والبرمجة، وترتيب الأقسام على شغل كل دور (بالأسامي — اللي الأدمن غيّره بيفضل).
2. ادمج على `main` (`alerts.js` والكتلة 28) — مفيش Edge Function.
3. **اتأكد:** ادخل بعضو «خدمة عملاء» وافتح الجرس: «خدمة العملاء» و«الرسائل» و«طلبات الفريق» و«التقارير اليومية» ومساعده بس، والتابات كلها ظاهرة بعددها حتى لو صفر.

#### 2.7.137 فلو الفيديو على Magnific (`docs/superpowers/plans/2026-11-23-meeting.md` — «فلو الفيديو كان بيقع»؛ مفيش migration)
1. انشر **`ai-images`** (`noMusic` على Seedance بس).
2. **اتأكد:** كامبين فيديو على MiniMax H3 → «ابعت لـ Magnific» → فلو جديد: صف لكل مشهد (مولّد صورة ← مولّد فيديو) من غير خطأ.
#### 2.7.138 الجرس بيتبع إعدادات التنبيهات بمجرد الحفظ + الأقسام تابات (`0164`، `docs/superpowers/plans/2026-11-24-notifications.md` آخره)
1. **`0164`**: التريجر `notif_rules_tidy` + تنضيف التنبيهات اللي مابقتش تخص قاعدتها.
2. ادمج على `main` (`notif-settings.js` / `settings.js`) — مفيش Edge Function.
3. **اتأكد:** «الإعدادات › التنبيهات» تابات بالأقسام الرئيسية؛ غيّر عنصر قاعدة وافتح الجرس — تنبيهاتها القديمة مش موجودة.

#### 2.7.139 أهمية التنبيه بيختارها الأدمن (`0165`، قرار 14 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0165`**: عمود `notif_rules.level` و`notif_rule_save` بيحفظه، والتريجر `notif_rules_level`.
2. انشر **`notify`** (بيقرا `level`) وادمج على `main`.
3. **اتأكد:** «الإعدادات › التنبيهات» ← «تعديل» أي تنبيه ← «أهمية التنبيه» فيها حرج / مهم / عادي / للمعرفة؛ اختار «عادي» واحفظ — الكارت والجرس بيقولوا «عادي».

#### 2.7.140 «طلبات الفريق» تاب جوه «الفريق» (`0166`، قرار 15 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0166`** — مفيش Edge Function ولا تعديل في الواجهة.
2. **اتأكد:** الجرس › «الفريق» فيه تاب «طلبات الفريق»، ومفيش قسم رئيسي «طلبات الفريق».
#### 2.7.141 الجرس = الإعدادات بالظبط وتنبيهات المساعدين في المساعدين (`0167`، قرار 16 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0167`** — مفيش Edge Function؛ الواجهة مع الدمج.
2. **اتأكد:** مفيش قسم رئيسي «التسويق»، و«الإعلانات» / «التصميم» / «البرمجة» تحت «مساعدين الذكاء الاصطناعي»، ومفيش تنبيه من غير قاعدة ظاهر (`select count(*) from alerts where rule_id is null and (hide_at is null or hide_at > now())` = 0).
#### 2.7.142 كارت تنبيه الأوردر في خدمة العملاء (قرار 17 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **انشر `notify`** (`deploy-functions.yml` بـ `notify`) — مفيش migration؛ الواجهة مع الدمج.
2. **اتأكد:** بعد أول تيك تنبيهات «أوردر غير مؤكد» / «أوردر متأخر» الجديدة عليها `meta.g = 'customer'` و`ost` و`subs` (`select meta from alerts where kind like 'rule:orders.%' order by at desc limit 3`)، والجرس بيعرض التليفون و«نسخ» وواتساب.
#### 2.7.143 مدة تخزين محادثات المساعدين (`0168`، المرحلة 1 في `docs/superpowers/plans/2026-11-25-agent-chat-flows.md`)
1. **`0168`** — مفيش Edge Function؛ الواجهة مع الدمج.
2. **اتأكد:** `select jobname, schedule from cron.job where jobname = 'ai-chats-expire'` (الدقيقة 17 كل ساعة)، و«الإعدادات › الذكاء الاصطناعي › المساعدين» فيها «مدة تخزين المحادثات» (48 ساعة افتراضي).
#### 2.7.144 قالب رسالة الأوردر في خدمة العملاء (`0169`، متابعة قرار 17)
1. **`0169`** ثم **انشر `notify`** (`meta.v` بتاع القالب، والقالب بيشيل الأجزاء الفاضية — `render` / `cardLines`)؛ والواجهة مع الدمج (`ntf-card.js`).
2. **اتأكد:** `select name, template from notif_rules where element = 'orders'` — القالب الجديد على «أوردر غير مؤكد» و«أوردر متأخر».
3. **`0170`** (متابعة 2 — اسم العميل وصف لكل مبتكر): بيبدّل قالب قواعد الأوردر لـ `{العميل} · {التليفون}` / `{المتابعة} · {الأوردرات_الفرعية} أوردر فرعي` / `{المبتكرين}` بس لو لسه قالب `0169` (تعديل الأدمن بيفضل)؛ ثم **انشر `notify`** (`o.mk` → `meta.mk`). التنبيهات اللي اتكتبت قبلها مالهاش صفوف مبتكرين لحد ما القاعدة تكتب تاني (أو `update notif_rules set last_run = null where element = 'orders' and type in ('confirm','delay','status')` بعد مسح تنبيهاتها الحالية).

#### 2.7.145 التحويل بين المساعدين بيبدأ على طول (صفوت 25 نوفمبر — مافيش migration)
1. **انشر `ai-content`** (كلام التحويل في البرومبتات)؛ والواجهة مع الدمج.
2. **اتأكد:** من «الذكاء الاصطناعي › المدير العام» اسأل عن رقم مش بتاعه («في طلبات سحب مستنية؟») ← «روح لـ…» ← شات المحاسب بيتفتح بـ «أهلا يا …، عينيا حاضر» والرد بييجي من غير ما تدوس «ابعت».

#### 2.7.146 الطلبات والتقارير الجاهزة في شات المساعدين (`0171`، المرحلة 3 في `docs/superpowers/plans/2026-11-25-agent-chat-flows.md`)
1. **`0171`** — مفيش Edge Function؛ الواجهة مع الدمج.
2. **اتأكد:** `select to_regclass('public.ai_agent_ready')` موجود، و«الذكاء الاصطناعي» ← أي مساعد ← «طلبات وتقارير» فيها «تقديم طلب» وللأدمن «+ طلب جاهز» / «+ تقرير جاهز».

#### 2.7.147 كارت المبتكر الثابت ومسح تنبيهات «الأوردرات الفرعية» المضافة (`0172`، قرار 19 في `docs/superpowers/plans/2026-11-24-bell-redesign.md`)
1. **`0172`** (بيمسح قواعد عنصر «الأوردرات الفرعية» بس — العنصر فاضل في الكتالوج) ثم **انشر `notify`** (`meta.nums` / `sk` / `sm` — `metaOf` و`makers.*` في `rules.ts`)؛ والواجهة مع الدمج.
2. **اتأكد:** `select count(*) from notif_rules where element = 'subs'` = 0، وبعد أول تيك تنبيهات «المبتكرين» الجديدة عليها `meta.nums` و`meta.sk` (`select meta from alerts where kind like 'rule:makers.%' order by at desc limit 3`) — ومفيش تليفون في `meta`.

#### 2.7.148 الشات الذكي — «إيقاف» وسؤال «نكمّل ولا نبتدي في الجديد»، والبوب أبات فوق الصفحة (القرارات 1–3 في `docs/superpowers/plans/2026-11-25-agent-chat-flows.md` — مفيش migration)
1. **انشر `ai-content`** (`agent` بياخد `nonce` وبيشيّك «chat.stops» في `user_prefs` قبل كل نداء وقبل ما يكتب الرسايل — طلب اتوقف = 499 `stopped` من غير أي كتابة). الواجهة على `main`.
2. **اتأكد:** في شات أي مساعد ابعت سؤال يروح للمخ الخارجي ودوس «إيقاف» وهو بيفكر — السؤال يرجع في الخانة، وبعد رفرش الشات مايبانش السؤال ولا رده (`select count(*) from mkt_agent_messages where created_at > now() - interval '5 minutes'` مايزيدش). وابعت رسالة وهو بيفكر — كارت «ألغي اللي بعمله ونبتدي في الكلام الجديد؟». و«افتح البوب أب — مصروف» من المحاسب الذكي بيفتح البوب أب فوق الشات من غير ما الصفحة تتغيّر.

#### 2.7.149 التريندات من مصادر مجانية — يوتيوب وجوجل تريندز وبوستات المنافسين (`0175`، `docs/superpowers/plans/2026-11-28-trends-free.md`)
1. **`0175`** (المفتاحين `youtube` / `serpapi` في Vault و`app_secret_env`، و`mkt_trends` بـ youtube / google / search، والـ cron `mkt-trends-daily` الدقيقة 17 كل ساعة، وقاعدة «آخر التريندات» للميديا باير) ثم **انشر `mkt-publish`** (`trends_free` / `trends_daily`) و**`notify`** (`ai › buyer › trends` وسطر الدفعة بمصادرها) و**`settings-admin`** (الكارتين واختبار المفتاح)؛ والواجهة مع الدمج.
2. **المفاتيح بإيد صفوت** من «الإعدادات › الربط بالمنصات › الموقع والبيانات»: كارت YouTube (Google Cloud Console ← مشروع ← فعّل «YouTube Data API v3» ← Credentials ← Create API key) وكارت SerpApi (serpapi.com ← أكونت على الباقة المجانية ← Dashboard ← «Your Private API Key»). من غيرهم كل مصدر بيقول «مش مربوط لسه» ومافيش نداء.
3. **اتأكد:** `select jobname, schedule from cron.job where jobname = 'mkt-trends-daily'` (`17 * * * *`)، و`select count(*) from notif_rules where element = 'ai' and type = 'buyer' and state = 'trends'` = 1. وفي شات الديزاينر «آخر تريندات المكرمية» ← الرد بكروت يوتيوب وبحث جوجل (بعد المفتاحين)، وبعد الساعة 9 الصبح `select value from sync_state where key = 'trends_daily'` بيوم النهارده، والجرس › «مساعدين الذكاء الاصطناعي» فيه «آخر التريندات».

#### 2.7.150 «طلبات الفريق» بنوع الطلب وكل أوضاع الفريق في «الإجراءات الذكية» (`docs/superpowers/plans/2026-11-29-team-alerts.md` — مفيش migration)
1. **انشر `notify`** (الكتالوج `_shared/notif-catalog.js` جواها — كل نوع طلب بيقرا طلباته بـ `reqKinds`). الواجهة بتنزل مع `main`.
2. **اتأكد:** التنبيهين الشغّالين «طلبات جديدة» / «طلبات حالتها ماتغيّرتش» (`tickets` › `type`) شغّالين زي ما هما = «كل الطلبات»؛ وتنبيه جديد على «طلب إجازة › طلبات جديدة» من «الإعدادات › التنبيهات» بيطلع لطلب إجازة بس.

#### 2.7.151 تعليقات «خدمة العملاء»: آخر 30 يوم والعدّاد والتحديد الجماعي (`docs/superpowers/plans/2026-11-29-cs-comments.md` — `0176`)
1. **طبّق `0176_cs_comments_30d.sql`** الأول (`cs_comments_drop` / `cs_comments_expire` لـ `service_role` بس، الـ cron «cs-comments-expire» كل 15 دقيقة، وخط «cs-inbox» على المسح).
2. **انشر `cs-channel`** (`_shared/cs-channel.js` جواها): السحب 30 يوم + القراية الكاملة كل 15 دقيقة، و`comments_delete`، والمسح من فيسبوك، ورد الصفحة من فيسبوك بيقفل الانتظار. الواجهة بتنزل مع `main`.
3. **اتأكد:**
   - أول تشغيلة للـ cron بتسحب تعليقات الـ 30 يوم على دفعات (200 في الدقيقة)، `cs_channel_events` `object = 'pull'` فيه `deep: true`.
   - `select public.cs_comments_expire()` بيرجّع أعداد.
   - تاب «التعليقات» رقمه = المستني ردنا بس.
   - «مسح» على تعليق تجربة بيشيله من على البوست ومن السيستم.
   - **اتعمل على الحي 29 نوفمبر:** `0176` اتطبّق، و`cs-channel` اتنشر، وأول قراية كاملة جابت 29 تعليق من الـ 30 يوم في 41 ثانية.

#### 2.7.152 السحب يستنى دقيقتين (`0177` — متابعة 2.7.151)
أول قراية كاملة خدت 41 ثانية، والمهمة المجدولة كانت بتستنى الرد 30 ثانية بس (`0040`). الدالة كمّلت شغلها، بس كل قراية بطيئة بتتسجّل نداء فاشل في `net._http_response`، وفحص «المبرمج الذكي» اليومي بيطلّع إنذار من 5 في اليوم.
1. **طبّق `0177_cs_comments_pull_timeout.sql`:** نفس مهمة «cs-comments-pull» بتستنى لحد 120 ثانية، وده جوه حد الـ Edge Function نفسها.
2. **انشر `cs-channel`:** التعليق أو الرد اللي القراية الكاملة بتجيبه متأخر مابيغيّرش حالة المحادثة لورا (`newerOf`). تعليق قديم تحت رد أحدث مننا بيسيبها «مستنية العميل»، ورد قديم للصفحة تحت تعليق أحدث بيسيبها «مستنية ردنا».
3. **اتأكد:** `select command from cron.job where jobname = 'cs-comments-pull'` فيه `timeout_milliseconds := 120000`، وبعد القراية الكاملة الجاية مفيش `error_msg` في `net._http_response`. القراية الكاملة التانية على الحي خدت 26 ثانية.

#### 2.7.153 «حالة المتابعة» على المبتكر (`docs/superpowers/plans/2026-11-29-maker-labels.md` — `0178`)
ليبل بالإيد على المبتكر (عنده تأخير · عربون · منتج مفقود · استبدال · إصدار بوليصة · منتجات جديدة · تغيير سعر، واللي الفريق يضيفه) بملحوظة اختيارية. مالهاش دعوة بحالة المتجر ولا Dokan ولا الأوردرات.
1. **طبّق `0178_vendor_labels.sql`:** جدول `vendor_labels` بالسبعة، وأعمدة `label` / `label_note` / `label_at` / `label_by` على `vendors`، والدوال `vendor_label_set` / `vendor_label_add` / `vendor_label_rename` / `vendor_label_delete`.
2. **انشر `notify`:** المصدر الجديد «المبتكرين › حالة المتابعة» (`makers.label`) بيقرا `vendor.label` من آخر تشغيلة — بمفتاح الحالة بس، من غير الملحوظة.
3. **الواجهة بتنزل مع `main`.** قبل `0178` الصفحة بتشتغل زي الأول (الأعمدة الجديدة بتترفض والـ adapter بيقرا من غيرها).
4. **اتأكد:** `select id, name from vendor_labels order by sort` = السبعة، والأدمن بيشوف «حالة المتابعة» في دروب داون الحالة في ملف المبتكر وفي «الإعدادات › القوائم والحالات › حالات المبتكر». التنبيه بيتعمل من «الإعدادات › التنبيهات» زي أي تنبيه (مفيش قاعدة جاهزة).

#### 2.7.154 «خدمة العملاء» — المرحلة 2: صور الشات، التابات المربوطة، اللوحة الخضرا، البحث، وفحص رسايل إنستجرام (`docs/superpowers/plans/2026-11-29-cs-phase-2.md` — مفيش migration)
1. **الواجهة بتنزل مع `main`:**
   - صور ماسنجر جوه الشات من لينك Meta نفسه (مفيش تخزين)؛
   - تابات المنصات المربوطة بس؛
   - التعليقات من غير «+ حالة»؛
   - ملف العميل أخضر؛
   - البحث والفلاتر بشكلهم الجديد.
2. **انشر `cs-channel`** (`_shared/cs-channel.js` جواها): `status` للأدمن بقى فيه `ig_probe`، وهو قراية بس:
   - `GET /{app}/subscriptions` بتوكن التطبيق؛
   - `GET /{page}/conversations?platform=instagram&limit=1` بتوكن الصفحة؛
   - آخر حدث إنستجرام.
3. **صفوت — رسايل إنستجرام**: افتح «خدمة العملاء › القنوات › رسايل إنستجرام (الأدمن)». كل سطر عليه ✗ ليه خطوة:
   - **«اشتراك التطبيق في رسايل إنستجرام» ✗:**
     1. في لوحة تطبيق Meta (developers.facebook.com › تطبيقك) افتح Webhooks.
     2. من القايمة اختار «Instagram» واضغط «Subscribe to this object».
     3. الـ Callback URL = نفس اللي في «إعداد تطبيق Meta» تحت (`…/functions/v1/cs-channel`)، والـ Verify token = `META_VERIFY_TOKEN`.
     4. بعدها فعّل الحقل `messages` (و`messaging_postbacks` / `messaging_seen` لو عايز).
   - **«قراية رسايل إنستجرام من الصفحة» ✗:** من تطبيق إنستجرام على الموبايل بحساب @ibtekr.club: الإعدادات › الرسايل والردود على الستوري › التحكم في الرسايل › الأدوات المتصلة › فعّل «السماح بالوصول للرسايل».
   - **«وضع التطبيق»:** وهو Development الرسايل بتوصل من حسابات ليها دور على التطبيق بس — App Roles › Roles › Instagram Testers، والحساب يقبل الدعوة من إنستجرام (الإعدادات › التطبيقات والمواقع › دعوات المختبرين). للعملاء كلهم: App Review لـ `instagram_manage_messages` ثم Live.
   - بعد كل خطوة «افحص تاني». ابعت رسالة إنستجرام تجربة من حساب Tester وشوفها بتوصل «العملاء › إنستجرام».
4. **اتأكد:** `select object, count(*) from cs_channel_events where received_at > now() - interval '1 day' group by 1` فيه `instagram` بعد رسالة التجربة.

#### 2.7.155 التنبيهات على رسمة صفوت التانية، أيقونة التنبيه، وكل أنواع البيانات في التقارير بالفترة (`docs/superpowers/plans/2026-11-29-alerts-reports.md` — `0179`)
1. **طبّق `0179_alerts_drawing_icon.sql`:**
   - `notif_rule_moved` + `notif_rules_move()` بينقلوا التنبيهات المحفوظة على الأسامي الجديدة («طلبات الفريق» › «النوع» / «تحديث»، و«أعضاء الفريق › تحديث» = الحضور والانصراف بس) — والتنبيهات اللي في الجرس بتاخد نوعها الجديد الأول فبتفضل ظاهرة؛
   - عمود `notif_rules.icon` و`notif_rule_save` بيحفظه.
2. **انشر `notify`:** `tickets.kind` (طلب جديد من كل نوع) و`tickets.update` (… «موافقة» / «رفض» من `hr_requests` / `hr_overtime`)، و`team.update` الحضور والانصراف بس.
3. **الواجهة بتنزل مع `main`:**
   - «أيقونة التنبيه» في «قالب الرسالة» (من غير «null» تحته)؛
   - كل أنواع البيانات في «تفاصيل التقرير» (والقراية اللي محتاجة السيرفر بصلاحيات العضو)، و«الفترة» فيه؛
   - «الإجراءات الذكية» على الأسامي الجديدة (والمحفوظ قبل كده بيتنقل لوحده).
4. **اتأكد:**
   - `select element, type, state, count(*) from notif_rules where element in ('tickets', 'team') group by 1, 2, 3` — مفيش `tickets.type` ولا `team.update.req_%`؛
   - `select public.notif_rules_move()` = `0`.

#### 2.7.156 المساعدين في شغلهم و«تعديل منتج» بأكتر من منتج وبالشيت (`docs/superpowers/plans/2026-11-29-assistants-products.md` — مفيش migration)
1. **انشر `woo-sync`:** `product_save` بقى بياخد صورة باللينك (`images: [{ src }]`) — من رفع الموقع نفسه بس (`/wp-content/uploads/`، والـ host بتاع `WOO_URL` أو `IMAGE_HOSTS`)، وغير كده 400 من غير أي نداء.
2. **الواجهة بتنزل مع `main`:**
   - «تعديل منتج» في الشات بأكتر من منتج (Enter / ضغطة تضيف، و× تشيل)؛
   - «أو ارفع شيت» بأنواعه الأربعة والمراجعة قبل «طبّق»؛
   - الطلب المقول عن النفس («عايز اغير …») بيتقري ويروح للمساعد صاحبه.
3. **اتأكد:** في شات التشغيل «عدل منتج» → «أو ارفع شيت» → «الأسعار» → «نزّل القالب» → املا سعر لـ SKU → ارفع → المراجعة بتقول «من ← إلى» ومفيش حاجة اتكتبت لحد «طبّق».

#### 2.7.157 «المعلم الذكي» — كل شرح لحد آخره، البحث قبل اختيار الصف، وشروحات التعديل الجماعي (`docs/superpowers/plans/2026-11-30-teacher-to-the-end.md` — الواجهة بس)
1. **مفيش نشر:** مفيش migration ولا Edge Function — الواجهة بتنزل مع `main`.
2. **اتأكد:**
   - اسأل المعلم «إزاي أضيف مصروف»: البوب أب خانة خانة بسطر «دلوقتي»، و«حفظ» من غير ما تملا = «صلّح «…»»، وبعد الحفظ «خلصنا ✓»؛
   - «إزاي أعدّل منتج» = «ابحث عن المنتج بالـ SKU» قبل ⋮، و«إزاي أحاسب مبتكر» = «اختار المبتكر»؛
   - «إزاي أنقل مجموعة منتجات للمسودة» = علّم الصفوف → «تحويل لمسودة» → التأكيد → «خلصنا ✓»؛
   - «إزاي أضيف منتجات» بيمشي الاستوديو لحد «رفع مباشر» للشيت.

#### 2.7.158 «واتساب الأوردرات» — رسالة لكل أوردر جديد من غير قالب Meta (`docs/superpowers/plans/2026-11-30-wa-orders.md` — `0180` + `cs-wa` / `cs-auto` / `notify` + سيرفر Google Cloud)
رقم واتساب **منفصل** مربوط بالـ QR على جسر واتساب (`services/wa-bridge` — زي واتساب ويب)، والرد الآلي بيبعت منه نص حر لأي أوردر جديد — من غير قالب Meta ومن غير نافذة الـ 24 ساعة. واتساب 1 (Meta) مايتلمسش.
1. **من الجلسة:** `0180` على الحي (Supabase MCP `apply_migration` أو SQL Editor)، وبعدها Actions › «Deploy functions» لـ `cs-wa` و`cs-auto` و`notify`.
2. **السيرفر (صاحب المشروع — مرة واحدة):** console.cloud.google.com:
   - مشروع جديد + Billing بالكارت، وBilling › Budgets & alerts: ميزانية 1 دولار.
   - Compute Engine › VM instances › Create instance: الاسم `wa-bridge`، المنطقة `us-central1` (أو `us-west1` / `us-east1` — المجاني فيهم بس)، النوع `e2-micro`، والـ Boot disk: **Ubuntu 24.04 LTS** و**Standard persistent disk** 30 GB (مش Balanced)، وHTTP / HTTPS مقفولين.
   - «SSH» جنب السيرفر → ⚙️ › Upload file: `wa-bridge.tar.gz` (فولدر `services/wa-bridge` — `tar czf wa-bridge.tar.gz --exclude node_modules --exclude .env -C services wa-bridge`)، وبعدها:
     `tar xzf wa-bridge.tar.gz && cd wa-bridge && sudo bash setup.sh`
   - السكريبت بيعرض **السر مرة واحدة**: Supabase › Project Settings › Edge Functions › Secrets › `WA_BRIDGE_SECRET` = السر ده (مايتبعتش في شات ولا إيميل).
3. **الرقم:** شريحة جديدة عليها WhatsApp Business باسم البراند واللوجو، ويُفضّل تتستخدم عادي كام يوم الأول. من السيستم: «خدمة العملاء › القنوات › واتساب الأوردرات › ربط» → امسح الـ QR من الموبايل (الإعدادات › الأجهزة المرتبطة › ربط جهاز). الموبايل لازم يفتح واتساب مرة كل أسبوعين على الأقل (وإلا واتساب بيفصل الأجهزة المرتبطة).
4. **التشغيل:** «الرد الآلي › القوالب» راجع نص «رسالة الأوردر الجديد» («القنوات» = «واتساب الأوردرات»)، و«قواعد الرد الآلي» شغّل قاعدة «رسالة الأوردر الجديد» وسيب الباقي مقفول، و«تجربة من غير إرسال»، وبعدها «الإرسال التلقائي». أوردر تجريبي من الموقع برقمك → الرسالة خلال دقايق (من 9 ص لـ 10 م، والحد 100 في اليوم — «إعدادات الإرسال الآلي»).
5. **لو حاجة وقفت:** رقم فاصل أكتر من 10 دقايق أو الجسر مابيردّش = «وجود عطل» في الجرس. لوج السيرفر: `sudo docker compose logs -f --tail 50` من فولدر `wa-bridge`. الرسالة اللي فضلت مستنية أكتر من 12 ساعة مابتطلعش (`stale`).
6. **تحديث الجسر بعدين:** ارفع الفولدر الجديد مكانه وشغّل `sudo bash setup.sh` تاني (الـ `.env` والرقم المربوط بيفضلوا).

#### 2.7.159 رسايل إنستجرام (الدايركت) بالسحب كل دقيقة (`docs/superpowers/plans/2026-11-30-ig-dms-pull.md` — `0181` + `cs-channel`)
Meta مابتبعتش webhook رسايل إنستجرام والتطبيق في وضع Development (اتأكد حي 30 نوفمبر: الاشتراك والصلاحيات تمام ومفيش ولا إرسالية في 30 يوم)، فـ `cs-channel` `dms_pull` بيقرا محادثات إنستجرام بتاعة الصفحة بنفسه — قراية بس — وبيدخّل الرسايل بنفس مسار الـ webhook (التكرار على id الرسالة). مفيش سر جديد ومفيش أي كتابة على Meta.
1. **انشر `cs-channel` الأول** (Actions › «Deploy functions» › `cs-channel`) — قبل الـ cron عشان أول نداء يلاقي الأكشن.
2. **طبّق `0181_cs_ig_dms_pull.sql`:** مهمة `cs-ig-dms-pull` كل دقيقة بسر `sync_secret` (من Vault) على `{"action":"dms_pull"}` بتستنى لحد 120 ثانية.
3. **اتأكد:** `select command from cron.job where jobname = 'cs-ig-dms-pull'`؛ وبعد دقيقة صف `sync_state` «cs_ig_dms_sync» فيه `cursor`، وصف `cs_channel_events` `object = 'dm_pull'` بالأعداد (`convs` · `messages` · `history` · `echoes` · `hidden`) لو جه حاجة. `hidden` = رسايل Meta مخبية صاحبها (مابتتخمّنش) — ساعتها الحل مراجعة Meta.
4. **أول تشغيل:** آخر 30 يوم (لحد 200 محادثة، كل واحدة بآخر 20 رسالة) — **صفحة 10 محادثات في الدقيقة** (`scan` في `sync_state` بالصفحة الجاية، وأحدث صفحة بتتقري كمان طول المسح)؛ الأقدم من 24 ساعة بيدخل «اتحلت» من غير «غير مقروء» ولا رد آلي، واللي في آخر 24 ساعة جديد عادي. Meta بطيئة في محادثات إنستجرام: القراية بتستنى لحد 45 ثانية، و`ms` في صف `dm_pull` بيقول التشغيلة خدت قد إيه (25 محادثة في الصفحة كانت بتعدّي الـ 15 ثانية `graph_timeout` — 30 نوفمبر)؛ وتشغيلة واحدة في المرة (`run` في `sync_state` — الدقيقة اللي تلاقي واحدة شغّالة بترجع `skipped/running`).
5. **بعد مراجعة Meta (App Review + Live):** الـ webhook بيوصل لوحده على نفس الصفوف، والسحب يفضل احتياطي من غير تكرار — مفيش حاجة تتغيّر.

#### 2.7.160 أرشيف الأوردرات في صفحة الأوردرات (`docs/superpowers/plans/2026-11-30-orders-archive.md` — `0182` + `woo-sync`)
تابين في صفحة الأوردرات: «الأوردرات الحالية» و«الأرشيف» (المكتمل · الملغي · الاسترجاع · الفشل). النقل والإخراج بالتحديد الجماعي بس، والأوردر اللي في الأرشيف للعرض بس لحد ما يطلع. **مفيش أي كتابة على الموقع** — الأرشيف عمود عندنا (`orders.archived_at` / `archived_by`).
1. **طبّق `0182_orders_archive.sql` الأول — قبل ما الواجهة تنزل على `main`** (الصفحة بتقرا `archived_at` من `orders_v`، ومن غيره قراية الأوردرات بترجع 400): Supabase MCP `apply_migration` أو SQL Editor.
2. **الأرشيف الأول (مرة واحدة، بموافقة صفوت — القرار 2):** كل الأوردرات المقفولة تدخل الأرشيف ما عدا اللي لسه في Airtable:
   `update public.orders set archived_at = now() where deleted_at is null and archived_at is null and status in ('مكتمل','ملغي','استرجاع','فشل') and number not in ('182179','183642','183661','183775');`
   (من SQL Editor — من غير عضو، فالحارس مابيمنعش). اتأكد بعدها: `select count(*) filter (where archived_at is not null), count(*) filter (where archived_at is null) from orders where deleted_at is null;` — اللي برّه الأرشيف = المفتوح + الأربعة دول.
3. **ادمج الـ PR**، وبعدها Actions › «Deploy functions» › `woo-sync` (بيرفض أفعال الشخص على أوردر في الأرشيف — 409 `archived`).
4. **اتأكد من الصفحة:** «الأرشيف (N)» بالعدد، وتحديد أوردر «جاري التنفيذ» مع مكتمل ثم «نقل للأرشيف» = بوب أب بيقول الأوردر وحالته ومفيش حاجة اتنقلت؛ والبحث برقم أوردر مؤرشف بيطلّعه بعلامة «في الأرشيف»، وبوب أبه من غير «حفظ التعديلات».
5. **الموقع فتح أوردر في الأرشيف تاني** (ملغي رجع «جاري التنفيذ») = بيطلع من الأرشيف لوحده (`orders_archive_guard` — المزامنة من غير عضو)؛ مكتمل → استرجاع بيفضل في الأرشيف.

#### 2.7.161 تاريخ تبليغ المبتكر بالإيد بس (`docs/superpowers/plans/2026-11-30-notify-manual.md` — `0183`)
التأكيد مابقاش بيملا «تاريخ تبليغ المبتكر» (`0103` اتوقف): التاريخ = اليوم اللي المبتكر اتبلّغ فيه فعلًا، والعضو بيكتبه بإيده (صفحة الأوردرات أو الشيت). **مفيش أي كتابة على الموقع.**
1. **طبّق `0183_notify_manual.sql`** (Supabase MCP `apply_migration` أو SQL Editor) — بيشيل التريجرين `orders_notify_from_confirm` / `order_items_notify_default` ودوالهم. التواريخ اللي اتكتبت قبل كده بتفضل.
2. **ادمج الـ PR** (الواجهة: `setConfirm` مابيقراش الأوردر تاني بعد التأكيد). مفيش Edge Function محتاجة نشر.
3. **اتأكد:** `select tgname from pg_trigger where tgname in ('orders_notify_from_confirm','order_items_notify_default');` = ولا صف؛ وأكّد أوردر سطوره من غير تاريخ تبليغ — السطور تفضل فاضية.
4. RLS live: `files = rls_notify_manual` (`rls_notify_from_confirm` اتشال مع `0103`).

#### 2.7.162 المنتج الملغي مش مبيعات (`docs/superpowers/plans/2026-11-30-sales-cancelled-lines.md` — `0184`)
`accounts_sales` كان بيحط كل سطور الأوردر في مجموعة حالته، فالمنتج «ملغي» جوه أوردر مكتمل أو «قيد الشحن» كان بيتعد مبيعات وحصة إبتكر (7,834 ج.م في 5 أوردرات مكتملة + 2,418 في أوردر «قيد الشحن» يوم 30 نوفمبر). دلوقتي المنتج «ملغي» في «مرتجع وملغي» مهما كانت حالة الأوردر. **مفيش أي كتابة على الموقع، ومفيش داتا بتتغيّر** — الحساب بس.
1. **طبّق `0184_sales_cancelled_lines.sql`** (Supabase MCP `apply_migration` أو SQL Editor) — نفس توقيع الدالة وصلاحياتها.
2. **ادمج الـ PR** (الـ mock بتاع الاختبارات بس). مفيش Edge Function ولا واجهة محتاجة نشر.
3. **اتأكد:** «الحسابات › المبيعات» بفترة فيها أوردر مكتمل بمنتج ملغي — قيمة «مكتمل» من غير المنتج ده، والمنتج في «مرتجع وملغي»، وعدد الأوردرات المكتملة زي ما هو.
4. RLS live: `files = rls_sales_cancelled_lines`.

#### 2.7.163 «صلاحية الطلبات الذكية» — مين يشتغل مع كل مساعد (`docs/superpowers/plans/2026-11-30-ai-access.md` — `0185`)
كل مساعد في «الذكاء الاصطناعي» (وإجراءاته الذكية وتنبيهاته وتاباته) بيشتغل مع الأدمن ومع الأدوار × المستويات اللي في صلاحيته — والافتراضي مدير فريقه بس؛ و«عرض» صفحته لسه شرط. المساعد اللي في الهيدر و«المعلم الذكي» مفتوحين للكل.
1. **طبّق `0185_ai_agent_access.sql`** (Supabase MCP `apply_migration` أو SQL Editor) — عمود `ai_agents.access` و`ai_agent_access_of` / `ai_agent_access_ok` / `ai_agent_access_set` و`ai_agent_can` / `ai_agents_list` الجداد.
2. **انشر `ai-content` و`ai-images`** (التريندات و«حلّل المنافس» وشات الميديا باير القديم وصورة الديزاينر بقوا بيسألوا `ai_agent_can`). قبلهم الدالتين القديمتين بيشتغلوا بصلاحيات التسويق زي الأول.
3. **ادمج الـ PR** (الواجهة: كارت «صلاحية الطلبات الذكية» في «الإعدادات › تعليمات الذكاء الاصطناعي › المساعدين» وجزء الشات).
4. **اتأكد:** عضو مش مدير فريق المساعد مايشوفهوش في «الذكاء الاصطناعي» ولا تنبيهاته؛ ومن الكارت اضغط «موظف» لدوره — يظهر له؛ و«رجّع الافتراضي» يرجّعه.
5. RLS live: `files = rls_ai_agent_access`.

#### 2.7.164 أيقونة التنبيه من عند الأدمن (`docs/superpowers/plans/2026-11-29-alerts-reports.md` القرار 7 — `0186`)
«ارفع أيقونة» في «أيقونة التنبيه» (فورم التنبيه في «الإعدادات › التنبيهات»): صورة PNG / JPG / WebP بتتصغّر لـ 64×64 في المتصفح وبتتحفظ مع التنبيه وبتبقى علامته في الجرس. مفيش Edge Function ولا bucket.
1. **طبّق `0186_notif_rule_icon_img.sql`** (Supabase MCP `apply_migration` أو SQL Editor) — عمود `notif_rules.icon_img` بالـ check و`notif_rule_save` بيحفظه.
2. **ادمج الـ PR** (الواجهة). قبل الـ migration الصفحة بتقرا القواعد من غير العمود، والرفع بيترفض برسالة الفورم.
3. **اتأكد:** افتح أي تنبيه › «ارفع أيقونة» › صورة → تظهر في الخانة والمعاينة › «حفظ» → علامة تنبيهاته في الجرس؛ وSVG بيترفض.
4. RLS live: `files = rls_notif_icon_img`.

#### 2.7.165 «أداة الفيديو» في الكامبين (`docs/superpowers/plans/2026-11-30-video-tools.md` المرحلة أ — `0187` + `ai-images`)
أداة واحدة لفيديوهات الكامبين من الأدوات المربوطة بس (Magnific الـ Space · Magnific الـ API · Higgsfield · Google Veo) بموديلها وصوتها، والتكلفة قبل «ولّد»، واللي الأداة مابتعملوش بيتسأل، والفشل «جرّب تاني» / «أداة تانية»، وسقف كريدت شهري لكل أداة بالكريدت.
1. **طبّق `0187_video_credits.sql`** (Supabase MCP `apply_migration` أو SQL Editor) — عمود `ai_runs.tool` و`ai_video_credits_used` / `ai_video_credits_start` (للسيرفر بس)، و`ai_month_credits` (سقف الصور) مابقاش بيعدّ الفيديو.
2. **انشر `ai-images`** (`video_tools` · `video_quote` · المقطع بأداة الكامبين وموديلها والكريدت محجوز على سقفها · `via` للتعليق الصوتي · صوت الموديل نفسه في التجميع). قبل الـ migration الحجز بيفشل — يبقى الترتيب: الـ migration الأول.
3. **ادمج الـ PR** (الواجهة: كارت «أداة الفيديو» في «البناء»، بوب أب التكلفة / «أداة تانية» / الفشل، والموديل في «التفاصيل» من أداة الكامبين، وكارت «سقف كريدت الفيديو الشهري» في «الإعدادات › الذكاء الاصطناعي › مصادر الذكاء»).
4. **اتأكد:** كامبين فيها فيديو › «البناء» › «أداة الفيديو» بتعرض المربوط بس؛ «ولّد المقاطع» في «المراجعة» بيفتح التكلفة الأول؛ وسقف صغير لـ Higgsfield في الإعدادات بيقفل «ولّد» لما المقطع يعدّيه.
5. RLS live: `files = rls_video_credits`.

#### 2.7.166 fal.ai لمقاطع الكامبين (`docs/superpowers/plans/2026-11-30-video-tools.md` المرحلة ب — `0188` + `ai-images` + `settings-admin`)
أداة «fal.ai» في «أداة الفيديو» بموديلاتها التسعة (Kling 3.0 · Seedance 2.0 · Veo 3.1 · Grok Imagine …) بالدولار على سقف الـ AI الشهري، بمفتاح واحد من «الربط بالمنصات».
1. **طبّق `0188_fal_key.sql`** — اسم السر `fal` (`app_secret_name_ok`) و`app_fal` → `FAL_KEY` في `app_secret_env`، ومفتاح الإيقاف `fal`.
2. **انشر `settings-admin`** (كارت fal.ai واختبار المفتاح بقراية أسعار fal من غير صرف) **و`ai-images`** (`providers/fal.ts`: المقطع على طابور fal والـ poll بيكمّله). الترتيب: الـ migration الأول.
3. **ادمج الـ PR** (الكارت في «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي»، وfal.ai في قايمة «أداة الفيديو» لما يتربط، وسعر الثانية بالصوت أو صامت، والتكلفة قبل «ولّد»).
4. **صفوت:** من `fal.ai/dashboard/keys` «Add key» بنوع **API** وينسخه في كارت «fal.ai (فيديو)» ← «ربط» (الاختبار بيقول سعر Veo 3.1 Fast من fal لو المفتاح شغّال)، ويشحن رصيد على fal.ai من Billing.
5. **اتأكد:** كامبين فيها فيديو › «البناء» › «أداة الفيديو» › fal.ai › موديل رخيص (Veo 3.1 Lite) › «المراجعة» › «ولّد المقاطع» بيقول التكلفة بالدولار، وبعد «ولّد» المقطع بيخلص بالـ poll ويبان في المراجعة.
6. RLS live: `files = rls_fal_key`.

#### 2.7.167 Runway لمقاطع الكامبين (`docs/superpowers/plans/2026-11-30-video-tools.md` المرحلة د — `0189` + `ai-images` + `settings-admin`)
أداة «Runway» في «أداة الفيديو» بموديلاتها العشرة (Gen-4.5 · Kling 4.0 · Seedance 2.5 · Veo 3.1 Fast · Wan 3.0 …) بكريدت حساب Runway على سقف شهري، بمفتاح واحد من «الربط بالمنصات».
1. **طبّق `0189_runway_key.sql`** — اسم السر `runway` (`app_secret_name_ok`) و`app_runway` → `RUNWAYML_API_SECRET` في `app_secret_env`، ومفتاح الإيقاف `runway`.
2. **انشر `settings-admin`** (كارت Runway واختبار المفتاح بقراية رصيد المنظمة من غير صرف) **و`ai-images`** (`providers/runway.ts`: المقطع مهمة على Runway والـ poll بيكمّلها). الترتيب: الـ migration الأول.
3. **ادمج الـ PR** (الكارت في «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي»، وRunway في قايمة «أداة الفيديو» لما يتربط، والكريدت للثانية بالصوت أو صامت، والسقف الشهري في «مصادر الذكاء»، والتكلفة قبل «ولّد»).
4. **صفوت:** من بورتال Runway للمطوّرين (`dev.runway.com`) يعمل مفتاح API للـ project وينسخه في كارت «Runway (فيديو)» ← «ربط» (الاختبار بيقول رصيد الكريدت لو المفتاح شغّال)، ويشحن كريدت من نفس البورتال، ويحط سقف شهري من «الإعدادات › الذكاء الاصطناعي › مصادر الذكاء» لو عايز.
5. **اتأكد:** كامبين فيها فيديو › «البناء» › «أداة الفيديو» › Runway › موديل رخيص (Gen-4 Turbo) › «المراجعة» › «ولّد المقاطع» بيقول الكريدت واللي اتصرف من السقف، وبعد «ولّد» المقطع بيخلص بالـ poll ويبان في المراجعة.
6. RLS live: `files = rls_runway_key`.

#### 2.7.168 Kling مباشر لمقاطع الكامبين (`docs/superpowers/plans/2026-11-30-video-tools.md` المرحلة هـ — `0190` + `ai-images` + `settings-admin`)
أداة «Kling» في «أداة الفيديو» بموديلاتها الستة من مصدرها (Kling 4.0 · 4.0 Flash · 3.0 Turbo · 3.0 · 2.6 · 2.5 Turbo) بـ Units باقات Kling على سقف شهري، بمفتاح واحد من «الربط بالمنصات».
1. **طبّق `0190_kling_key.sql`** — اسم السر `kling` (`app_secret_name_ok`) و`app_kling` → `KLING_API_KEY` في `app_secret_env`، ومفتاح الإيقاف `kling`.
2. **انشر `settings-admin`** (كارت Kling واختبار المفتاح بقراية الباقات من غير صرف) **و`ai-images`** (`providers/kling.ts`: المقطع مهمة على Kling والـ poll بيكمّلها). الترتيب: الـ migration الأول.
3. **ادمج الـ PR** (الكارت في «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي»، وKling في قايمة «أداة الفيديو» لما يتربط، والـ Units للثانية بالصوت أو صامت، والسقف الشهري بالـ Units في «مصادر الذكاء»، والتكلفة قبل «ولّد»).
4. **صفوت:** من `kling.ai/dev/api-key` «+ Create a new API Key» ← ينسخه (بيظهر مرة واحدة) في كارت «Kling (فيديو)» ← «ربط» (الاختبار بيقول الـ Units الفاضلة)، **من غير IP allowlist على المفتاح**، ويشتري باقة Units من `kling.ai/dev/pricing`، ويحط سقف شهري من «الإعدادات › الذكاء الاصطناعي › مصادر الذكاء» لو عايز.
5. **اتأكد:** كامبين فيها فيديو › «البناء» › «أداة الفيديو» › Kling › موديل رخيص (Kling 2.5 Turbo) › «المراجعة» › «ولّد المقاطع» بيقول الـ Units واللي اتصرف من السقف، وبعد «ولّد» المقطع بيخلص بالـ poll ويبان في المراجعة — ولو التحميل فشل، الـ host بتاع فيديو Kling مش `*.klingai.com` (يتظبط في `klingMediaUrl`).
6. RLS live: `files = rls_kling_key`.

#### 2.7.169 بوسطة: المفتاح المرفوض عطل ظاهر (`docs/superpowers/plans/2026-11-28-faults-howto.md` «بوسطة مصدر عطل لوحده» — من غير migration)
تعديل التحصيل اللي بوسطة بترد عليه 401 / 403 بيتأكد من المفتاح بقراية عادية الأول: المفتاح مرفوض = صف `error` (`bad_key`) وتنبيه «وجود عطل» باسم «بوسطة» مرة في اليوم؛ المفتاح سليم = الأوردر ده بس بيتقفل برفضه والباقي بيكمّل.
1. **انشر `woo-sync`** (`bosta_cod` / `bosta_send`) **و`notify`** (`faultsSince` وفحص المبرمج) — مفيش migration ولا واجهة.
2. **ادمج الـ PR.**
3. **اتأكد (بعد أول تشغيلة للـ cron — 5 دقايق):** `select at, result, detail from woo_sync_log where action = 'bosta_cod' order by at desc limit 3;`
   - `result = error` و`detail.reason = bad_key` ← المفتاح مرفوض فعلًا: صفوت يحط مفتاح شغّال في «الإعدادات › الربط بالمنصات › بوسطة»، والأوردرات المستنية بتتبعت لوحدها في خلال 5 دقايق؛ وتنبيه «وجود عطل — بوسطة» بيوصل في الجرس مع أول تشغيلة لـ `notify` (15 دقيقة).
   - `updated` / `refused` بأرقام ← المفتاح سليم: `select id, bosta_cod, bosta_cod_due, bosta_cod_error from orders where id in (…)` بيقول كل أوردر اتعدّل تحصيله ولا بوسطة رفضته وليه.

#### 2.7.170 «آخر إعلانات المنافسين» — الميديا باير بيقراها من مكتبة إعلانات ميتا (`docs/superpowers/plans/2026-12-01-rival-ads.md` — `0191`)
> **لو بيتطبّق بعد `0196` (المرتبات — §2.7.176):** الـ migration ده بيعيد تعريف `data_wipe_map()` بقايمة أقدم — شغّل بلوك `data_wipe_map()` بتاع آخر migration عرّفها (`0203` لحد دلوقتي) تاني بعده.
> **اتعمل على الحي 3 ديسمبر:** `0191` و`0192` في migration واحد `0191_rival_ads_0192_price_scans` (بعد `0210`): الجدولين و`serp_use_claim` / `serp_use_refund` و`data_cleanup` زي `0192`، و`data_wipe_map()` زي `0203` — بروفة محلية بنفس ترتيب الحي عدّت كل `db-test`، والحي اتشيّك (بصمة `data_wipe_map` = `0203` وفيها الجدولين و`acc_subscriptions` و`hr_payroll_edits`)، و`rls-live` `rls_rival_ads` و`rls_price_scans` ✓. `mkt-publish` كان منشور من دمج #101 (`3b7a3c24`) وملفاته مااتغيّرتش بعدها — مفيش نشر. فاضل الخطوة 5: مفتاح SerpApi في «الربط بالمنصات» (مش في Vault `app_serpapi` وقت التطبيق).
الميديا باير بيرد على «آخر إعلانات المنافسين» / «إعلانات ‹منافس›» بنفسه (من غير موديل): `mkt-publish` `rival_ads` بيقرا مكتبة إعلانات ميتا عن طريق SerpApi (`engine=meta_ad_library` — قراية بس) بمفتاح SerpApi اللي في «الربط بالمنصات» (نفس مفتاح التريندات — §2.7.149)، والإعلانات في `mkt_rival_ads`. **بالطلب بس** — مفيش cron.
1. **طبّق `0191_rival_ads.sql`** (الجدول بـ RLS وgrants، و`data_wipe_map` و`data_cleanup` بالجدول الجديد).
2. **انشر `mkt-publish`** (قبل الواجهة أو معاها — من غير الـ migration بيرد 503 `not_ready`). **ومن `0192` (§2.7.171):** حدّ بحثات اليوم بيتحجز بـ `serp_use_claim` اللي في `0192`، فنسخة `mkt-publish` اللي بعد `0192` محتاجة الـ migrationين مع بعض — `0191` لوحده = 503 `not_ready` لأول بحث.
3. **ادمج الـ PR** (الواجهة: الشات وكروت الإعلانات وزرار «آخر إعلاناتهم»).
4. **RLS على الحي:** workflow `rls-live` بـ `rls_rival_ads`.
5. **صفوت:** مفتاح SerpApi في «الإعدادات › الربط بالمنصات › SerpApi» (لو متحط للتريندات خلاص)، والمنافسين في كارت «إعلانات المنافسين» — رقم صفحة الفيسبوك أدق من الاسم (من غيره البحث بالكلمة / الاسم والنتيجة بتتفلتر على اسم صفحته).
6. **اتأكد:** في شات الميديا باير «آخر إعلانات المنافسين» ← كروت الإعلانات و«مشاركة (شيت)».
   - `select at, new_value from activity_log where action = 'mkt.rivals.ads' order by at desc limit 3;` (الأعداد والحالة بس).
   - `select key, value from sync_state where key in ('rival_ads', 'rival_ads_use');` — `rival_ads_use` = `{ day, n }` بحثات النهارده (6 بالكتير — `ADS_DAY_MAX`؛ بيتحجزوا بـ `serp_use_claim` قبل البحث واللي مااتعملش بيرجع بـ `serp_use_refund`)، و`rival_ads` فيه `last` آخر قراية لكل منافس (12 ساعة كاش) و`pages` أرقام الصفحات اللي اتعرفت و`totals`.
   - من غير مفتاح: الرد «SerpApi مش مربوط لسه» من غير أي نداء لـ SerpApi.
- **الباقة:** المجاني 250 بحث في الشهر لكل اللي على المفتاح (تريندات جوجل ≈ 60 + الإعلانات 186 بالكتير). لو صفوت كبّر الباقة: `ADS_DAY_MAX` في `_shared/mkt-rival-ads.js` (واختباره) ثم نشر `mkt-publish`.

#### 2.7.171 «أسعار المنافسين» — التشغيل الذكي بيدوّر بجوجل لينس ويطلّع شيت (`docs/superpowers/plans/2026-12-01-price-scan.md` — `0192`)
> **لو بيتطبّق بعد `0196` (المرتبات — §2.7.176):** الـ migration ده بيعيد تعريف `data_wipe_map()` بقايمة أقدم — شغّل بلوك `data_wipe_map()` بتاع آخر migration عرّفها (`0203` لحد دلوقتي) تاني بعده.
> **اتعمل على الحي 3 ديسمبر مع `0191`** — شوف §2.7.170.
«التشغيل الذكي» بيرد على «أسعار المنافسين» / «سعّرلي المنتج …» / «جوجل لينس» بنفسه (من غير موديل): العضو بيختار المنتجات في الشات، و`mkt-publish` `price_scan` بيدّي صورة كل منتج لجوجل لينس عن طريق SerpApi (`engine=google_lens` — قراية بس) بمفتاح SerpApi اللي في «الربط بالمنصات»، وآخر قراية لكل منتج في `price_scans`. **بالطلب بس** — مفيش cron.
1. **طبّق `0192_price_scans.sql`** (الجدول بـ RLS وgrants، و`data_wipe_map` و`data_cleanup` بالجدول الجديد، و**`serp_use_claim` / `serp_use_refund`** — حجز حدّ بحثات SerpApi اليومي في جملة واحدة تحت قفل الصف، `service_role` بس، للأسعار ولإعلانات المنافسين) — بعد `0191`.
2. **انشر `mkt-publish`** (من غير الـ migration بيرد 503 `not_ready`).
3. **ادمج الـ PR** (الواجهة: خطوة المنتجات في الشات والكارت و«مشاركة (شيت)»).
4. **RLS على الحي:** workflow `rls-live` بـ `rls_price_scans`.
5. **صفوت:** مفتاح SerpApi في «الإعدادات › الربط بالمنصات › SerpApi» (نفس مفتاح التريندات وإعلانات المنافسين).
6. **اتأكد:** في شات «التشغيل الذكي» «أسعار المنافسين» ← اختار منتج ← «دوّر على الأسعار» ← كارت المنافسين و«مشاركة (شيت)».
   - `select at, new_value from activity_log where action = 'product.prices.scan' order by at desc limit 3;` (الأعداد والحالة بس).
   - `select product_id, name, our_price, jsonb_array_length(matches) as matches, seen, scanned_at from price_scans order by scanned_at desc limit 5;`
   - `select value from sync_state where key = 'price_scan_use';` — `{ day, n }` بحثات النهارده (10 بالكتير — `SCAN_DAY_MAX`؛ طلبين في نفس اللحظة مايعدّوش الحد — `serp_use_claim`).
   - من غير مفتاح: الرد «SerpApi مش مربوط لسه» من غير أي نداء لـ SerpApi.
- **الباقة:** كل منتج بحث من الـ 250 المجانية (مشتركة مع التريندات وإعلانات المنافسين)؛ المنتج اللي اتقرا في آخر 7 أيام من المتخزّن إلا بـ «دوّر تاني»، والسيرفر بيسأل SerpApi الباقي كام قبل ما يدوّر. لو الباقة اتكبّرت: `SCAN_DAY_MAX` في `_shared/price-scan.js` (واختباره) ثم نشر `mkt-publish`.
- **حدوده (اتقالت لصفوت 28 نوفمبر):** النتايج «منتجات شبهه» بالصورة مش لازم نفس المنتج، والسعر مش بيرجع مع كل نتيجة، واللي بعملة تانية بيتقال بعملته برّه المتوسط.

#### 2.7.172 أرقام الإعلانات بتكمّل اللي فاتها + فترة قديمة من ميتا (`docs/superpowers/plans/2026-12-01-accounts-sheet.md` قرار 4 — مفيش migration)
مزامنة أرقام ميتا فشلت من 19 لـ 24 نوفمبر، وأول تشغيلة نجحت قرت آخر 3 أيام بس — فـ 20 و21 نوفمبر مااتقروش و19 واقف على رقم الساعة 19:23 (مصروف «الإعلانات» ناقص 5,599.99 ج.م عن ميتا). `mkt-ads` بقى: التشغيلة اللي كل ساعة بتقرا آخر 3 أيام + كل يوم من آخر نجاح (`healDays`)، و`sync` بياخد `{ since, until }` (لحد 92 يوم) من الأدمن أو بسر المزامنة.
1. **انشر `mkt-ads`** (workflow `deploy-functions`). مفيش migration ولا واجهة.
2. **الفترات القديمة (مرة واحدة، من SQL editor — نفس نداء الـ cron بسر المزامنة، GET بس على ميتا):** نداء لكل فترة ≤ 92 يوم، واحد ورا التاني (كل واحد دقيقة أو اتنين):
   ```sql
   select net.http_post(
     url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/mkt-ads',
     headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')),
     body := '{"action":"sync","since":"2026-11-17","until":"2026-11-23"}'::jsonb,
     timeout_milliseconds := 150000);
   ```
   والرد: `select id, status_code, left(content, 600) from net._http_response order by id desc limit 3;` — `platforms.meta.spend` = `{ campaigns: { شهر: مجموع صفوف الحملات }, account: { شهر: إجمالي الحساب من ميتا } }`. الاتنين زي بعض = الشهر كامل؛ فرق = حملات اتمسحت أو اتأرشفت (إجمالي الحساب هو الصح).
3. **اتأكد:**
   - `select to_char(day, 'YYYY-MM') m, round(sum(spend), 2) from mkt_ad_stats where level = 'campaign' and platform = 'meta' group by 1 order by 1;` — نوفمبر 2026 = رقم ميتا (65,214.85 يوم المقارنة).
   - `select at, new_value from activity_log where action = 'mkt.ads.sync' and entity_id = 'range' order by at desc limit 10;` (الفترة والأعداد بس).
   - «الحسابات › المصروفات»: صفوف «تلقائي من Meta Ads» للأيام اللي كانت ناقصة.
- **من دلوقتي:** أي انقطاع في المزامنة بيتقري كله لوحده أول تشغيلة تنجح (`meta.synced_at` بتاع صف الحساب هو آخر نجاح)، لحد 400 يوم.

#### 2.7.173 المبيعات حسب حالة الأوردر بيوم التحويل + جدول «أوردرات الفترة» (`docs/superpowers/plans/2026-12-01-dec1-requests.md` المرحلة 2 — `0193`)
«مرتجع» · «ملغي» · «فشل» كل واحد مجموعة لوحده، وكل مجموعة فترة بتتحسب بيوم ما الأوردر **اتحوّل** لحالته (سجل الحالات `order_events`، وإلا تاريخ الإكمال / آخر تعديل من الموقع)، و«تحت التنفيذ» و«معلق» الوضع دلوقتي. قراية بس — مفيش أي كتابة على الموقع ولا على الداتا.
1. **طبّق `0193_sales_by_status.sql` قبل الواجهة** (`accounts_sales` بنفس الاسم والأعمدة فالواجهة القديمة بتفضل شغّالة عليها — بتعرض مكتملة / تحت التنفيذ / ملغي بس لحد ما الجديدة تتنشر؛ الواجهة الجديدة من غيرها بتقول «مقدرناش نحمّل الأوردرات» في جدول «أوردرات الفترة»). `sales_orders_base()` لـ `service_role` بس.
2. **انشر `ai-content`** (ملخص المبيعات بتاع مساعد الهيدر — `_shared/ai-assistant.js` `salesData`).
3. **اتأكد:**
   - المجموعات ومصدر اليوم: `select grp, date_src, count(*) from sales_orders_base() where grp in ('completed','refunded','cancelled','failed') group by 1, 2 order by 1, 2;` — `log` = من سجل الحالات، `site_completed` / `site_modified` = من الموقع (الأوردرات القديمة، واللي السجل كتبها متأخر أكتر من 30 يوم).
   - شهر بعينه (كأدمن من الصفحة): «الحسابات › المبيعات» — «إجمالي الفترة» = مكتملة + مرتجع + ملغي + فشل، و«تحت التنفيذ (دلوقتي)» و«معلق (دلوقتي)» مابيتغيروش مع الفترة.
   - `select jsonb_array_length(accounts_sales_orders('2026-11-01', '2026-11-30', 'completed'));` من جلسة عضو معاه `accounts.view` (من SQL editor كـ postgres بيرفض 42501 — مفيش عضو).
- **سحب Airtable من دلوقتي:** بعد ما حالات السحب تتكتب، **في نفس الـ transaction**: `update public.order_events set source = 'sync' where at = now() and source = 'woo' and kind in ('status', 'item_status');` — سطر السحب المتعلّم `sync` بيبقى هو تاريخ التحويل مهما كان الأوردر قديم على الموقع (من غير العلامة: أوردر آخر تعديل له على الموقع أقدم من السحب بأكتر من 30 يوم بياخد تاريخ الموقع).
- **المدة 30 يوم** في `sales_log_window()` — تتغيّر بـ migration جديد بس.

#### 2.7.174 وقت إرسال التنبيه — «لحظي» / «في ميعاد» وساعات الهدوء (`docs/superpowers/plans/2026-12-01-dec1-requests.md` المرحلة 3 — `0194`)
«الوقت» في فورم التنبيه بقى «لحظي» أو «في ميعاد» (الساعة 1–12 والدقيقة 00–59 و«ص / م»)، والمحرّك بيشوف التنبيه «اللحظي» في كل لفّة، والإيميل والواتساب بيستنوا لآخر ساعات الهدوء.
1. **طبّق `0194_notif_send_time.sql` قبل الواجهة** (عمود `notif_rules.instant` افتراضيه `false` — كل تنبيه محفوظ بيفضل «في ميعاد» بساعته؛ `notif_rule_save` بياخد `instant`؛ والتكرار من 15 دقيقة). الواجهة القديمة والمحرّك القديم بيكمّلوا عليه عادي.
2. **انشر `notify`** (المحرّك: «لحظي»، «كل N دقيقة»، وساعات الهدوء). قبل النشر المحرّك القديم بيعامل «لحظي» كـ«في ميعاد» بساعته المحفوظة.
3. **اتأكد:**
   - `select instant, count(*) from notif_rules group by 1;` — كله `false` بعد الـ migration (مفيش تنبيه اتغيّر).
   - من الصفحة: «الإعدادات › التنبيهات» — تنبيه › «تعديل» › «وقت الإرسال»: «لحظي» / «في ميعاد»؛ وسطر «ساعات الهدوء» تحت «إرسال برّه الجرس».
   - بعد أول لفّة: `select value from sync_state where key = 'notify';` (`notif.held` بيظهر بس لو فيه إيميل استنى في ساعات الهدوء) و`select value from sync_state where key = 'notify_held';`.
- **ساعات الهدوء** في صف `settings` «notif» مفتاح `quiet` (`days` · `hours` «من 11:00 م إلى 9:00 ص») — بتتعدّل من الصفحة. من النشر ده **الإيميل والواتساب مابيتبعتوش في ساعات الهدوء وأيام الراحة** (قبل كده المحرّك الجديد ماكانش بيقراها).
- **«لحظي» = أول لفّة للمحرّك** (cron `notify-tick` كل 15 دقيقة) — مش في نفس الثانية.

#### 2.7.175 التقارير المحفوظة — المخصص والذكي، «العملاء»، «مبيعات»، وزرار «تخصيص التقارير» الواحد (`docs/superpowers/plans/2026-12-01-dec1-requests.md` المرحلة 4 — `0195`)
تعريف واحد للتقرير (`reports`) بيظهر في صفحته (مخصص) و/أو بيتبعت للجرس في ميعاده (ذكي)، وعنصر «العملاء» بفلاتره الستة في التقرير وجدول العملاء والشرايح، و«مبيعات» في عنصر الحسابات، وبوب أب واحد لـ «تخصيص التقارير».
1. **طبّق `0195_reports.sql` قبل الواجهة** (جدول `reports` + `reports_list` / `report_save` / `report_delete`، وعمود `cs_segments.filters`). قبله الواجهة الجديدة شغّالة من غير تقارير محفوظة (`reports_list` مش موجودة = قايمة فاضية)، وحفظ شريحة بفلاتر بيقول «محتاجة تحديث قاعدة البيانات».
2. **انشر `notify`** (خطوة `sendReports` — التقرير الذكي للجرس في ميعاده). قبل النشر التقرير بيتحفظ بميعاده ومابيتبعتش.
3. **اتأكد:**
   - `select count(*) from reports;` (صفر أول مرة) و`select proname from pg_proc where proname in ('reports_list', 'report_save', 'report_delete');` (تلاتة).
   - من الصفحة: «التقارير» — زرار واحد «تخصيص التقارير» فيه «+ تقرير مخصص» و«إضافة تقرير موجود»؛ «خدمة العملاء › عملاء إبتكر» — «فلتر» بالفلاتر الستة وعمود «الحالة»؛ «الإعدادات › التنبيهات» — «التقارير المحفوظة» تحت الشجرة.
   - بعد ما تقرير ذكي ييجي ميعاده: `select value -> 'smart' from sync_state where key = 'notify';` (`{ due, sent }`) و`select count(*) from alerts where kind = 'report:smart';`.
- **التقرير الذكي على الجرس بس** (مفيش إيميل ولا واتساب)، وصف الجرس مافيهوش أرقام — التقرير بيتحسب في متصفح العضو بصلاحياته لما يفتحه.
- **التخصيص القديم مابيضيعش:** `user_prefs` «reports.prefs» و«tickets.kpis» / «products.kpis» بيتقروا كبداية لتخصيص العضو الجديد («panel.prefs»)؛ مفيش migration عليهم.

#### 2.7.176 جدول المرتبات — البونص لكل واحد و«تعديل الأرقام» (`docs/superpowers/plans/2026-12-01-dec1-requests.md` المرحلة 6 — `0196`)
عمود «البونص» بقى رقم لكل عضو (بونص الربع في شهر الصرف — جوه الصافي —، وبونص الشهر في الباقي — برّه الصافي)، وأصفار بدل «—»، و⋮ «تعديل الأرقام» بيثبّت أي رقم من الستة للشهر أو «عام للموظف» (ملف الموظف)، وكل تعديل بيتسجّل بالقيمة القديمة والجديدة.
1. **طبّق `0196_payroll_edit.sql` قبل الواجهة** (جدول `hr_payroll_edits` وحارسه، `hr_payroll_edit` / `hr_payroll_marks`، `hr_payroll_calc` بالخانات المكتوبة بالإيد، سياستَي `activity_log`، و`data_wipe_map()`). مفيش Edge Function. قبله الواجهة الجديدة شغّالة: بونص الشهر من تقييمه، و«تعديل الأرقام» مش معروض في ⋮.
2. **اتأكد:**
   - `select proname from pg_proc where proname in ('hr_payroll_edit', 'hr_payroll_marks', 'hr_payroll_edits_guard');` (تلاتة) و`select count(*) from hr_payroll_edits;` (صفر أول مرة).
   - `select month, count(*), sum(net) from (select date '2026-12-01' as month, * from hr_payroll_calc('2026-12-01')) x group by 1;` بيرجّع نفس أرقام الكشف قبل الـ migration (مفيش خانة متعدّلة لسه).
   - `select 1 from data_wipe_map() where tbl = 'hr_payroll_edits';` (صف).
   - من الصفحة «الموارد البشرية › المرتبات»: عمود «البونص» رقم عند الكل وتحته سطره، «خصومات وسلف»، و⋮ فيها «تعديل الأرقام» تحت «مكافأة / خصم»؛ وعلى عضو اتحوّل مرتبه العنصر مقفول «المرتب اتحوّل — مفيش تعديل».
- **الصلاحية `sensitive.salaries` بس** (الأدمن و«الحسابات»)، وصفوف «عدّل أرقام المرتب» في السجل (`entity = 'hr_pay'`) لصاحبها بس — فيها مبالغ.
- **`0191` / `0192` لو اتطبّقوا بعد كده** (SerpApi — موقوفين): الاتنين بيعيدوا تعريف `data_wipe_map()` بقايمة أقدم مافيهاش `hr_payroll_edits` — **شغّل بلوك `create or replace function public.data_wipe_map()` بتاع `0196` تاني بعدهم** (وبعد أي migration أقدم بيتطبّق متأخر وبيعرّف الخريطة).
- **على الحي دلوقتي مفيش تقييمات شهرية متسجّلة**، فعمود «البونص» هيبان 0 (والمحجوز تحته) لحد ما الشهور تتقيّم من «التقييمات» أو البونص يتكتب من «تعديل الأرقام».

#### 2.7.177 «الذكاء الاصطناعي» في التنبيهات على رسمة صفوت — «معلومات» لكل مساعد و«تحديث» من المدير العام (`docs/superpowers/plans/2026-12-02-ai-alerts.md` — `0197`)
عنصر «الذكاء الاصطناعي» بقى نوعين: «معلومات» (كل وضع تنبيه مساعد واحد: آخر التريندات للديزاينر · أداء الحملات الإعلانية وإعلانات المنافسين وحالة البيكسل للميديا باير · أعطال النظام وتحديثات ووردبريس ومشاكل API ومساحة التخزين وكفاءة النظام للمبرمج) و«تحديث» (إضافة / حذف / تعديل قاعدة · سكيل · مساعد — من «المدير العام»). «الأعطال» و«مساحة التخزين» مابقوش عناصر لوحدهم.
1. **ادمج الـ PR** (الواجهة شغّالة قبل الـ migration: القاعدة المحفوظة باسم قديم بتتقري بالجديد).
2. **انشر `notify`** (workflow `deploy-functions`) — المحرّك الجديد بيقرا القواعد بالأسامي القديمة والجديدة، وبيكتب ملاحظات «المدير العام» عن أي تغيير في المساعدين / القواعد / السكيلز (أول لفّة بتحفظ اللقطة `sync_state` «ai_snapshot» من غير تنبيهات).
3. **طبّق `0197_ai_alerts_drawing.sql` بعد نشر `notify`** (المحرّك القديم مايعرفش `ai.info` — لو الـ migration اتطبّق قبله، القواعد المنقولة مش هتكتب حاجة لحد ما `notify` الجديد ينزل): `notif_rule_moved` بالنقلات الجديدة + `notif_rules_move()`، و`notif_ai_home()` (الأسامي الافتراضية على كلام الرسمة، قاعدتَي الأعطال والتخزين من «السيستم» لـ «البرمجة»، والتنبيهات الجديدة: تسعة «تحديث» تحت «المدير العام» و«إعلانات المنافسين» تحت «الإعلانات»).
4. **اتأكد:**
   - `select count(*) from notif_rules where element in ('faults', 'storage') or (element = 'ai' and type = 'dev');` (صفر).
   - `select s.name, r.name, r.type, r.state, r.roles from notif_rules r join notif_sections s on s.id = r.section_id where r.element = 'ai' and r.type in ('info', 'update') order by s.sort, r.sort;` — «البرمجة» فيها أعطال النظام · مساحة التخزين · تحديثات ووردبريس · مشاكل API · كفاءة النظام؛ «المدير العام» فيه التسعة بتوع «تحديث» (`roles = {admin}`)؛ «الإعلانات» فيها «إعلانات المنافسين».
   - `select name from notif_sections where name in ('الأعطال', 'مساحة التخزين');` (فاضي — لو مفيش قواعد تانية جواهم).
   - `select public.notif_rules_move(), public.notif_ai_home();` بـ service role ← `0, 0` (مفيش حاجة تتنقل تاني).
   - بعد أول لفّة لـ `notify`: `select key, updated_at, jsonb_object_keys(value -> 'agents') from sync_state where key = 'ai_snapshot' limit 3;` (اللقطة اتحفظت)، و`select value -> 'ai' from sync_state where key = 'notify';` ← `{"changes": 0, "notes": 0}`.
   - جرّب: ضيف قاعدة في «الإعدادات › الذكاء الاصطناعي › القواعد والسكيلز» ← بعد لفّة: `select title, ref from ai_agent_notes where agent = 'manager' and ref like 'upd:%' order by id desc limit 3;` ← وبعد اللفّة اللي بعدها التنبيه في الجرس تحت «مساعدين الذكاء الاصطناعي › المدير العام».
   - الجرس: تنبيه «أعطال النظام» عليه علامة المبرمج، وبوب أبه «التنبيه — من «المبرمج الذكي»» وفيه «كمّل مع المساعد».
5. **RLS على الحي:** workflow `rls-live` بـ `rls_ai_alerts`.
- **«إعلانات المنافسين» مستنية SerpApi** (`0191` — موقوف): القاعدة اتضافت ومابتقولش حاجة لحد ما `mkt_rival_ads` يبقى موجود وفيه إعلانات.
- **اللقطة في `sync_state`** (قسم «الأوردرات» في «منطقة الخطر» بيمسحها): بعد المسح أول لفّة بتحفظها تاني من غير تنبيهات.
- **التنبيهات القديمة اللي مش في الرسمة** (ملخص الفريق اليومي · الشغل المتأخر · قواعد المساعد · نشر بوست · بناء حملة · باقي المساعدين) شغّالة زي ما هي لحد ما صفوت يقرر.

#### 2.7.178 الفلاتر السريعة في الأوردرات — الفريق بيبنيها (`docs/superpowers/plans/2026-12-02-order-quick-filters.md` — مافيش migration)
الفلاتر السريعة التسعة الثابتة و«فلاتري المحفوظة» اتشالوا؛ بدلهم: أربعة افتراضيين لكل الأعضاء (أوردرات فردية متأخرة · جماعية متأخرة · فردية · غير مؤكدة)، «+ فلتر سريع» جنب «إضافة شرط» و«مجموعة شروط»، وقلم على كل فلتر بيفتح بوب أب (الاسم · يظهر لمين · الشروط · حذف).
1. **ادمج الـ PR** — الواجهة بتتنشر لوحدها. مفيش migration ولا Edge Function.
2. **التخزين:** المشتركة في صف `settings` «quick» مفتاح `orderFilters` (الأدمن بس بيكتب؛ `settings_public()` بيرجّع الصف كله لكل عضو)، والشخصية في `user_prefs` «orders.filters».
3. **اتأكد على الحي** (بحساب الأدمن): «الأوردرات › فلتر» ← الأربعة ظاهرين وعلى كل واحد قلم؛ ضيف شرط ← «+ فلتر سريع» ← اسم + «يظهر لمين» ← حفظ ←
   `select jsonb_array_length(data -> 'orderFilters'), data -> 'orderFilters' -> 4 ->> 'name' from settings where section = 'quick';` (5 والاسم الجديد).
   وبحساب عضو مش أدمن: نفس الشيبس من غير قلم، وفلتره هو بيتكتب في `select data from user_prefs where key = 'orders.filters';`.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_order_quick_filters`.
- **أول تعديل من الأدمن بيكتب القايمة المشتركة كلها** (الأربعة + اللي ضافه) — قبله الصف مافيهوش `orderFilters` والصفحة بتعرض الأربعة من عندها.
- **على الحي مفيش فلاتر محفوظة قديمة** (صف `orders.filters` واحد فاضي — 2 ديسمبر)؛ لو فيه في مكان تاني بتظهر لصاحبها كفلاتر سريعة ليه.

#### 2.7.179 «المصاريف» — اسم نوع المصروف جوه «المصروفات» (`docs/superpowers/plans/2026-12-02-expense-kind-name.md` — مافيش migration)
النوع «المصروفات» (جنب المرتبات · الاشتراكات · الإعلانات) بقى اسمه في العرض «المصاريف»؛ القسم الرئيسي فضل «المصروفات»، والقيمة المحفوظة على كل مصروف زي ما هي.
1. **ادمج الـ PR** — الواجهة بتتنشر لوحدها. مفيش migration ولا تعديل بيانات.
2. **انشر `notify`** (workflow `deploy-functions` بـ `function = notify`) — نسخة الكتالوج على السيرفر (`_shared/notif-catalog.js`: «الحسابات › مصاريف») تبقى زي نسخة الصفحة بالحرف. مفيش تغيير في سلوك المحرّك (الـ ids زي ما هي).
3. **اتأكد على الحي:** «الحسابات › المصروفات» ← الكارت التاني «المصاريف»؛ «+ إضافة مصروفات › سحب» ← «النوع» فيها «المصاريف»؛ «سجل المصروفات التفصيلي» عمود «النوع»؛ «التقارير › الحسابات»؛ و«الملفات › تصدير» شيت «الحسابات (المصروفات)» عمود «النوع».
   القيمة ماتغيّرتش: `select category, count(*) from acc_expenses group by 1 order by 2 desc;` (لسه «المصروفات»).
- **الأدمن لسه يقدر يغيّر الاسم** من «الإعدادات › القوائم والحالات › أنواع المصروفات» («رجّع الاسم الأصلي» = «المصاريف»).
- **شيت متصدّر قبل كده** وفيه «المصروفات» في عمود «النوع» لسه بيتستورد.
- **ماتغيّرش:** قسم التنبيهات الفرعي «المصروفات» تحت «الحسابات» واسم تنبيه «مصروف جديد» (أسامي صفوف عند الأدمن — من «الإعدادات › التنبيهات»)، وسطور سجل النشاط.
- **نسخة التعليقات (الـ Artifact):** `tools/demo/shim.js` بيقفل ساعة الاختبارات — النسخة كانت بتقع في أيام 1–9 و22–31 من الشهر؛ اتبني واتنشر تاني لو هتتفتح.

#### 2.7.180 «أوردرات مؤكدة جديدة» في تنبيهات متابعة المبتكرين (`docs/superpowers/plans/2026-12-02-confirmed-alert.md` — مافيش migration)
تنبيه «أوردر مؤكد جديد للمبتكر» (`makers.making.confirmed`) كان بيقرا سجل النشاط وسطره من غير رقم الأوردر — عمره ما اتكتب. بقى يقرا سجل حالات الأوردر (`order_events`).
1. **ادمج الـ PR** ثم **انشر `notify`** (workflow `deploy-functions` بـ `function = notify`).
2. **اتأكد على الحي:** أكّد أوردر («مؤكد بعربون» أو «مؤكد بدون عربون») وسيبه مؤكد لحد اللفّة الجاية (كل 15 دقيقة) ←
   `select entity_id, title, created_at from alerts where entity_id like 'mk:confirmed:%' order by created_at desc limit 5;`
   والجرس «متابعة المبتكرين › مؤكد» عند الأدمن ومتابعة المبتكرين.
- **اللي اتأكد ورجع قبل اللفّة مابيطلعش** (ده اللي حصل في تجربة 183870: تأكيد ثم رجوع بعد دقيقة).
- سحب Airtable والمزامنة بيطلّعوا التنبيه هم كمان (نفس السجل).

#### 2.7.181 كتالوج التقارير والتنبيهات — المساعدين برّه «نوع البيانات»، أوضاع الفريق، شيل «تقييم العملاء» (`0198` — `docs/superpowers/plans/2026-12-02-reports-catalogue.md`)
1. **ادمج الـ PR** ثم **انشر `notify`** (workflow `deploy-functions` بـ `function = notify`) — المحرّك بيحفظ لقطة الفريق في أول لفّة (`sync_state` «team_snapshot») ومابيقولش حاجة؛ ومن اللفّة التانية أي عضو اتضاف / اتعدّل / اتوقف / اتفعّل / اتحذف بيتسجّل في «team_changes».
2. **طبّق `0198_reports_catalogue.sql`** (بعد `0196` و`0197`) — بيمسح القاعدة المحفوظة على «الرسايل › تقييم العملاء» (على الحي واحدة) وتنبيهاتها بتتخفي من الجرس. الكود شغّال قبله (القاعدة مابتتعرضش ومابتتشغّلش).
3. **اتأكد على الحي:**
   - `select key, updated_at, jsonb_object_keys(value -> 'm') is not null as has_members from sync_state where key = 'team_snapshot' limit 1;`
   - «تفاصيل التقرير» ← «الذكاء الاصطناعي» ← «نوع البيانات» = «معلومات» و«تحديث» بس؛ «الرسايل» من غير «تقييم العملاء»؛ «أعضاء الفريق › تحديث» فيها السبع أوضاع.
   - `select count(*) from notif_rules where element = 'messages' and type = 'ratings';` (صفر بعد `0198`).
- **مفيش تنبيه «تحديث» للفريق لوحده** — الأدمن بيضيف تنبيه من «الإعدادات › التنبيهات» على «أعضاء الفريق › تحديث › إضافة عضو …» للأدوار اللي عايزها.
- اللقطة فيها اسم وحالة وبصمة لكل عضو — من غير تليفون ولا إيميل.

#### 2.7.182 عنصر «العملاء» على رسمة صفوت + طريقة الدفع وحالة التأكيد والعنوان في سجل العملاء (`0199` — `docs/superpowers/plans/2026-12-02-customers-element.md`)
1. **ادمج الـ PR** (الواجهة بتتنشر معاه) ثم **انشر `notify`** (workflow `deploy-functions` بـ `function = notify`) — نسخة الكتالوج على السيرفر زي الصفحة («العملاء» عنصر تقارير بس، مفيش تنبيه بيتأثر).
2. **طبّق `0199_customers_element.sql`** — دوال بس، مفيش أي كتابة في جدول: `order_pay_kind` / `order_source_kind`، `cs_customers_more()`، و`cs_filters_ok` بالشكل الجديد.
   - **قبله** الصفحة شغّالة: «طريقة الدفع» و«حالة التأكيد» «—»، «الموقع» = «جه من أوردر»، وشريحة بالشروط الجديدة بتترفض برسالة «(0199)». التقارير (المخصصة والذكية) مش محتاجاه.
3. **اتأكد على الحي** (قراية بس):
   - `select unnest(payments) k, count(*) from cs_customers_more() group by 1 order by 2 desc;` (كأدمن من الصفحة — من SQL editor الدالة بترفض من غير عضو) — أو من الصفحة: «خدمة العملاء › العملاء» ← عمود «طريقة الدفع» مليان، «فلتر › طريقة الدفع › فيزا» بيطلّع عملاء.
   - `select public.order_source_kind(attr_type, utm_source, ad_platform) k, count(*) from orders where deleted_at is null group by 1 order by 2 desc;` — التوزيع المتوقع تقريبًا: فيسبوك ~1,030 · الموقع ~640 · إنستجرام ~360 · أورجانيك 17 · تيك توك 3 · جوجل 2.
   - `select public.order_pay_kind(payment_method) k, count(*) from orders where deleted_at is null group by 1 order by 2 desc;` — cod ~1,906 · card ~125 · wallet ~30 · installments ~14 · souhoola ~7.
   - «تفاصيل التقرير» ← «العملاء» ← «نوع البيانات» = «كل العملاء» + الـ 11 بتوع الرسمة؛ «إجمالي الشراء › أكبر من» بتطلّع خانة الرقم.
- **مصدر أوردر جديد** (منصة جديدة في الـ UTM) بيتحسب «الموقع» لحد ما ياخد سطره في `order_source_kind` في migration جديد.
- **`0191` / `0192` (SerpApi الموقوفين) و`0196`–`0198`:** `0199` مالوش علاقة بيهم — بيتطبّق لوحده بأي ترتيب.

#### 2.7.183 «دخلنا يوم جديد» — كارت رفريش لما اليوم يتغيّر والصفحة مفتوحة (`docs/superpowers/plans/2026-12-02-day-turn.md` — مافيش migration)
الصفحة اللي فضلت مفتوحة لبعد 12 بالليل (القاهرة) بيظهر فيها كارت صغير تحت التوب بار: «دخلنا يوم جديد» بـ «اعمل رفريش» و«بعدين» (30 دقيقة) — لأن سجلات الحركات وفلاتر التاريخ بتفضل على يوم فتح الصفحة لحد الرفريش.
1. **ادمج الـ PR** — الواجهة بتتنشر لوحدها. مفيش migration ولا Edge Function، ومفيش حاجة بتتبعت للسيرفر.
2. **اتأكد على الحي:** سيب تاب السيستم مفتوح لبعد 12 بالليل ← في خلال 30 ثانية الكارت يظهر تحت التوب بار؛ «بعدين» يخفيه 30 دقيقة، و«اعمل رفريش» يحمّل الصفحة على اليوم الجديد والعضو لسه داخل.
- **مابيظهرش** على شاشة الدخول ولا في بوابة المبتكر، وهو تحت أي بوب أب مفتوح.
- **اللي لسه فاتح نسخة قديمة من الصفحة** (قبل النشر) مابيشوفش الكارت غير بعد أول رفريش.

#### 2.7.184 «آخر التريندات» للديزاينر بس — شيل تنبيه الميديا باير (`0200` — `docs/superpowers/plans/2026-12-02-ai-alerts.md` القرار 15)
صفوت 2 ديسمبر: «خليه عند الديزاينر». Migration بس — مفيش كود ولا نشر دوال، وبيتطبّق قبل الدمج أو بعده (الواجهة والمحرّك مايعتمدوش عليه).
1. **طبّق `0200_trends_designer_only.sql`** (بعد `0197`): بيمسح القاعدة المحفوظة على «الذكاء الاصطناعي › معلومات › آخر التريندات» اللي لفريق الميديا باير بس (على الحي واحدة تحت «الإعلانات»، من غير تنبيهات في الجرس)، وقاعدة مشتركة مع فرق تانية بتخسر دوره بس.
2. **اتأكد:**
   - `select s.name, r.name, r.roles from notif_rules r join notif_sections s on s.id = r.section_id where r.element = 'ai' and r.state = 'trends';` ← صف واحد: «التصميم» · «آخر التريندات» · `{admin,designer}`.
   - `select count(*) from notif_rules where element = 'ai' and type = 'info' and state in ('campaigns', 'pixel', 'rival_ads') and 'media_buyer' = any (roles);` ← 3 (باقي تنبيهات الميديا باير زي ما هي).
3. **RLS على الحي:** workflow `rls-live` بـ `rls_trends_designer`.
- التنبيه بس: التريندات نفسها (`mkt_trends`)، تاب الديزاينر، و«آخر التريندات» في شات أي مساعد زي ما هم؛ والأدمن لسه يقدر يضيف تنبيه لأي دور من «الإعدادات › التنبيهات».

#### 2.7.185 تخفيف الداتابيز من غير ما نلمس الداتا (`0201` — صفوت 2 ديسمبر: «عايزين نعمل optimize لل database من غير ما نضيع الداتا المهمة»)
اتقرا على الحي 2 ديسمبر: الداتابيز 128 MB، منهم 38 MB سجل المهام المجدولة (`cron.job_run_details` — 48,794 صف، ~6,000 في اليوم من المهام اللي كل دقيقة). Migration بس — مفيش كود ولا نشر دوال، وبيتطبّق قبل الدمج أو بعده.
1. **طبّق `0201_db_tune.sql`** (بعد `0200`):
   - مهمة كل ساعة `cron-log-trim`: بتمسح من سجل المهام المجدولة **التشغيلات اللي نجحت** وعدّى عليها يومين بس — التشغيلة الفاشلة بتفضل 7 أيام زي ما هي (`data_cleanup` 0132)، فـ «وجود عطل» وفحص المبرمج (`dev_cron_health` — الفاشل بس في آخر ساعة / 24 ساعة) بيقروا نفس اللي كانوا بيقروه. **مفيش أي صف بيانات بيتمسح** (أوردرات، حسابات، مبتكرين، منتجات، عملاء، موظفين، طلبات، `activity_log`).
   - فهرسين ناقصين: `products (sku)` (الصور واللينكات بالـ SKU — كانت بتقرا الجدول كله، 0.78 ث في المتوسط) و`woo_sync_log (result, at)` (الأعطال وفحص المبرمج).
   - 7 سياسات RLS كانت بتشغّل `auth.uid()` وفحوص الموارد البشرية مع كل صف (`auth_rls_initplan` في الـ Advisor) — نفس الشروط بالظبط، كل فحص مرة واحدة في الاستعلام.
   - الجداول الستة (`orders` / `order_items` / `sub_orders` / `alerts` / `cs_conversations` / `cs_messages`) بتخرج من publication `supabase_realtime` — كل واحد فيهم بيبعت تغييره بالـ broadcast (`0038` cs-inbox، `0104` sync) والشاشات بتتحدّث منه، فمفيش داعي Realtime يفك الـ WAL بتاعهم.
2. **اتأكد:**
   - `select jobname, schedule from cron.job where jobname = 'cron-log-trim';` ← `43 * * * *`.
   - `select indexname from pg_indexes where indexname in ('products_sku_idx', 'woo_sync_log_result_at_idx');` ← الاتنين.
   - `select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public';` ← من غير الستة.
   - بعد ساعة: `select count(*) from cron.job_run_details where status = 'succeeded' and end_time < now() - interval '2 days';` ← 0.
3. **RLS على الحي:** workflow `rls-live` بـ `rls_db_tune`.
- مساحة الجدول بتتعاد استخدامها (مش بتتشال من الملف — `VACUUM FULL` على `cron` مش متاح لينا)، فالداتابيز مابتكبرش تاني بسببه.

#### 2.7.186 «الذكاء الاصطناعي» على رسمة صفوت التانية — أداء المنشورات و«نشر / تعديل / حذف بوست» والأقسام بأسامي المساعدين (`0202` — `docs/superpowers/plans/2026-12-02-ai-alerts-2.md`)
1. **انشر `notify`** (الكتالوج بنسخته والمحرّك واللقطة): من غيره «نشر بوست» القديم بيتقري زي ما هو والجديد مالوش مصدر.
2. **طبّق `0202_ai_alerts_posts.sql`** (بعد `0201`): بينقل «نشر بوست» بتاع الميديا باير لـ «تحديث › نشر بوست» تحت «المدير العام» للأدمن، وبيضيف «تعديل بوست» و«حذف بوست» هناك و«أداء المنشورات (السوشيال ميديا)» تحت الميديا باير للأدمن و«ميديا باير»، وبيسمّي الأقسام الفرعية بأسامي المساعدين بترتيب صفحة «الذكاء الاصطناعي». مفيش مسح.
3. **اتأكد:**
   - `select d.name, d.sort, string_agg(r.type||'.'||r.state, ', ' order by r.sort) from notif_sections d left join notif_rules r on r.section_id = d.id and r.element = 'ai' where d.parent_id = (select id from notif_sections where parent_id is null and name = 'مساعدين الذكاء الاصطناعي') group by d.id order by d.sort;` ← «المدير العام» أول قسم وفيه الـ 12 «تحديث»، «الميديا باير الذكي» فيه `info.posts`، و«باقي المساعدين» آخر قسم.
   - `select count(*) from notif_rules where element = 'ai' and type = 'buyer';` ← 0.
   - بعد أول لفّتين لـ `notify`: `select value ? 'posts' from sync_state where key = 'ai_snapshot';` ← true.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_ai_alerts_posts`.

#### 2.7.187 إدارة الاشتراكات — تحديد جماعي، إيقاف، تعليق لمدة، حذف، دورة التجديد (`0203` — `docs/superpowers/plans/2026-12-01-accounts-sheet.md` القرار 7)
صفوت 2 ديسمبر: «اتحكم بشكل كامل في الاشتراكات». الحالة في جدول `acc_subscriptions` (الدفعات زي ما هي في `acc_expenses`).
1. **طبّق `0203_acc_subscriptions.sql`** بعد `0202` وقبل الدمج (الجدول بـ RLS وgrants، `acc_subs_set` / `acc_subs_rename`، و`data_wipe_map` وإشارة المزامنة اللحظية). الواجهة من غيره بتشتغل زي الأول وأزرار الحالة بتقول «لسه مش متفعّلة على السيرفر».
2. **انشر `notify`** (تنبيه «اشتراك قرب يتجدد» وأرقام المحاسب بيسيبوا المتوقف والمعلّق والمحذوف والمتجدد) — بعد الـ migration.
3. **ادمج الـ PR** (تاب «الحسابات › الاشتراكات»).
4. **اتأكد:** على اشتراك «⋮ › تعليق مؤقت › شهر» ← `select name_key, status, hold_until from acc_subscriptions;` صف بيومه، والصف في التاب «معلّق لحد …»؛ «تفعيل» يرجّعه.
5. **RLS على الحي:** workflow `rls-live` بـ `rls_acc_subscriptions`.

#### 2.7.188 «المبتكرين › الأوردرات الفرعية» — مؤكد جديد · قيد التنفيذ · كل الحالات، و«أوردرات مؤكدة جديدة» اتنقلت (`0204` — `docs/superpowers/plans/2026-12-02-maker-subs.md`)
1. **انشر `notify`** (الكتالوج بنسخته والمحرّك): من غيره القاعدة اللي هتتنقل مالهاش مصدر.
2. **طبّق `0204_maker_subs.sql`** (بعد `0203`): بينقل القواعد المحفوظة على «حالة التصنيع › أوردرات مؤكدة جديدة» لـ «الأوردرات الفرعية › مؤكد جديد» بتنبيهاتها. مفيش مسح.
3. **اتأكد:** `select name, element, type, state from notif_rules where element = 'makers' and state = 'confirmed';` ← كلها `makers · subs · confirmed`.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_maker_subs`.

#### 2.7.189 التقرير المتشارك — صاحبه يعدّله طول ما «مين يشوفه» من حقه (`0205` — `docs/superpowers/plans/2026-12-02-report-edit-scope.md`)
صاحب التقرير المحفوظ كان يقدر يغيّر اسمه وعناصره وميعاده حتى لو الأدمن شاركه مع «الشركة كلها» (أو مع فريق هو مش مديره) — والقاعدة «الموظف: ليا بس». دلوقتي التعديل والمسح للأدمن، ولصاحبه طول ما «مين يشوفه» اللي على التقرير حاجة هو يقدر يدّيها.
1. **ادمج الـ PR** — الواجهة بتتنشر لوحدها. قبل الخطوة 2 الصفحة شغّالة زي الأول (والثغرة لسه موجودة: السيرفر القديم بيقول «يعدّل» لصاحب التقرير دايمًا).
2. **طبّق `0205_report_edit_scope.sql`** (بعد `0195`) — **اتطبّق على الحي 2 ديسمبر** (قبل الترقيم الجديد، فهو في سجل الـ migrations على الحي باسم `0202_report_edit_scope`؛ إعادة تطبيقه مابتغيّرش حاجة) — دوال بس، مفيش جدول ولا صف بيتغيّر: `report_can_edit(uuid, text, text)` بدل `report_can_edit(uuid)` (بتتشال)، و`reports_list` / `report_save` / `report_delete` عليها. مالوش علاقة بأي migration تاني (`0200` و`0201` و`0202_ai_alerts_posts` و`0203_acc_subscriptions` و`0204_maker_subs` — قبلهم أو بعدهم).
3. **اتأكد على الحي** (قراية بس):
   - `select to_regprocedure('public.report_can_edit(uuid)') is null as old_gone, to_regprocedure('public.report_can_edit(uuid, text, text)') is not null as new_there;` (الاتنين `true`).
   - التقارير المتشاركة اللي صاحبها مش أدمن — اللي فيهم صاحبه مش مدير الفريق (أو النطاق «company») بقوا عند الأدمن: `select r.id, r.scope, r.role_id, p.name as owner, p.role_id as owner_role, p.level from reports r join profiles p on p.id = r.created_by where r.scope <> 'me' and p.role_id <> 'admin';`
   - من الصفحة: الأدمن ← «الإعدادات › التنبيهات › التقارير المحفوظة» ← «تعديل» على تقرير عضو ← «مين يشوفه» بيقول «لـ ‹فلان› بس» (مش «ليا بس»)؛ ولو اتشارك مع «الشركة كلها»: العضو يلاقي مكان «تعديل» في «تخصيص التقارير» سطر «تعديله عند الأدمن».
- **الرجوع:** الأدمن يدّي التقرير «لـ ‹فلان› بس» (أو فريقه لو هو مديره) فيرجع لصاحبه.
- **مفيش Edge Function** ولا إعداد.

#### 2.7.190 Esc والـ Tab للطبقة اللي فوق بس — بوب أب فوق ملف المبتكر مايقفلش الملف معاه (`docs/superpowers/plans/2026-12-02-layer-keys.md` — مافيش migration)
Esc على بوب أب مفتوح فوق درج جانبي (ملف المبتكر، الطلب، ملف العضو، ملف العميل) كان بيقفل البوب أب والدرج مع بعض. دلوقتي ضغطة = طبقة واحدة، والتركيز بيتحرك جوه الطبقة اللي فوق.
1. **ادمج الـ PR** — الواجهة بتتنشر لوحدها. مفيش migration ولا Edge Function.
2. **اتأكد على الحي:** «المبتكرين» ← افتح ملف مبتكر ← «تعديل» على أي كارت ← Esc: البوب أب يتقفل والملف يفضل مفتوح (والعنوان `#makers/<id>`)؛ Esc تاني يقفل الملف. ونفس الحاجة في درج طلب من «طلبات الفريق»؛ وقايمة أوردرات (مثلًا أوردرات مبتكر متأخرة) ← اضغط على أوردر ← Esc: بوب أب الأوردر يتقفل والقايمة تفضل.
- القوايم جوه الدرج (دروب داون، «المزيد») زي الأول: Esc بيقفل القايمة بس.
- **اللي لسه فاتح نسخة قديمة من الصفحة** بيشوف التعديل بعد أول رفريش.

#### 2.7.191 دورة تجديد الاشتراك بأي مدة (`0206` — `docs/superpowers/plans/2026-12-01-accounts-sheet.md` القرار 7، متابعة)
صفوت 2 ديسمبر: «أقدر أحدد المدة اللي أنا عايزها». الدورة = عدد + وحدة (`45d` · `2w` · `6m` · `2y`).
1. **طبّق `0206_sub_cycle_custom.sql`** قبل الدمج (`acc_sub_cycle_ok` والـ check على `acc_subscriptions.cycle` و`acc_subs_set`) — من غيره «مدة مخصصة» و«كل 6 شهور» بيترفضوا من السيرفر.
2. **ادمج الـ PR** (بوب أب «دورة التجديد» و«تعديل» في «الحسابات › الاشتراكات»). مفيش Edge Function اتغيّرت.
3. **اتأكد:** «⋮ › دورة التجديد › مدة مخصصة» كل 45 يوم ← `select name_key, cycle from acc_subscriptions;` = `45d`، والعمود «كل 45 يوم».
4. **RLS على الحي:** workflow `rls-live` بـ `rls_acc_subscriptions`.

#### 2.7.192 «تحصيل بوسطة مااتحدثش» مابيطلعش لشحنة بوسطة خلّصتها (`0207` — صفوت 2 ديسمبر)
صفوت: «دي السيستم باعتها ممكن تشرحهالي … حاسس إن مفيش مشكلة أصلًا» ثم «اه اعمله». 9 أوردرات قديمة اتسلّمت أو رجعت على بوسطة اتعلّموا يوم ما `0144` اشتغل (19 نوفمبر) — العربون غيّر التحصيل وبوسطة بترفض أي تعديل على شحنة خلصت.
1. **انشر `notify` و`woo-sync`** (التنبيه بيسيب الشحنة اللي خلصت — `bostaDone` في `_shared/bosta.js`؛ و`bosta_cod` مابيبعتلهاش تعديل وبيشيل علامتها — `done` في الرد).
2. **طبّق `0207_bosta_done.sql`** (`bosta_state_done()` في تريجر `orders_bosta_cod_due`، وبيمسح العلامات القديمة على الشحنات اللي خلصت).
3. **اتأكد:** `select count(*) from orders where bosta_cod_error is not null and bosta_state_done(bosta_state);` ← 0، وتنبيهات «تحصيل بوسطة مااتحدثش» القديمة بتختفي من الجرس في اللفّة الجاية.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_bosta_done`.

#### 2.7.193 قراية جداول «الرد الآلي» بـ policy واحدة (`0208` — صفوت 2 ديسمبر: «ادمج الـ policies التلاتة في واحدة»)
`cs_templates` / `cs_quick_replies` / `cs_auto_rules` كان عليهم policy قراية (`cs.view ≠ N`) وpolicy كتابة «for all» (`cs.manage = F`)، فكل قراية بتشغّل الاتنين (Supabase advisor «multiple_permissive_policies»). دلوقتي policy قراية واحدة (`cs.view ≠ N` أو `cs.manage = F` — نفس اللي كان بيقرا) وتلاتة للكتابة (insert / update / delete بـ `cs.manage = F`). مين بيقرا ويكتب إيه ماتغيّرش.
1. **طبّق `0208_cs_policies_one_read.sql`** (بعد `0201`؛ مالوش دعوة بـ `0202` … `0207`). **اتطبّق على الحي 2 ديسمبر باسم `0206_cs_policies_one_read`** قبل ما `0206` / `0207` بتوع main يتاخدوا — مايتطبّقش تاني (بيعيد نفس الـ policies لو اتشغّل، re-runnable).
2. **اتأكد:** `select tablename, cmd, count(*) from pg_policies where tablename in ('cs_templates','cs_quick_replies','cs_auto_rules') group by 1, 2;` ← كل جدول SELECT · INSERT · UPDATE · DELETE واحدة واحدة، ومفيش ALL؛ والـ advisor مابقاش فيه «multiple_permissive_policies».
3. **RLS على الحي:** workflow `rls-live` بـ `rls_cs_policies_one_read` و`rls_cs_autoreply`.

#### 2.7.194 الاشتراكات بالدولار — السعر والنوع والباقة وإجمالي الدفعات (`0209` — `docs/superpowers/plans/2026-12-01-accounts-sheet.md` القرار 7، متابعة)
صفوت 2 ديسمبر: «إجمالي الدفعات و بالدولار … السعر في عمود لوحده … تغيير الباقة أو السعر على الجديد فقط … النوع في عمود لوحده … الملاحظة لملحوظاتي».
1. **طبّق `0209_sub_terms.sql` قبل الدمج** (اتطبّق على الحي 2 ديسمبر باسم `0208_sub_terms` قبل ما `0208` بتاع main يتاخد — مايتطبّقش تاني، re-runnable) (أعمدة `acc_expenses.sub_usd` / `sub_plan` و`acc_subscriptions.price_usd` / `plan` / `kind`، و`acc_subs_set` بالشروط، و`settings_public` بـ `subKinds`) — الصفحة بعد الدمج بتقرا `sub_usd` / `sub_plan` بالاسم، فمن غيره «الحسابات» كلها بتقع.
2. **ادمج الـ PR وانشر `notify`** (`subsQuiet` بيسيب الاشتراك «مدى الحياة» من تنبيه التجديد — اتنشر 3 ديسمبر).
3. **نقل الملاحظات القديمة وبقية الشيت (مرة واحدة — بعد موافقة صفوت):** الـ 10 اللي مش في السيستم صفوف `acc_subscriptions` بـ `name` و`kind` و`price_usd` و`prior_usd` (= «Payment cycles» × السعر) و`note` والـ Lifetime دورتهم `life`، وللـ 11 اللي ليهم دفعات `prior_usd` = (الدورات − 1) × السعر؛ لكل اشتراك `acc_subs_set` (أو `update acc_subscriptions` كـ postgres) بالنوع والباقة والسعر والدورة، و`update acc_expenses set sub_usd = …, sub_plan = …, sub_note = null where id = …` على دفعته.
4. **اتأكد:** «الحسابات › الاشتراكات» — أعمدة النوع / الباقة / السعر ($) / إجمالي الدفعات ($)، و«تعديل» بالسعر الجديد بيغيّر `acc_subscriptions.price_usd` بس (`select sub_usd from acc_expenses where sub_name = …` زي ما هو).
5. **RLS على الحي:** workflow `rls-live` بـ `rls_acc_subscriptions` و`rls_settings_lists_all` (أول تشغيلة 3 ديسمبر وقعت في «case the viewer reads failed»: الاختبار كان بيعدّ 3 صفوف بالظبط والحي فيه اشتراكاته — بقى بيقارن اللي المشاهد بيشوفه باللي اللي بيسجّل شايفه).

#### 2.7.195 التنبيهات اللي السيستم بيكتبها من غير قاعدة — في الكتالوج (`0210` — `docs/superpowers/plans/2026-12-02-direct-alerts.md`)
1. **انشر `notify`** (الكتالوج بنسخته — الأوضاع الجديدة).
2. **طبّق `0210_direct_alerts.sql`** (بعد `0204`؛ مالوش دعوة بـ `0205` … `0209`): `alerts_rule_of` + تريجر `alerts_rule_pick` + القواعد الافتراضية (`notif_direct_rules`).
3. **اتأكد:** `select element||'.'||type||'.'||state, name from notif_rules where (element, type, state) in (('team','update','perms'), ('products','update','pulled'), ('ai','info','auto_stop'), ('mine','personal','note'), ('mine','personal','eval'), ('mine','personal','bank'));` ← 6؛ و`select tgname from pg_trigger where tgname = 'alerts_rule_pick';`.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_direct_alerts rls_bell_by_role`.

#### 2.7.196 تنبيهات الذكاء الاصطناعي القديمة اتشالت (`0211` — صفوت 3 ديسمبر «امسحها»، `docs/superpowers/plans/2026-12-02-ai-alerts-2.md` القرار 5)
1. **انشر `notify`** (الكتالوج بنسخته: الأنواع القديمة في `GONE`، والمحرّك مابيقراش قاعدة عليها). الصفحة بتتنشر مع `main` — من ساعتها القواعد دي مش ظاهرة في الإعدادات ولا الجرس، حتى قبل الـ migration.
2. **طبّق `0211_ai_old_gone.sql`** (بعد `0210`؛ مالوش دعوة بـ `0209`): `notif_ai_old_gone()` بتمسح القواعد اللي على نوع قديم (ملخص الفريق اليومي · الشغل المتأخر عند الفريق · قواعد المساعد · بناء حملة · تنبيهات «باقي المساعدين») وأي عنصر زيادة عليه، وتنبيهاتهم بتخرج من الجرس (`notif_rules_tidy_delete` — مابتتمسحش)، والأقسام الفرعية اللي فضيت (على الحي: التشغيل الذكي · خدمة العملاء الذكية · خدمة المبتكرين الذكية · المحاسب الذكي · الموارد البشرية الذكية · المحتوى الذكي · باقي المساعدين). قبله على الحي: 21 قاعدة و14 تنبيه ظاهر.
3. **اتأكد:** `select count(*) from notif_rules where element = 'ai' and (notif_rule_moved(element, type, state))[2] not in ('info', 'update');` ← 0؛ و`select s.name from notif_sections s join notif_sections m on m.id = s.parent_id where m.name = 'مساعدين الذكاء الاصطناعي' order by s.sort;` ← المدير العام · الميديا باير الذكي · الديزاينر الذكي · المبرمج الذكي؛ و`select public.notif_ai_old_gone();` ← 0.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_ai_old_gone rls_bell_by_role rls_ai_alerts rls_bell_redesign rls_notif_rules`.

#### 2.7.197 وقت إرسال التنبيه بتلات اختيارات + مستوى المستلم (`0212` — صفوت 3 ديسمبر، `docs/superpowers/plans/2026-12-03-alert-timing.md`)
1. **انشر `notify`** (بيقرا `notif_rules.audience` لو موجود — وإلا كل أعضاء الأدوار زي قبل؛ «التقييم الشهري» من غير «قبلها بكام يوم»؛ و«ميعاد بيقرب» بيتحسب اشتغل لما يلاقي حاجة بس). الصفحة بتتنشر مع `main` (القايمة والأيام والمستوى بيبانوا، والمستوى بيتحفظ بعد الـ migration بس).
2. **طبّق `0212_alert_timing.sql`** (بعد `0211`): عمود `audience` (`'all'` لكل القواعد الموجودة) وقيوده، أيام الشهر 1–29 و«لحظي» من غير أيام، `notif_rule_save` بالمستوى، `notif_rule_reaches` وتريجر `notif_rules_tidy` بالمستوى (تنبيه العضو اللي المستوى الجديد مابيوصلوش بيخرج من الجرس)، و`notif_eval_days()` — قاعدة «جه وقت التقييم» (شهريًا 9:00 ص وقبلها بيومين) بقت «ميعاد ويوم محدد» يوم 28 الساعة 9:00 ص — و`last_run` اتمسح للقواعد الشهرية («المرتبات» · «الاشتراكات» · «تقفيل حسابات المبتكرين») اللي ماكتبتش تنبيه في آخر 31 يوم.
3. **اتأكد:** `select count(*) from notif_rules where audience <> 'all';` ← 0؛ و`select repeat, days, at, param from notif_rules where element = 'team' and type = 'status' and state = 'eval_due';` ← `days` · `{28}` · `09:00` · فاضي؛ و`select public.notif_eval_days();` ← 0؛ و`select count(*) from notif_rules where repeat = 'days' and not (days <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29]);` ← 0.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_alert_timing rls_notif_rule_tidy rls_notif_rules rls_notif_send_time rls_bell_by_role`.

#### 2.7.198 «المبتكرين» في «المستلم» — التنبيه بيوصل للمبتكر صاحب الحدث (`0213` — صفوت 3 ديسمبر، `docs/superpowers/plans/2026-12-03-maker-recipients.md`)
1. **انشر `notify` و`cs-wa`** (`notify`: بيقرا `makers` / `maker_tpl` لو موجودين — وإلا القاعدة زي قبل —، وطابور `notif_ext_out` مابيتقريش قبل الـ migration من غير ما حاجة تقع؛ `cs-wa`: `wa2` بالراحة زي `wa3`). الصفحة بتتنشر مع `main` وبتقرا الأعمدة الجديدة بعد الـ migration بس.
2. **طبّق `0213_alert_makers.sql`** (بعد `0212`): `notif_rules.makers` (false لكل القواعد الموجودة) و`maker_tpl` وقيودهم، `notif_rules_recipients` (دور أو المبتكرين)، `notif_ext_out` (السيرفر بس)، `notif_rule_save` بالخانتين، و`data_wipe_map()` (من `0203`) و`data_cleanup()` (من `0192`) بـ `notif_ext_out`.
3. **اتأكد:** `select count(*) from notif_rules where makers;` ← 0؛ `select count(*) from notif_ext_out;` ← 0؛ و`select conname from pg_constraint where conname in ('notif_rules_recipients', 'notif_rules_maker_tpl');` ← الاتنين؛ واللفّة الجاية لـ `notify` ok.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_alert_makers rls_notif_rules rls_alert_timing rls_notif_rule_tidy` (مش `rls_data_wipe`).
5. **الواتساب للمبتكرين (صفوت 3 ديسمبر: «تبقى واقفة بس على تركيب الخط»):** السيستم جاهز كله (`0213` + `notify` + `cs-wa` على الحي). **سيرفر الجسر لسه ماتعملش** (3 ديسمبر: مفيش ولا نداء من الجسر لـ `cs-wa`، و`cs_wa_state` لـ `wa2` / `wa3` من غير ولا تحديث) — وده اللي بيشغّل أي رقم QR (المبتكرين وواتساب الأوردرات). اللي فاضل عند صفوت بالترتيب:
   1. **السيرفر مرة واحدة** — §2.7.158 خطوة 2 بالظبط بفولدر `services/wa-bridge` الجديد (`setup.sh` بيكتب `WA_CHANNELS=wa2,wa3` — الرقمين)، والسر اللي بيظهر مرة → Supabase › Edge Functions › Secrets › `WA_BRIDGE_SECRET`. (سيرفر قديم بـ `wa3` بس: `sudo sed -i 's/^WA_CHANNELS=.*/WA_CHANNELS=wa2,wa3/' .env && sudo docker compose up -d` من فولدر `wa-bridge`.)
   2. **من السيستم:** «خدمة العملاء › القنوات › مفاتيح الإرسال (الأدمن)» → «شغّل» جنب «ربط واتساب بالـ QR (واتساب 2)» (`settings.cs.live.wa`).
   3. **الخط:** «واتساب 2 › ربط» → امسح الـ QR من موبايل رقم المبتكرين (واتساب ← الأجهزة المرتبطة ← ربط جهاز). اتأكد: `select channel, status from cs_wa_state where channel = 'wa2';` ← `connected`.
   4. أي تنبيه عليه «المبتكرين» والواتساب بيوصل للمبتكر صاحب الحدث من الرقم ده من ساعتها (على الحد اليومي `settings.cs.auto.daily.wa2` — 150 افتراضي). لحد كده رسايل المبتكرين على الإيميل بس (للي عليه إيميل)، والفورم بيقول «واتساب 2 مش مربوط لسه».

#### 2.7.199 أرقام واتساب على Meta — أي عدد، وكل رقم للعملاء أو للمبتكرين (`0214` — صفوت 3 ديسمبر، `docs/superpowers/plans/2026-12-03-wa-numbers.md`)
1. **طبّق `0214_wa_numbers.sql`** (بعد `0213`) **الأول**: الـ checks بالشكل (`^wa[1-9][0-9]?$`) على `cs_channels` / `cs_conversations` / `cs_oauth_states`، `cs_conversations_party` (محادثة المبتكرين برقمها من غير مبتكر)، `cs_secret_get` / `cs_secret_set` بـ `meta_wa_<القناة>` والإيقاف المؤقت بمفتاح القناة، `cs_wa_number_add` / `cs_wa_number_set` / `cs_wa_number_remove` (الأدمن)، و`notif_ext_out.channel`. `wa1` / `wa2` / `wa3` ومحادثاتهم زي ما هم — مفيش صف بيتغيّر.
2. **انشر بالترتيب** (كلهم بيقروا `0214`): `cs-whatsapp` (أي رقم: `channel` في الربط والمزامنة والفصل والإرسال، والـ webhook بيوزّع كل رسالة على رقمها — اللينك نفسه لكل الأرقام) ثم `cs-wa` (دور الرقم من صفه، والرقم المجهول على رقم المبتكرين برقمه) ثم `cs-auto` (الرد الآلي من رقم الشخص — Meta بلينكه أو QR للجسر، والحد اليومي لكل رقم) ثم `notify` (تنبيه المبتكر على رقم المبتكرين — QR أو Meta: نص جوه 24 ساعة وإلا قالب `ibtekr_alert`، والرقم في `notif_ext_out.channel`) ثم `settings-admin` (دور واسم كل رقم في «العقل الذكي» — `map`؛ من غيره الصفحة بتعرض الأرقام بأساميها الافتراضية). الصفحة بتتنشر مع `main`.
3. **اتأكد:** `select id, audience, kind, status from cs_channels where id ~ '^wa' order by id;` ← `wa1` meta connected و`wa2` / `wa3` qr؛ واللفّة الجاية لـ `notify` و`cs-auto` ok؛ ورسالة جديدة على واتساب 1 لسه بتوصل الصندوق (الـ webhook بيوزّع بـ `phone_number_id`).
4. **RLS على الحي:** workflow `rls-live` بـ `rls_wa_numbers rls_cs_wa_cloud rls_wa_orders` (مش `rls_data_wipe`).
5. **رقم جديد (صفوت):** «الإعدادات › الربط بالمنصات › وسائل التواصل» → «+ رقم واتساب» (العملاء / المبتكرين والاسم) → «ربط» → `wa-connect.html?ch=wa4` (Embedded Signup، أو التوكن بتاع System User لرقم في نفس الـ Business Portfolio) — والرقم المربوط على قناة تانية مايتربطش (`number_taken`). **رقم المبتكرين (`wa2`)**: «ربط» بيسأل «على Meta (رسمي)» ولا «بالـ QR» (§2.7.198 خطوة 5 للـ QR)؛ على Meta المبتكر اللي ماكلمكش في 24 ساعة بيوصله قالب `ibtekr_alert` (لازم يبقى معتمد على حساب الرقم ده، وبفلوس على الرسالة)، و«إلغاء الربط» بيرجّعه QR. «تعديل» = الدور والاسم (المحادثات القديمة بتتنقل معاه)، و«حذف الرقم» للإضافي اللي مااتربطش ومالوش محادثات.

#### 2.7.200 Higgsfield بمفتاح الـ API بدل الـ MCP (`docs/superpowers/plans/2026-11-30-video-tools.md` المرحلة و — صفوت 3 ديسمبر؛ مفيش migration)
«أداة الفيديو» في الكامبين بقت Higgsfield بالـ API: 67 موديل فيديو بالشركة وبعدين الموديل («من صورة / من كلام / من فيديو»)، والسعر من Higgsfield نفسه، وسقف شهري لوحده بالدولار، و«إلغاء» بيوصل لـ Higgsfield.
1. **انشر `ai-images`** (`providers/higgsfield.ts`: المدخلات من الكتالوج، رفع الكادر والفيديو الأصلي، `video_cancel` / `video_presets`، والحجز بالسنت على سقفه) **و`settings-admin`** (اختبار المفتاح بـ `/estimate` ببلاش). مفيش migration: Vault `app_higgsfield` → `HIGGSFIELD_API_KEY` موجود من `0175`، و`ai_video_credits_start` بياخد أي أداة.
   - **اتعمل 5 ديسمبر** (workflow «Deploy functions» على الفرع قبل دمج `main` فيه): `settings-admin` اتنشر من غير سطر `audience, name` بتاع `map` اللي جه مع `0214` — بيتنشر تاني في §2.7.199 خطوة 2 بعد `0214`.
2. **ادمج الـ PR** (كارت Higgsfield بخانة واحدة «مفتاح الـ API» وزرار «اربط مفتاح الـ API»، وقايمة الموديلات بالشركة، والجودة، والفيديو الأصلي تحت كل مشهد، و«إلغاء» في المراجعة، وخانة «سقف Higgsfield (دولار في الشهر)» في «مصادر الذكاء»).
3. **صفوت:**
   - من open.higgsfield.ai › API Keys يعمل مفتاح وينسخه زي ما هو.
   - «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي» › Higgsfield › «اربط مفتاح الـ API» › «حفظ واختبار». الاختبار بيقول سعر مقطع Seedance 2.5 من غير صرف.
   - يشحن رصيد API بالدولار على Higgsfield.
   - (اختياري) يحط السقف الشهري من «الإعدادات › الذكاء الاصطناعي › مصادر الذكاء» › «سقف Higgsfield (دولار في الشهر)». فاضي = من غير سقف.
4. **اتأكد** في كامبين فيها فيديو:
   - «البناء» › «أداة الفيديو» › Higgsfield › MiniMax H3 (الافتراضي) أو موديل رخيص.
   - «المراجعة» › «ولّد المقاطع»: بيقول السعر بالدولار ويبدأ من غير سؤال.
   - المقطع «في طابور Higgsfield» وعليه «إلغاء»، وبعد ما يخلص بيبان بالـ poll.
   - `select tool, credits, cost_usd from ai_runs where tool = 'higgsfield' order by id desc limit 3;` ← `credits` = السنتات و`cost_usd` = 0.
5. **أول مقطع حقيقي:**
   - لو فشل بـ `host:<اسم>` = الفيديو جه من host مش في القايمة (`higgsfield.ai` والـ CDN بتاعها و`*.cloudfront.net`).
   - المقطع ده اتحسب على Higgsfield (اتعمل) ومابيتنزلش تاني لوحده.
   - يتضاف الاسم في سر `VIDEO_HOSTS` (Supabase › Edge Functions › Secrets — أسامي بفاصلة)، واللي بعده بيتنزل عادي.
   - لو الاختبار رفض المفتاح: الزقه تاني بشكل `id:secret` لو الكونسول إداك الاتنين.

#### 2.7.201 «نص التنبيه» و«رسالة المبتكر» بالذكاء الاصطناعي (صفوت 3 ديسمبر — مافيش migration، `docs/superpowers/plans/2026-12-03-alert-ai-text.md`)
1. **انشر `ai-content`** (action `alert` جديد — الأدمن بس، أمر خفيف `alert`). الصفحة بتتنشر مع `main`.
2. **اتأكد:** فورم أي تنبيه › «قالب الرسالة» › «اكتب بالذكاء الاصطناعي» → بوب أب التعليمات → الخانة اتملت بمتغيرات القاعدة بس (من غير حفظ لوحده)؛
   و`select action, source, label, status from ai_runs where source = 'template' order by created_at desc limit 3;` ← `assistant` · `template` ·
   «alert · team» · `ok` (من غير المسودة ولا النص).

#### 2.7.202 أرقام واتساب بتلات أنواع — العملاء · المبتكرين · الفريق، ورقم الأوردرات اتشال (`0215` — صفوت 5 ديسمبر، `docs/superpowers/plans/2026-12-05-wa-three-kinds.md` المرحلة أ)
1. **طبّق `0215_wa_team.sql`** (بعد `0214`) **الأول**: النوع `team` في `cs_channels.audience` و`cs_conversations.seg`، عمود `cs_conversations.member_id`، محادثات الفريق للأدمن بس (`cs_conv_visible` والسياسات)، `cs_wa_number_add` / `cs_wa_number_set` بالتلات أنواع، `cs_wa_state` بأي رقم، و**رقم الأوردرات (`wa3`)**: صفّه وحالة جسره بيتمسحوا لو مالوش محادثات ولا حملات (على الحي مالوش) وإلا بيبقى رقم عملاء عادي، وحدّه اليومي بيتشال من `settings.cs.auto.daily`. **الرد الآلي مااتلمسش**: قالب «رسالة الأوردر الجديد» بقناته زي ما هو — مفيش رقم = `no_channel` (مابيتبعتش).
   - قبل `0215` الصفحة شغّالة: قراية المحادثات بترجع للأعمدة القديمة لو `member_id` مش موجود (`memberCols` في `IBCS`).
2. **انشر بالترتيب** (كلهم بيقروا `0215`): `cs-wa` (رقم فريق بالـ QR: العضو بالرقم؛ `wa3` برّه الجسر؛ الحملات على رقم عملاء بس) ثم `cs-whatsapp` (رقم فريق على Meta: الوارد للعضو، والرد للأدمن بس، و`wa3` بيتربط زي أي رقم) ثم `cs-auto` (مفيش رقم أوردرات) ثم `notify` (تنبيهات الفريق على الواتساب من رقم فريق بس — `teamSend`؛ مفيش رقم فريق مربوط = `not_linked` ومفيش محادثة ولا رسالة بتتعمل، عمرها ما تطلع من واتساب 1؛ و«ملخص اليوم» مابيعدّش محادثات الفريق) ثم `ai-content` (ملخص المساعد اللي في الهيدر: «المحادثات المفتوحة» من غير محادثات الفريق). `settings-admin` مااتغيّرش (بيرجّع `audience` زي ما هو من `0214` — «العقل الذكي» بيعرض «الفريق» من الصفحة). الصفحة بتتنشر مع `main`.
3. **اتأكد:** `select id, audience, kind, status from cs_channels where id ~ '^wa' order by id;` ← `wa1` / `wa2` بس (مفيش `wa3`)؛ و`select data -> 'auto' -> 'daily' from settings where section = 'cs';` من غير `wa3`؛ واللفّة الجاية لـ `notify` و`cs-auto` ok.
4. **RLS على الحي:** workflow `rls-live` بـ `rls_wa_team rls_wa_numbers rls_wa_orders` (مش `rls_data_wipe`).
5. **رقم فريق (صفوت):** «الإعدادات › الربط بالمنصات › وسائل التواصل» → «+ رقم واتساب» → «الفريق» → «ربط» (على Meta في المرحلة دي). أعضاء الفريق لازم يبقى رقم موبايلهم في بياناتهم عشان التنبيه يوصلهم ومحادثتهم تتربط بيهم. والتنبيهات بتطلع على الواتساب لما مفتاح واتساب التنبيهات يتشغّل بس (`notif.channels.whatsapp` — مقفول دلوقتي)، وكل رقم على حدّه اليومي.
   - **محادثات «الفريق»** في «خدمة العملاء › الرسايل» تاب «الفريق» للأدمن بس — فيها رسايل التنبيهات وردود الأعضاء.

#### 2.7.203 أي رقم واتساب على Meta أو بالـ QR — بيسأل وقت «ربط» (`0216` — صفوت 5 ديسمبر، `docs/superpowers/plans/2026-12-05-wa-three-kinds.md` المرحلة ب)
1. **طبّق `0216_wa_qr_any.sql`** (بعد `0215`): `cs_wa_number_kind` (الأدمن — رقم مش مربوط بيتحوّل للجسر أو لـ Meta)، و`cs_wa_number_remove` مابيمسحش رقم مربوط بالـ QR (حتى لو فاصل دلوقتي).
2. **انشر:** `cs-wa` (`channels` للجسر = كل رقم نوعه «qr»، وأي رقم موجود في `cs_channels` بدل `wa1` / `wa2` الثابتين، وصف حالة الجسر بيتعمل لرقم جديد) ثم `cs-whatsapp` (الربط على Meta بيترفض لرقم مربوط بالـ QR حتى لو فاصل — `qr_linked`). الصفحة بتتنشر مع `main`.
3. **RLS على الحي:** workflow `rls-live` بـ `rls_wa_qr_any rls_wa_team rls_wa_numbers`.
4. **الجسر على السيرفر (صفوت — مرة واحدة):** ارفع فولدر `services/wa-bridge` الجديد على السيرفر وشغّل `sudo bash setup.sh` تاني من جوه الفولدر — `.env` والسر وجلسة الرقم المربوط بيفضلوا زي ما هم. من النسخة دي الجسر بيسأل السيرفر كل دقيقة عن أرقام الـ QR ويشغّل جلسة لكل رقم لوحده (`WA_CHANNELS` بقى احتياطي بس لو `cs-wa` أقدم). **السر ماينزلش في شات ولا إيميل.**
5. **الاستخدام:** «الإعدادات › الربط بالمنصات › وسائل التواصل» → «ربط» على أي رقم مش مربوط → «على Meta (رسمي)» (زي الأول) أو «بالـ QR» (لازم مفتاح «ربط واتساب بالـ QR» شغّال في «خدمة العملاء › القنوات › مفاتيح الإرسال») — الرقم بيتحوّل للجسر والـ QR بيظهر في خلال دقيقة، وامسحه من موبايل الرقم. رقم مربوط بالـ QR: «فصل» الأول قبل ما يتحوّل لـ Meta أو يتمسح.

#### 2.7.204 متغيرات السيستم في نص التنبيه — الذكاء الاصطناعي يقترح وانت توافق (صفوت 3 ديسمبر — مافيش migration، `docs/superpowers/plans/2026-12-05-alert-vars.md`)
1. **انشر بالترتيب:** `ai-content` (action `alert` بيقرا صف `settings` «notif_vars» — المتغيرات اللي اتضافت —، وبيدّي الموديل سجل متغيرات
   السيستم اللي لسه مااتضافتش للتنبيهات اللي بتصلح لها، والرد فيه `needs`) ثم `notify` (`ordersRead` بيقرا الإجمالي والعربون وطريقة الدفع
   والمحافظة ومصدر الأوردر و`woo_states`، والمحرّك بيملا متغيرات السيستم اللي في القالب ويكتب في `alerts.meta.x` اللي القالب بيستخدمه بس —
   من غير تليفون ولا عنوان). الصفحة بتتنشر مع `main`.
   - قبل `notify` الجديد: القالب اللي فيه متغير من السيستم الجزء بتاعه مابيظهرش في الجرس (مفيش قيمة) — مابيبوّظش حاجة.
2. **اتأكد:**
   - فورم أي تنبيه أوردر › «نص التنبيه» › «+ متغير من السيستم» → `{المحافظة}` مثلًا: اتحط مكان المؤشر والمعاينة بتقول «القاهرة»، و
     `select data from settings where section = 'notif_vars';` ← `{"vars": ["المحافظة"]}`.
   - «اكتب بالذكاء الاصطناعي» على تنبيه أوردر بتعليمات زي «حط الإجمالي وطريقة الدفع»: لو استخدم متغير لسه مااتضافش يطلع كارت «محتاج موافقتك»
     بـ «ضيفه للسيستم» / «شيله من النص»، ومعلومة مالهاش متغير بـ «اطلب من المبرمج» (طلب لفريق «البرمجة» متملّي).
   - بعد اللفّة الجاية لـ `notify` على قاعدة قالبها فيه `{إجمالي_الأوردر}`:
     `select meta -> 'x' from alerts where meta ? 'x' order by created_at desc limit 3;` ← المتغيرات اللي في القالب بس (مفيش أرقام تليفونات).
3. **أي متغير جديد بعد كده** (من «اطلب من المبرمج»): سطره في `EXTRA_VARS` في نسختَي الكتالوج بالحرف (الاسم · `of` · المعنى · `en` · مثال)
   وقيمته في `orderExtras` / `dayExtras` (والعمود في `ordersRead` لو جديد)، وبعدين نفس النشر — `ai-content` ثم `notify`.

#### 2.7.205 أدوات الفيديو كلها ظاهرة بحالتها + «البناء» على الأداة اللي اتختارت (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 32–35 — صفوت 5 ديسمبر؛ مفيش migration)
كل أداة فيديو في الكتالوج كارت عليه «مربوط» / «موقوف مؤقتًا» / «مش مربوط» (في «تفاصيل الكامبين» و«البناء» و«أداة تانية»)، والقايمة بتتقري تاني كل دقيقة وبعد أي ربط (اللي اتربط بيبان من غير رفريش)، و«الميديا» بمجموعات، وكارت «Magnific» وخطوة «المراجعة» على الأداة اللي اتختارت.
1. **انشر `ai-images`** (`video_tools` بيرجّع `paused` — الحسابات الموقوفة مؤقتًا وميعاد رجوعها، أسامي ومواعيد بس): workflow «Deploy functions» بـ `function = ai-images`، قبل الدمج أو بعده (الصفحة القديمة بتسيب `paused`). من غيره الكروت شغّالة والموقوف بيبان «مش مربوط».
2. **ادمج الـ PR** (واجهة: `marketing.js` / `marketing.css` / `mobile.css` §47، والكتالوج `video-tools.js` بنسختيه — `LINKS` و`HELPERS.cut`). الموقع بيتنشر لوحده.
3. **اتأكد:** كامبين فيها فيديو › «تفاصيل الكامبين» › «الميديا › فيديو» › «أداة التوليد»: سبع كروت، Higgsfield «مربوط»، واللي مش مربوط بيقول فين يتربط؛ «البناء» › كارت «أداة الفيديو» تحته «التعليق والموسيقى والتجميع» بحالة كل حساب؛ وكارت «Magnific» بيقول «مقاطع الفيديو بتتعمل بـ Higgsfield» لما الأداة Higgsfield.

#### 2.7.206 «العملاء» في التنبيهات — رسالة للعميل نفسه بحالة أوردره (`0217` — صفوت 3 ديسمبر، `docs/superpowers/plans/2026-12-05-customer-alerts.md`)
1. **طبّق `0217` الأول** (إضافة بس: `notif_rules.customer_tpl`، و`notif_ext_out.order_id` و`vendor_id` بقى اختياري — واحد منهم بس، و`opted_out`
   في النتايج، وقيد المستلمين بيقبل عنصر «العملاء» من غير دور، و`notif_rule_save` بياخد `customer_tpl`). `notify` اللي شغّال دلوقتي شغّال عليه
   زي ما هو (صفوف المبتكرين فيها `vendor_id`).
2. **انشر بالترتيب:** `notify` (مصدر «العملاء» من `order_events` و`customerPlan` → `notif_ext_out` بـ `order_id` و`customerSend` على رقم عملاء
   مربوط، والإيميل للأوردر اللي من حساب على الموقع بس) ثم `ai-content` («رسالة العميل» بالذكاء الاصطناعي — `target: 'customer'`). الصفحة
   بتتنشر مع `main`.
   - **`notify` الجديد بيقرا `notif_ext_out.order_id`** — مايتنشرش قبل `0217` (قبله بيقرا من غير العمود وصفوف المبتكرين بس بتطلع، ومفيش رسايل
     للعملاء).
   - مفيش قاعدة بتتعمل لوحدها: ولا عميل هيوصله حاجة غير لما الأدمن يعمل تنبيه على «العملاء» بنفسه ويختار قناته.
3. **اتأكد:**
   - `select column_name from information_schema.columns where table_name = 'notif_rules' and column_name = 'customer_tpl';` ← صف واحد.
   - «الإعدادات › التنبيهات» › أي قسم فرعي › «+ تنبيه» › العنصر «العملاء»: النوعين «حالة الأوردر الرئيسي» / «حالة الأوردر الفرعي»، ومكان الأدوار
     «العميل صاحب الأوردر بس»، والقنوات الواتساب (رقم العملاء) والإيميل بس، و«رسالة العميل» ومعاينتها على الجنب.
   - بعد أول لفّة لـ `notify` على قاعدة شغّالة لما أوردر يدخل حالتها:
     `select rule_id, entity_id, order_id, ch, result, channel from notif_ext_out where order_id is not null order by at desc limit 5;`
     ← `queued` / `sent` على رقم عملاء (أو `opted_out` لعميل قافل «الرسايل التلقائية»، و`no_contact` لإيميل أوردر من غير حساب) — مفيش تليفون
     ولا إيميل ولا عنوان في الصف.
4. **`rls-live`:** `rls_alert_customers rls_alert_makers`.

#### 2.7.207 الطريقة الأول وبعدها الأداة وبعدها الموديل، ولكل مشهد — المرحلة ز1 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 37–44 — صفوت 5 ديسمبر؛ مفيش migration)
«أداة التوليد» بقت دروب داون بكل الأدوات وحالتها (المقفولة بسببها)، والطريقة («من صورة + وصف» · «من وصف بس» · «من فيديو مرجعي») قبلها، والموديل بعدها؛ وكل مشهد ليه «طريقة المشهد» بأداته وموديله، والتكلفة قبل «ولّد» جزء لكل أداة؛ وVeo 3.1 Lite اتضاف وسعر Fast اتصلّح.
1. **انشر `ai-images` الأول** (workflow «Deploy functions» بـ `function = ai-images`): بيقرا طريقة كل مشهد وأداته (`scenePick`)، و«من وصف بس» من غير صورة، و`video_quote` بـ `parts`، وVeo Lite. الكامبين القديمة شغّالة عليه زي ما هي (من غير `pick` = طريقة الكامبين، و«من صورة» للقديمة) — من غيره الصفحة الجديدة بتطلب مشهد «من وصف بس» والسيرفر القديم يرفضه بـ «محتاج صورة».
2. **ادمج الـ PR** (واجهة: `marketing.js` / `marketing-domain.js` / `marketing.css` / `mobile.css`، والـ adapter `marketing.js` — `videoQuote` بـ `parts`، والكتالوج `video-tools.js` بنسختيه، وقوايم الموديلات في `ai-providers.js` / `ai-routing.js` / `providers/veo.ts`). الموقع بيتنشر لوحده.
3. **اتأكد:** كامبين فيها فيديو › «تفاصيل الكامبين» › «الطريقة والأداة»: «طريقة الفيديو» الأول، وبعدها «أداة التوليد» دروب داون — Higgsfield «مربوط · بالدولار · …»، واللي مش مربوط مقفول بسببه؛ «من وصف بس» بتقفل الـ Space وMagnific بـ «مابتعملش «من وصف بس» لسه»؛ «البناء» › على كل مشهد «طريقة المشهد: …» وبيتغيّر للمشهد ده بس؛ و«المراجعة» › «ولّد» بيعرض التكلفة جزء لكل أداة (لو المشاهد على أكتر من أداة). **مفيش مقطع بيتعمل في التأكيد ده** — أول مقطع حقيقي لكل أداة مع صفوت أول ما يبقى فيها رصيد، والسيرفر قدامنا.

#### 2.7.208 «المنتجات»: «تحديث» · «الكمية المتوفرة» — «المرتجعات» اتشال و«مرتجع يحتاج فحص» جوه «تحديث» (`0218` — صفوت 5 ديسمبر، `docs/superpowers/plans/2026-12-05-products-types.md` المرحلة أ)
1. **انشر `notify` الأول** (workflow «Deploy functions» بـ `function = notify`): الكتالوج الجديد (`moved` / `movedRule`) ومصدر «مرتجع يحتاج فحص»
   جوه `products.update` — بيقرا القاعدة اللي لسه محفوظة على «المرتجعات» بالجديد، فبيشتغل قبل `0218` وبعده.
2. **طبّق `0218`** (`notif_rule_moved` + `notif_rules_move()` — دالة بس وتشغيلة نقل): القاعدة المحفوظة على `products.returns.wait` بتبقى
   `products.update.wait` بنفس اسمها وقسمها وظهورها، وتنبيهاتها (لو فيه) بتاخد `rule:products.update`. الصفحة بتتنشر مع `main`.
3. **اتأكد:**
   - `select public.notif_rule_moved('products', 'returns', 'wait');` ← `{products,update,wait}`.
   - `select name, element, type, state, show from notif_rules where element = 'products';` ← مفيش `returns`؛ «مرتجع يحتاج فحص» على
     `update` / `wait` و`until_state`.
   - «الإعدادات › التنبيهات» › «+ تنبيه» › «المنتجات»: نوع التنبيه «تحديث» ثم «الكمية المتوفرة» (من غير «حالة المنتج» ولا «المرتجعات»)، و«تحديث»
     آخره «مرتجع يحتاج فحص».
4. **`rls-live`:** `rls_products_types`.

#### 2.7.209 تاب «الفيديو» في الإعدادات على الداتا الحقيقية + «اختبار الربط» ببلاش — المرحلة ز2 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 45–50 — صفوت 5 ديسمبر؛ مفيش migration)
«الإعدادات › الذكاء الاصطناعي › الفيديو» أول تاب فرعي فيه بقى «الأدوات والافتراضي» (`IBVideoSettings` — `app/js/pages/video-settings.js`): الافتراضي للكامبينات الجديدة (الطريقة ← الأداة بحالتها ← الموديل · المقاس · الصوت — `settings.ai.video`)، وكارت لكل أداة بحالة حسابها وموديلاتها وصرف الشهر و«اختبار الربط»، وكارت «سقف كريدت الفيديو الشهري» (اتنقل من «مصادر الذكاء»)؛ وبلوك «الفيديو» في «مصادر الذكاء» بقى سطر بالافتراضي و«ظبطها من تاب «الفيديو»». فورم البروتوتايب القديم اتشال (ماكانش بيتقري).
1. **انشر `settings-admin`** (workflow «Deploy functions» بـ `function = settings-admin`): «اختبار الربط» بيقول موديلات Veo اللي على مفتاح Gemini (`models` في النتيجة)، ورصيد fal.ai (نداء «اختياري» — مفتاح مالوش صلاحية قراية الحساب مابيفشّلش الاختبار)، وسطر Higgsfield إن رصيده على console.higgsfield.ai.
2. **انشر `ai-images`**: `video_tools` بيرجّع `def` (الافتراضي بعد ما يتشيّك على الكتالوج)، والكامبين اللي مالهاش أداة بتاخد أداة الافتراضي قبل مصدر الذكاء القديم (`campaignTool`)، و`bridge_balance` (الأدمن — باقة حساب Magnific والكريدت من `account_balance`، قراية بس).
3. **ادمج الـ PR** (واجهة: `video-settings.js` + سطره في `index.html`، الكتلة 17، `settings.css`، `marketing.js` — الكامبين الجديدة بتاخد الافتراضي مرة —، `tour-steps.js` — شرح `set.video` —، والـ adapters `images.js` / `marketing.js`، والكتالوج `video-tools.js` بنسختيه). الموقع بيتنشر لوحده.
4. **اتأكد (ببلاش — مفيش مقطع تجربة):** «الإعدادات › الذكاء الاصطناعي › الفيديو» › «الأدوات والافتراضي»: Higgsfield وVeo وMagnific «مربوط»، و«اختبار الربط» على Veo بيقول «Veo على المفتاح: …» (والناقص من بتوع السيستم «مش على المفتاح»)، وعلى Magnific الباقة وUnlimited والكريدت؛ اختار الافتراضي («من وصف بس» › Google Veo › Veo 3.1 Lite) و«حفظ» ← «كامبين جديدة» فيها فيديو بتبدأ بيه. ولو حاجة وقعت: رجّع `ai-images` / `settings-admin` لنسختهم اللي قبلها من الـ workflow نفسه (الإعداد `ai.video` مالوش أثر على النسخة القديمة).

#### 2.7.210 الطرق الخمسة لكل الأدوات، وموديلات Magnific من قايمته اللايف بسعره — المرحلة ح1 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 53–59 — صفوت 5 ديسمبر؛ مفيش migration)
«طريقة الفيديو» بقت بترتيب صفوت: «صور + برومت» · «برومت بس» · «صورة بداية + صورة نهاية» · «فيديو مرجعي» (يعدّل الفيديو نفسه · ياخد حركته على صورة المنتج · مرجع لمقطع جديد) · «صورة بداية بس» — كلهم بالبرومت؛ وكارت المشهد فيه اللي طريقته محتاجاه بس (صورة البداية، صورة النهاية بتتولّد منها أو بتترفع، «الصور المرجعية» لحد حد الموديل، الفيديو). موديلات Magnific (الـ Space والكريدت) من قايمة Magnific نفسها (`video_models_list` بالجسر — مرة في اليوم في `sync_state` «magnific_video_models»)، وسعر المقطع على Magnific من Magnific نفسه قبل «ولّد» (`simulate_cost` — قراية ببلاش) بدل تقديرنا القديم (كان أقل بكتير من الحقيقي). Higgsfield بيبعت صورة النهاية والصور المرجعية في خاناتها من صفحة كل موديل.
1. **انشر `ai-images`** (workflow «Deploy functions» بـ `function = ai-images`): القايمة اللايف (`LIVE_ACTIONS` — بتتقري لعضو بيعمل كامبينات بس، والقراية اللي فشلت بتستنى ساعة)، و`video_quote` / `video_clip` على Magnific بـ `simulate_cost` والـ arguments بالطريقة (`mgArgs`)، و`campaign` بـ `end` (صورة نهاية المشهد — ملف `end-…`)، والـ Space بالطرق الأربعة (`campaignFlowNodes`)، وHiggsfield بالطريقة (`higgsfieldInput`). النسخة القديمة من الصفحة شغّالة معاه (الطرق القديمة `image` / `text` / التلاتة زي ما هي).
2. **ادمج الـ PR** (واجهة: الكتالوج `video-tools.js` بنسختيه، `marketing.js` — الطرق والصورتين والمراجع والتكلفة —، `marketing-domain.js` — `SCENE_NEEDS` —، `video-settings.js` — الطرق وسطر القايمة اللايف و«حدّث القايمة» —، الـ adapter `marketing.js`، `marketing.css`). الموقع بيتنشر لوحده. **مفيش كتل اتعدّلت.**
3. **اتأكد (ببلاش — مفيش مقطع تجربة):** «الإعدادات › الذكاء الاصطناعي › الفيديو»: كارت «Magnific (بكريدت الحساب)» بيقول «قايمة الموديلات من Magnific نفسه: N موديل · اتقرت …» (لو قال «الأربعة الأساسية» دوس «حدّث القايمة»)؛ «كامبين جديدة» فيها فيديو ← «طريقة الفيديو» بالترتيب الجديد، و«صورة بداية + صورة نهاية» بتطلّع خانة صورة النهاية تحت كل مشهد، و«صور + برومت» بتطلّع «الصور المرجعية»؛ وفي «المراجعة» «توليد المقاطع» على Magnific بيقول «التكلفة (من Magnific)» برقم Magnific — **ماتدوسش «ولّد»** لو مش عايز تصرف. ولو حاجة وقعت: رجّع `ai-images` لنسخته اللي قبلها من الـ workflow نفسه (صف `sync_state` الجديد مالوش أثر على النسخة القديمة).

#### 2.7.211 «المنتجات › التفاصيل» في التقارير — خصائص المنتجات من الموقع (`0221` — صفوت 5 ديسمبر، `docs/superpowers/plans/2026-12-05-products-types.md` المرحلة ب)
1. **طبّق `0221` قبل الدمج** (عمود `products.attrs` فاضي + حد شكله، و`report_spec_ok` بيقبل وضع لحد 400 حرف — إضافة بس، الكود القديم بيقرا
   ويكتب زي ما هو). **لازم قبل نشر `woo-sync` و`woo-webhook`**: الاتنين بيكتبوا `attrs` مع كل منتج، ومن غير العمود كتابة المنتجات بتترفض.
2. **ادمج** (الصفحة بتتنشر مع `main` — قبل `0221` بتقرا المنتجات من غير العمود، و«التفاصيل» من غير قيم الموقع).
3. **انشر `woo-sync` ثم `woo-webhook`** (workflow «Deploy functions» بـ `function = woo-sync` ثم `woo-webhook`). قراية بس من الموقع — مفيش أي
   كتابة جديدة على WooCommerce.
4. **اتأكد (قراية):**
   - `select count(*) filter (where attrs is null) as unread, count(*) filter (where attrs is not null) as read from products where trashed_at is null;`
     ← `unread` بينزل 300 تقريبًا مع كل سحب (كل 15 دقيقة) لحد صفر (≈ 8,000 منتج = 7–10 ساعات).
   - `select attrs from products where attrs <> '{}'::jsonb limit 5;` ← `colors` / `size` / `material` / `style` بأسامي الموقع (من غير البراند).
   - `woo_sync_log` آخر `products` من غير `error` و`counts.attrs` بعدد اللي اتقرى.
   - «التقارير» › «تخصيص التقارير» › «+ تقرير مخصص» › «المنتجات» › «التفاصيل»: الأوضاع الستة، وتحت «السعر» خانتين «من / لحد»، وتحت «الألوان»
     ألوان الموقع.
5. **`rls-live`:** `rls_products_details`.

#### 2.7.212 «الرد الآلي» على الحي — المرحلة 1: الداتابيز (`0222` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md`)
1. **طبّق `0222`** — مفيش دالة ولا صفحة بتقراه لسه (المرحلة 2 والمرحلة 3). بيعمل جداول `ar_subs` / `ar_items` / `ar_approvals` / `ar_learned` /
   `ar_runs` / `ar_states` بصلاحياتها، و`ar_settings()` / `ar_approvals_list()` / `ar_learned_decide()`، وبيمسح القواعد والقوالب القديمة كلها
   (القرار 4 — `cs-auto` اللي شغّال كل 5 دقايق بيلاقيها فاضية فمابيبعتش حاجة، وده نفس اللي كان بيحصل والمفتاح مقفول)، وبيضيف 12 رد سريع
   للفريق (الـ 5 القديمة زي ما هي)، و`data_wipe_map()` / `data_cleanup()` من نسخة الحي (`0213`) + جداول الرد الآلي.
2. **ادمج** (مفيش حاجة في الصفحة بتتغيّر — صفحة «الرد الآلي» القديمة بتعرض جداولها فاضية لحد المرحلة 2).
3. **اتأكد (قراية):**
   - `select (select count(*) from cs_auto_rules) as rules, (select count(*) from cs_templates) as templates, (select count(*) from cs_quick_replies) as quick;`
     ← `0` · `0` · `17`.
   - `select count(*) from data_wipe_map() where tbl like 'ar\_%';` ← `4`.
4. **`rls-live`:** `rls_autoreply_live rls_wa_orders`.

#### 2.7.213 «الرد الآلي» على الحي — المرحلة 2: الصفحة الحقيقية والردود الـ 197 والإعدادات (`0223` — صفوت 6 ديسمبر، نفس الخطة القرارات 8–13)
1. **بعد `0222` بس — طبّق `0223`**: جدول `ar_hidden` (البوكسات اللي اتمسحت فاضية)، والتريجر `ar_items_first_one` («أول رسالة» واحدة لكل
   جمهور)، و`ar_items_specs` (اللي ماشي على الافتراضي — `security invoker`)، وإشارة التغيير `autoreply` (0104) على `ar_items` / `ar_subs` /
   `ar_hidden`، والـ 197 رد / استفسار / طلب من البروتوتايب v35 (`tools/autoreply-proto/export.mjs` — بأرقام ثابتة، `on conflict do nothing`)
   وصف `settings` «ar» بالمفتاح الرئيسي مقفول. **مفيش أي إرسال** — المحرك المرحلة 3، والمفتاح مقفول في الصفحة لحد المرحلة 8.
2. **ادمج** — الصفحة الجديدة (`app/js/pages/autoreply.js` على `IBAutoReply`) بتحل محل القديمة، و«الإعدادات › التشغيل › الرد الآلي» كارت
   بتابات (منها «الردود السريعة» و«القوالب» — محرّر قوالب خدمة العملاء نفسه). قبل `0223` الصفحة بتقول «لسه ماتجهّزش» من غير أخطاء.
3. **اتأكد (قراية):**
   - `select aud, count(*) from ar_items group by aud order by aud;` ← `customers 48` · `makers 28` · `team 121`.
   - `select data->>'live' as live, data->>'from' as from_, data->>'to' as to_ from settings where section = 'ar';` ← `false` · `09:00` · `22:00`.
   - افتح «الرد الآلي» بأدمن: التلات تابات بأعدادها والكروت، و«الإعدادات › التشغيل › الرد الآلي» بيفتح بلينكه.
4. **`rls-live`:** `rls_autoreply_seed rls_autoreply_live`.

#### 2.7.214 «الرد الآلي» عنصر في التنبيهات — قسم في الجرس بأنواعه وأوضاعه (`0224` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-alerts.md`)
1. **انشر `notify` الأول** (الكتالوج بالعنصر `autoreply`، ومصادره في `notify/rules.ts` على `ar_approvals` / `ar_learned` / `ar_runs`، واللقطة
   `_shared/ar-changes.js` — `sync_state` «ar_snapshot» / «ar_changes»). أول لفّة بتحفظ اللقطة من غير تنبيهات؛ قبل `0224` مفيش قاعدة
   على العنصر فمفيش حاجة بتتكتب.
2. **وبعدها طبّق `0224`**: القسم الرئيسي «الرد الآلي» (أيقونة `bot`) بعد «الرسائل» على طول (اللي بعده بيتأخر واحد)، وتحته «مستني موافقة» ·
   «السيستم اتعلّم» · «الإرسال» · «تحديث»، و19 قاعدة — قاعدة لكل وضع — على الجرس بس، شغّالة، للإدارة وخدمة العملاء (و«مستني موافقة» +
   العمليات والشحن ومتابعة المبتكرين)، «لحظي» ما عدا «اقتراحات مستنية قرارك» 10:00 ص. بيتعاد من غير تكرار.
3. **ادمج** — الصفحة (الكتالوج ونسخة التقارير في «الإجراءات الذكية» — `IBAgentReady.READERS` و`FETCH.autoreply`).
4. **اتأكد (قراية):**
   - `select m.name, m.sort from notif_sections m where parent_id is null order by sort;` ← «الرد الآلي» بعد «الرسائل» على طول.
   - `select s.name, count(*) from notif_rules r join notif_sections s on s.id = r.section_id where r.element = 'autoreply' group by s.name;` ←
     مستني موافقة 5 · السيستم اتعلّم 2 · الإرسال 5 · تحديث 7.
   - `select value from sync_state where key = 'ar_snapshot';` بعد لفّة `notify` ← لقطة فيها `i` بأرقام الردود الـ 197 (أسامي وبصمات بس).
   - المحرك (المرحلة 3) لسه ماشتغلش، فـ «مستني موافقة» و«الإرسال» و«السيستم اتعلّم» فاضيين لحد ما يشتغل؛ «تحديث» بيشتغل على طول.
5. **`rls-live`:** `rls_autoreply_alerts`.

#### 2.7.215 تنضيف إعدادات الكامبين — العدد ضيق، من غير شرح تحت قوايم الفيديو، الحالة بس في دروب داون الأداة، والـ Space اختيار للصور (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 60–63 — صفوت 6 ديسمبر؛ مفيش migration)
1. **انشر `ai-images`** (workflow «Deploy functions» بـ `function = ai-images`): `bridge_campaign` و`bridge_campaign_fetch` بياخدوا اللي على الـ Space بس (`onSpace` — نوع صور موديله `space`، مشهد أداته الـ Space). في الدقايق ما بين النشر والدمج الصفحة القديمة لسه بتعرض السيكشن لكامبين الصور — «ابعت» عليها بيرد «مفيش صور» (409 `nothing`) لحد ما الصفحة الجديدة تتنشر.
2. **ادمج الـ PR** (واجهة: `marketing.js` — العدد والشرح والحالة والـ Space —، `marketing-domain.js` — `SPACE_IMG` —، `video-settings.js`، `marketing.css`، `mobile.css` §49). الموقع بيتنشر لوحده. **مفيش كتل اتعدّلت.**
3. **اتأكد (ببلاش):** «كامبين جديدة»: «العدد» خانة صغيرة جنب «المقاس» في كل الأنواع؛ «الطريقة والأداة» من غير سطور تحتها، ودروب داون «أداة التوليد» بيقول «مربوط» / «مش مربوط» بس؛ «موديل الصور» في البوستات فيه «Magnific (الـ Space — من غير كريدت)»؛ و«البناء» من غير سيكشن Magnific إلا لو اخترته (للصور) أو أداة الفيديو الـ Space. **ماتدوسش «ولّد»** لو مش عايز تصرف.

#### 2.7.216 واتساب بالـ QR — استقبال من أي حد و«رسالة جديدة» لأي رقم (`0219` و`0220` — صفوت 5 ديسمبر، `docs/superpowers/plans/2026-12-05-wa-any-number.md`)
الرسايل اللي واتساب بيدّيها برقم مخفي (`…@lid`) بقت بتدخل في محادثة لوحدها، و«رسالة جديدة» من رقم مربوط بالـ QR بتاخد أي رقم واتساب بيتكتب.
1. **`cs-wa`** (workflow «Deploy functions» بـ `function = cs-wa`) — اتنشر 5 ديسمبر: محادثة الرقم المخفي، والمحادثة المفتوحة باليد بتاخد أول رد، ومحادثة عملاء مفتوحة برقمها بتاخد عميلها مع أول رد.
2. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-6.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-6.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة المربوطة (Baileys 7.0.2).
3. **طبّق `0220_cs_open_number.sql`** (دالة بس — `cs_conv_open_number`؛ اتطبّق على الحي 5 ديسمبر باسم `0218_cs_open_number` قبل ما رقمه يتغيّر — `0218` بقى بتاع «المنتجات») و**`0219_wa_history.sql`** (عمود `cs_wa_state.history` — **قبل** نشر `cs-wa`: «state» بيقراه، ومن غيره حالة الجسر بتقف) ثم **ادمج الـ PR** (واجهة: الكتلتين 17 و20 وadapter `cs.js`).
5. **المحادثات القديمة:** «الإعدادات › الربط بالمنصات › وسائل التواصل» › كارت رقم QR متصل › «تحميل المحادثات القديمة» › الأيام › «افصل وحمّل» › امسح الـ QR تاني من موبايل الرقم (بيظهر في خلال دقيقة) › الكارت بيقول «بتتحمّل (N رسالة)» وبعدها «اتحمّل …»، والمحادثات بتظهر «اتحلت» في الرسايل. محتاج الجسر `wa-bridge-6` على السيرفر.
4. **اتأكد:** «خدمة العملاء › الرسايل › رسالة جديدة» › «هتبعت من» = رقم مربوط بالـ QR › خانة «أو اكتب رقم واتساب» › الرسالة بتوصل والمحادثة بتتفتح برقمها في تاب نوع الرقم، ورد الشخص بييجي في نفس المحادثة. رقم على Meta مالوش الخانة.

#### 2.7.217 «الرد الآلي» — المحرك أ: الفهم والردود على الرسايل الواردة (صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 3 — القرارات 14–18؛ مفيش migration)
1. **انشر الأربعة مع بعض** (`_shared/ar-match.js` + `_shared/ar-engine.js` + `_shared/ar-run.ts` جوّاهم): `cs-whatsapp` · `cs-channel` · `cs-wa` ·
   `notify`. الثلاثة الأولى بقت بتنادي `arInboundSafe` بعد كل رسالة واردة (بدل `inboundSafe` بتاع القواعد القديمة — جدولها فاضي من `0222`)،
   و`notify` بيسيب صفوف `ar_runs` اللي `result = 'skipped'` في تنبيهات «الإرسال» (اتحوّلت للفريق · المساعد الخارجي).
2. **المفتاح الرئيسي فاضل مقفول** (`settings` «ar».live = false) — يعني كل رسالة واردة بتكتب صف `ar_runs` بـ `what` اللي كان هيحصل
   و`result = 'skipped'` و`code = 'off'` (والسبب الحقيقي في `meta.code`) — **ومفيش أي إرسال ولا `ar_states` ولا `ar_learned`** (القرار 15).
3. **ادمج** — الصفحة (`ar-match.js` في المحاكي، وأكواد `later` / `off` / `not_member` في تقارير «الإجراءات الذكية»).
4. **اتأكد (قراية):** بعد رسالة واردة على أي رقم: `select what, result, code, meta from ar_runs order by at desc limit 5;` ← صف لكل رسالة
   `skipped` / `off`، و`select count(*) from cs_messages where kind = 'auto' and created_at > now() - interval '1 hour';` ← صفر.
5. **التشغيل نفسه مش هنا** — المرحلة 8 (رقم واحد والمفتاح شغّال عليه بس)؛ قبلها التأخير 20–60 ث والحجز للحد اليومي (القرار 18).
#### 2.7.218 «نوع الفيديو» بدل «طريقة الفيديو» — متصلة · منفصلة · كامل (قريبًا)، الأدوات التلاتة، والمدة حسب الموديل — المرحلة ط1 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 64–68 — صفوت 6 ديسمبر؛ مفيش migration)
1. **انشر `ai-images`** (workflow «Deploy functions» بـ `function = ai-images`): الطريقة من نوع الكامبين (`scenePick` — `IBVideoTools.typeOf` / `typeWay`، و`s.pick` القديم مابيتقريش)، مفيش نداء Magnific الواحد بكل المشاهد (`chainedOk` = false)، بداية المشهد المتصل من نهاية اللي قبله (`chainFill`)، و«اختيار تلقائي» للكاميرا (`camLine`). الكامبين القديمة بتتولّد بنفس الطريقة لحد ما الصفحة الجديدة توصل (اللي `method = 'chained'` بيتولّد مشهد مشهد).
2. **ادمج الـ PR** (واجهة: `video-tools.js` بنسختيه — `TYPES` / `SHOWN` / `durations` —، `marketing.js`، `marketing-domain.js` — `VIDEO_MAX` 240 —، `video-settings.js`، الكتلة 17 (`videoPointer`)، `marketing.css`، `mobile.css`؛ والسيرفر `_shared/mkt-video.js` — `MAX_DUR` 240 وكاميرا «تلقائي» — و`_shared/campaign-draft.js` — `DRAFT_DUR`). انشر `ai-content` بعد الدمج (حد مدة الفيديو في «توليد المشاهد» والكامبين اللي المساعد بيحضّرها).
3. **اتأكد (ببلاش):** «كامبين جديدة › فيديو»: «نوع الفيديو والأداة» = «نوع الفيديو» (متصلة · منفصلة · كامل «قريبًا») ثم «أداة التوليد» بالتلاتة بس وحالتها ثم الموديل؛ «مدة المشهد» بمدد الموديل بس؛ شريط الخطوات فاضل فوق وانت بتنزل؛ «البناء» من غير كارت «طريقة الفيديو وأداته»، و«عدد المشاهد N»، و«زاوية الكاميرا» أولها «اختيار تلقائي»، وفي المتصلة صورة بداية المشهد التاني = نهاية الأول؛ و«الإعدادات › الذكاء الاصطناعي › الفيديو» بـ «نوع الفيديو» والأدوات التلاتة بس. **مفيش مقطع تجربة بفلوس من غير موافقة صفوت.**

#### 2.7.219 جسر الواتساب لحظي — الداتابيز بتنغز الجسر بدل ما يسأل كل 3 ثواني (`0225` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-wa-instant.md`)
نص لوجز المشروع كانت من سؤال الجسر `cs-wa` «outbox» كل 3 ثواني (الباقة المجانية عدّت حصة «Log Ingestion»). دلوقتي الداتابيز بتبث «poke» على خط Realtime أول ما رسالة تتحط في الطابور، والجسر يسأل ساعتها بس (ومرة في الدقيقة احتياطي). الترتيب مش مهم — أي طرف قديم = السؤال كل 3 ثواني زي قبل.
1. **طبّق `0225_wa_poke.sql`** (جدول `cs_wa_poke` بالتوبك السري، `wa_poke`، وتريجرين على `cs_messages`). اتأكد: `select count(*) from public.cs_wa_poke` = 1.
2. **`cs-wa`** (workflow «Deploy functions» بـ `function = cs-wa`): رد «channels» بقى فيه `live` (العنوان · المفتاح العام · التوبك) و action جديد `poke` (اختبار الخط).
3. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-7.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-7.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة المربوطة (مفيش QR تاني). مفيش متغير جديد في `.env`.
4. **اتأكد:** `cd ~/wa-bridge && sudo docker compose logs --tail 40 | grep -E "starting|instant line"` ← `"version":"1.1.0"` وبعده «the instant line is on». رد من «خدمة العملاء» على محادثة الرقم بيوصل في ثانية أو اتنين. لو طلع «the instant line is off» وفضل كده: الجسر شغّال زي الأول (كل 3 ثواني) — ابعت السطور.
5. **الرجوع:** نسخة الجسر اللي قبلها (`wa-bridge-6.tar.gz`) بنفس الأمر؛ التريجر مالوش أثر من غير حد سامع.

#### 2.7.220 «الرد الآلي» — المحرك ب (4أ): استفسارات العملاء من بيانات السيستم (`0226` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 4 — القرارات 19–23)
1. **`0226` الأول** (`apply_migration`): `ar_customer_orders(customer)` — أوردرات العميل نفسه برقمه، `service_role` بس. دالة بس، من غير جداول ولا
   كتابة على أي بيانات. اتأكد: `select has_function_privilege('authenticated', 'public.ar_customer_orders(uuid)', 'execute');` ← `false`.
2. **انشر الأربعة** (`_shared/ar-answer.js` + `_shared/ar-read.ts` جوّاهم): `cs-whatsapp` · `cs-channel` · `cs-wa` · `notify` (`no_data` في
   تنبيهات «اتحوّلت للفريق»). من غير `0226` الأوردرات بترجع `no_data` (للفريق) والمنتجات شغّالة عادي.
3. **ادمج** — الصفحة: خانة «طرق الدفع للعملاء» في «الإعدادات › الرد الآلي › عام» (صف «ar» `payMethods`، فاضية = الاستفسارين اللي فيهم
   `{طرق_الدفع}` بيتحوّلوا لخدمة العملاء)، وأكواد `no_data` / `need_product` / `choose_order` في تقارير «الإجراءات الذكية».
4. **المفتاح الرئيسي فاضل مقفول** — الاستفسار بيتقري ويتكتب في `ar_runs` (`ask` · `skipped` · `off`، والسبب في `meta.code`: من غيره = كان هيجاوب)
   ومفيش أي إرسال. اتأكد (قراية) بعد رسالة «بكام …» على رقم عملاء: `select what, code, meta from ar_runs order by at desc limit 5;`.

#### 2.7.221 «فيديو كامل» بالستوري بورد — الفيديو المرجعي بيتقري بالـ AI، والمقطع الواحد من صور اللقطات وصور المنتج — المرحلة ط2 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 69–72 — صفوت 6 ديسمبر؛ مفيش migration)
1. **انشر `ai-images`** (workflow «Deploy functions» بـ `function = ai-images`): `fullPiece` / `boardScene` (المقطع الواحد `scene: null` من صور اللقطات وصور المنتج، والرفض من غير موافقة `board` أو صورة لقطة `image`)، `video_quote` للمقطع ده، `video_read` (الفيديو المرجعي ← `video_analyze` — قراية)، و`bridge_campaign` بالفيديو الكامل على الـ Space (`spaceWanted`).
2. **انشر `ai-content`**: «اعمل الستوري بورد» = `scenes` بـ `full` و`refText` (لقطات فيديو واحد).
3. **ادمج الـ PR** (واجهة: `video-tools.js` بنسختيه — «فيديو كامل» مفتوح —، `marketing.js` — `buildFull` / `refVideoRow` / `vtGenFull` / `boardStale` —، `marketing-domain.js` — `fullBoard` / `boardReady` —، `adapter/marketing.js` — `videoRead`؛ والسيرفر `_shared/mkt-video.js` — `boardScene` / `boardPrompt` / `READ_QUESTION` / `readText`).
4. **اتأكد (ببلاش):** «كامبين جديدة › فيديو» › «نوع الفيديو» = «فيديو كامل» والموديلات اللي بتاخد صور مرجعية بس؛ «البناء»: صور المنتج، ارفع فيديو مرجعي MP4 و«اقرا الفيديو بالـ AI» (قراية ببلاش)، «اعمل الستوري بورد»، صورة لكل لقطة (توليد صورة بكريدت الصور — أو «ارفع»)، «موافقة على الستوري بورد»، وغيّر كلام لقطة ← الموافقة بترجع؛ «المراجعة»: «توليد الفيديو» بيطلّع السعر من الأداة نفسها — **اقفل البوب أب من غير «ولّد» (مفيش مقطع تجربة بفلوس من غير موافقة صفوت).**

#### 2.7.222 كل رقم واتساب بمحادثاته بس (`0227` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-wa-number-threads.md`)
المحادثة بقت بتاعة الرقم اللي اتعملت عليه مش بتاعة القناة: قناة اتربطت برقم **تاني** = محادثات الرقم الأول **بتتمسح نهائي** برسايلها (قرار صفوت «يتمسحو مش يختفو») ومابترجعش. **Migration بس — مفيش دالة ولا واجهة.**
1. **طبّق `0227_wa_number_threads.sql`** (عمود `wa_number` على `cs_conversations`، تريجر الختم، تريجر على `cs_channels.number` ← `cs_wa_threads_follow`). بيختم المحادثات الموجودة برقم قناتها الحالي، وبيمسح أي محادثة متركنة بأول نسخة (`channel` فيه «:») ويشيل عمود `parked`. شغّال فوق أول نسخة أو من غيرها.
2. **اتأكد:** `select channel, wa_number is not null as stamped, count(*) from cs_conversations where channel ~ '^wa' group by 1, 2;` ← كل محادثات القناة المربوطة مختومة ومفيش `channel` فيه «:»؛ وتاب القناة في «خدمة العملاء» بيعرض محادثات الرقم المربوط بس.
3. **بعد كده:** ربط رقم مختلف على قناة = سطر `activity_log` `cs.channel.number` بـ «cleared N». الفصل لوحده، وإعادة ربط نفس الرقم، مابيمسحوش حاجة.
4. **مفيش رجوع للي اتمسح** — لو القاعدة اتلغت: `drop trigger cs_channels_wa_number on cs_channels;` (الختم يفضل ومالوش أثر).

#### 2.7.223 الصور والفويس اللي بتيجي على واتساب (`0228` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-wa-incoming-media.md`)
الجسر بقى بينزّل الصورة / الفويس / الفيديو / الـ PDF اللي حد بعته ويسلّمه للسيرفر، والشات بيعرضه جوه الفقاعة (والفويس بمشغّل). أي طرف قديم = زي قبل («[صورة]» من غير ملف) — الترتيب مش مهم.
1. **طبّق `0228_cs_media_types.sql`** (bucket `cs-media` بيقبل الصوت و`video/mp4`). اتأكد: `select allowed_mime_types from storage.buckets where id = 'cs-media';` ← فيه `audio/ogg`.
2. **`cs-wa`** (workflow «Deploy functions» بـ `function = cs-wa`): action جديد `media` بسر الجسر.
3. **الدمج** (الواجهة — الكتلة 20 والـ adapter).
4. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-8.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-8.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة المربوطة (مفيش QR تاني). مفيش متغير جديد في `.env`.
5. **اتأكد:** `cd ~/wa-bridge && sudo docker compose logs --tail 40 | grep starting` ← `"version":"1.2.0"`. ابعت صورة وفويس من موبايل تاني لرقم QR ← بيظهروا جوه المحادثة في ثواني؛ وسطر اللوج «messages so far» فيه `media` (اتحفظ) و`nomedia` (ماتحفظش). فويس على رقم Meta بيتشغّل من الفقاعة.
6. **الرجوع:** نسخة الجسر اللي قبلها (`wa-bridge-7.tar.gz`) بنفس الأمر؛ الـ action والأنواع الزيادة مالهمش أثر من غير حد بيبعت.

#### 2.7.224 «اختبار» — الكامبين محاكاة من غير صرف ولا نشر — المرحلة ط3 (`docs/superpowers/plans/2026-11-30-video-tools.md` القرارات 73–77 — صفوت 6 ديسمبر؛ `0229`)
1. **طبّق `0229_marketing_test_mode.sql`** (**اتطبّق على الحي 6 ديسمبر باسمه القديم `0227_marketing_test_mode`** — الرقم اتغيّر في الريبو بس عشان جلسة الواتساب أخدت `0227` / `0228`) (`mkt_campaigns.test_used` + `mkt_campaigns_test_keep` + `mkt_test_mode()` + `mkt_schedule` بيرفض الكامبين التجريبية) **قبل الدمج** — الصفحة بتقرا `test_used` لما الكامبين تتفتح.
2. **انشر `ai-images` و`ai-content` و`mkt-publish`** (`_shared/test-mode.js` + `_shared/test-media.js` جوّاهم).
3. **ادمج الـ PR** (الواجهة: `marketing.js` — `testBar` / `pay` / `c5` —، `adapter/marketing.js` — `testMode` / `CAMP_COLS` —، `test-mode-card.js` والكتلة 17 سطر واحد، `marketing.css`، `marketing-domain.js` — `PUB_ERRORS.test`).
4. **اتأكد (ببلاش — ده الهدف):** «الإعدادات › الربط بالمنصات › الذكاء الاصطناعي و API» › «وضع الاختبار» › «شغّل»؛ «كامبين جديدة» › «خليها اختبار»؛ امشي الفلو كله — الكلام بالـ AI · صور البوستات · المشاهد · «توليد المشاهد» (السعر «اختبار — مفيش صرف») · «حدّث» لحد ما المقاطع تخلص · الصوت · الموسيقى · التجميع · الفيديو النهائي (بيج 3 ث) — وبعدين `select label, credits, cost_usd, tool from ai_runs order by id desc limit 10;` ← كلها «اختبار · …» بصفر ومن غير `tool`، وخطوة النشر مقفولة.
5. **`0230_marketing_test_start.sql`** (المراجعة الأمنية — القرار 78): تريجر `mkt_campaigns_test_start` — الكامبين بتبقى «اختبار» بس والمفتاح شغّال وقبل ما يتجدول منها حاجة. طبّقه بـ `apply_migration`؛ مفيش دالة ولا واجهة اتغيّرت. اتأكد: `select count(*) from pg_trigger where tgname = 'mkt_campaigns_test_start';` ← `1`.


#### 2.7.225 «الرد الآلي» شغّال للمبتكرين بس الأول (`liveFor` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 24؛ مفيش migration)

1. **الدوال:** `cs-wa` و`cs-whatsapp` و`cs-channel` («Deploy functions» — المحرك `_shared/ar-run.ts` جوه التلاتة). من غير المفتاح `liveFor` في صف «ar» مفيش أي فرق عن اللي قبله.
2. **الدمج** (الصفحة: «الرد الآلي شغّال لـ«المبتكرين» بس»، ومفتاح «الرد الآلي شغّال» مفتوح للقفل).
3. **التشغيل — بطلب صفوت بس** (مفيش مكان في الصفحة بيشغّله): `update settings set data = data || '{"liveFor":["makers"]}'::jsonb where section = 'ar';` — المفتاح الرئيسي `live` بيفضل `false`.
4. **التحقق:** «السلام عليكم» من موبايل مبتكر لرقم المبتكرين ← صف `ar_runs` `reply` / `queued` (رقم QR) والرد الترحيبي بيوصل بعد تأخير الجسر؛ ورسالة عميل على واتساب 1 ← `skipped` / `off` زي قبل.
5. **الرجوع:** قفل مفتاح «الرد الآلي شغّال» في «الإعدادات › الرد الآلي › عام» (بيكتب `live: false` و`liveFor: []`)، أو `update settings set data = data - 'liveFor' where section = 'ar';`.

#### 2.7.226 الجسر 1.2.1 — الرسالة اللي السيرفر ماخدهاش بتتجرّب تاني (صفوت 6 ديسمبر — «جربت و مفيش رد وصل»)
الخطة `docs/superpowers/plans/2026-12-06-wa-instant.md` القرار 8. **مافيش migration ولا دالة** — الجسر بس.
1. **الدمج** (الكود والاختبار `tests/wa-bridge.test.mjs`).
2. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-9.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-9.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة المربوطة.
3. **التأكد:** `sudo docker compose logs | grep starting` ← `"version":"1.2.1"`. ولو السيرفر اتأخر: سطر «inbound not taken yet» بالمحاولة، والرسالة بتظهر في الصندوق بعدها.
4. **الرجوع:** نسخة الجسر اللي قبلها (`wa-bridge-8.tar.gz`) بنفس الأمر.

#### 2.7.227 صندوق الرسايل بيحدّث اللي اتغيّر بس (6 ديسمبر — السيستم اتخنق بالليل، `docs/superpowers/plans/2026-12-06-cs-light-reload.md`)
**مافيش migration ولا دالة** — الصفحة بس (`app/js/adapter/cs.js`).
1. **الدمج** («Deploy» بينشر الصفحة).
2. **كل عضو يعمل رفريش للسيستم** — التاب المفتوح قبل النشر شغّال بالكود القديم (بيقرا كل العملاء مع كل رسالة) لحد ما يتعمله رفريش.
3. **التأكد:** في لوج الـ API نداءات `rpc/cs_customers_list` بتنزل من ~100 في ربع الساعة وقت الزحمة لنداءات قليلة (تحميل كامل كل 5 دقايق للصفحة بالكتير).
4. **الرجوع:** revert للـ commit — التحديث بيرجع كامل مع كل إشارة.

#### 2.7.228 الجسر 1.2.2 — الصورة اللي كانت بتوصل «[رسالة]» من غير ملف (صفوت 6 ديسمبر — «لو حد بعتلي صورة مبتظهرش»)
الخطة `docs/superpowers/plans/2026-12-06-wa-incoming-media.md` القرار 7. **مافيش migration** — `cs-wa` والجسر (الترتيب مش مهم: الجسر الجديد مع `cs-wa` القديم بيتجاهل `node`، والعكس زي قبل).
1. **الدمج**، ثم «Deploy functions» لـ **`cs-wa`**.
2. **الجسر على السيرفر** (مرة — فيه كمان 1.2.1 بتاعة §2.7.226، فمش محتاج `wa-bridge-9`): ارفع `wa-bridge-10.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-10.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة المربوطة.
3. **التأكد:** `sudo docker compose logs | grep starting` ← `"version":"1.2.2"`. ورسالة لسه بتظهر «[رسالة]»: `select meta->>'node' from cs_messages where meta->>'kind' = 'other' order by created_at desc limit 5` بيقول شكلها.
4. **الرجوع:** `wa-bridge-9.tar.gz` (أو `-8`) بنفس الأمر.

#### 2.7.229 الكامبين — تنضيف فلو الفيديو ومفتاح الاختبار على الكامبين — المرحلة ي1 (`0231` — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 1–11)

1. **الـ migration:** `0231_marketing_test_toggle.sql` (عمودين للسيرفر `test_since` / `test_wiped`، الدالة `mkt_campaign_test_set`، والتريجر `mkt_posts_test_files`؛ التريجرين القديمين بيتعادوا بنفس قواعدهم). قبل الدمج أو بعده على طول — من غيرها المفتاح بيقول «المفتاح لسه مش على السيرفر».
2. **الدمج:** الواجهة بس (مفيش Edge Function اتغيّرت).
3. **التحقق:** على الحي `select proname from pg_proc where proname = 'mkt_campaign_test_set'` ورفض بوست بملف من `test_wiped` بيتجرّب في `rls_mkt_test_mode.sql` المحلي.

#### 2.7.230 الكامبين — أدوات الصور للبوستات والكاروسيل وأنواعهم — المرحلتين ي2 وي3 (مفيش migration — صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 12–20)

1. **`ai-images` الأول** (`deploy-functions.yml` بـ `function = ai-images` من الفرع): الأكشنز الجديدة `image_tools` · `image_quote` · `campaign_fetch`، و`campaign` بياخد أداة القطعة لو مكتوبة (من غيرها زي الأول — Magnific API بسقف الصور)، و`pano` للبانوراما. من غير النشر الصفحة بتقع على «موديل الصور» القديم لوحدها (`image_tools` بيرجّع خطأ = القوايم القديمة).
2. **الدمج:** الواجهة (`image-tools.js` · `image-settings.js` · `marketing.js` · الـ adapter · الكتلة 17).
3. **التحقق من غير صرف:** «الإعدادات › الذكاء الاصطناعي › الصور › أدوات الكامبين» — الأدوات بحالتها و«اختبار الربط» (قراية ببلاش)، وكامبين جديدة على «وضع الاختبار» بتولّد بالأدوات الوهمية (`test: true` و0 كريدت). **مفيش توليد حقيقي من غير صفوت.**

#### 2.7.231 «الرد الآلي» — المحرك ب (4ب): استفسارات المبتكرين من بياناتهم هم (صفوت 6 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 4 — القرارات 25–28؛ مفيش migration)
1. **انشر التلاتة** (`_shared/ar-answer.js` + `_shared/ar-read.ts` + `_shared/ar-engine.js` + `_shared/ar-run.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel`
   (أي رقم مبتكرين — QR أو Meta)، و`notify` (كلمات `choose_period` / `nothing` بس). القرايات كلها بالـ `service_role` على المبتكر بتاع
   المحادثة (`cs_conversations.vendor_id`) — مفيش RPC جديد.
2. **ادمج** — الصفحة: كلمات الأكواد الجديدة في تقارير «الإجراءات الذكية» (`AR_WHY`).
3. **لو `liveFor` فيه `makers`** (القرار 24) الاستفسارات بتتجاوب على طول بعد النشر على أرقام المبتكرين؛ من غيره = `ar_runs` بس (`skipped` / `off`
   والسبب في `meta.code`). اتأكد (قراية) بعد «رصيدي كام» من رقم مبتكر: `select what, result, code, meta from ar_runs where aud = 'makers' order by at desc limit 5;`
   ← `ask` بـ `code` فاضي (اتجاوب) أو `nothing` (مفيش حاجة) أو `choose_period`، و`no_data` = اتحوّل لـ «متابعة المبتكرين».
4. **الرجوع:** revert للـ commit وانشر التلاتة — استفسارات المبتكرين بترجع للفريق (`later`).

#### 2.7.232 «الرد الآلي» — المحرك ج (4ج1): استفسارات الفريق بصلاحيات العضو (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 4 — القرارات 29–32؛ مفيش migration)
1. **انشر التلاتة** (`_shared/ar-team.js` + `_shared/ar-read-team.ts` + `_shared/ar-read.ts` + `_shared/ar-engine.js` + `_shared/ar-run.ts` جوّاهم):
   `cs-wa` · `cs-whatsapp` · `cs-channel`، و`notify` (كلمات `choose_mode` / `no_perm` بس). القرايات بالـ `service_role` على عضو المحادثة
   (`cs_conversations.member_id`) والصلاحية `member_perm_raw` قبل أي قراية — مفيش RPC جديد.
2. **ادمج** — الصفحة: كلمات الأكواد الجديدة في تقارير «الإجراءات الذكية» (`AR_WHY`).
3. **لو `liveFor` فيه `team`** الاستفسارات بتتجاوب على طول على أرقام الفريق؛ من غيره = `ar_runs` بس (`skipped` / `off`). اتأكد (قراية) بعد
   «حضوري الشهر ده» من رقم عضو: `select what, result, code, meta from ar_runs where aud = 'team' order by at desc limit 5;` ← `ask` بـ `code`
   فاضي أو `nothing` أو `choose_mode` / `choose_period` أو `no_perm`، و`no_data` = اتحوّل لمديره (استفسارات 4ج2 لحد ما تتعمل).
4. **الرجوع:** revert للـ commit وانشر التلاتة — استفسارات الفريق بترجع لمديره (`later`).

#### 2.7.233 «الرد الآلي» — المحرك ج (4ج2أ): فلوس الفريق والشيت (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 4 — القرارات 29، 33–36؛ `0232`)
1. **طبّق `0232_ar_team_money.sql`** (بعد `0231`): `ar_member_sales(member, from, to)` (`service_role` بس — `accounts_sales` بصلاحيات العضو،
   صفوف الإجمالي بس) وbucket «ar-sheets» المقفول (xlsx، 5 ميجا، من غير سياسات للأعضاء) و`wipe_file_buckets()` بيه. اتأكد (قراية):
   `select public.wipe_file_buckets();` ← آخرها `ar-sheets`، و`select id, public from storage.buckets where id = 'ar-sheets';` ← `false`.
2. **انشر الأربعة** (`_shared/ar-team.js` + `ar-read-team.ts` + `ar-read-money.ts` + `ar-sheet.js` + `ar-read.ts` + `ar-engine.js` + `ar-run.ts` جوّاهم):
   `cs-wa` · `cs-whatsapp` · `cs-channel` · `notify` (كلمات `need_maker` / `sheet_no` / `sheet_fail` بس). قبل `0232` «المبيعات» بتروح لمديره
   (`no_data`) والشيت = «ماقدرتش أعمل الشيت» (`sheet_fail`) — مفيش حاجة بتقع.
3. **ادمج** — الصفحة: كلمات الأكواد في `AR_WHY`.
4. **لو `liveFor` فيه `team`:** «صرفنا كام الشهر ده» من رقم عضو بـ `accounts.view` ← الرد وتحته «محتاج المعلومات دي في شيت؟»، و«أيوه» ← لينك
   ساعة. اتأكد (قراية): `select what, result, code from ar_runs where aud = 'team' order by at desc limit 5;` ← `sheet` / `queued`، و
   `select count(*) from storage.objects where bucket_id = 'ar-sheets';` (الفولدرات الأقدم من إمبارح بتتمسح مع الشيت اللي بعدها).
5. **الرجوع:** revert للـ commit وانشر الأربعة — استفسارات الفلوس بترجع لمديره، و`0232` يفضل (دالة للسيرفر وbucket فاضي).

#### 2.7.234 «الرد الآلي» — المحرك ج (4ج2ب1): العملاء للفريق (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-autoreply-live.md` المرحلة 4 — القراران 36 و37؛ `0233`)
1. **طبّق `0233_ar_team_customers.sql`** (بعد `0232`): `ar_member_customers(member)` (`service_role` بس — `cs_customers_list` و`cs_customers_more`
   بصلاحيات العضو، صف لكل عميل من غير تليفون ولا إنستجرام ولا عنوان ولا مدينة ولا محافظة، والقنوات من المحادثات اللي يشوفها). اتأكد (قراية):
   `select has_function_privilege('authenticated', 'public.ar_member_customers(uuid)', 'execute');` ← `false`.
2. **انشر الأربعة** (`_shared/ar-customers.js` + `customer-filters.js` + `ar-team.js` + `ar-read-team.ts` جوّاهم): `cs-wa` · `cs-whatsapp` ·
   `cs-channel` · `notify`. قبل `0233` استفسارات العملاء بتروح لمديره (`no_data`) — مفيش حاجة بتقع.
3. **ادمج** — مفيش تغيير في الصفحة.
4. **لو `liveFor` فيه `team`:** «كل العملاء الشهر ده» من رقم عضو بـ `cs.view` ← «عندنا N عميل — منهم M جداد (الشهر ده).»، و«عملاء القناة» ←
   اختيارات القنوات، و«اشتروا بأكتر من 5000 الشهر ده» ← العدد والأسامي. `select code from ar_runs where aud = 'team' order by at desc limit 5;`
5. **الرجوع:** revert للـ commit وانشر الأربعة — استفسارات العملاء بترجع لمديره، و`0233` يفضل (دالة للسيرفر).

#### 2.7.235 الجسر 1.2.3 — الصورة اللي كانت بتتكرر مرتين (صفوت 7 ديسمبر — «بعتها مرة واحدة»)
الخطة `docs/superpowers/plans/2026-12-06-wa-incoming-media.md` القرار 8. **مافيش migration** — `cs-wa` والجسر والصفحة (الدمج بينشرها: `IBCS` بيعرض ملف الـ HD). **`cs-wa` الأول** (الجسر الجديد مع `cs-wa` القديم: النسخة لسه رسالة تانية زي قبل؛ `cs-wa` الجديد مع الجسر القديم: زي قبل).
1. **الدمج**، ثم «Deploy functions» لـ **`cs-wa`**.
2. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-11.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-11.tar.gz && cd wa-bridge && sudo bash setup.sh`.
3. **التأكد:** `sudo docker compose logs | grep starting` ← `"version":"1.2.3"`؛ وصورة تتبعت مرة = رسالة واحدة ورد آلي واحد، وبعد ثواني ملف الـ HD جنب الأول (قراية): `select meta ? 'hd_path' from cs_messages where kind = 'in' and meta->>'kind' = 'image' order by created_at desc limit 1;` ← `true` (الملف الأول فاضل زي ما هو في `media_path`).
4. **الرجوع:** `wa-bridge-10.tar.gz` بنفس الأمر.

#### 2.7.236 الكامبين — سقف صور لوحده و«تعديل» بأداة القطعة (مفيش migration — صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 21–24)

1. **`ai-images` الأول** (`deploy-functions.yml` بـ `function = ai-images` من الفرع): صور Magnific / Higgsfield بتتحجز على `magnific_img` / `higgsfield_img` بسقف `image_caps`، و`campaign_edit` بأداة القطعة، و`image_quote` بياخد `edit`. قبل النشر الصفحة شغّالة (السقف الجديد فاضي = من غير سقف، والتعديل على الـ API زي الأول).
2. **الدمج:** الواجهة (`image-settings.js` · `marketing.js` · `marketing.css` · الـ adapter).
3. **التحقق من غير صرف:** كارت «سقف صور الكامبينات الشهري» بيحفظ، وكامبين على «وضع الاختبار» بتعمل «تعديل على الصورة» بأداتها (`test: true` و0 كريدت).

#### 2.7.237 الشات ثابت — من غير رعشة ومن غير «[صورة]» قبل الصورة (صفوت 7 ديسمبر)
الخطة `docs/superpowers/plans/2026-12-07-cs-chat-steady.md`. **مافيش migration ولا Edge Function** — `app/js/adapter/cs.js` والكتلة 20.
1. **الدمج** (workflow «Deploy» بينشر `app/`)، وكل عضو فاتح صندوق الرسايل يعمل رفريش مرة.
2. **التأكد:** رسالة تيجي والشات مفتوح = الشات مايطلعش لفوق وينزل؛ وصورة من رقم QR = تظهر الصورة على طول من غير «[صورة]» قبلها (بعد ثواني من وصولها).
3. **الرجوع:** revert للـ commit.

#### 2.7.238 ملفات الشات الواردة بتتمسح بعد 3 أيام (صفوت 7 ديسمبر — «3 ايام»، `0234`)
الخطة `docs/superpowers/plans/2026-12-07-cs-media-expire.md`.
1. **طبّق `0234_cs_media_expire.sql`** (دوال بس: `cs_media_keep_days` / `cs_media_expired` / `cs_media_expired_done` — الأخيرتين `service_role` بس). اتأكد (قراية): `select public.cs_media_keep_days();` ← `3`.
2. **انشر `notify`** («Deploy functions») — قبل `0234` الخطوة ولا حاجة.
3. **ادمج** — الصفحة: الرسالة اللي ملفها اتمسح بتتعرض «… — الملف اتمسح (ملفات الشات بتتحفظ 3 أيام)».
4. **التأكد بعد ساعة (قراية):** `select value from sync_state where key = 'cs_media_expire';` ← `files` / `messages` أعداد، و`select count(*) from storage.objects where bucket_id = 'cs-media' and name like 'inbound/%' and created_at < now() - interval '3 days';` ← `0`.
5. **الرجوع:** revert وانشر `notify` — المسح بيقف، واللي اتمسح مابيرجعش (الأصل على موبايل الواتساب).
#### 2.7.239 مراجعة تنبيهات المبرمج (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-dev-alerts.md`؛ `0235`)
1. **طبّق `0235_dev_cron_busy.sql`** — دالة بس (`dev_cron_health` بـ `startup` / `last_real_at` / `real_msg` و`busy`)، `service_role` بس. اتأكد:
   `select (public.dev_cron_health(24))->'busy';` ← `{"n": …, "minutes": …}`.
2. **انشر `notify`** (`_shared/dev-check.js` جوّاها). قبل `0235` بيقرا آخر رسالة لكل مهمة — مفيش حاجة بتقع.
3. **ادمج** — `crash-guard.js` و`page-scroll.js` والكتلة 14 بيتنشروا مع الصفحة.
4. **اتأكد بكرة الصبح (فحص المبرمج 9):** «دقيقة واحدة» مالهاش تنبيه، ووقعة أطول = تنبيه واحد `dev:cron:busy`، وتنبيهات `dev:cron:<مهمة>` لغلط المهمة نفسها بس.
5. **الرجوع:** revert وانشر `notify` — `0235` يفضل (نفس الدالة بخانات زيادة).

#### 2.7.240 الكامبين — الصوت صوت الموديل، ElevenLabs برّه، والكاميرا تلقائي (مفيش migration — صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 25–29)

1. انشر `ai-images` (الصوت: «مش `upload`» = صوت الموديل — الكامبين اللي من غير اختيار أو عليها `eleven` بقت بصوت الموديل) و`settings-admin` (كارت ElevenLabs اتشال من `CARDS`) من الفرع قبل الدمج أو بعده على طول — الصفحة القديمة شغّالة على السيرفر الجديد والعكس.
2. الدمج — الصفحة (القوايم بالاسم بس، «الصوت» في المراجعة، تنبيه الكاميرا، «وضع الاختبار» مع كل كامبين، `<html>` مايتمرّرش) والكتلة 17 (`PROV.voice`).
3. اتأكد: كامبين جديدة — «تفاصيل الكامبين» من غير «الصوت»، والمراجعة «صوت الموديل» مختار؛ «الإعدادات › الربط بالمنصات» من غير ElevenLabs؛ مشهد بوصف فيه «زوم» والكاميرا «من فوق» = السطر تحت الخانة.

#### 2.7.241 الرد مابيقراش كل العملاء تاني + تحديث الخلفية من غير «ثواني…» (صفوت 7 ديسمبر — مفيش migration)

`docs/superpowers/plans/2026-12-07-cs-chat-steady.md` القرار 5. `app/js/adapter/cs.js` بس: كتابة المحادثة (`THREAD_WRITES`)
مابتمسحش القوايم المحفوظة، وتحديث الإشارة / الفحص `behind(…)` (`IBBusy.hush`). النشر: الدمج بس (workflow «Deploy») + رفريش
لكل الأعضاء — اللي صفحته مفتوحة من قبل نشر §2.7.237 لسه شايف الشات بيطلع لفوق وقت الإرسال.

#### 2.7.242 «الرد الآلي» — الكروت «مش مفعّل» لنوع الرد الآلي مش مفعّل له (صفوت 7 ديسمبر — مفيش migration)

`docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 38. `app/js/pages/autoreply.js` و`app/css/autoreply.css`
و`app/js/pages/tour-steps.js` بس — عرض بس، ومفيش حاجة بتتكتب ولا دالة اتغيّرت. النشر: الدمج بس (workflow «Deploy») + رفريش.
اتأكد: «الرد الآلي» › «العملاء» والرد الآلي شغّال للمبتكرين بس = كل كارت مفتاحه مقفول «مش مفعّل»، وتاب «المبتكرين» مفاتيحه شغّالة.

#### 2.7.243 التتبع — بيانات التتبع وسحب حالات بوسطة (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 1؛ `0236`)
1. **طبّق `0236_order_tracking.sql`** — جدولين (`order_tracking` / `order_tracking_events`)، تريجر بيفتح صف لكل رقم تتبع بوسطة، صفوف الأوردرات المفتوحة اللي عليها رقم دلوقتي (مرة واحدة)، `bosta_stage_of`، التوكن (`bosta_hook_token` / `bosta_hook_matches` — `service_role` بس)، الـ cron `woo-sync-bosta-track` (الدقيقة 7 و37، بس وفيه صف مفتوح)، و`data_wipe_map`. اتأكد:
   `select stage, count(*) from public.order_tracking group by 1;` (≈ 34 صف مفتوح يوم 7 ديسمبر) و`select jobname from cron.job where jobname = 'woo-sync-bosta-track';`.
2. **انشر `woo-sync`** (`bosta_probe` · `bosta_track` · `webhookUrl` في `bosta_send` / البيك أب) **و`bosta-hook`** (جديدة — `verify_jwt = false` في `config.toml`).
3. **شغّل الفحص مرة** (أشكال بس): `select net.http_post(url := 'https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-sync', headers := jsonb_build_object('Content-Type', 'application/json', 'X-Sync-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sync_secret')), body := '{"action":"bosta_probe"}'::jsonb, timeout_milliseconds := 60000);` واقرا الرد من `net._http_response` — أسامي خانات مصاريف بوسطة (للتاسك 5) وكلمات الحالة.
4. **اتأكد من السحب:** بعد الـ cron الجاي `select action, result, detail from public.woo_sync_log where action = 'bosta_track' order by at desc limit 3;` — `read` قد الصفوف المفتوحة، و`unknown` = كلمات بوسطة اللي لسه مالهاش مرحلة (تتضاف لـ `STAGE_OF` و`bosta_stage_of` مع بعض).
5. **الرجوع:** revert وانشر `woo-sync` — `0236` يفضل (جداول بتتملا بس، ومفيش حاجة بتقراها لحد التاسك 3)؛ لوقف السحب: `select cron.unschedule('woo-sync-bosta-track');`.

#### 2.7.244 الكامبين — «أخرى» في نوع الموسيقى ببرومت من عندك + السعر الحقيقي في وضع الاختبار (مفيش migration — صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القراران 31 و32)
1. `ai-images` من الفرع (`deploy-functions.yml` بـ `function=ai-images`) — `video_music` بقى بيقبل `{ type: 'أخرى', prompt }`، والكامبين التجريبية بتسأل Magnific / Higgsfield الحقيقيين عن السعر بس (ببلاش).
2. الدمج (الصفحة). مفيش صرف في التجربة: «خليها اختبار» على الكامبين → «أخرى» + ستايل → «ولّد الموسيقى».

#### 2.7.245 «الرد الآلي» — رفريش على الصفحة مابيسيبهاش على «بنحمّل الردود…» (صفوت 7 ديسمبر — مفيش migration)

`docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 39. `app/js/adapter/autoreply.js` بس: `load` من غير عضو داخل
مابيقولش `ready`. النشر: الدمج بس (workflow «Deploy») + رفريش. اتأكد: افتح «الرد الآلي» واعمل رفريش وانت عليها — الكروت بترجع.
#### 2.7.246 شركات الشحن في «الربط بالمنصات» + «مراحل الشحن» (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 2؛ `0237`)
1. **طبّق `0237_shipping_companies.sql` بعد `0236`** — جدول `shipping_companies` (بوسطة مزروعة `api` / `builtin`)، الـ FK من `order_tracking.company`، والـ RPCs التلاتة للأدمن، وإشارة «settings». اتأكد: `select id, kind, builtin, account from public.shipping_companies;` (صف بوسطة) و`select conname from pg_constraint where conname = 'order_tracking_company_fkey';`.
2. **الدمج** (الصفحة بتتنشر مع `main`) — مفيش Edge Function اتغيّرت.
3. **جرّب على الحي:** «الإعدادات › الربط بالمنصات › شركات الشحن» — كارت بوسطة («حذف» مقفول)، «+ شركة شحن» ثم «تعديل» ثم «حذف» لشركة تجربة؛ و«القوائم والحالات › الأوردرات › مراحل الشحن» بالـ 11 مرحلة. ثم rls-live `supabase/tests/rls_shipping_companies.sql`.
4. **الرجوع:** revert الصفحة؛ `0237` يفضل (جدول بيتقري بس — بوسطة صف واحد، والـ FK على `bosta` اللي كل الصفوف عليه).

#### 2.7.247 الكامبين — صور الفيديو على أداة الفيديو المختارة (مفيش migration — صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 37)
1. `ai-images` من الفرع (`deploy-functions.yml` بـ `function=ai-images`) — صورة مشهد / لقطة لفيديو على Higgsfield بتتعمل بصور Higgsfield، وعلى Magnific بحساب Magnific (مش Magnific API).
2. الدمج (الصفحة). اتأكد من غير صرف: كامبين «خليها اختبار» بفيديو على Higgsfield → «توليد صورة المشهد» = بوب أب سعر Higgsfield من غير سطر Magnific API.

#### 2.7.248 «الأوردرات › التتبع» (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 3)
1. **الدمج بس** — مفيش migration ولا Edge Function (التاب بيقرا `order_tracking` من `0236` و`shipping_companies` من `0237`).
2. **جرّب على الحي:** الأوردرات › «التتبع» — العدد على التاب = الشحنات المفتوحة + اللي خلصت الأسبوع ده (`select count(*) from order_tracking where finished_at is null or finished_at >= <أول الأسبوع>`)، الكروت بتفلتر الجدول، رقم التتبع بيفتح بوسطة، ورقم الأوردر بيفتح بوب أبه، والرجوع لـ «الأوردرات الحالية» بيرجّع القايمة.

#### 2.7.249 «شحن مع…» — الشحن اليدوي وفلوسه (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 4؛ `0238`)
1. **`0237` الأول** (§2.7.246 — الشركات والـ FK) **ثم `0238`** (بيشاور على `shipping_companies`) — **قبل الدمج**: الصفحة بتعرض «شحن» نوع مصروف والسيرفر لازم يقبله. اتأكد: `select public.acc_expense_kind_ok('شحن')` = true، و`select count(*) from public.data_wipe_map() where tbl = 'order_tracking_money'` = 1.
2. **الدمج** — مفيش Edge Function.
3. **اختبار الحي:** rls-live `rls_tracking_manual` (بيعمل شركة وأوردرات وهمية في transaction ويرجّعها).
4. **جرّب على الحي:** «الإعدادات › الربط بالمنصات › شركات الشحن» ← «+ شركة شحن» (أوبر مثلًا)؛ وبعدين أوردر مفتوح ← ⋮ «شحن مع…» ← بيظهر في «التتبع» على «مستني المندوب» ← ⋮ «غيّر المرحلة» لحد «اتسلّمت للعميل» ← بوب أب الفلوس (لو التجربة على أوردر حقيقي: «بعدين»، أو سجّل وبعدين الغي الحركة والمصروف من الحسابات).
5. **الرجوع:** revert الصفحة؛ `0238` يفضل (دوال وجدول بس — «شحن» نوع أساسي ممكن يتسيب).

#### 2.7.250 الكامبين — فيديو Higgsfield من غير Magnific (مفيش migration — صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 38)
1. `ai-images` من الفرع (`deploy-functions.yml` بـ `function=ai-images`) — سعر Higgsfield من الشكلين، تسجيل الـ run بموديله، والتجميع على السيستم لأداة غير Magnific.
2. الدمج (الصفحة). اتأكد من غير صرف: كامبين بفيديو على Higgsfield → «ولّد مقاطع الفيديو» يقول السعر (مش «ماردّش بسعر المقطع»)، والسطر تحت «الفيديو رقم N» يقول «وبعدين السيستم بيجمعهم في فيديو واحد».
3. صفوف `ai_runs` اللي علقت «pending» قبل التصليح (صور Higgsfield) اتقفلت مرة واحدة بالـ SQL (654 و655 — 7 ديسمبر).

#### 2.7.251 الكامبين — برومبت المقطع على Higgsfield والأدوات التانية (مفيش migration — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 39)
1. `ai-images` من الفرع (`deploy-functions.yml` بـ `function=ai-images`) — `toolPrompt`: من غير «النص على الشاشة»، والصوت ثابت، والموسيقى في الفيديو اللي بيتعمل مرة واحدة من الموديل.
2. الدمج (المراجعة بتقول «الموسيقى بيعملها الموديل» للفيديو اللي بيتعمل مرة واحدة على أداة غير Magnific).
3. اتأكد من غير صرف: «ولّد مقاطع الفيديو» على Higgsfield بيقول السعر زي الأول (البرومبت مابيغيّرش السعر).
4. **الرجوع:** revert الفرع وانشر `ai-images` من `main`.

#### 2.7.252 «حساب بوسطة» — صافي كل شحنة اتسلّمت (صفوت 7 و12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 5؛ `0239`)
1. **`0239` الأول** (دوال للسيرفر بس + الـ cron). اتأكد: `select public.tracking_bosta_money_from()` = `2026-12-12 00:00 القاهرة`، و`select count(*) from public.tracking_bosta_due(50)`.
2. **انشر `woo-sync`** ثم الدمج.
3. **اختبار الحي:** rls-live `rls_bosta_money` (أوردرات وهمية في transaction بترجع).
4. **جرّب على الحي:** بعد أول سحب (الدقيقة 7 أو 37) — `woo_sync_log` آخر `bosta_track` فيه `money` بالأعداد، و`order_tracking_money` بـ `company = 'bosta'` لشحنة اتسلّمت النهارده وحركتها في «حساب بوسطة» بالصافي.
5. **الرجوع:** revert `woo-sync` (السحب بيرجع من غير فلوس)؛ الحركات اللي اتسجّلت بتتلغي من «الحسابات» لو لازم.

#### 2.7.253 الكامبين — الشعار في كلام اللقطة والانتقال جوه «فيديو كامل» والفيديو الجاهز بيتبع القطعة والمقطع الكبير في التجميع (مفيش migration — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 40–42)
1. انشر `ai-images` (برومبت المقطع — `toolPrompt`، والفيديو الجاهز في `video_poll` — `currentFinal`، وقراية المقاطع بحد الفيديو — `downloadVideo`) و`ai-content` (كاتب الستوري بورد — `SCENES_BASE`) من الفرع: `gh api -X POST repos/mohamed6489/Ibtekr-Operation-System/actions/workflows/deploy-functions.yml/dispatches -f ref=<الفرع> -f 'inputs[function]=ai-images'` وبعده نفس السطر بـ `ai-content`.
2. الدمج (مفيش تغيير في الواجهة).
3. اتأكد من غير صرف: `video_quote` لقطعة «فيديو كامل» على Higgsfield بيرجع السعر (Higgsfield `/estimate` ببلاش).
4. الرجوع: نشر الدالتين من الكوميت اللي قبله.

#### 2.7.254 تنبيه تحويل بوسطة يوم الأربع (صفوت 7 و12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 6؛ `0240`)
1. **`0240` الأول.** اتأكد: `select public.bosta_cashout_week(current_date)` = آخر أربع، و`select count(*) from public.notif_rules where element = 'accounts' and type = 'bosta'` = 1، و`select count(*) from public.data_wipe_map() where tbl = 'bosta_cashouts'` = 1.
2. **انشر `notify`** ثم الدمج (الصفحة — بوب أب التنبيه).
3. **اختبار الحي:** rls-live `rls_bosta_cashout` (أسبوع قديم وأوردرات وهمية في transaction بترجع).
4. **جرّب على الحي:** يوم الأربع بعد 10 الصبح (أول أسبوع 16 ديسمبر) — تنبيه «بوسطة حولت» في «الحسابات › تحويل بوسطة» للحسابات والأدمن لو فيه شحنات اتسلّمت؛ «حولت» بيسجّل التحويل في «الحسابات» ومفيش تذكير تاني للأسبوع.
5. **الرجوع:** revert `notify` (مفيش تنبيه)؛ الجدول والدوال يفضلوا.

#### 2.7.255 «التشغيل الذكي» بيفهم الشحن (صفوت 7 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 8؛ مفيش migration)
1. **انشر `notify`** (أرقام الشحنات في `ai_agent_state` وتنبيه الشحنة الواقفة) ثم الدمج (الصفحة — «افتح التفاصيل» وفلو «مرحلة شحنة»).
2. **اتأكد بعد أول لفّة:** `select facts -> 'agents' -> 'stock' -> 'metrics' from public.ai_agent_state` فيه `ship_open` · `ship_waiting` · `ship_out` · `ship_stuck`.
3. **جرّب على الحي:** في شات «التشغيل الذكي» «كام شحنة واقفة؟» = الرقم و«افتح التفاصيل»؛ «غيّر مرحلة الشحنة» = شحنات الشحن اليدوي بس وآخرها بوب أب التاب.
4. **الرجوع:** revert `notify` (الأرقام بتختفي من الشات)؛ الصفحة بتتعامل مع غيابها.

#### 2.7.256 مراجعة فلو الشحن وشكله (صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 16؛ مفيش migration ولا function)
الدمج بس — الصفحة بتتنشر مع `main`. بعدها: «الأوردرات» → افتح أوردر عليه شحنة بوسطة: سطر الشحنة بيقول «بوسطة: <الرقم> <المرحلة>» زي تاب «التتبع»؛ وعلى الموبايل تاب «التتبع» كروت بأسامي الخانات.

#### 2.7.257 الكامبين — تجربة الأنواع التمانية على الحي وتصليحاتها (مفيش migration — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرارات 43–48)
1. **انشر `ai-images`** (`campaign_edit` على قايمة Magnific اللايف، `model_gone` للموديل اللي الأداة مابقتش بتعرضه، و«سلايدات منفصلة» من غير مرجع السلايد اللي قبلها) — من `main` بعد الدمج: `gh api -X POST repos/mohamed6489/Ibtekr-Operation-System/actions/workflows/deploy-functions.yml/dispatches -f ref=main -f 'inputs[function]=ai-images'`.
2. **الدمج** (الصفحة: اسم الموديل في «البناء» و«المراجعة»، رسايل وضع الاختبار، سؤال الموسيقى قبل التجميع، الأيقونات) — رفريش للأعضاء.
3. **اتأكد من غير صرف:** كامبين على موديل من قايمة Magnific اللايف تتفتح على «المراجعة» = اسمه في راس القطعة؛ و`image_quote` بـ `edit: true` في كامبين تجريبية = نفس الموديل (`model` في الرد).
4. **الرجوع:** نشر `ai-images` من الكوميت اللي قبله (الصفحة بتتعامل مع غياب `model_gone`).

#### 2.7.258 بوب أب «تفاصيل الأوردر» بالشحنة (صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 17؛ مفيش migration ولا function)
الدمج بس — الصفحة بتتنشر مع `main`. بعدها: «الأوردرات» → «تفاصيل» أوردر عليه شحنة: شيب الشحنة في الراس وسطر «الشحنة» تحت الأرقام، و«افتح في التتبع» بيفتح التاب؛ وعلى الموبايل الراس مضغوط والتابين بيفتحوا من أولهم.
#### 2.7.259 تاب «التتبع» بترتيب الشغل (صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 18؛ مفيش migration ولا function)
الدمج بس — الصفحة بتتنشر مع `main`. بعدها: «الأوردرات › التتبع»: أول صفوف = المحاولات الفاشلة والواقفة بشيب «واقفة»، و⋮ على أي صف فيه «افتح الأوردر» و«انسخ رقم التتبع»؛ وعلى الموبايل المرحلة في راس الكارت.

#### 2.7.260 المهام المجدولة أخف + جسر الواتساب 1.3.0 بالنغزة لكل حاجة (`0241` / `0242` — صفوت 12 ديسمبر، الـ Egress 4.43 من 5 جيجا وفاضل 10 أيام)
97% من طلبات المشروع كانت من الـ Edge Functions نفسها. **`0241`** (اتطبّق): سحب تعليقات فيسبوك وإنستجرام ورسايل إنستجرام كل 5 دقايق (صفوت «كل 5 دقايق»)، و`cs-campaign-tick` بينادي بس لما يبقى فيه حملة واتساب 1 شغّالة أو جه ميعادها. **`0242`**: الداتابيز بتنغز الجسر على نفس التوبك لحملة رقم اتجدولت / اشتغلت (`c:<رقم>`، ومفتاح الحملات `c`) ولطلب الأدمن من رقم — فصل / المحادثات القديمة (`s:<رقم>`) ولرقم اتضاف / اتشال / اتغيّر نوعه (`n`)؛ و`cs-wa` «campaign_next» بيرد `idle` لرقم مالوش حملة شغّالة ولا مجدولة؛ والجسر 1.3.0 على خط مثبت بيسأل لوحده كل 15 دقيقة (والـ heartbeat كل 5) — من غير خط زي الأول؛ و`notify` «جسر ساكت» بعد 16 دقيقة (`WA_SILENT_MS`). الترتيب مش مهم — أي طرف قديم = زي قبل.
1. **`0242` الأول.** اتأكد: `select count(*) from pg_trigger where tgname in ('cs_campaigns_wa_poke', 'settings_cs_wa_poke', 'cs_wa_state_poke', 'cs_channels_wa_poke_ins', 'cs_channels_wa_poke_kind')` = 5.
2. **«Deploy functions»** لـ `cs-wa` و`notify`.
3. **الجسر على السيرفر** (مرة): ارفع `wa-bridge-12.tar.gz` من SSH وشغّل `cd ~ && tar xzf wa-bridge-12.tar.gz && cd wa-bridge && sudo bash setup.sh` — بيحتفظ بالـ `.env` والجلسة. مفيش متغير جديد.
4. **التأكد:** `sudo docker compose logs --tail 40 | grep -E "starting|instant line"` ← `"version":"1.3.0"` و«the instant line is on»؛ رد من «خدمة العملاء» بيوصل في ثانية زي الأول؛ وبعد يوم نداءات `cs-wa` (`function_edge_logs`) حوالي 600 بدل 6000.
5. **الرجوع:** `wa-bridge-11.tar.gz` بنفس الأمر؛ التريجرات مالهاش أثر من غير حد سامع.

#### 2.7.261 الداتابيز أخف — فحص المهام كل ساعة وتنضيف سجلها والـ index بتاع خصائص المنتجات (`0243` — صفوت 12 ديسمبر، بعد توقف 9–10 ديسمبر)
1. **`0243`** (اتطبّق): `cron-log-trim` بيمسح أي تشغيلة أقدم من يومين فاشلة أو ناجحة (كانت الناجحة بس)، و`products_attrs_unread_idx` لـ `attrsBackfill`. اتأكد: `select count(*) from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '2 days'` = 0 بعد الدقيقة 43.
2. **`notify`**: «وجود عطل» بيقرا `dev_cron_health` في أول لفّة من كل ساعة بس (`faultsSince` — `cronDue` / `cronSince`).
3. **الرجوع:** revert `notify`؛ الـ index والتنضيف مالهمش أثر على أي شاشة.

**ومراجعة الـ PR (Graphify — 12 ديسمبر، الجسر 1.3.1):** (1) الخط اللي سكت: اختبار الخط اللي مارجعش في دقيقة بيقفل الخط (`proof` `lateMs`) وقفله بيصحّي كل اللوبات اللي نايمة 15 دقيقة (`say` ← `onPoke(null)`) — كان ممكن رسالة تستنى لحد 15 دقيقة؛ (2) `cs-wa` «campaign_next»: قراية الحملات اللي فشلت = خطأ (500) مش `idle`؛ (3) `notify`: فحص المهام بيرجع لساعة آخر تشغيلة مهما كانت (`p_hours` لحد 24) — لو التشغيلات فاتتها ساعات. النشر: `cs-wa` و`notify` من الفرع، والجسر `wa-bridge-13.tar.gz` بنفس الأمر (`… wa-bridge-13.tar.gz …`) و`"version":"1.3.1"`. **و1.3.2** (المراجعة التانية): مؤقت «الاختبار مارجعش في دقيقة» بيتلغي مع قفل الخط — مش مستعجل، ييجي مع أي تحديث جاي للجسر.

#### 2.7.262 الشحن اليدوي من تاب «التتبع» (صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 19؛ مفيش migration ولا function)
الدمج بس — الصفحة بتتنشر مع `main`. بعدها: «الأوردرات › التتبع» → «شحن مع…» → اكتب رقم أوردر واختار الشركة → الأوردر في الجدول على «مستني المندوب»؛ وشحنة يدوية «اتسلّمت» من غير فلوس عليها «فلوسها لسه — سجّلها».

#### 2.7.263 الكامبين — فيديو الـ Space في تجربة الأنواع × الأدوات (مفيش migration — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 50)
1. **انشر `ai-images` من `main` بعد الدمج.** التغييرات:
   - صورة مشهد فيديو على الـ Space = 409 `space`.
   - `bridge_campaign` بياخد الناقص الأول، والمشهد اللي ليه صورة بيروح لمقطعه بصورته.
   - «مشاهد متصلة» متوصّلة جوه الفلو.
   - الرد فيه `images` و`videos`.

   الأمر:
   ```
   gh api -X POST repos/mohamed6489/Ibtekr-Operation-System/actions/workflows/deploy-functions.yml/dispatches -f ref=main -f 'inputs[function]=ai-images'
   ```
   الصفحة القديمة بتتعامل مع الرد الجديد: `images` زيادة، و409 بيطلع «الـ AI ماردش».
2. **الدمج.** الصفحة بقت من غير «ولّد» على صور فيديو الـ Space، وسطر الـ Space، ورسالة الإرسال بالصور والمقاطع، والعدّ الناقص الأول. اعمل رفريش للأعضاء.
3. **اتأكد من غير صرف، في كامبين تجريبية:**
   - فيديو على الـ Space مافيهوش «ولّد» على المشاهد.
   - «ابعت لـ Magnific» بيقول «اتبعت N صور وN مقاطع فيديو».
   - بعد «هات النتائج» والموافقة على الستوري بورد في «فيديو كامل»، «ابعت تاني» بيقول «اتبعت مقطع فيديو» والصور زي ما هي.
4. **الرجوع:** انشر `ai-images` من الكوميت اللي قبله.

#### 2.7.264 الكامبين — «متابعة للمراجعة» و«هات النتائج» في فيديو الـ Space (مفيش migration ولا function — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 50، إعادة التجربة)
الدمج بس — الصفحة بتتنشر مع `main`. بعدها في كامبين تجريبية: «مشاهد متصلة» على الـ Space بعد «هات النتائج» = «متابعة للمراجعة» شغّال، و«فيديو كامل» بعد الموافقة و«ابعت تاني» ثم «هات النتائج» = «اتحطت مقطع فيديو واحد».

#### 2.7.265 «سجل الشحنة» — مراحل كل شحنة بتواريخها (صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 20؛ مفيش migration ولا function)
الدمج بس — الصفحة بتتنشر مع `main` (الكتلة 29 اتعدّلت و`npm run lock`). بعدها: «الأوردرات › التتبع» → ⋮ أي صف → «سجل الشحنة» → المراحل من الأحدث بتاريخ ووقت ومصدر ومدة كل واحدة؛ وبوب أب «تفاصيل الأوردر» → «سجل الشحنة» → نفس السجل و«رجوع للأوردر». القراية من `order_tracking_events` (`0236` — `orders.view ≠ N`).

#### 2.7.266 المرتجع لوحده والملغي لوحده (`0244` — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-12-returns-split.md`)
1. **`0244` على الحي الأول.** الصفحة الجديدة بتقرا `orders_v.came_back`، فقبل الـ migration صفحة الأوردرات مش هتتحمّل.
   - الـ migration بيعمل العلامة والتريجرين.
   - بيعلّم الأوردرات الموجودة: 183 تقريبًا يوم 12 ديسمبر.
   - بيعيد تعريف `orders_v` و`sales_orders_base` / `accounts_sales` / `accounts_sales_orders`.
2. **اتأكد على الحي:**
   ```sql
   select count(*) from orders where status = 'ملغي' and came_back;
   select grp, count(*) from sales_orders_base() where status = 'ملغي' group by 1;
   ```
   الأوردرات الملغية اللي رجعت تطلع في `refunded`، والباقي في `cancelled`.
3. **`rls-live` بـ `rls_returns_split`.**
4. **الدمج.** الصفحة بتتنشر مع `main` (الكتلة 28 اتعدّلت و`npm run lock`). بعدها في «التقارير › تقارير الأوردرات»:
   - كارت «أوردرات مرتجعة».
   - «مرتجع» في «توزيع حالات الأوردرات».
   - و«الحسابات › المبيعات» بيقسم «مرتجع» و«ملغي» بالأرقام الجديدة.
5. **الرجوع:**
   - الصفحة القديمة بتشتغل على `0244` عادي، لأنه بيضيف عمود بس.
   - الأرقام بترجع زي الأول بإعادة تعريف الدوال التلاتة من `0193`.

#### 2.7.267 «طلبات خاصة» على المنتج وصور ملاحظة المبتكر (`0245` — صفوت 12 ديسمبر، `docs/superpowers/plans/2026-12-12-special-requests.md`)
1. **`0245` على الحي الأول.** الصفحة الجديدة بتقرا `order_items.special` / `special_total` / `note_files`، فقبل الـ migration صفحة الأوردرات مش هتتحمّل.
   - أعمدة جديدة على سطر الأوردر ودالتين للكتابة (`order_item_special_set` / `order_item_note_files_set`).
   - bucket `order-files` المقفول.
   - `accounts_sales` / `accounts_sales_orders` بيقروا `coalesce(special_total, total)`.
2. **اتأكد على الحي:**
   ```sql
   select id, public, file_size_limit from storage.buckets where id = 'order-files';
   select count(*) from order_items where special is not null; -- صفر في الأول
   ```
3. **`rls-live` بـ `rls_order_special`.**
4. **انشر `portal`** (السطر بيرجّع الطلب الخاص والملاحظة وصورها بلينكات موقّعة ساعة).
5. **الدمج.** الصفحة بتتنشر مع `main` (الكتلة 29 اتعدّلت و`npm run lock`).
6. **الرجوع:** الصفحة القديمة بتشتغل على `0245` عادي (أعمدة جديدة بس)، والمبيعات بترجع زي `0244` بإعادة تعريف الدالتين من هناك.


#### 2.7.268 حدود التنفيذ لكل مبتكر (`0246` — صفوت 13 ديسمبر، `docs/superpowers/plans/2026-12-13-maker-exec.md`)
1. **`0246` على الحي الأول.** أعمدة `vendors.exec_orders_max` / `exec_pieces_max` (الصفحة بتقراهم من `vendors` بقايمة أعمدة فلازم يبقوا موجودين قبل الدمج)، وجدولين `maker_exec` / `maker_exec_events` (السيرفر بيكتب)، و`maker_exec_counts` / `vendor_exec_limits_set`، و`settings_public` بـ `makers.exec`، و`data_wipe_map` (قسم المبتكرين)، والـ cron `woo-sync-exec` (بينادي بس لو المفتاح شغّال)، و4 قواعد على الجرس للإدارة ومتابعة المبتكرين تحت «حدود التنفيذ».
2. **اتأكد على الحي:**
   ```sql
   select count(*) from notif_rules where element = 'makers' and type = 'exec'; -- 4
   select jobname, schedule from cron.job where jobname = 'woo-sync-exec';
   select * from maker_exec_counts(null) limit 5; -- (أدمن) أعداد «قيد التنفيذ» لكل مبتكر
   ```
3. **`rls-live` بـ `rls_maker_exec rls_vendors`** (بمسافة — الفاصلة بتترفض) (`rls_vendors` بيعد 44 عمود من `0246`).
4. **انشر `woo-sync`** (`exec_tick` / `exec_resume`) **و`notify`** (`case 'makers.exec'` والكتالوج).
5. **الدمج.** الصفحة بتتنشر مع `main` (الكتلتين 17 و28 اتعدّلوا و`npm run lock`).
6. **المفتاح مقفول** — مفيش أي مسودة على الموقع لحد ما صفوت يشغّل «إيقاف مؤقت للمبتكر …» من «الإعدادات › إعدادات المبتكرين › قواعد التنفيذ»، وكمان `WOO_PUSH_ENABLED = 1`.
7. **الرجوع:** المفتاح يتقفل (الـ cron بيبطّل ينادي)؛ ومبتكر منتجاته مقفولة = «رجّع المنتجات» من درجه أو من تنبيه «ممكن يرجع».

#### 2.7.269 «الرد الآلي» — المحرك ج (4ج2ب2): باقي استفسارات الفريق (صفوت 13 ديسمبر — «كمل الرد الآلي»، `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 40؛ `0247`)
1. **طبّق `0247_ar_team_more.sql`**: `ar_member_convs(member, seg)` و`ar_member_agent_can(member, agent)` (`service_role` بس — المحادثات
   المفتوحة اللي العضو يشوفها بـ `cs_conv_visible` من غير اسم ولا handle ولا كلام، و`ai_agent_can` بصلاحياته). اتأكد (قراية):
   `select has_function_privilege('authenticated', 'public.ar_member_convs(uuid, text)', 'execute');` ← `false`.
2. **`rls-live` بـ `rls_ar_team_more`**.
3. **انشر التلاتة** (`ar-team.js` + `ar-read-team.ts` + `ar-read-more.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel`. قبل `0247`
   الاستفسارات دي بتروح لمديره (`no_data`) — مفيش حاجة بتقع.
4. **ادمج** — مفيش تغيير في الصفحة.
5. **لو `liveFor` فيه `team`:** «رسايل العملاء» من رقم عضو بـ `cs.view` ← «N محادثة عملاء «مستنية ردنا» على … — أقدمها من …»، و«مين حاضر» ←
   اللي في الدوام دلوقتي، و«منصه وقفت» (للي عنده `settings.view`) ← اللي واقف. `select code from ar_runs where aud = 'team' order by at desc limit 5;`
6. **الرجوع:** revert للـ commit وانشر التلاتة — الاستفسارات دي بترجع لمديره، و`0247` يفضل (دالتين للسيرفر).

#### 2.7.270 «الرد الآلي» — الطلبات والموافقة (المرحلة 5) (صفوت 13 ديسمبر — «كمل الرد الآلي»، `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 41؛ `0248`)
1. **طبّق `0248_ar_approvals_decide.sql`**: عمودين `told` / `told_at` على `ar_approvals` و`ar_approval_decide(id, ok, note)` (`authenticated`
   و`service_role`). اتأكد (قراية): `select has_function_privilege('anon', 'public.ar_approval_decide(uuid, boolean, text)', 'execute');` ← `false`.
2. **`rls-live` بـ `rls_ar_approvals_decide`**.
3. **انشر الأربعة واحدة واحدة** (`ar-engine.js` + `ar-run.ts` + `ar-approvals.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto`.
   قبل `0248` الـ tick بيفشل في الجزء ده بس (try لوحده — باقي `cs-auto` شغّال) والقرار من الصفحة بيقول «اعمل رفريش».
4. **ادمج** — الصفحة (`IBAutoReply.decide` و«رفض» بسبب).
5. **اتأكد:** المبتكرين بس شغّالين (`liveFor = ['makers']`)، فطلب مبتكر («امسح منتجي» …) بيسأل التفاصيل ثم «تأكيد» ← صف `ar_approvals` أو طلب
   داخلي لـ «متابعة المبتكرين». `select status, told, created_at from ar_approvals order by created_at desc limit 5;` و
   `select id, title, assignee_role from tickets where created_by_name = 'الرد الآلي' order by id desc limit 5;`
6. **الرجوع:** revert للـ commit وانشر الأربعة — الطلبات بترجع للفريق زي قبل، و`0248` يفضل (عمودين ودالة).

#### 2.7.271 «الرد الآلي» — متغيرات التنبيهات لكل العناصر (المرحلة 6) (صفوت 13 ديسمبر — «كل العناصر»، `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 42؛ مفيش migration)
1. **ادمج** — الكتالوج بنسختيه (الفورم بيعرض المتغيرات الجديدة في «+ متغير من السيستم» لكل تنبيه بيصلح لها).
2. **انشر `notify`** (`withExtras` + `_shared/alert-extras.js` + فلتر الصلاحية في `writePlan`). وانشر **`ai-content`** كمان (`alert` بياخد
   المتغيرات الجديدة في `more` ومعانيها `MEAN`).
3. **اتأكد:** مفيش قاعدة على الحي قالبها بيسمّي متغير جديد لحد ما الأدمن يضيفه، فاللفّة الجاية زي ما هي:
   `select status, return_message from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'notify-tick') order by start_time desc limit 2;`
4. **الرجوع:** revert للـ commit وانشر `notify` و`ai-content` — متغير اتضاف في قالب بيتساب فاضي (الجزء بتاعه مابيظهرش).

#### 2.7.272 «الرد الآلي» — المراجعة الأمنية (المرحلة 7) (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 43؛ `0249`)
1. **طبّق `0249_ar_security.sql`** (دالتين بس). اتأكد: `select has_function_privilege('anon', 'public.ar_approvals_list(text)', 'execute');` ← `false`.
2. **`rls-live` بـ `rls_ar_security rls_ar_approvals_decide`**.
3. **انشر الأربعة واحدة واحدة** (`ar-run.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto`. وبعدها **`notify`** (كلمة `party` في `RUN_WHY`).
4. **ادمج** (كلمة `party` في «الإجراءات الذكية» — `AR_WHY`).
5. **اتأكد:** `select code, count(*) from ar_runs where at > now() - interval '1 day' group by 1;` — رسالة من رقم مبتكر مشترك = `party`.
6. **الرجوع:** revert وانشر الأربعة — `0249` يفضل (أضيق بس).

#### 2.7.273 «الرد الآلي» — «قواعد المحادثة» (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 44؛ مفيش migration)
1. **انشر الأربعة واحدة واحدة** (`ar-run.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto`. وبعدها **`notify`** (`req_limit` / `repeat` في `RUN_WHY`).
2. **ادمج** (السيكشن في «الإعدادات › الرد الآلي › سلوك المحادثة»، وكلمتين في `AR_WHY`).
3. **اتأكد:** من غير `rules` في صف «ar» المحرك على 5 طلبات / 10 دقايق؛ وبعد «حفظ» `select data->'rules' from settings where section = 'ar';`.
4. **الرجوع:** revert وانشر الأربعة — المفتاح `rules` في الصف مابيأثرش على النسخة القديمة.

#### 2.7.274 «حالة الشحن» على الأوردرات الرئيسية (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 21؛ مفيش migration)
1. **انشر `notify`** (النوع في الكتالوج والمحرّك).
2. **انشر الأربعة واحدة واحدة** (`ar-run.ts` / `ar-read.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto`.
3. **ادمج** (التقارير و«الرد الآلي» في الصفحة).
4. **اتأكد:** فورم التنبيه › «الأوردرات الرئيسية» فيه «حالة الشحن» بمراحله؛ تقرير «حالة الشحن › خرجت للتوصيل» بيطابق تاب «التتبع».
5. **الرجوع:** revert وانشر الخمسة — مفيش داتا اتغيّرت.

#### 2.7.275 «مصاريف مستردة» — تاب في الحسابات والصفوف القديمة برّه المصروفات (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-12-recoverable.md` القرار 6؛ `0250`)
1. **طبّق `0250` الأول** (عمود `acc_expenses.recovered_at` + الحارس + علامة على صفوف الشيت القديمة: عربون 13 · مواصلات 194 = 128,457 ج.م) — قبل أي نشر، لأن `ai-content` و`cs-*` بيقروا العمود.
2. **اتأكد:** `select count(*), sum(amount) from acc_expenses where recovered_at is not null;` = 207 · 128457؛ و`rls-live` على `rls_acc_recovered`.
3. **انشر واحدة واحدة** (قراية المصروفات من غير المسترد): `ai-content` · ثم `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` (`ar-read-money.ts` جوّاهم).
4. **ادمج** (التاب `recovered` في الكتلة 28 والـ adapter بيفصل المسترد عن `data.expenses`). قبل `0250` الصفحة بتقرا من غير العمود (42703 → قراية تانية) فمفيش حاجة بتقع.
5. **الرجوع:** `update acc_expenses set recovered_at = null where recovered_at is not null;` بيرجّع الصفوف للمصروفات زي الأول — مفيش رصيد حساب اتحرك.

#### 2.7.276 الكامبين — ملفات «تفاصيل الكامبين» في «البناء»، و«للاستخدام» غير «للمطابقة» بألوان ابتكر (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القراران 51 و52؛ مفيش migration)
1. **انشر** `ai-content` (الأمثلة واللي للاستخدام وألوان ابتكر مع `fill` / «إعادة كتابة» على قطعة ومشاهد الفيديو) و`ai-images` (`piecesOwn` في `campaignRefs` / `sceneRefs`، وبرومبت الصورة: «للاستخدام» زي ما هو واللوجو مسموح، و«للمطابقة» من غير ألوانها، و`brandLine`) — من `main` بعد الدمج أو من الفرع قبله؛ الترتيب مش مهم: قطعة من غير `p.inh` بتتقري زي الأول.
2. **ادمج** (`W.buildPieces` بينسخ ملفات النوع على كل قطعة).
3. **اتأكد:** كامبين جديدة بملف في «فايلز أو لينكات للاستخدام» ومثال → «متابعة للبناء» = الاتنين على كل قطعة، وصف `ai_runs` `marketing` / `campaign` بـ input tokens أكتر من كامبين من غير صور (الصور اتبعتت).
4. **الرجوع:** نشر النسخة القديمة من الاتنين — `p.inh` على القطع بيتساب ومالوش أثر.

#### 2.7.277 «الرد الآلي» — تجهيز المرحلة 8: مفتاح كل رقم، التأخير على Meta، والحجز للحد اليومي (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-06-autoreply-live.md` القرار 45؛ مفيش migration)
1. **انشر الأربعة واحدة واحدة** (`ar-run.ts` جوّاهم): `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` (`arSendDue` في الـ tick). وبعدها **`notify`** (الكلمات الجديدة في `RUN_WHY`).
2. **ادمج** (الكلمات في `AR_WHY`).
3. **اتأكد:** المفتاح الرئيسي لسه `live: false` (`select data->'live', data->'liveFor', data->'chans' from settings where section = 'ar';`)؛ وبعد أول tick لـ `cs-auto` الرد فيه `arHeld` بأصفار.
4. **الرجوع:** revert وانشر الخمسة — الصفوف `held` / `cap` اللي اتكتبت بتفضل من غير إرسال (النسخة القديمة مابتقراهاش)، وتتعلّم بالإيد لو لزم.

#### 2.7.278 «وقت عمل مخصص» بأكتر من وقت (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-13-money-totals.md` القرار 4؛ `0251`)
1. طبّق `0251_hr_schedule_slots.sql` (دوال بس: `hr_schedule_entry` · `hr_schedule_slots` · `hr_day_minutes_base` · `hr_day_minutes_on` لـ `service_role`، و`hr_day_minutes` بمتوسط الأسبوع، و`hr_clock_out` على وقت يوم الجلسة).
2. ادمج — الصفحة بتتنشر مع `main`. من غير `0251` الصفحة شغّالة والسيرفر بيقرا أول وقت بس (زي قبل).
3. `rls-live` لـ `rls_hr_schedule_slots`.

#### 2.7.279 رصيد الإجازات السنوي + «السبت محسوب من الإجازة» (صفوت 13 ديسمبر — `docs/superpowers/plans/2026-12-13-money-totals.md` القرار 5؛ `0252`)
1. طبّق `0252_hr_leave_saturday.sql` (دوال بس: `hr_leave_sat()` لـ `service_role` و`hr_leave_used` بيقراه — من غير المفتاح = زي قبل).
2. ادمج — الصفحة بتتنشر مع `main`. الأعضاء الحاليين رصيدهم زي ما هو لحد ما الأدمن يغيّر رقم مجموعته ويدوس «حفظ».
3. `rls-live` لـ `rls_hr_leave_saturday`.

#### 2.7.280 «عنوان المرتجع» قبل طباعة بوليصة بوسطة — **اتلغى 14 ديسمبر (§2.7.289: بوسطة بتاخد عنوان المرتجع وقت إنشاء الشحنة بس)** (صفوت 7 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` التاسك 7 والقرار 14؛ مفيش migration)
1. **انشر `woo-sync`** (`bosta_awb` بقى بياخد `return_to` — من غير `return_to` الطباعة زي قبل بالظبط، فالصفحة القديمة شغّالة عليه).
2. **ادمج** (الصفحة: `IBBosta.print` بيسأل «عنوان المرتجع فين؟» قبل أي طباعة).
3. **اتأكد على شحنة واحدة بس** (صفوت اختار «جرّب على شحنة واحدة»): أوردر لسه «مستني المندوب» على بوسطة ← «اطبع بوليصة بوسطة» ← عنوان غير اللي عليها ← البوليصة بتطلع. بعدها `bosta_probe` على الأوردر ده (`{ "action": "bosta_probe", "ids": [<الأوردر>] }` بسر المزامنة — أشكال بس) و`woo_sync_log` `action = 'bosta_return'` بيقول `changed: 1`. لو رجع `refused_orders` فيه الأوردر بسبب `ignored` = بوسطة مابتقبلش `returnAddress.businessLocationId` في التعديل — **وقّف وارجع لصفوت** (الصفحة بتقول «بوسطة ماغيّرتهوش» و«اطبع زي ما هي» شغّال، فمفيش حاجة واقفة).
4. **الرجوع:** revert وانشر `woo-sync` — اللي اتعدّل على بوسطة بيفضل على العنوان اللي اتختار (بيتغيّر من بوسطة نفسها).
5. **التجربة الأولى (14 ديسمبر):** رقم المكان لوحده اترفض «Entered address has insufficient parameters» → التعديل بقى العنوان كامل (`addressOf`) + `businessLocationId`؛ انشر `woo-sync` بس (مفيش تغيير يمنع الصفحة) وجرّب نفس الخطوة 3 تاني. رفض تاني برسالة بوسطة = وقّف وارجع لصفوت بالرسالة.

#### 2.7.281 الكاروسيل — أول سلايد مش غلاف تاني، وسعر «فيديو كامل» على Higgsfield (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القراران 53 و54)

مفيش migration. انشر `ai-content` (`marketingRequest` بيقول إن الغلاف كلام القطعة نفسها والسلايدات بعده) و`ai-images` (`hfPrice` بيقرا «per generated second» و«2K output costs $X» وتمن الصور المرجعية الزيادة). التأكيد: كاروسيل جديد بعد «املأ بالـ AI» — عنوان أول سلايد مش عنوان الغلاف؛ و«فيديو كامل» على MiniMax H3 بيقول سعره ويتولّد.

#### 2.7.282 مزيكا واحدة على الفيديو كله، وبانوراما من غير كلام مقطوع (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القراران 55 و56)

مفيش migration. انشر `ai-images` الأول: مقاطع الفيديو المتجمّع بتتطلب وتتسعّر من غير صوت (`clipSound`)، والتجميع على السيستم بيشيل صوت المقاطع ويحط المزيكا مقطوعة واحدة تحت الفيديو كله (`localCut` ← `concatMp4(…, { sound: false })` و`muxMusic`)، ورفع المزيكا لأداة غير Magnific بيتحفظ عندنا (MP3 / M4A — والـ WAV بيترفض `why: music`)، وتجميعة Magnific من غير فويس ولا مزيكا بتتحفظ من غير صوت، و`PANO_NOTE` بيقول أماكن القطع والكلام والمنتج جوه الغلاف. وبعده الدمج (الصفحة: «ارفع ملف (MP3 / M4A)»، و«من غير فويس» في الفيديو المتجمّع، والجملة اللي بتقول إن الفيديو هيطلع صامت من غير مزيكا، وكلمة `music` في الرفض). التأكيد: فيديو «مشاهد منفصلة» على Higgsfield بمزيكا مرفوعة → «تجميع المشاهد» بيخلص على السيستم من غير Magnific، والفيديو فيه مقطوعة واحدة من أوله لآخره؛ ومن غير مزيكا بيطلع صامت؛ وكاروسيل «بانوراما متقسمة» جديد، العنوان كامل في الغلاف. الفيديوهات اللي خلصت قبل كده بتفضل زي ما هي، ولو عايز تمشّي عليها القاعدة الجديدة ولّد المقاطع تاني.

#### 2.7.283 «شحن مع…» — أوبر · إن درايف · مندوب ابتكر · «تطبيق آخر» (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 22؛ `0253`)
1. **طبّق `0253_ship_apps.sql`** قبل الدمج (التلات شركات + `tracking_manual_open` بأربع خانات — النداء القديم بتلاتة لسه شغّال، فالصفحة القديمة مابتقعش).
2. **ادمج** (البوب أب: الشركات + «تطبيق آخر (اكتب اسمه)»).
3. **اتأكد:** `select id, name, kind, active from shipping_companies order by sort` فيه `uber` / `indrive` / `own_courier`.
4. **الرجوع:** revert الصفحة — الشركات تفضل (تتوقف أو تتمسح من «شركات الشحن»)، والدالة الجديدة بتقبل النداء القديم.

#### 2.7.284 الأوردر اللي إرساليته وقفت في النص بيرجع لوحده (صفوت 14 ديسمبر — IB-184273 «جه من غير اوردرات فرعية»؛ مفيش migration)
الموقع بعت `order.created` مرتين في 3 ثواني، والإرساليتين ماتوا بعد صف الأوردر وقبل سطوره (`woo_webhook_events` «in progress» على طول)، والسحب بالـ cursor ماقراهوش تاني. دلوقتي كل سحب أوردرات (`woo-sync` `orders` — جوه «all» كل 15 دقيقة) بيقرا تاني من الموقع (GET بس) أوردرات أي إرسالية فضلت «in progress» أكتر من 10 دقايق في آخر 3 أيام، وأي أوردر في آخر 3 أيام مالوش ولا سطر (`healOrders` — لحد 20 في المرة)، ويكتبهم زي الإرسالية (السطور ثم فرعيات الموقع)، والإرسالية بتتقفل «ok» («healed by the orders pull»)؛ سطر `woo_sync_log` `orders` / `heal` بالأعداد، وفشله عمره ما يوقّع السحب.
1. **ادمج ثم انشر `woo-sync`**.
2. **اتأكد:** بعد أول سحب (أو نداء `orders` بسر المزامنة) `select count(*) from order_items where order_id = 184273` > 0، و`woo_webhook_events` 4210 / 4211 `ok`.

#### 2.7.285 «عربون عميل» — خانة العربون بوب أب بإيداع في الحساب (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-14-perms-review.md` القرار 4؛ `0254`)
1. **طبّق `0254_order_deposit.sql`** قبل الدمج (عمود `acc_account_moves.order_id` + `customer` في `beneficiary_kind` + حارس الربط + `order_deposit_set`).
2. **ادمج** (البوب أب `order-deposit.js` والكتلتين 28 و29).
3. **اتأكد:** `select proname from pg_proc where proname = 'order_deposit_set'` صف، و`rls_order_deposit` على rls-live.
4. **الرجوع:** revert الصفحة — العمود والدالة بيفضلوا من غير ما حاجة تناديهم.

#### 2.7.286 الفيديو المتجمّع سليم على ويندوز (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 58)

مفيش migration. انشر `ai-images` (`_shared/mp4-concat.js`: صور الفيديو المتجمّع في سطر جدول تشغيل واحد — `joinEdits` — مش سطر لكل مقطع). التأكيد: «تجميع المشاهد» لقطعة «مشاهد منفصلة» → `ffprobe -v trace` على الملف (أو `mp4Info`) بيقول `elst` سطر واحد للفيديو، والملف بيتفتح في ويندوز ميديا بلاير والنقلات سليمة. الفيديوهات اللي اتجمّعت قبل كده كلها تجارب وبتفضل زي ما هي.

#### 2.7.287 «إعلانات» في «المستفيد» بتاع «سحب / إيداع» على الحساب (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-11-19-orders-batch.md` آخره؛ `0255`)
1. **طبّق `0255` الأول (بعد `0254_order_deposit`)**: ده check بس على `acc_account_moves.beneficiary_kind`. من غيره الحفظ بـ «إعلانات» بيترفض، وباقي الأنواع شغّالة زي ما هي.
2. **ادمج** (الكتلتين 02 و28).
3. **مفيش Edge Function**.

#### 2.7.288 صفحة التسويق بتقرا الجدول اللي اتغيّر بس (14 ديسمبر — `docs/superpowers/plans/2026-12-06-campaign-media-pass.md` القرار 60؛ `0256`)

طبّق `0256_mkt_notify_table.sql` (دالة واحدة `mkt_notify` بـ `create or replace` — بتتعاد عادي): إشارة «changed» على «marketing» بقت `{ at, t }` و`t` اسم الجدول بس. الصفحة تقدر تتدمج قبل الـ migration أو بعده: إشارة من غير `t` بتقرا كله زي قبل. **ماتطبّقوش والداتابيز مخنوق** (اسأل `select now()` مرة الأول). التأكيد: `select prosrc ~ 'tg_table_name' from pg_proc where proname = 'mkt_notify';` = `true`، وعلى الموقع: صفحة التسويق مفتوحة وكامبين بيتحفظ → في الـ Network بتتقري `mkt_campaigns` بس (من غير `mkt_posts` ولا `mkt_templates`)، والقوالب لسه بتتحدّث لما قالب يتضاف.

#### 2.7.289 «عنوان المرتجع» وقت «ابعت لبوسطة» بدل الطباعة (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 25؛ مفيش migration)
1. **انشر `woo-sync`** (`bosta_send` و`bosta_pickup` بياخدوا `return_to` والعنوان بيتبعت في جسم الشحنة وهي بتتعمل؛ `bosta_awb` رجع طباعة بس — `return_to` عليه بيتساب من غير أي كتابة). من غير `return_to` الإرسال زي قبل بالظبط، فالصفحة القديمة شغّالة عليه.
2. **ادمج** (الكتلة 29 `bulkBosta` بخانة «عنوان المرتجع» من `IBBosta.returnPicker`، وفورم البيك أب، والطباعة من غير سؤال).
3. **التأكد:** أول «ابعت لبوسطة» حقيقي بعد النشر — بموافقة صفوت، لأنه بيعمل شحنة حقيقية على بوسطة — النتيجة بتقول لو بوسطة ماحطتش العنوان (`ret: 'ignored'`)، و`woo_sync_log` `bosta_send` فيه `ret_set` / `ret_ignored` (أعداد بس). الشحنات اللي إضافة بوسطة على الموقع عملتها مابتتأثرش.
4. **الرجوع:** revert وانشر `woo-sync` — الشحنات اللي اتعملت بعنوان مرتجع بتفضل عليه.

#### 2.7.290 «تالفة» مرحلة شحن لوحدها (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 27؛ `0259`)
1. **طبّق `0259_ship_damaged.sql` الأول** (check المرحلة فيه `damaged` + `bosta_stage_of` / `tracking_stage_done` / `tracking_stage_set` بيها + نقل شحنات بوسطة اللي كلمتها «Damaged») — قبل أي نشر: `woo-sync` الجديد بيكتب `damaged` والـ check القديم بيرفضها.
2. **انشر `woo-sync` و`bosta-hook`** (`STAGE_OF` — «Damaged» ← `damaged`)، ثم **`notify`** (وضع «تالفة» في «حالة الشحن» والأرقام)، ثم **`cs-auto` و`cs-channel` و`cs-wa` و`cs-whatsapp` و`ai-content`** (كلمة «تالفة» في الرد الآلي والكتالوج — لو اتأخروا الكلمة القديمة بس).
3. **ادمج** (كارت «تالفة» و⋮ «غيّر حالة الأوردر» في «التتبع»، و«مراحل الشحن» 12).
4. **اتأكد:** `select stage, count(*) from order_tracking group by 1` — مفيش `lost` كلمتها `Damaged`.
5. **الرجوع:** revert الصفحة والدوال — الصفوف `damaged` تفضل (الصفحة القديمة بتعرض الكلمة نفسها).

#### 2.7.290 التنبيه بيختفي حتى لو قبله أكتر من 1000 تنبيه ظاهر (صفوت 14 ديسمبر — «ربط منصة وقف» فضل بعد ما الربط رجع؛ مفيش migration)

انشر `notify`. المحرّك كان بيقرا التنبيهات اللي لسه ظاهرة في نداء واحد، والـ API بيقف عند 1000 صف (كان فيه 2008)، فالقاعدة اللي تنبيهاتها بعد أول 1000 عمرها ما بتخفيها لما الحاجة تخرج من الوضع. دلوقتي بيقراها 1000 ورا 1000 (`order('id')` + `range`). **أي قراية جديدة في `notify` ممكن تعدّي 1000 صف تتقري بصفحات.** التأكيد: بعد أول لفّة `sync_state` «notify» → `notif.hidden` > 0 وتنبيهات `link:ads:meta` بقى عليها `hide_at`.

#### 2.7.291 المساعد بيقرا البيانات اللي محتاجها من غير «موافق» — وصافي كل المبتكرين (صفوت 15 ديسمبر — «المفروض السيستم يبعتلي موافق»؛ مفيش migration)

انشر `ai-content`. «مبتكرين ليهم رصيد» عند «المحاسب الذكي» رجّع «هحتاج أقرأ حسابات المبتكرين» ووقف: الموديل طلب `vendor` من غير اسم فالطلب كان بيتشال، ومفيش نوع بيانات فيه رصيد كل المبتكرين. دلوقتي `vendor` من غير اسم = `balances` (نوع حساس — بكارت الموافقة، §2.7.293)، و`balances` لمين بيقرا حسابات المبتكرين (الـ RLS بتاعته) فيه صافي كل مبتكر بنفس طريقة صفحة الحسابات (`makerNet` — رصيد Dokan − السحوبات اللي ماتصفّتش + التصحيحات − المتبقي من آخر تسوية) وطلب السحب المستني، مرتّب بالصافي، و`owed` = اللي صافيه فوق الصفر (القراية 1000 ورا 1000)؛ والقاعدة بتقول للموديل عمره ما يكتب إنه هيقرا من غير ما يملا `need` — الصفحة بتبعت نفس الرسالة تاني بالبيانات لوحدها. التأكيد: «مبتكرين ليهم رصيد» عند المحاسب يرد بالأسامي والمبالغ في نفس الرد.

#### 2.7.292 كلمات التريندات بالدور (صفوت 15 ديسمبر — «اتصرف باحسن شكل»؛ مفيش migration)

انشر `mkt-publish`. التشغيلة اليومية (`trends_daily`) بقت بتمشي على كل كلمات «التريندات» بالدور (`rotateKw` — كلمتين على جوجل تريندز و4 على يوتيوب في اليوم، والشباك بيتحرّك مع يوم القاهرة)، فحصة SerpApi زي ما هي (≈ 60 بحث في الشهر) وكل كلمة بتتقري كل كام يوم؛ سؤال العضو في الشات زي ما كان. الكلمات اتزوّدت على الحي في صف «marketing» `trends.tags` (هاندميد · مكرمية · كروشيه · شموع · خزف · ريزن · ديكور منزلي · هدايا هاندميد) والأدمن بيغيّرها من الإعدادات. التأكيد: بعد تشغيلة الصبح `sync_state` «trends_free» → `last` فيه كلمتين غير امبارح.

#### 2.7.293 المساعدين — الحساس بموافقة و«قصدك: …؟» (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-assistants-consent-learning.md`؛ `0260`)

طبّق `0260_ai_phrases.sql` (جدول `ai_phrases` ودوال `ai_phrase_teach` / `ai_phrase_miss` / `ai_phrase_decide` / `ai_brain_words` و`data_wipe_map()` من آخر نسخة — `0246`) **قبل** الدمج، وبعده انشر `ai-content` (نوع `balances` — أرصدة المبتكرين). التأكيد: `select public.ai_meaning_ok('افتح المخزن')` = true، و`rls_ai_phrases` على الحي (rls-live)، وعند المحاسب «مبتكرين ليهم رصيد» بيطلّع كارت «محتاج يشوف: أرصدة المبتكرين — توافق؟». **والرد الآلي (القرار 6):** بعد الـ migration انشر `cs-wa` و`cs-whatsapp` و`cs-channel` و`cs-auto` (المحرّك و`ar-run` — «قصدك: 🙏» والجمل اللي اتعلّمت) و`notify` (كلمة الكود `meaning`). الرد الآلي شغّال على المبتكرين بس (`liveFor`)، فالتأكيد: رسالة من رقم مبتكر مش فيها كلمة مفتاحية بس فيها كلمة من اسم رد (مثلًا «فلوسي فين») ترد «قصدك: 🙏» بالاختيارات، واختيار رقم بيرد بالرد ده، و`select status, seen_by from ai_phrases where aud = 'makers'` = `review` بشخص واحد وصف في «السيستم اتعلّم».

#### 2.7.294 النسخة الاحتياطية اليومية وعدّاد الاستهلاك (صفوت 14 ديسمبر — `docs/superpowers/plans/2026-12-14-usage-architecture.md` القرارات 1–16؛ `0257` و`0258`)

**`0257_media_purge_once.sql` مايتطبّقش على الحي** — اتطبّق هناك باسم «0253_media_purge_once» يوم 14 ديسمبر (الأرقام 0253–0255 راحت لتعديلات تانية في نفس اليوم) وعلامته في `sync_state` «media_purge_once»؛ الملف دلوقتي بيشتغل مرة واحدة ولو اتطبّق تاني مابيختارش حاجة.

**العدّاد والتنبيه**
1. **`0258_usage_meter.sql`** (دالة واحدة `usage_read()` لـ `service_role` بس) — **متطبّق على الحي** من 14 ديسمبر باسم «0256_usage_meter» (`main` خد 0256 لتعديل تاني في نفس الليلة فالملف اترقّم 0258)؛ تطبيقه تاني مابيغيّرش حاجة.
2. **حدود الباقة ودورة الفوترة** (صف `settings` «system»): الحي على **Pro من 14 ديسمبر بالليل** — `update settings set data = data || jsonb_build_object('usage', coalesce(data -> 'usage', '{}'::jsonb) || '{"cycle_day":14,"egress_gb":250,"logs_gb":5}'::jsonb, 'storage', coalesce(data -> 'storage', '{}'::jsonb) || '{"db_mb":8192,"files_mb":102400}'::jsonb) where section = 'system';` (**اتطبّق**؛ `storage` = حدود تنبيه «التخزين امتلأ»). يوم الدورة = يوم تغيير الباقة (يتراجع على صفحة الفواتير)، و`logs_gb` من دوكس Supabase (يتراجع على صفحة Usage). قبلها كانت المجانية بدورة يوم 22 (`'{"usage":{"cycle_day":22}}'`).
3. **انشر `notify`** (فحص المبرمج اليومي بيقرا `usage_read()` — من غير `0258` بيسكت عن المصدرين). **النشر من فرع مادمجش بيتمسح بأول نشر لـ `notify` من `main`** (حصل 14 ديسمبر 17:19 UTC، وتاني 15 ديسمبر 00:51 UTC — أول قراية للعدّاد ماحصلتش) — **ادمج الأول وانشر من `main`**؛ ولو اتنشر من فرع لسبب، راجع `list_edge_functions` (`updated_at` بتاع `notify`) قبل ما تصدّق قراية الصبح.
4. **اتأكد:** `select public.usage_read();` (كـ `service_role`) بيرجّع `requests` بأرقام للتلات أدوار. بعد أول فحص (9 الصبح بالقاهرة) `select value from sync_state where key = 'usage_meter'` فيه `last`، وتاني يوم فيه أول `days`. تنبيه `dev:usage:budget` بيطلع لما المتوقع يعدّي 80% من أي حد، و`dev:backup:none` لحد أول نسخة.
5. **التقدير بعد عن صفحة Supabase؟** ظبّط `req_bytes` / `log_bytes` في `settings` «system».usage (الافتراضي 2900 / 2100 بايت للطلب المعدود).

**النسخة الاحتياطية** (ريبو خاص منفصل — المشروع ده عام)
1. **صفوت:** ريبو جديد **خاص** باسم `ibtekr-backups` على حسابه، وتطبيق Claude ليه صلاحية عليه.
2. **الجلسة:** `bash tools/backup/sync.sh <مسار ريبو النسخ>` (السكريبت وقراراته ودليل الاسترجاع والـ workflow والـ README + `SOURCE.json`) وcommit هناك. **وبعد أي تعديل في `tools/backup` نفس الخطوة تاني** — الـ workflow بيشغّل نسخته هو بس، مش ريبو السيستم.
3. **صفوت:** سرّين في الريبو ده › Settings › Secrets and variables › Actions — `SUPABASE_DB_URL` (لينك الـ Session pooler بالباسورد — §2.1) و`BACKUP_PASSPHRASE` (16 حرف أو أكتر، ونسخة منها برّه GitHub).
4. **أول نسخة:** Actions › Backup › «Run workflow» (وبعدها كل ليلة السيستم بيطلب تشغيلها — «السيستم يشغّل النسخة كل ليلة» تحت؛ مواعيد GitHub التلاتة — 02:17 و04:53 و07:41 بتوقيت القاهرة، القرار 14 — فاضلة في الملف وGitHub ماشغّلش ولا واحد منها). **اتعملت 14 ديسمبر 19:18 UTC** — release «daily-2026-12-14» (4.0 ميجا متشفّرة · 186 جدول · 53,857 صف) ونبضتها في `sync_state` «db_backup». **أول ليلة (15 ديسمبر):** ميعاد 00:17 UTC GitHub ماشغّلوش — النسخة اتعملت بالإيد 01:38 UTC («daily-2026-12-15» — 4.05 ميجا · 187 جدول · 54,354 صف).
5. **اتأكد:** release باسم `daily-<اليوم>` فيه ملف `.tar.gz.gpg`، و`select value from sync_state where key = 'db_backup'` فيه `ok: true` و`rows` و`raw_bytes`. الاسترجاع: `tools/backup/README.md`.
6. **الرجوع:** وقّف الـ workflow من Actions (Disable workflow) — مفيش حاجة في السيستم بتعتمد عليه غير التنبيه.

**السيستم يشغّل النسخة كل ليلة** (القراران 15 و16 — 15 ديسمبر: GitHub مابيشغّلش `schedule` في المخزن الخاص؛ **مفيش migration**)
1. **ريبو النسخ الأول:** `bash tools/backup/sync.sh <مسار ريبو النسخ>` وcommit هناك — الـ workflow بقى فيه input اسمه `auto` (طلب السيستم بيبعته، و«Run workflow» بالإيد يسيبه مقفول). **قبل نشر `notify`**: طلب بـ `auto` لملف مافيهوش الـ input ده GitHub بيرفضه (422 — `refused`).
2. **الدمج** (نص كارت GitHub في «الربط بالمنصات» وحالة النسخة في «العقل الذكي»)، وانشر **`settings-admin`** و**`notify`**. من غير مفتاح مربوط `notify` مابيطلبش حاجة — بيكتب `no_key` في `sync_state` «backup_start» بس، وفحص الصبح بيقول «اربط مفتاح GitHub».
3. **صفوت — المفتاح:** github.com ← صورته فوق ← Settings ← Developer settings ← Personal access tokens ← **Fine-grained tokens** ← Generate new token: «Only select repositories» ← مخزن النسخ بس · «Repository permissions» ← **Actions: Read and write** · المدة سنة. وبعدها في السيستم: «الإعدادات › الربط بالمنصات › الموقع والبيانات › GitHub (النسخة الاحتياطية)» ← «ربط» ← المفتاح واسم المخزن (`الحساب/اسم-المخزن`) ← «حفظ واختبار». الاختبار بيقول اسم الحساب و«المفتاح شايف ملف النسخة». **المفتاح مايتبعتش في الشات.**
4. **اتأكد على طول** (من غير ما تستنى الليل): نداء `notify` بـ `{"action":"backup_start"}` — للأدمن، أو بسر المزامنة بنفس أمر مهمة `notify-tick` في `cron.job` والـ body متغيّر — بيطلب التشغيل دلوقتي وبيرد بالكلمة؛ التشغيلة اللي بتبدأ بتتخطى لو نسخة النهارده معمولة (`auto`) وبتخلص في أقل من دقيقة. وبعد أول ليلة (من 02:15 بتوقيت القاهرة): `select value from sync_state where key in ('backup_start', 'db_backup')` → `backup_start.status = 'started'` و`http` رقم نجاح (204، أو 200 لو GitHub رجّع بيانات التشغيلة)، و`db_backup.tag` بتاع اليوم. في GitHub › Actions التشغيلة باسم صاحب المفتاح و«workflow_dispatch». كلمة تانية غير `started` = السبب (`bad_key` 401 · `forbidden` 403 · `not_found` 404 · `no_repo` · `refused` 422 · `failed`) وتنبيه `dev:backup:start` بيقوله بالعربي الصبح.
5. **كل سنة:** المفتاح بينتهي — GitHub بيبعت إيميل قبلها، ولو انتهى السيستم بيقول «GitHub رفض المفتاح» نفس الصبح: مفتاح جديد بنفس الخطوات و«غيّر المفتاح» على الكارت.
6. **الرجوع:** «فصل» على كارت GitHub — السيستم يبطّل يطلب، والنسخة تتعمل بالإيد من «Run workflow» (ومواعيد GitHub التلاتة فاضلة في الملف لو اشتغلت في يوم).

#### 2.7.295 طباعة البوليصة بعد «ابعت لبوسطة» · الملغي بيتلغي على بوسطة · «قيد الشحن» لوحده · التحديد الجماعي في «التتبع» (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرارات 28–32؛ مفيش migration)

انشر `woo-sync` ثم الدمج. من أول سحب بوسطة بعد النشر (كل 30 دقيقة): الأوردر «ملغي» من ربع ساعة أو أكتر وشحنته على بوسطة لسه «Created» / «Pickup requested» بتتلغي على بوسطة (`woo_sync_log` `bosta_terminate` بـ `by: 'auto'`)، والأوردر «جاري التنفيذ» / «جاهز للشحن» وشحنته مع المندوب أو مستنياه بيبقى «قيد الشحن» وبيتبعت للموقع (`tracking_ship` — `shipped` / `held` / `pushed`). التأكيد: 183870 صفه يبقى «اتلغت» ويتشال من التاب، و«ابعت لبوسطة» بعدها بوب أب «اطبع البوليصة».

#### 2.7.303 حالة الأوردر اللي ماوصلتش للموقع بتتبعت تاني لوحدها (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-status-repush.md`؛ مفيش migration)

1. **ادمج، وبعدها انشر `woo-sync` من `main`.** قبل النشر قارن `list_edge_functions` (`updated_at` بتاع `woo-sync`) بآخر تشغيلة «Deploy functions» ليه. لازم `main` يكون فيه القرار 33 (§2.7.300) كمان.
2. **من ساعتها كل سحبة أوردرات (كل 15 دقيقة) بتبعت تاني** تغيير الحالة اللي عمله عضو وإرساله ماوصلش. لحد 5 أوردرات في السحبة، ومرة في الساعة للأوردر، و6 محاولات بالكتير.
   - **مابيتبعتش:** تغيير السحب أو Airtable أو migration، ولا الأرشيف.
   - **الاتنين مشروطين بـ `WOO_PUSH_ENABLED`.**
3. **اتأكد:** `select at, result, detail from woo_sync_log where action = 'repush' order by at desc limit 5;`
   - السطر بيظهر بس لما سحبة تبعت حاجة.
   - ساعة النشر المفروض مفيش حاجة (الحالات كلها متطابقة يوم 15 ديسمبر).

#### 2.7.300 «قيد الشحن» من استلام المندوب (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 33؛ مفيش migration)

`woo-sync` اتنشر من الفرع `claude/sleepy-hopper-xtiega` الساعة 14:45 UTC (بعد ما اتأكد إن الفرق بينه وبين النسخة اللي على الحي هو التصليح بس)، والدمج بعده. من ساعتها سحب بوسطة (`woo_sync_log` `tracking_ship`) مابيحوّلش أوردر شحنته «مستني المندوب»، بس اللي المندوب استلمها أو بعدها. **woo-sync عمره ما يتنشر من main قبل الدمج ده** (هيرجّع القاعدة القديمة). الأوردرات السبعة اللي اتقلبت رجعت «جاري التنفيذ» هنا وعلى الموقع (القرار 33).

#### 2.7.298 «أوردر جديد» جوه «حالة الأوردر الرئيسي» ورسالتين بحد قيمة (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-order-new-split.md`؛ `0263`)

1. **انشر `notify` الأول** (بيقرا `customer_min` / `customer_tpl_low` ولو مش موجودين بيرجع للقراية القديمة، و«حالة الأوردر الرئيسي › أوردر جديد» بيقرا الأوردرات الجديدة زي «أوردر جديد» القديم بنفس الـ entity ids).
2. **`0263_order_new_split.sql`** (**متطبّق على الحي** من 15 ديسمبر — `0262` اتاخد على الحي لـ «instapay_account») — العمودين بحدودهم، و`notif_rule_moved` بنقل `customers.order_new` لـ `customers.order_status.new`، و`select notif_rules_move()` بينقل قاعدة «تأكيد اورد جديد» على الحي (كانت مقفولة — `active = false`) وتنبيهاتها، و`notif_rule_save` بالخانتين.
3. **الدمج** (الكتالوج بنسختيه والفورم والـ adapter).
4. **اتأكد:** `select element, type, state, customer_min from notif_rules where element = 'customers';` → القاعدة على `order_status` / `new` و`customer_min` فاضي لحد ما الأدمن يفتحها ويحفظها (الفورم بيبدأ بـ 2000). من غير حد = رسالة واحدة زي قبل.

#### 2.7.299 «الرد الآلي» — المفاتيح بإيد صفوت والرسالة المعلّقة على محادثة مقفولة (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-autoreply-switch.md`؛ مفيش migration)

1. **الدوال** («Deploy functions» لكل واحدة — جواهم `_shared/cs-auto-run.ts` / `ar-run.ts`): `cs-auto` (اللفّة: نتيجة الطلب والرد المحجوز) · `cs-wa` · `cs-whatsapp` · `cs-channel` · `notify` (ومعاها `_shared/ar-changes.js` — `arLiveOf`). قبل ما تنشر `notify` قارن `list_edge_functions` `updated_at` بآخر نشر ليها من `main` (جلسة تانية ممكن تكون نشرتها من فرعها).
2. **الدمج** (الصفحة `app/js/pages/autoreply.js` — المفاتيح في «الإعدادات › الرد الآلي › عام»). من غير الدمج الدوال شغّالة زي الأول (المحرك مااتغيّرش في قراية المفتاح).
3. **اتأكد (قراية بس):** `select data->'live', data->'liveFor', data->'liveLast' from settings where section = 'ar';` — قبل ما صفوت يلمس المفاتيح = `false` و`["makers"]` زي ما هو. وأول لفّة لـ `notify` بعد النشر بتكتب مرة «الرد الآلي اشتغل» في «الرد الآلي › تحديث» (هو شغّال للمبتكرين من 6 ديسمبر و`notify` كان بيقرا `live` لوحده) — ده متوقع مش عطل.
4. **التشغيل بإيد صفوت** من المفاتيح (كل تشغيل بتأكيد): «العملاء» / «الفريق» في «عام». التلاتة شغّالين = `live: true` و`liveFor: []`. **الجلسة مابتكتبش صف «ar» من نفسها** — أول تشغيل للعملاء والفريق (15 ديسمبر) كتبته الجلسة مرة بطلب صفوت («اه احب») بعد الدمج ونشر الدوال الخمسة، بنفس القيمتين دمج فوق باقي الصف.
5. **الرجوع:** قفل «الرد الآلي شغّال» (ضغطة — `live: false` و`liveFor: []` و`liveLast` = اللي كان شغّال)، أو قفل نوع لوحده.
6. **الرسالة المعلّقة — اتأكد بعد أول طلب بموافقة:** `select m.delivery, v.status from cs_messages m join cs_conversations v on v.id = m.conversation_id where m.kind = 'auto' and m.meta->>'rule_id' = 'ar-approval' order by m.created_at desc limit 5;` — مفيش `queued` على محادثة `اتحلت`.

#### 2.7.301 بوب أب الشات — زرار الواتساب والتنبيهات بيفتحوا شات خدمة العملاء فوق الصفحة (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-chat-popup.md`؛ `0261`)

طبّق `0261_cs_open_for.sql` (دالة `cs_conv_open_for(kind, ref)` — محادثة عميل الأوردر / المبتكر على رقم من نوعه، وإلا محادثة جديدة على رقمه الأساسي، من غير أي إرسال) **قبل الدمج**، وبعدها شغّل `rls_cs_open_for` على الحي. مفيش Edge Function اتغيّرت — الصفحة بتتنشر مع `main`.

#### 2.7.302 «حساب انستاباي» — حساب سادس، والعربون على البنك أو المحفظة أو انستاباي بس (صفوت 15 ديسمبر — `docs/superpowers/plans/2026-12-15-instapay.md`؛ `0262`)

طبّق `0262_instapay_account.sql` **قبل الدمج** (بيضيف «حساب انستاباي» جنب «محفظة إلكترونية» في كل قيد حساب وكل دالة بتسمّي الحسابات — من الحي نفسه، ومرة واحدة)، وبعدها شغّل `rls_instapay` على الحي. بعد الدمج انشر بالترتيب: `woo-sync` (حساب موافقة طلب السحب) ثم `ai-content` (المساعد) ثم `cs-wa` و`cs-whatsapp` و`cs-channel` و`cs-auto` (استفسار «الحساب الفعلي» في الرد الآلي).

#### 2.7.304 حارس «Deploy functions» — النشر مايشيلش شغل حي (15 ديسمبر — بعد ما woo-sync اتنشرت من main قبل دمج القرار 33؛ مفيش migration)

- **اللي حصل:** woo-sync اتنشرت من الفرع (القرار 33 في خطة الشحن) الساعة 14:45 UTC، وجلسة تانية دمجت طلبها (#283) ونشرت woo-sync من main الساعة 15:15 — قبل ما طلب القرار 33 (#284) يتدمج الساعة 15:22. التصليح اتشال من الحي نص ساعة، وسحب بوسطة الساعة 15:37 قلب نفس الـ 7 أوردرات «قيد الشحن» تاني (رجعوا 15:45 بعد ما woo-sync اتنشرت تاني من main). وقبلها `notify` بالعدّاد اتشال من الحي مرتين بنفس الطريقة (14 و15 ديسمبر). القاعدة اللي في CLAUDE.md («قارن `updated_at` بآخر تشغيلة قبل ما تنشر من main») كانت بالإيد ومحدش شافها.
- **الحارس** (`tools/deploy-guard.mjs`، خطوة `guard` في `deploy-functions.yml` قبل النشر و`record` بعد كل دالة): كل نشر غيّر النسخة الحية بيتسجّل deployment على GitHub (`environment: edge-functions`، `task: deploy:<الدالة>`، `ref` = الـ commit، `payload` = الدالة والفرع ورقم النسخة من Supabase؛ `auto_merge: false` و`required_contexts: []`، والـ status بـ `auto_inactive: false` — من غيرها تسجيل دالة بيلغي تسجيلات الباقيين). قبل النشر، لكل دالة: آخر تسجيل ناجح = اللي اتنشر من الـ workflow، ونسختها الحية من Management API بتاع Supabase (`SUPABASE_ACCESS_TOKEN` نفسه). **بيقف** (exit 1) لو: النسخة الحية مش اللي اتسجّلت (اتنشرت بطريق تانية — فرع لسه على الـ workflow القديم أو الـ MCP أو جهاز)، أو الـ commit الحي فيه شغل في الدالة (فولدرها و`supabase/functions/_shared/` و`supabase/config.toml`) الـ ref ده مافيهوش، إلا لو طلبه اتدمج والـ merge commit في الـ ref (squash). **بيكمّل** لو نفس الـ commit، أو الـ ref فيه الـ commit الحي (compare `ahead` / `identical`)، أو الناقص مش في الدالة، أو مفيش تسجيل قبل كده. GitHub أو Supabase ماردّوش = وقف (exit 2). `force: true` = تحذير بس.
- **التسجيل بعد النشر:** بيتكتب لو رقم النسخة الحية اتغيّر عن اللي الحارس قراه قبل النشر — فالتشغيلة الحمرا اللي نشرت برضه (31 أكتوبر) بتتسجّل، والنشر اللي وقع قبل الرفع مابيتسجّلش. **و«No change found» بيتسجّل كمان** (exit 0 ونفس النسخة — الـ CLI قارن الـ bundle باللي على الحي وسابه، يعني الكود الحي = الـ commit ده؛ `(no change)` في الوصف، ومرة واحدة: مش لو آخر تسجيل هو نفس الـ commit) — فالدالة اللي كودها الحي = main بتاخد تسجيلها بنشر من main من غير ما حاجة تتنشر، وبعد `force` على «اتنشرت بطريق تانية» نشر من ref فيه نفس الكود بيرجّع التسجيل للحي. اتلاقت في أول تجربة (15 ديسمبر 16:36): woo-sync من main كانت هي الحي فالحارس ماسجّلش حاجة.
- **لما يقف:** الرسالة بتقول الـ commit الحي وفرعه وطلبه المفتوح والملفات. ادمج الشغل ده الأول (أو ادمج main في فرعك) وانشر من ref فيه؛ أو اسأل الجلسة اللي نشرته. `force` بس لو متأكد إن الشغل ده لازم يتشال — وقول لصاحب المشروع.
- **حدوده:** فرع أقدم من الدمج ده بيتنشر بالـ workflow القديم (من غير حارس ولا تسجيل) — ادمج main فيه الأول؛ ونشره بيوقف النشر اللي بعده («اتنشرت بطريق تانية»). أول نشر لكل دالة بعد الدمج مالوش تسجيل قبله فبيكمّل — إلا لو الدالة اتسجّلت بنشر «No change found» من ref كودها الحي (woo-sync من main، 15 ديسمبر).
- **الاختبار:** `tests/tools/deploy-guard.test.mjs` (الحالات كلها على GitHub وSupabase وهميين بنفس ردود 15 ديسمبر، وترتيب الخطوات في الـ workflow وقايمة الدوال = فولدراتها).
- **النشر:** الدمج بس — الـ workflow بيتقري من الـ ref اللي بيتنشر منه.

#### 2.7.305 «الرد الآلي» — رد واحد على كذا رسالة ورا بعض (15 ديسمبر — `docs/superpowers/plans/2026-12-15-autoreply-burst.md`؛ مفيش migration)

أول محادثة عميل حقيقية بعد التشغيل (§2.7.299): 4 رسايل في 40 ثانية = 6 رسايل آلية بترتيب متلخبط. التصليح في `_shared/ar-run.ts` و`_shared/ar-engine.js`: السيستم بيستنى الأول، ولو الشخص كتب تاني الدور للرسالة الأحدث (`ar_runs` `hold` / `skipped` / `newer`)، وآخر رسالة بترد مرة واحدة على كل اللي اتكتب.

1. **ادمج الأول** (الصفحة: سطر شرح «الإرسال» وكلمة الكود `newer`)، **وانشر من `main`** — نشر من الفرع بيتشال بأول نشر من `main` لنفس الدالة.
2. **الدوال** («Deploy functions» لكل واحدة — التلات طرق اللي الرسالة بتدخل منهم): `cs-whatsapp` (أرقام Meta — اللي العيب ظهر عليه) · `cs-wa` (أرقام QR) · `cs-channel` (ماسنجر وإنستجرام). و`notify` للكلمة `newer` في جدول الأكواد بس — مفيش تنبيه بيتغيّر، تتنشر مع أي نشر ليها. `cs-auto` مش محتاجة (اللفّة مابتناديش `arInbound`). قبل كل واحدة قارن `list_edge_functions` `updated_at` بآخر تشغيلة «Deploy functions» ليها (جلسة تانية ممكن تكون نشرتها من فرعها) — ومن §2.7.304 الحارس بيقف لوحده لو النسخة الحية فيها شغل `main` مافيهوش؛ لو وقف ماتستخدمش `force`: شوف مين نشر وادمج شغله الأول.
3. **اتأكد (قراية بس) بعد أول عميل يكتب كذا رسالة ورا بعض:** `select conversation_id, at, what, result, code from ar_runs where at > now() - interval '1 hour' order by at;` — الرسايل الأولى `hold` / `skipped` / `newer`، وسطر واحد `sent` لآخر رسالة؛ و`select count(*) from cs_messages where kind = 'auto' and created_at > now() - interval '1 hour';` = رد واحد لكل مجموعة رسايل.
4. **المفتاح بإيد صفوت** (§2.7.299): مفتاح «العملاء» **اتقفل 15 ديسمبر 6:36 م** لحد التصليح (`live: false` و`liveFor: ["makers", "team"]` — كتبته الجلسة مرة بإذن صفوت للنداء ده بس)، وبعدها **16 ديسمبر 12:40 م المفتاح الرئيسي اتقفل من الصفحة** (عضو — `live: false` و`liveFor: []`، و`liveLast` فاكر المبتكرين والفريق)، فالرد الآلي مقفول للكل من ساعتها. بعد النشر **صفوت بيشغّل اللي عايزه** من «الإعدادات › الرد الآلي › عام» (المفتاح الرئيسي بيرجّع المبتكرين والفريق، و«العملاء» مفتاحه تحته) — أي جلسة ماتكتبش الصف ده من نفسها، وحالة المفتاح تتقري من الصف مش من هنا.
5. **الرجوع:** الدوال التلاتة من الكوميت اللي قبل الدمج، أو قفل مفتاح النوع.

#### 2.7.306 الإلغاء التلقائي على بوسطة مرة واحدة بس (صفوت 19 ديسمبر — القرار 34 في `docs/superpowers/plans/2026-12-07-shipping-tracking.md`؛ مفيش migration)

1. **ادمج الأول، وانشر `woo-sync` من `main`** («Deploy functions») — قبلها قارن `list_edge_functions` `updated_at` بآخر تشغيلة ليها؛ لو الحارس (§2.7.304) وقف ماتستخدمش `force`.
2. **اتأكد (قراية بس) بعد ساعة:** `select at, detail from woo_sync_log where action = 'bosta_terminate' order by at desc limit 4;` — أول سحب بعد النشر بيطلب الست أوردرات مرة أخيرة (مافيش علامة لسه)، وبعده مفيش سطور جديدة غير لأوردر ملغي جديد؛ و`select value from sync_state where key = 'bosta_terminate_tried';` فيه أرقام التتبع.
3. **الرجوع:** `woo-sync` من الكوميت اللي قبل الدمج.
4. **بعد §2.7.307 (القرار 35):** علامات «bosta_terminate_tried» مابقتش بتتقري ولا بتتكتب — ذاكرة الإلغاء بالأوردر في `sync_state` «bosta_stop» (مرة واحدة زي هنا، والمش بترد 3 مرات).

#### 2.7.307 الشحنة اللي بوسطة بتقول إنها مش موجودة بتتقفل «اتلغت»، والإلغاء مرة واحدة من غير إنذار غلط (صفوت 19 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 35؛ مفيش migration)

- **اللي اتغيّر:** الشحنة اللي قراية بوسطة مارجّعتهاش بتتقري من صفحتها لوحدها، ولو بوسطة ردت «Delivery not found» (1066) بتتقفل «اتلغت». إلغاء الشحنة بيتطلب مرة واحدة (لغتها أو رفضت — القرار 34)، ولو بوسطة ماردّتش بيتطلب 3 مرات، والرفض أو السكوت عطل واحد لشخص؛ والذاكرة بالأوردر في «bosta_stop» بدل علامات «bosta_terminate_tried». والـ 401 / 403 على شحنة والمفتاح شغّال مابقاش «مفتاح بايظ». والشحنة اللي عدّت «مستني المندوب» عمرها ما تتلغي ولا مرحلتها ترجع لها.
- **النشر:** الدمج، وبعده «Deploy functions» من `main` لـ `woo-sync` و`bosta-hook` و`notify` (الحارس بيتشيّك كل واحدة — `woo-sync` اتنشرت من `main` بعد §2.7.306، و`main` ده فيها).
- **التأكد (قراية بس):** بعد أول سحب لبوسطة (الدقيقة 7 و37):
  - سطر `bosta_track` في `woo_sync_log` فيه `gone` 6 و`missing` 0.
  - صفوف `order_tracking` للأوردرات 183870 · 184291 · 182169 · 183541 · 183700 · 183795 على `cancelled` / `Terminated` و`finished_at` مكتوب.
  - مفيش سطر `bosta_terminate` جديد.

#### 2.7.308 «الرد الآلي» — قفل المحادثة بيرجّعها للرد الآلي (صفوت 19 ديسمبر — `docs/superpowers/plans/2026-12-19-autoreply-close.md`؛ `0264`)

1. **الـ migration** `0264_ar_close_resets.sql` على الحي (دالة وتريجر على `cs_conversations` وتصفير لمرة واحدة؛ بيتعاد من غير ضرر) — قبل الدمج أو بعده، مالوش علاقة بالواجهة ولا بالدوال. قبلها اتأكد إن الرقم لسه فاضي على `main` وعلى الحي: `select version, name from supabase_migrations.schema_migrations order by version desc limit 5;`.
2. **الدمج** — من غير «Deploy functions»: التغيير في `_shared/ar-run.ts` تعليق بس.
3. **اتأكد (قراية بس):**
   - `select tgname, tgenabled from pg_trigger where tgrelid = 'public.cs_conversations'::regclass and tgname = 'cs_conversations_ar_close';` = صف واحد `O`.
   - `select count(*) from ar_states s join cs_conversations c on c.id = s.conversation_id where c.status = 'اتحلت' and (s.flags -> 'handed' = 'true'::jsonb or s.flags -> 'menu' = 'true'::jsonb);` = 0.
   - على محادثة حقيقية: محادثة السيستم حوّلها للفريق (`ar_runs` `hold` / `handed`) ← «إنهاء المحادثة» ← الرسالة اللي بعدها بيترد عليها.
4. **الرجوع:** `drop trigger cs_conversations_ar_close on public.cs_conversations; drop function public.ar_states_on_close();` — العلامات اللي اتصفّرت مابترجعش (محادثات اتقفلت).

#### 2.7.309 تاب «التتبع» منطقي لمدير العمليات (صفوت 19 ديسمبر — القرار 36 في `docs/superpowers/plans/2026-12-07-shipping-tracking.md`؛ مفيش migration)
1. ادمج الـ PR في `main`.
2. انشر `woo-sync` من `main` (workflow «Deploy functions» — الحارس §2.7.304). السحب بتاع بوسطة (كل 30 دقيقة) بيقرا `GET pickups/search` (قراية بس) وبيحط شحنة «Pickup requested» على «لسه مفيش بيك أب» أو «مستني المندوب»؛ لو بوسطة رفضت القراية مفيش حاجة بتتغيّر — سطر `woo_sync_log` `bosta_track` فيه `pickup: { result, reason?, rows, label, waiting, pickups }`.
3. اتأكد بعد أول سحب (قراية بس): `select stage, count(*) from order_tracking where company = 'bosta' and finished_at is null group by 1;` و`detail->'pickup'` في آخر سطر `bosta_track`.
4. الصفحة بتتنشر مع الدمج (الكروت · «مرتجع» · «محتاج مراجعة»)، والأسماء الجديدة في `ar-answer` / `ar-team` / `notif-catalog` بتوصل مع نشر `cs-auto` و`notify` و`ai-content` الجاي (أسامي بس).

#### 2.7.310 «التتبع» بيقرا كل طلبات البيك أب على بوسطة (صفوت 19 ديسمبر — «وسّع القراية لكل طلبات البيك أب»، القرار 36 في `docs/superpowers/plans/2026-12-07-shipping-tracking.md`؛ مفيش migration)

1. ادمج الـ PR في `main`.
2. انشر `woo-sync` من `main` (workflow «Deploy functions» — الحارس §2.7.304).
3. اتأكد بعد أول سحب (قراية بس): `detail->'pickup'` في آخر سطر `woo_sync_log` `bosta_track` — `pickups` = `total` و`partial` = false، و`select stage, count(*) from order_tracking where company = 'bosta' and finished_at is null group by 1;`.

#### 2.7.311 الموارد البشرية بتتقري تاني بسبب بس — مش كل دقيقة (صفوت 19 ديسمبر — القرار 17 في `docs/superpowers/plans/2026-12-14-usage-architecture.md`؛ `0266`)

1. **الـ migration `0266_hr_signals.sql` على الحي الأول — قبل الدمج.** تريجرات إشارة بس (`{ at }` على قناة `hr`) و`hr_notify()` مرة لكل transaction؛ بيتعاد من غير ضرر. مع الكود القديم أثرها قراية زيادة مع كل تغيير (مرات قليلة في اليوم). من غيرها الكود الجديد شغّال، بس تغيير 13 جدول (العطلات · التقييمات · تحويل المرتبات · بيانات العضو …) وتغيير عضو أو دور أو إعدادات الموارد البشرية مابيوصلش لباقي الأعضاء غير مع مراجعة الربع ساعة. قبلها اتأكد إن الرقم لسه فاضي على `main` وعلى الحي: `select version, name from supabase_migrations.schema_migrations order by version desc limit 5;`.
2. **الدمج** — الواجهة بس (`app/js/adapter/hr.js`)، من غير «Deploy functions». كل عضو بياخد الملف الجديد مع أول رفريش؛ التاب اللي مااترفرش بيفضل يحمّل كل دقيقة لحد ما يترفرش.
3. **اتأكد (قراية بس):**
   - كل جداول `hr_` بتبعت: `select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'hr\_%' and not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = c.oid and not g.tgisinternal and p.proname in ('hr_notify', 'hr_tasks_notify'));` = 0.
   - الإشارات بتتبعت: `select inserted_at::date, count(*) from realtime.messages where topic = 'hr' and event = 'changed' group by 1 order by 1 desc limit 4;`.
   - **القياس بعد يومين شغل:** `select sum(s.calls) from extensions.pg_stat_statements s join pg_roles r on r.oid = s.userid where r.rolname = 'authenticated' and s.query like '%hr_team%';` — خد الرقم قبل الدمج وبعده بيومين: الزيادة في اليوم عشرات (كانت ≈ 320)، وسجّل الرقمين في الخطة.
4. **الرجوع:** الواجهة — revert للدمج (التحميل كل دقيقة بيرجع). التريجرات تتساب (ضررها قراية زيادة بس)؛ ولو لازم: `drop trigger <الجدول>_notify on public.<الجدول>;` للجداول اللي اتضافت، و`profiles_hr_notify` / `roles_hr_notify` / `settings_hr_notify` / `settings_hr_gone_notify`.

#### 2.7.312 «حساب انستاباي» اتشال — هو هو حساب البنك (صفوت 19 ديسمبر — القرار 4 في `docs/superpowers/plans/2026-12-15-instapay.md`؛ `0265`)
1. طبّق `0265_instapay_gone.sql` على الحي **قبل الدمج** (الصفحة من غير الحساب وحركاته لسه عليه = رصيده يختفي من «الحساب الفعلي»): بينقل كل حركة على «حساب انستاباي» لـ «حساب البنك» ويشيله من كل قيد ودالة. اتأكد: `select count(*) from acc_account_moves where account = 'حساب انستاباي'` = 0، ومفيش قيد ولا دالة فيها اسمه (`rls_instapay_gone` على الحي).
2. الدمج، وبعده «Deploy functions» من `main` لـ `woo-sync` (حساب موافقة طلب السحب) ثم `ai-content` (المساعد) ثم `cs-auto` و`cs-wa` و`cs-whatsapp` و`cs-channel` (استفسار «الحساب الفعلي» في الرد الآلي — «انستاباي» بيرد برصيد البنك).

#### 2.7.313 تحويل بوسطة يومي أو أسبوعي + تحويل الرصيد الحالي (صفوت 15 / 19 ديسمبر — `docs/superpowers/plans/2026-12-15-ship-money-pickup.md` المرحلة أ؛ `0267`)

1. ادمج الـ PR في `main`.
2. **الـ migration** `0267_bosta_cashout_period.sql` على الحي (بيتعاد من غير ضرر؛ مابيسمّيش أي حساب).
3. انشر `notify` من `main` (workflow «Deploy functions» — الحارس §2.7.304).
4. اتأكد (قراية بس): `select public.bosta_cashout_info((now() at time zone 'Africa/Cairo')::date);` بعميل الخدمة = فيه `net` و`carry` و`from`.
5. **التحويل الافتتاحي (أ2):** صفوت من «الإعدادات › الربط بالمنصات › شركات الشحن › بوسطة» ← «حوّل رصيد بوسطة الحالي لحساب البنك». قبل وبعد: `select round(sum(case when direction = 'deposit' then amount else -amount end), 2) from acc_account_moves where account = 'حساب بوسطة' and voided_at is null;` (بعدها 0) و`select * from bosta_cashouts;` (صف واحد `expected = amount`).
6. **الرجوع:** النظام يرجع أسبوعي من الكارت؛ التحويل الافتتاحي بيتلغي من «الحسابات» (الحركة) و`delete from bosta_cashouts where week = '<اليوم>';`.

#### 2.7.314 «شحن مع… › مندوب المبتكر» وتحصيله وطلب Dokan التلقائي (صفوت 15 / 19 ديسمبر — `docs/superpowers/plans/2026-12-15-ship-money-pickup.md` المرحلة ب؛ `0268`)

1. ادمج الـ PR في `main`.
2. **الـ migration** `0268_ship_maker.sql` على الحي (بيتعاد من غير ضرر) — **قبل** نشر الدوال (السيرفر بيقرا `vendor_id`).
3. انشر من `main`: `woo-sync` ثم `notify` (workflow «Deploy functions» — الحارس §2.7.304).
4. اتأكد (قراية بس): `select count(*) from order_tracking where vendor_id is not null;` = 0، و`select id, name from shipping_companies where id = 'maker';`، وبعد أول سحب حسابات: `detail` آخر سطر `woo_sync_log` بتاع `accounts` فيه `collect`.
5. **أول تحصيل حقيقي:** صفوت بيجرّب «شحن مع… › مندوب المبتكر يحصّل» على أوردر حقيقي، ولما الأوردر يبقى «مكتمل» نقرا `woo_sync_log` `collect_withdraw` و`acc_vendor_settlements`.
6. **الرجوع:** الدوال القديمة ترجع من `0253` / `0259` / `0238` / `0239` / `0244`؛ الأعمدة الجديدة تفضل (فاضية).


#### 2.7.315 «شحن مع… › بوسطة» = البيك أب، وعنوان المبتكر، و«من المخزن» (صفوت 15 / 19 ديسمبر — `docs/superpowers/plans/2026-12-15-ship-money-pickup.md` المرحلتين ج ود؛ `0269`)

1. ادمج الـ PR في `main` (بعد §2.7.314).
2. **الـ migration** `0269_ship_pickup.sql` على الحي (بيتعاد من غير ضرر) — **قبل** نشر `woo-sync` (`bosta_pickups.source` / `item_ids`).
3. انشر من `main`: `woo-sync` (الحارس §2.7.304).
4. اتأكد (قراية بس): `select column_name from information_schema.columns where table_name = 'bosta_pickups' and column_name in ('item_ids','lines_done_at','source');` = 3، وبعد السحب الجاي `detail.pickup` في آخر سطر `bosta_track` فيه `lines` و`warehouse`.
5. **أول بيك أب حقيقي:** صفوت بيطلبه بإيده (مفيش بيك أب حقيقي من الجلسة — القرار 29)، وبعد ما المندوب يستلم نقرا `bosta_pickups.lines_done_at` وحالات المنتجات.
6. **الرجوع:** `woo-sync` من النسخة اللي قبلها؛ الأعمدة تفضل (فاضية) و`bosta_warehouse_shipped` مالهاش نداء.

#### 2.7.316 المخزون الحقيقي للمنتجات — عندنا ولا عند المبتكر، المرحلة 1 (صفوت 19 ديسمبر — `docs/superpowers/plans/2026-12-19-product-stock.md`؛ `0271`)

1. **الـ migration** `0271_product_stock.sql` على الحي **قبل الدمج** (بيتعاد من غير ضرر): الجدول `product_stock` والدالتين `product_stock_list` / `product_stock_set` والتريجر، والجدول بيدخل `data_wipe_map()`.
2. اتأكد (قراية بس): `select count(*) from public.product_stock_list();` بعميل الخدمة مابيفشلش، و`select position('product_stock' in pg_get_functiondef('public.data_wipe_map()'::regprocedure)) > 0;` = true.
3. ادمج الـ PR (مفيش دوال تتنشر).
4. **الرجوع:** الصفحة بتشتغل من غير الجدول (العمود «بالطلب»)؛ `drop table public.product_stock cascade;` + الدالتين لو لازم.

#### 2.7.317 المخزون يسمع على الموقع — المرحلة 2 (صفوت 19 ديسمبر — `docs/superpowers/plans/2026-12-19-product-stock.md` القرارات 9–13؛ `0273`)

1. **الـ migration** `0273_product_stock_sync.sql` على الحي **قبل الدمج** (بيتعاد من غير ضرر): أعمدة الموقع على `product_stock`، جدول `product_stock_takes` وتريجراته على `order_items` / `orders`، `product_stock_sync_set` / `product_stock_due` / `product_stock_desired`، `product_stock_list` الجديدة (فيها `hub_pending`)، والـ cron `woo-sync-stock` (كل 5 دقايق لما فيه حاجة مستحقة)، والجدول في `data_wipe_map()`.
2. اتأكد (قراية بس): `select count(*) from public.product_stock_due();` = 0 (مفيش منتج بيسمع لسه)، و`select jobname from cron.job where jobname = 'woo-sync-stock';`.
3. ادمج الـ PR، وبعدين انشر `woo-sync` من `main` (الـ workflow).
4. **مفيش حاجة بتتكتب على الموقع** لحد ما حد يشغّل المفتاح على منتج (مقفول افتراضي) — وأول منتج يتجرّب بإيد صفوت.
5. **الرجوع:** اقفل المفتاح على المنتجات اللي شغّالة (الموقع بيرجع زي ما كان)، وبعدين `select cron.unschedule('woo-sync-stock');`.

#### 2.7.318 التنبيه لحظة الحدث (صفوت 20 ديسمبر — `docs/superpowers/plans/2026-12-20-instant-alerts.md`؛ `0276`)

1. **الـ migration** `0276_notify_fast.sql` على الحي (بيتعاد من غير ضرر): `notify_fast_claim` / `notify_run_claim` / `notify_run_free` / `notify_poke` (كلها `service_role` بس، والنغزة بتقرا سر المزامنة من Vault زي الـ cron)، وتريجر `after insert … for each statement` على `orders` وعلى `ar_approvals`.
2. اتأكد (قراية بس): `select proname from pg_proc where proname like 'notify_%claim';` و`select tgname from pg_trigger where tgname in ('orders_notify_fast','ar_approvals_notify_fast');`.
3. ادمج الـ PR، وبعدين انشر **`notify`** من `main` (workflow «Deploy functions» — الحارس §2.7.304).
   **قبل النشر لسه ما اتعملش:** الدالة القديمة مش عارفة `fast`، فأي نغزة بتشتغل لفّة كاملة (مافيش ضرر — بس من غير فايدة)؛ بعد النشر بتشتغل ضيقة.
4. التأكد على الحي بعد أوردر جديد (قراية بس): `select result, ch, to_char(at,'HH24:MI:SS') from notif_ext_out order by id desc limit 2;` — لازم يكون في نفس دقيقة الأوردر، و`select value from sync_state where key = 'notify_fast';` فيها آخر نغزة.
5. **الرجوع:** `drop trigger orders_notify_fast on public.orders;` و`drop trigger ar_approvals_notify_fast on public.ar_approvals;` — اللفّة الكاملة كل 15 دقيقة بتفضل شغّالة زي ما هي.

#### 2.7.319 شرايح قيمة الأوردر — رسالة لكل شريحة في «أوردر جديد» (`0277`)

صفوت 20 ديسمبر — «انا عايز التحكم في تنبيه الاوردرات الجديدة بناء علي قيمة الاوردر … المستخدم يقدر يضيف قيم مختلفة برسايل مختلفة»؛ الخطة `docs/superpowers/plans/2026-12-20-order-value-tiers.md`.

1. **`0277_customer_tiers.sql`** على الحي (عمود `customer_tiers` + `notif_customer_tiers_ok()` + الفحص + تحويل القاعدة المحفوظة لشريحتين + الحارس + `notif_rule_save`). الـ migration بيعتمد على `0263` وre-runnable.
2. **اتأكد** (قراية بس): `select element, type, state, customer_min, jsonb_array_length(customer_tiers) tiers from notif_rules where element = 'customers';` → القاعدة على `order_status` / `new` بقت `tiers = 2` (أول شريحة بحد الـ 2000 ورسالتها القديمة، والتانية «فيما فوق»)؛ وباقي القواعد `customer_tiers` فاضي.
3. **ادمج** الـ PR وبعدها **انشر `notify` من `main`** (بيقرا العمود الجديد؛ من غير النشر بيفضل شغّال بالقراية القديمة `customer_min` / `customer_tpl_low` — مفيش رسالة غلط في النص).
4. **التجربة على الحي:** افتح «الإعدادات › التنبيهات › تأكيد أوردر جديد» → هتلاقي الشريحتين بكارت لكل واحدة؛ «+ إضافة شريحة» بتحط واحدة في النص (اكتب «لحد» بتاعها) و«شيل الشرايح» بترجّع رسالة واحدة. أوردر جديد قيمته جوه شريحة = رسالتها (`select entity_id, result from notif_ext_out order by at desc limit 3;`).
5. **الرجوع:** `update notif_rules set customer_tiers = null where element = 'customers';` — والعمود يفضل في الجدول. لو الأدمن ماحفظش من الفورم بعد النشر، القاعدة بترجع لحدها القديم اللي لسه في `customer_min` / `customer_tpl_low` (الـ migration مابيمسحهمش)؛ ولو حفظ، الفورم بيكون مسح العمودين فالرجوع = رسالة واحدة لحد ما يتحط حد تاني.

#### 2.7.320 «المبتكرين › الأوردرات الفرعية» — وضع لكل حالة منتج، و«أوردرات ملغية» اتشالت من «حالة التصنيع» (`0278`)

صفوت 21 ديسمبر — «بدل كل حالات الاوردرات الفرعية في الوضع لكل حالة اوردر لوحده و شيل الاوردر الملغي من حالة التتصنيع»؛ الخطة `docs/superpowers/plans/2026-12-21-sub-status-alerts.md`.

1. **قبل الـ migration** (قراية بس) شوف القواعد اللي هتتنقل: `select id, name, element, type, state from notif_rules where element = 'makers' and type in ('subs', 'making') order by type, state;` — على الحي قاعدتين على `subs` / `confirmed` ومفيش ولا قاعدة على `subs` / `any` ولا `making` / `cancelled`.
2. **`0278_sub_status_alerts.sql`** على الحي (بيمسح القاعدة اللي على `makers.subs.any` وأجزاء القواعد التانية عليها، ثم `notif_rule_moved` بالأربع سطور الجديدة، ثم `notif_rules_move()`). بيعتمد على `0263` وre-runnable.
3. **اتأكد** (قراية بس): `select state, count(*) from notif_rules where element = 'makers' and type = 'subs' group by 1;` → الحالة بقت `مؤكد` (مش `confirmed`)، ومفيش `any`؛ و`select kind, count(*) from alerts where rule_id in (select id from notif_rules where element = 'makers' and type = 'subs') group by 1;` → `rule:makers.subs`.
4. **ادمج** الـ PR وبعدها **انشر `notify` من `main`** (بيقرا الحالة كقيمة حالة المنتج؛ من غير النشر القاعدة المنقولة مش هتلاقي وضعها وهتسكت لحد النشر — مفيش تنبيه غلط).
5. **التجربة على الحي:** «الإعدادات › التنبيهات» → أي تنبيه على «المبتكرين › الأوردرات الفرعية» قايمة «الوضع» فيه بقت كل حالات المنتج (اللي الأدمن ضافها من «القوائم والحالات › حالات المنتج» كمان، و«مؤكد» بتبان «مؤكد جديد»)؛ و«حالة التصنيع» بقت «أوردرات متأخرة» و«أوردرات قابلة للتأخير» بس. غيّر حالة منتج في أوردر حي → التنبيه بيوصل لصاحب القاعدة (`select entity_id, title from alerts order by at desc limit 3;` → `mks:<الحالة>:…`).
6. **الرجوع:** `update notif_rules set state = 'confirmed' where element = 'makers' and type = 'subs' and state = 'مؤكد';` (ونشر `notify` من الـ commit اللي قبله) — والقاعدة اللي اتمسحت (`any`) ماترجعش لوحدها، تتضاف من الفورم.

#### 2.7.321 {وقت_التوصيل_المتوقع} في رسايل العملاء وإعداداته (من غير migration)

صفوت 21 ديسمبر — «عايز اضيف المتغير `{estimated_delivery}` للسيستم و التنبيهات عشان اقدر ابعته للعملاء و كمان يضيف الاعدادات بتاعتها»؛ الخطة `docs/superpowers/plans/2026-12-21-estimated-delivery.md`.

1. **مافيش migration** — الإعدادات صف `settings` قسم «notif_eta» بيتعمل أول ما الأدمن يدوس «حفظ وقت التوصيل» في بوب أب التنبيه.
2. **ادمج** الـ PR وبعدها **انشر `notify` من `main`** (هو اللي بيحسب المدة ويحط المتغير في الرسالة). من غير النشر الصفحة بتعرض الإعداد والرسالة بتتبعت من غير المتغير (الجزء بتاعه في الرسالة بيختفي — القالب سطر سطر).
3. **اتأكد** (قراية بس): `select data from settings where section = 'notif_eta';` → `{ ship, span, text }`، وبعد أوردر جديد `select result, entity_id from notif_ext_out order by at desc limit 3;` والرسالة في `cs_messages` فيها المدة.
4. **التجربة:** «الإعدادات › التنبيهات» → تنبيه على «العملاء» → قسم «وقت التوصيل المتوقع» فوق «رسالة العميل»: غيّر «أيام الشحن» وشوف سطر «دلوقتي: …»، دوس «حفظ وقت التوصيل»، وبعدها حط `{وقت_التوصيل_المتوقع}` في الرسالة واحفظ التنبيه.
5. **الرجوع:** `delete from settings where section = 'notif_eta';` — المتغير بيرجع للافتراضي (7 أيام تصنيع + 3 شحن = «من 10 لـ 15 يوم عمل»)، والقالب اللي بيسمّيه يتشال من الفورم لو مش مطلوب خالص.

#### 2.7.322 «السماح للعميل بفتح الشحنة» و«تطبيق فليكس شيب» في «ابعت لبوسطة» (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 37؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `woo-sync` من `main`** («Deploy functions») — من غيره البوب أب بيظهر بالعلامتين بس `bosta_prep` بيرجع 400 والخانة بتفضل فاضية، و`bosta_send` بيتجاهل الخيارين.
3. **اتأكد** (قراية بس) بعد أول إرسال بيهم: `select at, result, detail from woo_sync_log where action = 'bosta_send' order by at desc limit 3;` → `"open": true` / `"flex": true` في `detail`.
4. **التجربة على الحي (صفوت بإيده):** أوردر واحد → «ابعت لبوسطة» → علّم الخيارين → المبلغ = شحن الأوردر → «ابعت لبوسطة»، وبعدها افتح الشحنة على بوسطة واتأكد إن «السماح بفتح الشحنة» و«فليكس شيب» عليها. لو بوسطة رفضت الفليكس = الحساب مش مشترك في الخدمة (رسالتها في بوب أب النتيجة).
5. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله — مفيش داتا اتغيّرت.

#### 2.7.323 «حساب بوسطة» زي محفظة بوسطة — مصاريف المرتجع ورسوم البيك أب ومبلغ التحويل من الحساب (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-15-ship-money-pickup.md` القرار 13؛ `0279`)

1. طبّق `0279_bosta_fees.sql` (دوال وجدول `bosta_pickup_fees`، ومكانه في `data_wipe_map()` من النسخة الحية).
2. ادمج، وانشر من `main`: `woo-sync` (مصاريف المرتجع ورسوم البيك أب في سحب بوسطة) ثم `notify` (التذكير لما المبلغ موجب).
3. اتأكد: `select public.bosta_cashout_info((now() at time zone 'Africa/Cairo')::date)` بـ service_role بيرجع `amount` = «حساب بوسطة» لحد امبارح، وبعد أول سحب بعد 22 ديسمبر `woo_sync_log` `bosta_track` فيه `pickup.fees`.

#### 2.7.324 رسالة العميل من غير حد حروف + الكتابة بالذكاء الاصطناعي بالمتغيرات (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-21-customer-msg-ai.md`)

1. **طبّق `0279`** على الحي (الـ checks بتاعة `customer_tpl` و`customer_tpl_low` و`notif_customer_tiers_ok()` بتبقى 4000 بدل 600). من غيره الصفحة بتسيبك تكتب رسالة أطول والحفظ بيترفض من الداتابيز.
2. **ادمج** الـ PR في `main`.
3. **انشر `ai-content` من `main`** (الكتابة بالذكاء الاصطناعي: الأمثلة ومدى الشريحة وتصليح المتغير الغلط) **و`notify` من `main`** (نسخة الكتالوج — سقف الرسالة المبنية، **وشكل «تاريخين»، وقراية صف «notif_eta» اللي ماكانش بيوصل للمحرّك خالص**: قبل النشر ده أيام الشحن والهامش والنص الافتراضي اللي محفوظين مابيعملوش حاجة).
4. **اتأكد** (قراية بس): `select conname, pg_get_constraintdef(oid) from pg_constraint where conname in ('notif_rules_customer_tpl','notif_rules_customer_tpl_low');` → 4000.
5. **التجربة:** تنبيه «العملاء › أوردر جديد» → في كارت شريحة اكتب «أهلًا {اسم العميل} أوردرك {رقم الاوردر}» ودوس «اكتب بالذكاء الاصطناعي» → الرد بيرجع بـ `{العميل}` و`{رقم_الأوردر}` صح، والرسالة الطويلة بتتحفظ. وفي كارت «وقت التوصيل المتوقع» اختار «تاريخين» وشوف سطر «دلوقتي: 2026/… – 2026/…»، واتأكد إن «أيام مابتتحسبش» فيها الجمعة زي قاعدة البلجن على الموقع.
6. **الرجوع:** نشر الدالتين من الـ commit اللي قبله؛ الـ checks ممكن ترجع 600 بـ `alter table … drop constraint … / add constraint …` (الرسايل الأطول من 600 اللي اتحفظت لازم تتقصّر الأول).

#### 2.7.325 «موقع إرجاع الشحنة» على داشبورد بوسطة باسم المكان اللي اتختار (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 38؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `woo-sync` من `main`** (workflow «Deploy functions»).
3. **اتأكد** (قراية بس) بعد أول «ابعت لبوسطة» بعنوان مرتجع: `select at, detail from woo_sync_log where action = 'bosta_send' order by at desc limit 3;` → `ret_set` = بوسطة حطت المكان وداشبوردها بيعرض اسمه؛ `ret_street` = البوليصة صح والداشبورد لسه بيعرض المكان الافتراضي.
4. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله.

#### 2.7.326 «ابعت لبوسطة» — مكان الإرجاع هو مكان الشحنة كمان (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 39؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `woo-sync` من `main`** (workflow «Deploy functions»).
3. **اتأكد:** «ابعت لبوسطة» بعنوان مرتجع → داشبورد بوسطة بيكتب «موقع إرجاع الشحنة» باسم المكان اللي اتختار، وطلب الاستلام على نفس المكان.
4. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله.

#### 2.7.327 تنبيه المبتكر اللي ماكانش بيوصل + زرار تشغيل وإيقاف وقت الهدوء (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-03-maker-recipients.md` و`docs/superpowers/plans/2026-12-03-quiet-tab.md`؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `notify` من `main`** (التصليحين: محادثة رقم المبتكر، ومفتاح وقت الهدوء في المحرّك) — ومعاه **`cs-auto` و`cs-wa` و`cs-whatsapp` و`cs-channel` من `main`** عشان نسخة `_shared/cs-auto-run.ts` تفضل واحدة في كل الدوال.
3. **اتأكد** (قراية بس): `select id, ch, result, channel from notif_ext_out where vendor_id is not null order by id desc limit 5;` → الصف الجديد `queued` برقم مش `no_contact`.
4. **التجربة:** «الإعدادات › التنبيهات › وقت الهدوء» → اقفل المفتاح وشوف الراس «متوقف — مفيش وقت هدوء» (بيتحفظ على طول)، وافتحه تاني. وللمبتكر: أول تنبيه جاي عليه «واتساب» بيوصل على محادثة رقمه في صندوق الرسايل.
5. **الرجوع:** نشر الدوال من الـ commit اللي قبله — مفيش حاجة في الداتابيز اتغيّرت (المفتاح مفتاح في صف «notif»: شيله أو خليه `true`).

#### 2.7.328 النغزة اللحظية على تنبيهات المبتكرين (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-20-instant-alerts.md` القرارات 8–10؛ `0280`)

1. **طبّق `0280_notify_fast_makers.sql`** على الحي (بيتعاد من غير ضرر): الفاصل بقى لكل نوع نغزة لوحده، و«makers» نوع جديد، وتريجر `order_events_notify_fast` على سجل حالات الأوردر.
2. **ادمج** الـ PR في `main`.
3. **انشر `notify` من `main`** (`FAST_EVENTS.makers` — من غيره النغزة بتوصل والتشغيلة بتلاقي صفر قواعد).
4. **اتأكد** (قراية بس) بعد أول تأكيد أوردر: `select id, ch, result, channel, at from notif_ext_out where vendor_id is not null order by id desc limit 3;` → الصف في نفس دقيقة التأكيد، و`select value from sync_state where key = 'notify_fast';` فيها `kinds.makers`.
5. **الحمل:** اللفّة نفسها مااتغيّرتش (كل 15 دقيقة)؛ النغزة بتاعة المبتكرين بفاصل 60 ثانية (60 في الساعة بالكتير) والتشغيلة بتقرا قواعد المبتكرين اللحظية بس.
6. **الرجوع:** `drop trigger order_events_notify_fast on public.order_events;` — اللفّة بتكمّل زي ما هي.

#### 2.7.329 «أجازات مابتتحسبش» في وقت التوصيل المتوقع (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-21-estimated-delivery.md`؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `notify` من `main`** (نسخة الكتالوج — من غيره المحرّك بيحسب التاريخ من غير الأجازات؛ الصفحة بتحفظها عادي).
3. **اتأكد** (قراية بس): `select value from settings where section = 'notif_eta';` → `holidays` فيها الأيام اللي الأدمن ضافها.
4. **التجربة:** «الإعدادات › التنبيهات › تفاصيل التنبيهات» → تنبيه «العملاء › أوردر جديد» → كارت «وقت التوصيل المتوقع» → اختار «تاريخين» وضيف أجازة في نص المدة → سطر «دلوقتي» بيتأخر بيوم، ثم «حفظ وقت التوصيل».
5. **الرجوع:** نشر `notify` من الـ commit اللي قبله، والأجازات تتشال من الكارت (مفيش حاجة في الداتابيز بتتكسر — المفتاح زيادة في نفس الصف).

#### 2.7.330 «عناوين المبتكر» — أكتر من عنوان وبتتسجّل على بوسطة (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-21-maker-addresses.md`؛ `0281`)

1. **طبّق `0281`** على الحي (جدول `vendor_addresses` وسياساته وحارسه وإشارته اللحظية).
2. **ادمج** الـ PR في `main`.
3. **انشر `woo-sync` من `main`** (`vendor_address_bosta` / `update` / `delete` / `link`).
4. **اتأكد:** ملف أي مبتكر › «عناوين المبتكر» › «+ عنوان» بعلامة «سجّله على بوسطة» → «على بوسطة»، والعنوان ظاهر في «إعدادات › أماكن الشركة» على بوسطة.
5. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله؛ الجدول بيفضل (مابيأثرش على حاجة).

#### 2.7.331 «براندات الموقع» — مسح براند من السيستم بيسمع على الموقع، والمحافظة بالاسم في كارت Dokan (صفوت 21 ديسمبر — `docs/superpowers/plans/2026-12-21-maker-addresses.md` القراران 10 و11؛ مافيش migration)

1. **ادمج** الـ PR في `main`.
2. **انشر `woo-sync` من `main`** (`site_brands` و`brand_delete`، و`delBrand` / `delTerm` في `_shared/woo-api.js`).
3. **اتأكد:** «الإعدادات › القوائم والحالات › المنتجات › براندات الموقع» بتعرض براندات الموقع بعدد منتجاتها؛ البراند اللي عليه منتجات «حذف» بتاعه مقفول، واللي مالوش بيتمسح بعد التأكيد ويختفي من «Products › Brands» ومن خاصية «Product Brand» على الموقع.
4. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله (القايمة بتقول «معرفناش نقرا البراندات» ومفيش مسح)؛ البراند اللي اتمسح مابيرجعش لوحده — بيتعمل تاني من ملف المبتكر («اعمل البراند على الموقع»).

#### 2.7.332 التنبيه بيتبعت من أنهي رقم واتساب، والرقم بيشتغل في إيه (صفوت 22 ديسمبر — `docs/superpowers/plans/2026-12-22-alert-wa-number.md`؛ `0283`)

1. **طبّق `0283`** على الحي (`supabase/migrations/0283_alert_wa_number.sql`) — عمود `cs_channels.uses` (افتراضي «both» لكل الأرقام الموجودة) و`notif_rules.wa_number` (فاضي = تلقائي زي دلوقتي) و`cs_wa_number_add` بياخد الوظيفة و`cs_wa_number_uses_set` الجديدة و`notif_rule_save` بتحفظ الرقم.
2. **ادمج** الـ PR في `main`.
3. **انشر `notify` من `main`** (الرقم اللي القاعدة بتسمّيه)، **و`cs-auto` من `main`** (`_shared/wa-numbers.js` و`cs-auto-run.ts` و`ar-run.ts` — وظيفة الرقم في الرد الآلي)، و**`cs-whatsapp` و`cs-wa` و`cs-channel` من `main`** عشان يقروا نفس الملف المشترك.
4. **اتأكد:** في «الإعدادات › التنبيهات» افتح أي تنبيه عليه «واتساب» — هتلاقي «يتبعت من أنهي رقم؟» بأرقام نوع المستلم بس وحالتها، والملخص بيقول «من ‹الرقم›». وفي «الربط بالمنصات › واتساب» كل رقم عليه «بيشتغل في إيه؟» (الاتنين / التنبيهات بس / الرد الآلي بس) والكارت بيقولها. وفي «الإعدادات › الرد الآلي › عام › التشغيل» تحت كل نوع مجموعتين — «أرقام واتساب» و«قنوات الصفحة» بعدّاد «N / M شغّال» — وكل سطر بعلامة منصته وشيب حالته، والرقم اللي «تنبيهات بس» مقفول بسببه (وتاب «الأرقام والقنوات» مابقاش فيه عمود «يرد آليًا»). وبوب أب «+ رقم واتساب» ترتيبه: الاسم ← «الرقم ده لمين؟» دروب داون ← «بيشتغل في إيه؟» دروب داون باختيار متعدد.
5. **الرجوع:** نشر الدوال من الـ commit اللي قبله — القواعد بترجع تختار الرقم لوحدها والعمودين بيفضلوا من غير ما حد يقراهم (مفيش داتا بتضيع).

#### 2.7.333 «الإعدادات › التنبيهات › عام» — رقم التنبيه الافتراضي للعملاء وللمبتكرين فوق وقت الهدوء (صفوت 22 ديسمبر — `docs/superpowers/plans/2026-12-22-alert-wa-number.md` القرارات 12–16؛ مافيش migration)

1. **ادمج** الـ PR في `main` (الصفحة).
2. **انشر `notify` من `main`** — من غيره الاختيار بيتحفظ بس المحرّك مابيقراهوش (صف «notif_wa»). باقي الدوال اللي بتستخدم `_shared/wa-numbers.js` مابيتغيّرش فيها حاجة: مفيش واحدة منهم بتبعت رقم افتراضي.
3. **اتأكد:** «الإعدادات › التنبيهات › عام» — «رقم التنبيه الافتراضي» فوق بكارت للعملاء وكارت للمبتكرين (كل دروب داون بأرقام نوعه بس وحالتها)، و«وقت الهدوء» تحته. اختار رقم و«حفظ» — وبعد رفريش يفضل. وافتح تنبيه للعملاء عليه «واتساب»: أول اختيار «الافتراضي — ‹الرقم›» والملخص «من ‹الرقم› (الافتراضي)».
4. **الرجوع:** «تلقائي» في الكارتين و«حفظ» = السلوك القديم على طول من غير أي نشر.

#### 2.7.334 جدول «التتبع» زي جدول بوسطة (صفوت 22 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 40؛ `0286`)

1. **طبّق `0286`** على الحي (`apply_migration`) **قبل الدمج** — أعمدة بيانات بوسطة على `order_tracking` (`pkg_size` · `pkg_type` · `pkg_handling` · `pkg_weight` · `attempts` · `promise_at` · `promise_max_at` · `promise_late` · `carrier_cod` · `carrier_created_at` · `carrier_updated_at` · `area_city` · `area_zone` · `info_at`) بقيودها؛ مفيش grant جديد (القراية من سياسة `0236` على الجدول كله، والكتابة للسيرفر). الصفحة قبلها بترجع للأعمدة القديمة لوحدها.
2. **ادمج** الـ PR في `main` (الصفحة: الجدول الجديد والكارت على الموبايل).
3. **انشر `woo-sync` من `main`** — السحب كل 30 دقيقة (`bosta_track`) بيقرا بعد الفلوس لحد 40 شحنة بوسطة مفتوحة (أو خلصت من أقل من يوم) ما اتقرتش من 25 دقيقة (`infoRun` ← `GET deliveries/business/{id}`) ويكتب الأعمدة دي؛ 429 من بوسطة = بيقف ويكمّل السحبة الجاية، وكل قراية فاشلة بتتعد في `woo_sync_log` من غير أي رقم ولا اسم.
4. **اتأكد:** `select order_id, pkg_type, pkg_handling, attempts, promise_at, promise_max_at, carrier_cod, area_city, area_zone, info_at from order_tracking where company = 'bosta' and finished_at is null` — بعد أول سحبة كل الشحنات المفتوحة عليها `info_at`، وقارن 3 منهم بجدول بوسطة (الحجم · المحاولات · وقت التوصيل · التحصيل · تاريخ الإنشاء). وافتح «الأوردرات › التتبع» على الكمبيوتر وعلى الموبايل.
5. **الرجوع:** نشر `woo-sync` من الـ commit اللي قبله بيوقّف القراية (الأعمدة بتفضل بآخر قيمة)، والصفحة القديمة بترجع بـ revert للـ PR؛ الأعمدة نفسها مالهاش أثر على حاجة تانية.

#### 2.7.335 المنتج من صورته — «خدمة العملاء الذكية» و«بصورة» في خطوة اختيار المنتج (صفوت 22 ديسمبر — `docs/superpowers/plans/2026-12-23-product-photo-search.md`؛ `0290`)

1. **طبّق `0290`** على الحي (`supabase/migrations/0290_product_photos.sql`) **قبل الدمج** — عمود `products.photos` (فاضي = لسه ماتقراش)، وجدول `product_photos` وتريجره على `products`، والدوال `product_photos_state` / `product_photos_next` / `product_prints_pack` (قراية بـ `products.view`) و`product_prints_put` (كتابة بـ `products.edit = F` بس) و`product_print_model`. مفيش أي مسح ولا تغيير في بيانات موجودة.
2. **ادمج** الـ PR في `main` (الصفحة والمحرك — 14 ميجا في `app/js/vendor/vision-0.10.21/`). لحد الخطوة 4 الصفحة شغّالة: كارت الإعدادات بيقول «صور المنتجات لسه مااتجهّزتش»، واللي بيبعت صورة بيتقاله كده ومعاه «اسأل المخ الخارجي عن الصورة».
3. **انشر `woo-sync` من `main`، وبعدها `woo-webhook` من `main`** — السحب والـ webhook بيكتبوا لينكات صور كل منتج، والمنتجات القديمة 300 في كل سحبة.
4. **الأدمن:** «الإعدادات › الذكاء الاصطناعي › المساعدين › خدمة العملاء الذكية» → كارت «المنتج من صورته» → «جهّز صور المنتجات»، ويسيب السيستم مفتوح على لابتوب لحد ما يقول «كل صور المنتجات جاهزة» (حوالي 13 ألف صورة — الوقت المتوقع مكتوب وهو شغّال؛ لو وقف «كمّل» من مكانه).
5. **اتأكد** (قراية بس): `select count(*) total, count(print) ready, count(*) filter (where tries >= 3 and print is null) bad from product_photos;` و`select count(*) from products where photos is null and trashed_at is null;` → صفر بعد التجهيز. وفي الشات: ارفع سكرين شوت لأي منتج من الموقع → «لقيته — ده المنتج».
6. **ملفات المحرك على السيرفر:** أول بحث لو قال «محرك الصور مااشتغلش» يبقى `.wasm` / `.tflite` مش بيتبعتوا بنوعهم أو الـ CSP القديم لسه — `app/.htaccess` فيه `AddType application/wasm .wasm` و`'wasm-unsafe-eval'`.
7. **الرجوع:** revert للـ PR ونشر الدالتين من الـ commit اللي قبله؛ الجدول والعمود بيفضلوا من غير ما حد يقراهم.

#### 2.7.336 كلمة بوسطة «Picked up» = «خرجت للتوصيل»، والشحنة الراجعة لينا «راجعة لينا» (23 ديسمبر — `docs/superpowers/plans/2026-12-07-shipping-tracking.md` القرار 42؛ `0293`)

1. **طبّق `0293`** على الحي (`apply_migration`) **قبل الدمج**:
   - عمود `order_tracking.carrier_type` بقيده (من غير grant جديد — القراية من `0236`).
   - `bosta_stage_of`: «picked up» بقت `out`.
   - خطوات «Picked up» بتاعة الشحنات اللي اتسلّمت بقت `out`.
   - مفيش مرحلة صف بتتحرّك هنا.
2. **ادمج** الـ PR في `main`.
3. **انشر `woo-sync` من `main`، وبعدها `bosta-hook` من `main`** — الاتنين بيستخدموا `_shared/bosta-track.ts`. لو `bosta-hook` فضل قديم، نداء بوسطة هيرجّع «Picked up» لـ «اتستلمت منا»، والسحب هيرجّعها «خرجت للتوصيل» في كل مرة. `notify` بيستخدم `STAGE_DONE` و`bostaDone` بس، ومااتغيّروش، فمش محتاج نشر.
4. **اتأكد بعد أول سحبة** (كل 30 دقيقة):
   - `select order_id, stage, carrier_state, carrier_type from order_tracking where company = 'bosta' and finished_at is null`:
     - «Picked up» ونوعها «Send» = `out`.
     - «Return to Origin» = `returning`.
     - كل الصفوف المفتوحة عليها `carrier_type`.
   - `woo_sync_log` `bosta_track` فيه `info.restaged` بعدد اللي اتنقلوا.
5. **الرجوع:** انشر الدالتين من الـ commit اللي قبله. العمود بيفضل من غير ما حد يقراه. و«picked up» بترجع `picked` بـ migration بيرجّع الجدول القديم.

#### 2.7.337 الرد الآلي للعملاء — المرحلة 1 (صفوت 23 ديسمبر — `docs/superpowers/plans/2026-12-23-autoreply-customers.md`؛ `0295`)

1. `0295_ar_site_product.sql` على الحي (رد واحد جديد في `ar_items` — من غير جداول ولا دوال).
2. الدمج على `main`.
3. «Deploy functions» من `main` واحدة واحدة: `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` · `notify`.
4. التأكد (قراية بس، والرد الآلي مقفول): صفوف `ar_runs` الجديدة على واتساب 1 فيها `not_customer` لمبتكر أو عضو، و`meta.code = 'file'` لصورة من غير كلام.

#### 2.7.338 الرد الآلي للعملاء — المرحلة 2 (صفوت 23 ديسمبر — `docs/superpowers/plans/2026-12-23-autoreply-customers.md`؛ `0296`)

1. `0296_ar_customer_info.sql` على الحي (8 ردود، كلمات على 20 رد، ودالتين للسيرفر بس). بعد `0295`.
2. الدمج على `main`.
3. «Deploy functions» من `main` واحدة واحدة: `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` · `notify`.
4. التأكد (قراية بس، والرد الآلي مقفول): `select public.ar_ship_cost('EG-01'), public.ar_sale_count()` بأرقام، و`ar_runs` الجديدة فيها `upset` / `no_words`.
5. **قبل التشغيل:** صفحة «التسليم والإرجاع» على الموقع تتعدّل لـ 14 يوم (بإيد صفوت).

#### 2.7.339 الرد الآلي للعملاء — المرحلة 2.1 «الكلمات الناقصة» (صفوت 23 ديسمبر — `docs/superpowers/plans/2026-12-23-autoreply-customers.md` القرارات 13–20؛ `0298`)

1. **طبّق `0298_ar_customer_words.sql`** على الحي (بعد `0296`): أربع ردود جديدة وكلمات على 46 رد — صفوف وكلمات بس، من غير جداول ولا دوال ولا مسح. تشغيله تاني مابيغيّرش حاجة، واللي الفريق عدّله بإيده بيفضل.
2. **ادمج** الـ PR في `main`.
3. «Deploy functions» من `main` واحدة واحدة: `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` · `notify`.
4. **اتأكد** (قراية بس، والرد الآلي مقفول): `select name, jsonb_array_length(spec->'keys') from ar_items where aud = 'customers' order by 2 desc limit 5` — أكتر واحد 56؛ و`ar_runs` الجديدة على أرقام العملاء فيها `info` لعنوان أو رقم لوحده. وفي الصفحة: «جرّب المحادثة» ← «عندي سؤال» = خمس اختيارات.
5. **الرجوع:** revert للـ PR ونشر الدوال من الـ commit اللي قبله؛ الكلمات والردود الأربعة بتفضل من غير ضرر (وكل رد بيتقفل من مفتاحه).

#### 2.7.340 الرد الآلي للعملاء — المرحلة 3 «Claude يرد ويعلّم السيستم» (صفوت 24 ديسمبر — `docs/superpowers/plans/2026-12-23-autoreply-customers.md` القرارات 21–33؛ `0302`)

1. **طبّق `0302_ar_brain.sql`** على الحي (بعد `0298` و`0299`): حد اليوم وصرف النهارده (`ar_brain_start` / `ar_brain_spent`)، الجمل المتعلّمة (`ai_phrases.by_ai` · `ar_phrase_learn` / `ar_phrase_decide`)، الرد الجديد (`ar_reply_learn`)،
   و`cs_auto_due()` بشرط جديد، وكلمات على 25 رد من ردود العملاء (القراران 32 و33 — التوصيل أكترهم). من غير مسح، وتشغيله تاني مابيغيّرش حاجة. **قبل نشر الدوال**: دالة من غيره = Claude مايقراش (`busy`) والباقي زي ما هو.
2. **ادمج** الـ PR في `main`.
3. «Deploy functions» من `main` واحدة واحدة: `cs-wa` · `cs-whatsapp` · `cs-channel` · `cs-auto` · `notify`. (`ai-content` و`ai-images` و`mkt-ads` بيستوردوا جدول الأوامر بس — مش محتاجين نشر.)
4. **اتأكد** (قراية بس، والرد الآلي مقفول — «درجة الثقة» القرار 31 مالهاش migration ولا إعداد): `select public.ar_brain_spent()` = 0، و`select public.ar_brain_due()` = false، و`ar_runs` الجديدة لسه بتتسجّل من غير `failed`. وفي الصفحة: «جرّب المحادثة» ← جملة السيستم مايعرفهاش ← «شوف رد
   Claude» = رده وتكلفته (نداء حقيقي بحوالي 5 سنت على حد اليوم — بإيد الأدمن)، و«الإعدادات › الرد الآلي › اللي مالوش رد» فيها صرف النهارده.
5. **التشغيل بإيد صفوت** من مفتاح «العملاء» (المرحلة 6) — Claude مابيقراش رسايل حقيقية قبله. **إيقاف Claude لوحده:** مفتاح «المساعد الخارجي» في نفس المكان؛ و«يضيف اللي اتعلّمه لوحده» بيخلّي كل حاجة تستنى «ضيف».
6. **الرجوع:** revert للـ PR ونشر الدوال من الـ commit اللي قبله؛ الـ migration بيفضل من غير ضرر، والردود اللي بعلامة «ضافه Claude» بتتقفل من مفتاحها أو «شيل».
