-- 0905_design_steps — «اعمل تصميمك»، P4: الشكل اللي من غير لوحة «أسئلة» (steps).
-- آمنة إنها تتطبّق مرتين. بتعتمد على 0900 (الأماكن) و0904 (الشكل والحدود).
--
-- القاعدة زي P3: الفرق بين منتج ومنتج داتا. السؤال نفسه صف على المكان اللي إجابته بتنزل عليه، مش سطر كود باسم منتج.
-- كل مكان بقى يقدر يكون صفحة سؤال: نص السؤال بلغتين، الجواب مطلوب ولا لأ، طول الجواب، ونوعه (كلام أو اختيار)،
-- والاختيارات لو نوعه اختيار. الصفحة اللي إجابتها لسه فاضية بتفضل مقفولة، والترتيب هو ترتيب الأماكن.

alter table public.design_areas
  -- مفتاح الصفحة في البروتوتايب (cover · city · friend · gift · photo · lid · open · card · snap)
  add column if not exists page_key text check (page_key is null or page_key ~ '^[a-z][a-z0-9_]{0,19}$'),
  -- السؤال: {ar, en, kind: 'text' | 'choice', need, max, choices: [{value, ar, en}], miss_ar, miss_en}
  add column if not exists question jsonb;

-- السؤال المقروء لازم يكون فيه الاسم بلغتين والنوع، وأي حاجة تانية بتترمي
alter table public.design_areas drop constraint if exists design_areas_question_check;
alter table public.design_areas add constraint design_areas_question_check
  check (question is null or (
    jsonb_typeof(question) = 'object'
    and question ? 'ar' and question ? 'en'
    and (question->>'kind') in ('text', 'choice')
  ));

-- اللي بيشوف: الصفحة بتقرا السؤال من config، وP6 هيعرضه في السيستم
grant select (page_key, question) on public.design_areas to authenticated;
