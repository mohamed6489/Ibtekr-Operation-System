# المتجر المحلي — إثبات «اعمل تصميمك» من غير ما نلمس أي موقع

متجر كامل على الجهاز نفسه (ووردبريس 7.1.5 · ووكومرس 11.3.2 · Dokan 5.3.4 — نسخ الموقع الحي) مربوط بقاعدة بيانات عليها كل الـ migrations وبالـ functions الحقيقية (`woo-webhook` · `woo-sync` · `design`) وبملف الموقع نفسه (`tools/wp-snippets/ibtekr-design.php`). الخطة: `docs/superpowers/plans/2026-12-23-design-editor.md`.

محتاج: Ubuntu بصلاحية root، وPostgres محلي (نفس بتاع `npm run db:test`)، وPHP 8، وDeno 2، وPlaywright. MariaDB بيتركّب لوحده.

```bash
sudo tools/design-store/store.sh install
```

```bash
sudo CHROME=/opt/pw-browsers/chromium tools/design-store/store.sh proof
```

```bash
sudo tools/design-store/store.sh down
```

- `install` و`up` و`down` و`proof` بيتشغّلوا بـ `sudo` من حسابك انت (مش من root خالص): البوابة على 443 وMariaDB محتاجين root، والباقي — PHP وPostgREST والـ functions التلاتة — بيتشغّل بمستخدمك انت، مش بـ root. من غير `sudo` الأمر بيقف ويقولك الأمر الصح.
- كل حاجة في `STORE_DIR` (`~/.cache/ibtekr-store` افتراضي، وبيتغيّر بالمتغير `STORE_DIR`) وفي `/var/lib/ibtekr-store`، والأسرار بتتولد وقت التركيب على الجهاز ده بس.
- `proof` لوحده = كل الحالات، أو بالاسم: `one` · `two` · `sync` · `langs` · `forged` · `options` · `places` · `blocks` · `outage` · `again`،
  وبتاعة P1: `popup` · `popupTablet` · `popupMobile` · `popupBroken` · `wrongSite` · `quiet` · `quietLive`.
- `php tools/design-store/php-test.php` = الملفين بتوع PHP من غير ووردبريس ولا قاعدة بيانات ولا نت (نداء الموقع بعنوانه الموقّع، وصفحة المنتج
  اللي بتحمّل البوب أب، وملف السكوت: إيميل · HTTP · webhook · دفع · فهرسة · شريط، ورفضه على الدومين الحي، والطلب اللي جاي بـ `Host: ibtekr.club`
  بيفضل ساكت، و403 من السيرفر بيشيل زرار التصميم). المتجر المحلي بيركّب ملف السكوت
  زي النسخة التجريبية، والسيرفر المسموح ليه هو `localtest.supabase.co`.
- بعد أي تعديل في الـ functions: `down` ثم `proof`. ملف الموقع بيتنسخ مع كل تشغيل.
- `Host not found` من Deno أول مرة: لازم مكتباته تكون نزلت قبل كده (`npm run deno:check`).

**اللي مش هنا:** WPML (التوأم العربي منتج تاني مربوط في المرآة بتاعتنا، و`local.php` بيمثّل لغة الصفحة)، وقالب Woodmart، وكاش WP Rocket، وPaymob. دول محتاجين الـ staging.

أي حاجة جديدة في الربط (المرحلة 3: الصورة و«عدّل التصميم» في السلة، والمرحلة 4: المراجعة) تاخد حالتها في `proof.cjs`.
