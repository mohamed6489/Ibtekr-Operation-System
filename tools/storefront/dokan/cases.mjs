// What the maker ledger must reproduce (package storefront-0, output 6): each case is a situation in plain words, its rates
// and its events. No result is written here — engine.php asks Dokan's own code, and build.mjs keeps the answers beside the
// cases in tests/fixtures/ledger/dokan.json. The amounts are made up; what staging really paid is checked separately
// (tools/woo-probe.mjs, PROBE=golden) on every order it holds.
const one = (price, more = {}) => ({ price, qty: 1, ...more });
const order = (lines, more = {}) => ({ day: 0, do: 'order', id: 'O1', lines: Array.isArray(lines) ? lines : [lines], ...more });
const done = (day = 1, id = 'O1') => ({ day, do: 'status', id, to: 'completed' });
const sale = (lines, more) => [order(lines, more), done()];
const LIGHT = { categories: { Lighting: null, Lamps: 'Lighting', Decor: null } };
const C = (id, name, given) => ({ id, group: id.split('-')[0], name, given });

export const CASES = [
  // general: one rate for the whole site, a maker's own rate, a product's own rate
  C('general-site-rate', 'نسبة الموقع العامة لمبتكر مالوش نسبة', { site: { percent: 30 }, events: sale(one(719)) }),
  C('general-round-half-up', 'النص جنيه بيتقرّب لفوق لصالح إبتكر، والمبتكر بياخد الباقي', { site: { percent: 30 }, events: sale(one(645)) }),
  C('general-round-down', 'أقل من نص جنيه بيتقرّب لتحت', { site: { percent: 35 }, events: sale(one(121)) }),
  C('general-quantity', 'كمية 3: النسبة على إجمالي السطر مرة واحدة', { site: { percent: 35 }, events: sale({ price: 333, qty: 3 }) }),
  C('general-two-lines', 'سطرين: كل سطر بيتقرّب لوحده', { site: { percent: 35 }, events: sale([one(121), one(121)]) }),
  C('general-maker-rate', 'نسبة المبتكر بتكسب نسبة الموقع', { site: { percent: 30 }, makers: { A: { percent: 45 } }, events: sale(one(719)) }),
  C('general-maker-zero', 'نسبة المبتكر صفر = من غير عمولة، مش نسبة الموقع', { site: { percent: 30 }, makers: { A: { percent: 0 } }, events: sale(one(719)) }),
  C('general-product-rate', 'نسبة المنتج نفسه بتكسب المبتكر والموقع', { site: { percent: 30 }, makers: { A: { percent: 45 } }, events: sale(one(719, { own: { percent: 20 } })) }),
  C('general-nothing-set', 'مفيش أي نسبة في أي مكان = المبتكر بياخد كله', { site: {}, events: sale(one(719)) }),
  C('general-whole-price', 'نسبة 100%', { site: { percent: 100 }, events: sale(one(719)) }),
  C('general-free-line', 'سطر بصفر', { site: { percent: 30 }, events: sale([one(500), { price: 200, qty: 1, discount: 200, discount_from: 'maker' }]) }),

  // category: a maker whose rate depends on the product's category
  C('category-own-number', 'القسم ليه رقم', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 } } } }, events: sale(one(1000, { categories: ['Lighting'] })) }),
  C('category-no-number', 'القسم مالوش رقم = «كل الأقسام»', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 } } } }, events: sale(one(1000, { categories: ['Decor'] })) }),
  C('category-parent-number-only', 'الرقم على القسم الأب بس والمنتج في الفرعي', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 } } } }, events: sale(one(1000, { categories: ['Lighting', 'Lamps'] })) }),
  C('category-spread-to-children', 'نفس الحالة بعد ما الرقم اتكتب على الفرعي كمان (اللي السيستم بيبعته لـ Dokan)', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 }, Lamps: { percent: 40 } } } }, events: sale(one(1000, { categories: ['Lighting', 'Lamps'] })) }),
  C('category-child-number', 'الفرعي ليه رقم غير الأب', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 }, Lamps: { percent: 45 } } } }, events: sale(one(1000, { categories: ['Lighting', 'Lamps'] })) }),
  C('category-two-branches', 'المنتج في قسمين وكل واحد ليه رقم', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 }, Decor: { percent: 25 } } } }, events: sale(one(1000, { categories: ['Decor', 'Lighting'] })) }),
  C('category-two-branches-chosen', 'نفس الحالة والقسم المختار متسجّل على المنتج', { ...LIGHT, makers: { A: { percent: 35, by_category: { Lighting: { percent: 40 }, Decor: { percent: 25 } } } }, events: sale(one(1000, { categories: ['Decor', 'Lighting'], chosen: ['Decor'] })) }),
  C('category-zero', 'القسم رقمه صفر', { ...LIGHT, makers: { A: { percent: 35, by_category: { Decor: { percent: 0 } } } }, events: sale(one(1000, { categories: ['Decor'] })) }),
  C('category-site-level', 'أقسام الموقع كله، لمبتكر مالوش نسبة', { ...LIGHT, site: { percent: 30, by_category: { Decor: { percent: 25 } } }, events: sale(one(1000, { categories: ['Decor'] })) }),
  C('category-maker-beats-site', 'نسبة المبتكر الثابتة بتكسب أقسام الموقع', { ...LIGHT, site: { percent: 30, by_category: { Decor: { percent: 25 } } }, makers: { A: { percent: 45 } }, events: sale(one(1000, { categories: ['Decor'] })) }),

  // fee: a fixed amount, alone or with a rate
  C('fee-alone', 'رسوم ثابتة بس', { makers: { A: { percent: 0, fee: 50 } }, events: sale(one(400)) }),
  C('fee-each-piece', 'الرسوم على كل قطعة', { makers: { A: { percent: 0, fee: 50 } }, events: sale({ price: 400, qty: 3 }) }),
  C('fee-with-rate', 'نسبة + رسوم', { makers: { A: { percent: 20, fee: 30 } }, events: sale({ price: 415, qty: 2 }) }),
  C('fee-more-than-price', 'الرسوم أكبر من السعر: المبتكر صفر مش سالب', { makers: { A: { percent: 0, fee: 500 } }, events: sale(one(300)) }),
  C('fee-by-category', 'رسوم على قسم', { ...LIGHT, makers: { A: { percent: 35, by_category: { Decor: { percent: 20, fee: 15 } } } }, events: sale({ price: 200, qty: 2, categories: ['Decor'] }) }),
  C('fee-rate-left-empty', 'رسوم من غير نسبة خالص (فاضية مش صفر)', { site: { percent: 30 }, makers: { A: { fee: 50 } }, events: sale(one(400)) }),

  // discount: who pays for a coupon
  C('discount-from-ibtekr', 'خصم على حساب إبتكر: المبتكر بياخد نصيبه من السعر قبل الخصم', { makers: { A: { percent: 40 } }, events: sale(one(719, { discount: 72, discount_from: 'ibtekr' })) }),
  C('discount-from-ibtekr-over-rate', 'خصم إبتكر أكبر من عمولتها: إبتكر بتدفع الفرق', { makers: { A: { percent: 30 } }, events: sale(one(1000, { discount: 500, discount_from: 'ibtekr' })) }),
  C('discount-from-maker', 'خصم على حساب المبتكر: النسبة على السعر بعد الخصم', { makers: { A: { percent: 40 } }, events: sale(one(719, { discount: 72, discount_from: 'maker' })) }),
  C('discount-shared-percent', 'خصم مقسوم 50 / 50', { makers: { A: { percent: 40 } }, events: sale(one(1000, { discount: 200, discount_from: 'shared', shared_type: 'percentage', shared: 50 })) }),
  C('discount-shared-amount', 'إبتكر بتشيل مبلغ ثابت من الخصم', { makers: { A: { percent: 40 } }, events: sale(one(1000, { discount: 200, discount_from: 'shared', shared_type: 'flat', shared: 60 })) }),
  C('discount-from-ibtekr-quantity', 'خصم إبتكر على كمية', { makers: { A: { percent: 35 } }, events: sale({ price: 333, qty: 3, discount: 100, discount_from: 'ibtekr' }) }),

  // split: an order of several makers, shipping and extra fees
  C('split-two-makers', 'أوردر من مبتكرين: كل واحد أوردر فرعي بنسبته', { makers: { A: { percent: 40 }, B: { percent: 30 } }, events: sale([one(719, { maker: 'A' }), one(350, { maker: 'B' })]) }),
  C('split-shipping-to-ibtekr', 'الشحن لإبتكر، مبتكر واحد', { shipping_to: 'admin', makers: { A: { percent: 40 } }, events: sale(one(719), { shipping: 95 }) }),
  C('split-shipping-to-maker', 'الشحن للمبتكر، مبتكر واحد', { shipping_to: 'seller', makers: { A: { percent: 40 } }, events: sale(one(719), { shipping: 95 }) }),
  C('split-two-makers-shipping', 'أوردر من مبتكرين عليه شحن واحد', { shipping_to: 'admin', makers: { A: { percent: 40 }, B: { percent: 30 } }, events: sale([one(719, { maker: 'A' }), one(350, { maker: 'B' })], { shipping: 95 }) }),
  C('split-extra-fee', 'رسوم زيادة على الأوردر بتروح لإبتكر', { makers: { A: { percent: 40 } }, events: sale(one(719), { fee: 20 }) }),

  // due: when what a maker earned can be withdrawn
  C('due-only-when-completed', 'الحق بيبان لما الأوردر يبقى مكتمل بس', { makers: { A: { percent: 40 } }, events: [order(one(1000)), { day: 1, do: 'status', id: 'O1', to: 'processing' }, done(4)] }),
  C('due-waiting-days-from-order', 'مدة الانتظار بتتحسب من يوم الأوردر مش من يوم ما اكتمل', { wait_days: 7, makers: { A: { percent: 40 } }, events: [order(one(1000)), done(3), { day: 6, do: 'look' }, { day: 7, do: 'look' }] }),
  C('due-completed-after-wait', 'اكتمل بعد مدة الانتظار = متاح في ساعتها', { wait_days: 7, makers: { A: { percent: 40 } }, events: [order(one(1000)), done(10)] }),
  C('due-cancelled', 'أوردر اتلغى مالوش حق', { makers: { A: { percent: 40 } }, events: [order(one(1000)), { day: 1, do: 'status', id: 'O1', to: 'processing' }, { day: 2, do: 'status', id: 'O1', to: 'cancelled' }] }),
  C('due-processing-allowed', 'لو الإعداد بيسمح بالمتأكد كمان', { due_statuses: ['wc-completed', 'wc-processing'], makers: { A: { percent: 40 } }, events: [order(one(1000)), { day: 1, do: 'status', id: 'O1', to: 'processing' }] }),
  C('due-cash-left-out', 'لو الإعداد بيشيل الدفع عند الاستلام من الرصيد', { cod_excluded: true, makers: { A: { percent: 40 } }, events: sale(one(1000)) }),
  C('due-two-orders', 'أوردرين بيومين مختلفين ومدة انتظار', { wait_days: 7, makers: { A: { percent: 40 } }, events: [order(one(1000)), { ...order(one(500)), day: 5, id: 'O2' }, done(6), done(6, 'O2'), { day: 8, do: 'look' }, { day: 12, do: 'look' }] }),

  // withdraw
  C('withdraw-all', 'سحب كل الرصيد: الطلب المستني مابيخصمش، والموافقة بتخصم', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 600 }, { day: 3, do: 'approve', id: 'W1' }] }),
  C('withdraw-part', 'سحب جزء من الرصيد', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 250 }, { day: 3, do: 'approve', id: 'W1' }] }),
  C('withdraw-too-much', 'سحب أكتر من الرصيد بيترفض', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 601 }] }),
  C('withdraw-before-due', 'سحب قبل ما الحق يبقى متاح بيترفض', { wait_days: 7, makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 600 }] }),
  C('withdraw-rejected', 'طلب اترفض: الرصيد زي ما هو', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 600 }, { day: 3, do: 'reject', id: 'W1' }] }),
  C('withdraw-then-new-sale', 'بيعة جديدة بعد السحب', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 600 }, { day: 3, do: 'approve', id: 'W1' }, { ...order(one(500)), day: 4, id: 'O2' }, done(5, 'O2')] }),
  C('withdraw-under-least', 'أقل من الحد الأدنى للسحب', { least_withdraw: 500, makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 300 }] }),

  // refund
  C('refund-whole-line', 'مرتجع كامل قبل السحب', { makers: { A: { percent: 40 } }, events: [...sale(one(719)), { day: 2, do: 'refund', id: 'O1', lines: [{ qty: 1, amount: 719 }] }] }),
  C('refund-part-amount', 'مرتجع بجزء من المبلغ: كل طرف بنسبته', { makers: { A: { percent: 40 } }, events: [...sale(one(719)), { day: 2, do: 'refund', id: 'O1', lines: [{ amount: 100 }] }] }),
  C('refund-one-of-three', 'مرتجع قطعة من تلاتة', { makers: { A: { percent: 35 } }, events: [...sale({ price: 333, qty: 3 }), { day: 2, do: 'refund', id: 'O1', lines: [{ qty: 1, amount: 333 }] }] }),
  C('refund-after-withdraw', 'مرتجع بعد السحب: رصيد المبتكر بيبقى بالسالب', { makers: { A: { percent: 40 } }, events: [...sale(one(1000)), { day: 2, do: 'withdraw', id: 'W1', amount: 600 }, { day: 3, do: 'approve', id: 'W1' }, { day: 5, do: 'refund', id: 'O1', lines: [{ qty: 1, amount: 1000 }] }] }),
  C('refund-with-ibtekr-discount', 'مرتجع أوردر عليه خصم من إبتكر', { makers: { A: { percent: 40 } }, events: [...sale(one(719, { discount: 72, discount_from: 'ibtekr' })), { day: 2, do: 'refund', id: 'O1', lines: [{ qty: 1, amount: 647 }] }] }),
  C('refund-one-of-two-makers', 'مرتجع منتج مبتكر واحد من أوردر مبتكرين', { makers: { A: { percent: 40 }, B: { percent: 30 } }, events: [...sale([one(719, { maker: 'A' }), one(350, { maker: 'B' })]), { day: 2, do: 'refund', id: 'O1', maker: 'B', lines: [{ qty: 1, amount: 350 }] }] }),
];
