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
