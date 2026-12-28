-- 0919 (P9): the reviewer reads the notes the customer saw and went past. §5 asks the popup to show «الملاحظات اللي العميل شافها وكمّل»,
-- and `designs.notes` — the list `design_confirm` writes when the customer ticks the sentence — was granted to nobody on the team, so the
-- popup could only say «على التصميم ملاحظة» and never which one.
--
-- A column grant, like 0918's: the notes and nothing else. No token (that is `token_hash`, still the customer's alone), no photos' paths,
-- no price. The sentences themselves are design/js/notes.js, so the reviewer reads what the customer read, word for word.
grant select (notes) on public.designs to authenticated;

comment on column public.designs.notes is 'the notes the customer read and ticked past (design/js/notes.js shapes them). The team reads them in the review popup; nothing of the customer''s token is here';
