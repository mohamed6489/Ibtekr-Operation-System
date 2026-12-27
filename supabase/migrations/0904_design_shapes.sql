-- 0904_design_shapes — «اعمل تصميمك»، P3: الأشكال الستة اللي عليها لوحة (pieces · engrave · options · pages · photo · album).
-- آمنة إنها تتطبّق مرتين. بيعتمد على 0310 (المنتجات القابلة للتصميم والتصميم) و0900 (الأماكن والصور) و0902 (حد الصور).
--
-- القاعدة اللي بتحكم الجزء ده (INSTRUCTIONS P3): الفرق بين منتج ومنتج **داتا**. كل حاجة الشكل بيفرّقها بقت عمود في
-- design_products أو صف في design_areas، والصفحة والسيرفر بيقروا منها. مفيش عمود باسم منتج، ومفيش شرط على اسم منتج في الكود.
--
-- الترقيم: 0900 و0901 في P2، و0902 حد الصور (P2-fix1)، و0903_design_review.sql للـ P6، وده 0904.

-- ---------------------------------------------------------------- المنتج: الشكل بيوصف نفسه
alter table public.design_products
  -- بيتنفّذ إزاي (PLAN القسم 9): طباعة ألوان، قص، خياطة، حفر، تطريز — وده اللي بيحدّد الأدوات والحبر
  add column if not exists print text not null default 'print'
    check (print in ('print', 'cut', 'sew', 'engrave', 'embroider')),
  -- الحفر بلون واحد: العميل مايختارش لون الكلام، واللون بييجي من هنا
  add column if not exists ink text check (ink is null or ink ~ '^#[0-9A-Fa-f]{6}$'),
  -- التابات اللي العميل بيشوفها: tpl · photo · text · bg · item. فاضية = كلها
  add column if not exists tools text[] not null default '{}',
  -- «طبّق التصميم ده على الكل»: بيظهر لما المنتج فيه أكتر من قطعة بنفس المقاس
  add column if not exists copy boolean not null default false,
  -- أكتر من متغير في نفس المرة (لون ومقاس): التصميم بيتعمل لكل اختيار، والمجموعة بتربطهم
  add column if not exists multi boolean not null default false,
  -- الصور الأول (الألبوم): أقل عدد صور قبل ما الصفحات تفتح
  add column if not exists gate integer check (gate is null or (gate between 1 and 100)),
  -- صفحات المنتج (النتيجة والألبوم): العدد اللي الصفحات بتتفتح بيه
  add column if not exists pages integer check (pages is null or (pages between 1 and 60)),
  -- حدود المنتج: صور، حروف في السطر، مساحة الأمان بالمللي، الدقة
  add column if not exists photos integer check (photos is null or (photos between 1 and 100)),
  add column if not exists letters integer check (letters is null or (letters between 1 and 400)),
  add column if not exists safe numeric(4, 1) check (safe is null or (safe between 0 and 20)),
  add column if not exists dpi integer check (dpi is null or dpi in (0, 150, 200, 300, 600)),
  -- اختيارات المنتج على الصفحة (اللون والمقاس): خانات بالاسم، وبيتقروا من اختيارات ووكومرس في P6
  add column if not exists fields jsonb not null default '[]'::jsonb;

-- الأدوات: بس اللي الصفحة بتعرفه، ومفيش تكرار
alter table public.design_products drop constraint if exists design_products_tools_check;
alter table public.design_products add constraint design_products_tools_check
  check (tools <@ array['tpl', 'photo', 'text', 'bg', 'item']::text[]);

-- ---------------------------------------------------------------- المكان: وش، قطعة، صفحة
-- المكان اللي بيظهر مع اختيار (ضهر التيشيرت): اسم الخانة والقيمة اللي بتفتحه، زي 'back' = '1'.
-- فاضي = المكان ظاهر دايمًا.
alter table public.design_areas add column if not exists opt text;
alter table public.design_areas add column if not exists opt_value text;
-- أول قالب بيفتح على المكان ده (زي ما البروتوتايب بيعمل: الغلاف بياخد قالب والضهر بياخد التاني)
alter table public.design_areas add column if not exists first_template text;

-- ---------------------------------------------------------------- التصميم: مجموعة المتغيرات
-- أكتر من متغير في نفس المرة: التصميمات اللي اتعملت مع بعض في نفس الضغطة. كل واحد صف بتصميمه وتوكنه،
-- والمجموعة هي اللي بتربطهم (والسلة بتعمل سطر لكل واحد — P5).
alter table public.designs add column if not exists variant_group uuid;
create index if not exists designs_variant_group_idx on public.designs (variant_group) where variant_group is not null;

-- ---------------------------------------------------------------- اللي بيشوف
-- الفريق بيشوف الأعمدة الجديدة من صفحة «اعمل تصميمك» في P6؛ النهاردة الـ function بس هي اللي بتقراها (service_role).
grant select (print, ink, tools, copy, multi, gate, pages, photos, letters, safe, dpi, fields) on public.design_products to authenticated;
grant select (opt, opt_value, first_template) on public.design_areas to authenticated;
