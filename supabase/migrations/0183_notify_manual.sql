-- 0183: «تاريخ تبليغ المبتكر» only when the maker is actually told (Safwat 30 Nov — asked «أوقف ده، عشان التبليغ يتحط بس لما
-- المبتكر يتبلّغ فعلًا؟» he answered «اه»; docs/superpowers/plans/2026-11-30-notify-manual.md decision 1). 0103 (the owner 15 Nov)
-- had the order's confirmation date fill its lines' notify date (order_items.expected_at) by itself — when the order is confirmed
-- or its confirmation date moves, and on a line that reaches a confirmed order (the sync, «إضافة منتج»). That stops here: the two
-- triggers and their functions go, so a line's notify date is only what a member writes (the orders page, the sheet import —
-- IBOrders) and stays empty until then. The dates already written stay as they are. The delay does not move: its start is the
-- confirmation date (settings «makers».delay.start = confirm — the notify date counts only with start = notify), and «تاريخ الشحن»
-- in the auto replies keeps its own fallback (the notify date, else the confirmation, else the order day — shipDateOf).
-- Re-runnable. Depends on 0103.

drop trigger if exists orders_notify_from_confirm on public.orders;
drop trigger if exists order_items_notify_default on public.order_items;
drop function if exists public.orders_notify_from_confirm();
drop function if exists public.order_items_notify_default();
