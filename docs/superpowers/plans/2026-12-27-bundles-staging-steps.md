# تجربة الطقم على الـ staging — خطوات لحد من الفريق

الهدف: نتأكد إن الطقم لما يتباع، كل مبتكر بياخد أوردر فرعي لوحده وفلوسه كاملة، والخصم بيتشال من نصيب ابتكر بس.
المدة ≈ 20 دقيقة. كل الشغل في لوحة **stage.ibtekr.club/wp-admin** — مش الموقع الحقيقي.

## قبل أي حاجة (مهم — الـ staging فيه إيميلات المبتكرين الحقيقيين)

1. **WooCommerce › Settings › Advanced › Webhooks** ← افتح «Send Order - Air table» ← Status = **Disabled** ← Save.
2. **WooCommerce › Settings › Emails** ← افتح كل واحد من دول وشيل علامة «Enable» واحفظ: «New order» · «Processing order» · وأي إيميل اسمه «Dokan Vendor …».
3. **Plugins** ← دوس **Deactivate** على «sender - Order Notifications & Messaging».

اكتب على ورقة إنت قفلت إيه، عشان ترجّعه في الآخر.

## التجربة

4. **Plugins › Add New** ← دوّر على «**WPC Product Bundles for WooCommerce**» ← Install ← Activate.
5. **Products › Add New**:
   - الاسم: «طقم تجربة».
   - Product data: اختار **Smart bundle**، وضيف ٣ منتجات **من ٣ مبتكرين مختلفين** (كمية ١ لكل واحد).
   - **ماتحطش أي خصم** في إعدادات الطقم.
   - Vendor / البائع: **Ibtekr**.
   - Publish.
6. **Marketing › Coupons › Add coupon**:
   - الكود: `bundle-test` · Discount type: Percentage · Amount: **12**.
   - في إعدادات Dokan جوه الكوبون: خلّي الخصم **من عمولة الأدمن** — زي الكوبون `green10` بالظبط (افتحه وقارن لو مش متأكد).
   - Publish.
7. افتح الموقع نفسه (stage.ibtekr.club) ← افتح «طقم تجربة» ← أضفه للسلة ← اكتب الكوبون `bundle-test` ← Checkout:
   - اسم وتليفون **وهميين** (مثلًا «تجربة» و 01000000000)، والدفع عند الاستلام.
8. ابعت لصفوت **رقم الأوردر**.
9. **WooCommerce › Orders** ← هتلاقي أوردرات فرعية تحت الأوردر ده. افتح كل واحد وابعت لصفوت **سكرين شوت** للصفحة كلها (فيها بوكس Dokan بالعمولة وربح المبتكر «Earning»).

## في الآخر (ماتنساش)

10. الأوردر وأوردراته الفرعية ← Status = **Cancelled** ← Save، وبعدها **Move to Trash**.
11. «طقم تجربة» والكوبون `bundle-test` ← Move to Trash.
12. رجّع اللي قفلته في الخطوات ١–٣ زي ما كان (الـ webhook Active · الإيميلات Enable · «sender» Activate).
13. إضافة WPC Product Bundles **تفضل متركّبة** (هنحتاجها تاني).

لو أي شاشة شكلها مختلف عن الكلام ده، ابعت سكرين شوت قبل ما تكمّل.
