---
paths:
  - "supabase/functions/blog-publish/**"
  - "supabase/functions/_shared/blog.js"
  - "supabase/functions/_shared/seo-*.js"
  - "supabase/functions/_shared/content-*.js"
  - "supabase/functions/_shared/gsc.js"
  - "app/js/pages/blog-domain.js"
  - "app/js/adapter/agent-proposals.js"
  - "tools/wordpress/**"
---

# المدونة ومساعد المحتوى والـ SEO

**اقرا معاه لو شغلك وصل له:** نوع «بلوج» جوه الكامبين في `marketing.md`.

- البلوج كنوع محتوى في الكومبوزر (27 ديسمبر): الخطة `docs/superpowers/plans/2026-12-27-blog.md`. مقال بعربي وإنجليزي مترابطين في WPML بينشر على بلوج الموقع، ومراجعة SEO بتقفل النشر، والأقسام بتتدار من نفس الشاشة. الـ migration `0325_blog_composer.sql`، والوظيفة `blog-publish`، وجسر ووردبريس `tools/wordpress/ibtekr-blog-bridge.php` (بيتركّب على الموقع كإضافة — `tools/wordpress/pack.sh` بيطلّع الـ zip). **أي تعديل في الجسر: القسم برقم WPML بتاعه (`ib_bridge_tt` = `term_taxonomy_id` مش `term_id`)، وأي قراية أو كتابة تخص لغة جوه `ib_bridge_in(اللغة، …)`، وكل رفض قبل أول كتابة — و`bash tools/wordpress/test/run.sh` (ووردبريس حقيقي مؤقت) قبل ما الملف يتسلّم؛ وأي إضافة جديدة لووردبريس تتشغّل كده قبل ما تتركّب.** وحالة الجسر على الشاشة (OA-002): سطر «جسر المدونة» في تاب «بلوج» و«انشر» المقفول بسببه، الاتنين من `ping` (`blogBridgeState` / `blogBridgeBlock` في `app/js/pages/marketing.js`). **أي سبب جديد بيوقف النشر على الموقع يرجع من `ping` ويتقال في المكانين، ومايستناش الكامبين تتحفظ.**

- **مساعد المحتوى والـ SEO** (صفوت 27 ديسمبر — `0324` و`0327`): الخطة `docs/superpowers/plans/2026-12-27-content-seo.md`. **اللي شغّال:** المساعد باسمه الجديد (`ai_agents` «content») وشاته، كارت «Google Search Console» في «الربط بالمنصات» (`FIELDS_OF.gsc` في الكتلة 17)، والموافقة والكتابة على السيرفر: `ai_proposal_decide` ثم «طبّق» (`settings-admin` `proposal_apply` — الأدمن أو `marketing.publish = F`، `WOO_PUSH_ENABLED`، الربط مش موقوف، مفاتيح الموقع من الـ Vault في هيدر Basic على https بس — `_shared/seo-apply.js`)، **ومفيش كتابة على الموقع من الـ cron أبدًا**. **واللي لسه مااتوصّلش (القرار 3):** مفيش كود بيشغّل الفحص (`seo-scan.js`) ولا بيكتب اقتراح (`ai_proposal_add`) ولا صفحة بتعرض الاقتراحات (`IBAgentProposals`) ولا كتابة بتقرا الكلمات (`content_keywords`) ولا تنبيه بيتحجز للملخص اليومي — القطع دي موجودة باختباراتها ومستنية حزمة إنستينكت. **أي رقم لمساعد مصدره لسه مااشتغلش يرجع `null` مش صفر** (`seo_counts` — `0327`: الشات مايقولوش وقاعدته ماتنبّهش)، **وأي عدّ منتجات للمساعدين بالمنتج مش بنسخ اللغات، و«من غير وصف» = مفيش وصف طويل ولا قصير.**
