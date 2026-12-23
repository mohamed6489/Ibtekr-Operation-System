# المتجر المحلي — إثبات «اعمل تصميمك» من غير ما نلمس أي موقع

متجر كامل على الجهاز نفسه (ووردبريس 7.1.5 · ووكومرس 11.3.2 · Dokan 5.3.4 — نسخ الموقع الحي) مربوط بقاعدة بيانات عليها كل الـ migrations وبالـ functions الحقيقية (`woo-webhook` · `woo-sync` · `design`) وبملف الموقع نفسه (`tools/wp-snippets/ibtekr-design.php`). الخطة: `docs/superpowers/plans/2026-12-23-design-editor.md`.

محتاج: Ubuntu بصلاحية root، وPostgres محلي (نفس بتاع `npm run db:test`)، وPHP 8، وDeno 2، وPlaywright. MariaDB بيتركّب لوحده.

```bash
tools/design-store/store.sh install
```

```bash
CHROME=/opt/pw-browsers/chromium tools/design-store/store.sh proof
```

```bash
tools/design-store/store.sh down
```

- كل حاجة في `STORE_DIR` (`/tmp/ibtekr-store` افتراضي) وفي `/var/lib/ibtekr-store`، والأسرار بتتولد وقت التركيب على الجهاز ده بس.
- `proof` لوحده = العشر حالات، أو بالاسم: `one` · `two` · `sync` · `langs` · `forged` · `options` · `places` · `blocks` · `outage` · `again`.
- بعد أي تعديل في الـ functions: `down` ثم `proof`. ملف الموقع بيتنسخ مع كل تشغيل.
- `Host not found` من Deno أول مرة: لازم مكتباته تكون نزلت قبل كده (`npm run deno:check`).

**اللي مش هنا:** WPML (التوأم العربي منتج تاني مربوط في المرآة بتاعتنا، و`local.php` بيمثّل لغة الصفحة)، وقالب Woodmart، وكاش WP Rocket، وPaymob. دول محتاجين الـ staging.

أي حاجة جديدة في الربط (المرحلة 3: الصورة و«عدّل التصميم» في السلة، والمرحلة 4: المراجعة) تاخد حالتها في `proof.cjs`.
