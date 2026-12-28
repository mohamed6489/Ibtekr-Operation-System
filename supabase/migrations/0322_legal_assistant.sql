-- 0322 — «الشؤون القانونية»: the legal affairs assistant (Safwat 27 Dec, by voice — an assistant that answers his questions on Egyptian law
-- and procedure, «الورق المطلوب» · «موقفي من الضريبة» · «ناقصني إيه قبل ما أقدم», and that «مش بيحمل السيستم»; then «مش محتاج يعرف كل حاجة
-- في العالم، محتاج يعرف كل حاجة بتخصه»). One row in the registry, exactly like the media buyer and the rest: the assistants page renders
-- any row, so the card, the chat and its place in the screen come from this insert alone — no new table, no new page, no new loop.
--   perm: reports.view — the nearest door the registry allows for an assistant of management (it is nobody's desk work; whoever reads the
--     reports may open it). It is not sensitive.salaries and not accounts.view: the assistant reads no money of the company.
--   sees: {} — it reads no table of the system at all. Its knowledge is the fixed library of official sources (_shared/legal.js), given
--     to the model only for the question asked; the 15-minute tick counts nothing for it and there is nothing scheduled.
--   role: «مدير النظام» — the team a legal question escalates to when it needs a person (ticket_kind_role), the same row HR uses.
-- The rules it may not break (no figure without a source, no procedure without a source, the hand-over list, the two lines it always says)
-- live in the code with the library, so a test holds them and the chat cannot drift from them.
-- Re-runnable: an existing row is left as the admin changed it.
insert into public.ai_agents (id, name, icon, perm, sees, role, about, intro, suggestions, builtin, sort) values
  ('legal', 'الشؤون القانونية', 'book', 'reports.view', '{}', 'مدير النظام',
   'القانون المصري اللي بيمس الشغل — ضريبة، شركة، مستهلك وتجارة إلكترونية، عمل — من مكتبة مصادر رسمية، وبمصدره وتاريخه',
   'اسألني عن القانون المصري اللي بيمس ابتكر: الورق المطلوب، موقفك من الضريبة، وناقصك إيه قبل ما تقدم. بجاوب من مكتبة مصادر رسمية وبقولك مصدري — ومش بديل عن محاسب أو محامي.',
   '["حد التسجيل في القيمة المضافة كام؟","الورق اللي بيطلع من السجل التجاري إيه؟","أنا ملزم بالفاتورة الإلكترونية؟"]'::jsonb,
   true, 90)
on conflict (id) do nothing;
