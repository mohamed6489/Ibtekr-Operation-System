-- ترتيب القوالب: رقم بترتيب ملف الـ seed (tools/design-seed/templates.json)، عشان «أول قالب» يفضل هو هو في كل نداء،
-- والقوالب تطلع بترتيب البروتوتايب بالحرف (REVIEW بند 6). قبل كده الاستعلام مكانش ليه ترتيب، فالترتيب كان بيتغيّر من مرة للتانية.
alter table public.design_templates add column if not exists position integer not null default 0;
create index if not exists design_templates_position_idx on public.design_templates (position, id);
comment on column public.design_templates.position is 'ترتيب القالب زي ما هو في ملف الـ seed: الصفحة بتعرض القوالب بالترتيب ده';
