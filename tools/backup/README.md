# النسخة الاحتياطية لقاعدة البيانات

الخطة والقرارات: `docs/superpowers/plans/2026-12-14-usage-architecture.md` (القرارات 1–6). الباقة المجانية في Supabase مافيهاش نسخ احتياطي، فالسيستم بياخد نسخته بنفسه كل يوم ويحفظها **برّه Supabase**.

## بتشتغل إزاي
- **فين:** ريبو خاص منفصل على GitHub (`ibtekr-backups`) — الـ workflow هناك (`.github/workflows/backup.yml` — **تلات مواعيد كل ليلة**: 02:17 و04:53 و07:41 بتوقيت القاهرة، أو «Run workflow» بالإيد)، وأسراره هناك، وكل نسخة **release** هناك. المشروع ده عام، فمفيش نسخة بتتحفظ فيه.
- **المصدر هنا، والتشغيل من نسخة هناك:** السكريبت `tools/backup/backup.sh` وقراراته `tools/backup/plan.mjs` (باختبارات `tests/tools/backup.test.mjs`) وملف الـ workflow `tools/backup/repo/backup.yml` مصدرهم ريبو السيستم، و`bash tools/backup/sync.sh <مسار ريبو النسخ>` بينسخهم لريبو النسخ (ومعاهم `SOURCE.json` بيقول من أنهي commit). الـ workflow بيشغّل **نسخته هو بس** — مفيش كود من ريبو تاني (والمشروع عام) بيشتغل وهو معاه أسرار قاعدة البيانات، والـ actions متثبّتة على commit. **أي تعديل هنا = `sync.sh` وcommit في ريبو النسخ.**
- **ليه تلات مواعيد:** GitHub بيشغّل الميعاد المجدول «لما يفضى» — ممكن يتأخر ساعات وممكن مايشتغلش خالص (أول ليلة، 15 ديسمبر، ميعاد 02:17 مااشتغلش). أول ميعاد يشتغل بيعمل النسخة، واللي بعده بيلاقيها معمولة فمابيعملش حاجة: التشغيلة المجدولة بتاخد `BACKUP_SKIP_DONE=1`، والسكريبت بيتخطى بس لو **الاتنين** قالوا «اتعملت» — الـ release بتاع النهارده موجود وملفه مرفوع، ونبضة السيستم (`sync_state` «db_backup») بتقول نفس الـ tag و`ok` — وأي إجابة ناقصة أو مش مقروءة = النسخة تتعمل. «Run workflow» بالإيد بيعمل نسخة جديدة دايمًا (وبتتحط مكان نسخة نفس اليوم).
- **تمنها من الباقة:** السحب بيتحسب من «البيانات الطالعة» (Egress) — حجم اللي اتسحب في كل نسخة مكتوب في النبضة (`raw_bytes`) وعدّاد الاستهلاك بيضيفه لتقديره.
- **الخطوات:** `supabase db dump` (الأدوار · السكيما · البيانات ومعاها `auth` و`storage`) ← `extras.sql` (اللي الـ dump بيسيبه) ← مقارنة صفوف الجداول الأساسية بالحي ← أرشيف واحد ← تشفير `gpg` (AES-256) ← فك التشفير تاني ومقارنته بالأصل ← رفع release ← مسح القديم ← نبضة في `sync_state` «db_backup».
- **الاحتفاظ:** يومي 14 يوم · أسبوعي (الجمعة) 8 أسابيع · شهري (يوم 1) 12 شهر.
- **من غير بيانات:** جداول السجلات بس (`plan.mjs` — `EXCLUDE`).
- **لو النسخة وقفت:** «المبرمج الذكي» بينبّه في الجرس لو مفيش نسخة ناجحة من 36 ساعة أو آخر تشغيلة فشلت (`_shared/dev-check.js`).

## الأسرار (في ريبو النسخ › Settings › Secrets and variables › Actions)
| الاسم | إيه هو |
| --- | --- |
| `SUPABASE_DB_URL` | لينك الـ **Session pooler** (Supabase › Connect › Session pooler — بورت 5432) بالباسورد — نفس اللي في أسرار المشروع ده (`tools/deploy.md` §2.1). لينك الـ Transaction pooler (بورت 6543) السكريبت بيرفضه قبل ما يلمس قاعدة البيانات، واللينك المباشر (Direct) مابيوصلش من GitHub (IPv6 بس). **الباسورد يتكتب زي ما هو** حتى لو فيه رموز (`#` `/` `?` `%` `@`) — السكريبت بيظبط اللينك قبل ما يستخدمه (`plan.mjs` — `dbUrl`). |
| `BACKUP_PASSPHRASE` | كلمة سر طويلة (16 حرف على الأقل) صاحب المشروع بيختارها. **لازم تتحفظ برّه GitHub كمان** — من غيرها مفيش نسخة بتتفتح. |

## جوه الملف (`ibtekr-db-<النوع>-<اليوم>.tar.gz.gpg`)
`roles.sql` · `schema.sql` (سكيما `public`) · `data.sql` (كل البيانات — `public` و`auth` و`storage` والمهام المجدولة) · `extras.sql` (سياساتنا على `storage` / `realtime`، تريجراتنا على `auth` / `storage`، المهام المجدولة، الإضافات) · `MANIFEST.json` (التاريخ، عدد صفوف كل جدول، sha256 لكل ملف، رقم نسخة الكود).

**مش جواه:** الملفات المرفوعة نفسها (الـ buckets)، مفاتيح الربط (Vault — بتتحط تاني من «الإعدادات › الربط بالمنصات»)، والـ Edge Functions وأسرارها (بتتنشر من الريبو).

## الاسترجاع
على جهاز عليه `gpg` و`psql` (نسخة 17 أو أحدث):

```bash
gpg --decrypt ibtekr-db-daily-2026-12-15.tar.gz.gpg > backup.tar.gz
```

```bash
tar -xzf backup.tar.gz
```

**صف أو جدول اتمسح بالغلط** (الأغلب): ماتسترجعش كل حاجة فوق الحي. افتح `data.sql`، خد بلوك `COPY "public"."<الجدول>" … \.` بتاع الجدول في جدول مؤقت بنفس الأعمدة (`create table tmp_x (like public.x)`)، وانقل منه الصفوف الناقصة بس.

**المشروع كله راح** — مشروع Supabase جديد (نفس نسخة Postgres)، ولينك الـ Session pooler بتاعه في `NEW_DB_URL`، وبعدها دليل Supabase الرسمي ([Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)):

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 --file roles.sql --file schema.sql --command 'SET session_replication_role = replica' --file data.sql --dbname "$NEW_DB_URL"
```

وبعدها بالترتيب:
1. `extras.sql` — راجعه وشغّل اللي ناقص (السياسات على `storage.objects` و`realtime.messages` والتريجرات)؛ المهام المجدولة بترجع مع `data.sql` (`cron.job`).
2. الـ Vault: سر المزامنة `sync_secret` وسر جسر الواتساب وغيرهم (`tools/deploy.md`)، ومفاتيح الربط من الإعدادات.
3. الـ Edge Functions: workflow «Deploy functions» لكل دالة، وأسرارها.
4. `app/config.js` (عنوان المشروع الجديد ومفتاح الـ anon) و`.htaccess` (الـ CSP) والـ webhooks على الموقع وMeta.
5. الملفات المرفوعة مش في النسخة — اللي كان في الـ buckets بيترفع تاني.

## تعديل السلوك
- الاحتفاظ والجداول المتسابة والجداول الأساسية: `tools/backup/plan.mjs` (`KEEP` · `EXCLUDE` · `MUST`) — وأي جدول بيانات أساسي جديد يدخل `MUST`.
- أي تعديل (السكريبت أو الـ workflow): هنا الأول باختباره، وبعدين `bash tools/backup/sync.sh <مسار ريبو النسخ>` وcommit هناك.
- نسخة الـ Supabase CLI مثبّتة في الـ workflow (من غير «latest» — حد GitHub بيرفضها ساعات، ونسخة أحدث ممكن تغيّر فلاجات `db dump`). صورة Postgres اللي الـ CLI بيشغّل بيها `pg_dump` لازم تبقى بنفس رقم نسخة قاعدة البيانات الأساسي أو أحدث (2.122.1 = Postgres 17) — لو قاعدة البيانات اتحدّثت لنسخة أعلى النسخة هتقف عند «سحب البيانات» وتتحدّث نسخة الـ CLI.
