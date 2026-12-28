-- 0319 — «المدير يخطط»: the manager's plan (Safwat 27 Dec — «المدير العام ينفع يبقى planner. تقوله «عايز كامبين» فيقسمها: المصمم هيعمل
-- إيه، الميديا باير هيعمل إيه، التسويق هيعمل إيه، والخطوات بترتيبها وبمين مسؤول عن كل خطوة»). Base: main 180e2ca. 0316 is the highest
-- on main; 0317 is held by the customer-birthday packages and 0318 by assistants-10, so this takes 0319.
--   * tickets_project_idx: a plan is followed by its code (`tickets.project`, 0082 — every request a plan sends carries it), and the
--     manager reads them with one `get_data kind tickets project=…`. A partial index on the rows that have a code; nothing else changes.
--   * the manager's rules and skills for planning, in ai_agent_kb (0120) the way 0150 wrote its five: the discipline the prompt adds
--     (`_shared/plan-work.js` PLAN_RULE) is also his settings row, so the admin reads and edits it in «الذكاء الاصطناعي › المدير العام».
--     Idempotent: a row already there is left as the admin changed it. No new assistant, no new permission, no new access row.
-- Re-runnable. Depends on 0045 (tickets), 0082 (kind / project), 0120 (ai_agents, ai_agent_kb), 0150 (the manager).

create index if not exists tickets_project_idx on public.tickets (project) where project is not null;

insert into public.ai_agent_kb (kind, section, title, body, agents, sort)
select v.kind, 'الإدارة', v.title, v.body, array['manager'], v.sort
from (values
  ('rules', 'الخطة هدف وحركة', 'أي طلب كبير يبدأ بهدف واحد فيه رقم من get_data، وبعده ٣ حركات إدارة: نزوّد فين وليه، نشيل إيه وليه، ونبدأ بإيه وليه. مفيش رقم من غير قراية.', 9101),
  ('rules', 'خطوة واحدة لكل مساعد', 'كل خطوة لمساعد واحد بالظبط، من اللي المستخدم يقدر يفتحه، ومعه brief بالمطلوب وdone بعلامة خلاص. مفيش خطوة من غير مالك، ومفيش مساعد مخترع.', 9102),
  ('rules', 'اللي محتاج قرار مش خطوة', 'الميزانية والسعر والعرض واختيار المنتج قرارات المستخدم — تتحط في needs، مش خطوات، ومفيش رقم يتخترع مكانها.', 9103),
  ('skills', 'تقسيم طلب كبير لخطة', 'قسّم الطلب لخطوات مرتّبة بالأرقام، وكل خطوة بعد اللي قبلها لو بتاكل نتيجتها، وسيبها للمراجعة — مفيش حاجة بتتبعت من عندك.', 9101),
  ('skills', 'متابعة خطة اشتغلت', 'لما يسأل «الخطة وصلت فين؟» اقرا طلبات الفريق بكود الخطة (project) وقول لكل خطوة: اتبعتت ولا لأ، ومفتوحة ولا خلصت، ومتأخرة ولا لأ، ومين ماسكها.', 9102)
) as v(kind, title, body, sort)
where exists (select 1 from public.ai_agents where id = 'manager')
  and not exists (select 1 from public.ai_agent_kb k where 'manager' = any (k.agents) and k.title = v.title);
