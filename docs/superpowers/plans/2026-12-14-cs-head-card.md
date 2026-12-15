# The customer's head in the CS panel + the new-messages alert card (Safwat 14 Dec)

Safwat 14 Dec, with two screenshots:
- «الدروب داون يمشي زي بقيت السيستم و عيد تصميم المنطقة دي بشكل منظم و احترافي ما يخليش المستخدم يتلخبط»
- «نص تنبيه الرسالة عايزينا يجي بشكل احسن من كده يبان فيه اخر رسالة و يبان لو عميل قديم او عميل جديد ولو قديم و لو متسجل بيانته تبان بشكل مختصر و يكون بشكال احترافي و منظم»

No migration and no function.

## Decision 1: the customer's head (block 20, `CustomerPanel`)

**Before:** the rating dropdown was the tag button `moodPick`. Its menu sat inside the green head, and the rule `.pn-hero .tags .tg` turned its options cream on cream, so only the selected one could be read.

**Now** the head is:
1. The name, with its sub-line.
2. Three labelled rows on one grid (`[data-pn-kv]`):
   - «تقييم العميل»: the kit's own dropdown `U.Select` (`moodField`), like every other list in the system. A member without `cs.reply` sees its word only.
   - «التاجز».
   - «التقييم»: the stars.
3. «تعديل التقييم» and «الملف الكامل» on a line of their own (`.pn-acts`).

The tag button `moodPick` stays in the customers table and in the profile. CSS is in `cs.css`.

## Decision 2: the conversation's card in the bell (`alerts.js` `convCard`, `ntf-card.js` `convEl`)

This applies to an alert whose entity is `cs/<conversation>` and whose rule has no template of the admin's own. The card shows:

- **Head:** the name (`IBCS.shownName`), then a chip, then the channel by its name (واتساب · ماسنجر · إنستجرام · فيسبوك). The chip is one of:
  - «عميل قديم»: he has orders.
  - «عميل جديد»: registered, no orders.
  - «رقم مش متسجّل»: no customer on the conversation.
  - «مبتكر».
  - «تعليق».
- **Facts line** (registered only): orders · last order · what he bought for · province · the customer's rating.
- **The last incoming message** as a quote, two lines at most, with its time and «N رسايل جديدة».

Everything is read when the bell draws, from customer service's own data (`IBCS`, by the member's rights). The message's words and the facts are never written into `alerts.meta`. No phone and no address on the card.

A rule with a template of the admin's own keeps its template.

**Any new alert about a conversation gets this card on its own** (entity `cs/<id>`).

## Tests

`tests/e2e/cs-head-card.spec.mjs`.

## Decision 3: replying to the customer inside the alert popup (`alert-popup.js` `chatEl`)

Safwat 14 Dec: «خلي في بوباب فتح المحادثة علي الواتساب المستخدم يقدر يرد علي العميل مباشرة كانها محادثة». He then answered «ابدأ» to «does it load the system?».

**What it shows.** The conversation's alert in the popup has a chat box:
- the last 30 messages (in / out / auto replies) in a box that scrolls;
- the reply box right under them. Enter sends, Shift+Enter starts a new line.

The old «رد على العميل» screen is gone. «افتح المحادثة» stays.

**Why it adds no load.**
- The messages are the ones customer service already holds (`IBCS.conv`), so there is no extra read.
- The bubbles redraw on customer service's live signal (`ib:cs`) while the popup is open, and the listener drops when it closes.

**How it sends.** Through customer service's own `IBCS.send`: the conversation's number and the same rules. On a Meta number past 24 hours a line says a free message may not arrive. A send that failed puts the text back in the box.

The assistant's draft (a late conversation) is in the box. Nothing goes out but by «ابعت» / Enter.

**Any new popup that shows a conversation uses `chatEl`.**

## Decision 4 — a maker's message alert: his brief (Safwat 14 Dec)

> «عايز تعمل حاجة شبه تبنيهات رسايل العملاء بس للمبتكرين يبان اسم المبتكر و حالة اوردراته و حسابه زي نبذه عنوا و الرسالة اللي باعتها» — then «ابدء» on the plan.

**The bell's card** for a conversation on a makers' number (`seg = 'vendors'`) shows:
- the maker's photo (or his first letter), his real name from the makers' page, «مبتكر», his account status and his follow-up label, the channel;
- «الأوردرات»: open · late · about to be late · completed — `IBVendors.statsOf(id)` (the makers' page's own derivation, one maker);
- «الحساب»: his net now and a pending withdrawal — `window.IBMakerMoney(id)` (block 28: the accounts page's own number). It is `null` for a member the accounts page is barred to, so the row is not shown;
- his last message.

A number that is not a registered maker reads «رقم مش متسجّل» with no rows.

**The popup** shows the same card above the chat, plus «أوردراته المتأخرة» (the late alert's own sub-order cards — `lateSec`) and «افتح ملف المبتكر».

**What is read, and from where.** Everything is read when the bell draws, from the member's own data. Nothing goes into `alerts.meta`. No phone. No migration, no server change.

**Block 28** (edited by this decision): `window.IBMakerMoney`.
