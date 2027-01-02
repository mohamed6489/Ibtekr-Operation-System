// Document shapes — one source for the panel's form, the panel's check and the database's check
// (brief-SF-022-v1 §2). This file is also supabase/functions/_shared/doc-shapes.js and
// app/js/pages/store-lib-doc-shapes.js: the same bytes (tests/domain/doc-shapes.test.mjs compares all three, the way
// tests/storefront/shipping.test.mjs compares shipping's two copies).
//
// A shape is {both: {field: spec}, en: {...}, ar: {...}} and a document is {both: {...}, en: {...}, ar: {...}}. A key
// the shape does not know is refused; a missing required key is refused; the first wrong field comes back with its
// path (`en.items[3].to`), and shop_doc_ok in 0470_shop_board.sql walks the same shape in the same order and builds
// the same path, so the panel and the database never disagree about which field is wrong.
//
// Ten kinds of field and no more: words · rich · number · bool · choice · color · link · pic · ask · list.
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const LANGS = ['both', 'en', 'ar'];
  const TYPES = ['words', 'rich', 'number', 'bool', 'choice', 'color', 'link', 'pic', 'ask', 'list', 'blocks'];

  // A menu row, and the row under it, and the one under that: three levels, the same map each time.
  const MENU_ROW = (depth) => {
    const row = {
      label: { t: 'words', req: true, max: 40 },
      to: { t: 'link', req: true },
      hide: { t: 'choice', of: ['none', 'mobile', 'desktop'] },
    };
    if (depth > 1) row.sub = { t: 'list', max: 40, each: MENU_ROW(depth - 1) };
    return row;
  };
  const MENU_LEVEL = (depth) => ({ t: 'list', max: 40, each: MENU_ROW(depth) });

  // ── بلوكات الصفحة (SF-023): لكل نوع بلوك شكله، والصفحة `blocks` قايمة منهم. البلوك الجديد = سطر هنا ورسمة في
  // `storefront/ui/blocks/` — من غير شاشة جديدة (البريف §2). الأنواع الثمانية بتاعة الهوم زي ما هي في spec-SF-013 §5.
  const BLOCKS = {
    banner: {
      slides: {
        t: 'list',
        max: 6,
        req: true,
        each: {
          pic: { t: 'pic', req: true },
          kicker: { t: 'words', max: 40 },
          title: { t: 'words', max: 120 },
          words: { t: 'rich', max: 400 },
          price: { t: 'number' },
          was: { t: 'number' },
          button: { t: 'words', max: 40 },
          to: { t: 'link' },
        },
      },
    },
    tiles: {
      items: {
        t: 'list',
        max: 24,
        req: true,
        each: {
          pic: { t: 'pic', req: true },
          label: { t: 'words', req: true, max: 60 },
          to: { t: 'link', req: true },
          count: { t: 'bool' },
        },
      },
      layout: { t: 'choice', of: ['row', 'grid'] },
      tab: { t: 'words', max: 40 },
    },
    products: { ask: { t: 'ask', req: true }, tab: { t: 'words', max: 40 } },
    brands: {
      items: {
        t: 'list',
        max: 24,
        req: true,
        each: { pic: { t: 'pic', req: true }, to: { t: 'link', req: true }, name: { t: 'words', max: 60 } },
      },
    },
    story: { title: { t: 'words', max: 120 }, rich: { t: 'rich', max: 2000 }, pic: { t: 'pic' }, to: { t: 'link' } },
    club: {
      title: { t: 'words', max: 120 },
      words: { t: 'rich', max: 600 },
      button: { t: 'words', max: 40 },
      to: { t: 'link' },
    },
    posts: { topic: { t: 'link' }, most: { t: 'number', min: 1, max: 12 } },
    photos: { most: { t: 'number', min: 1, max: 8 } },
    prose: { kicker: { t: 'words', max: 40 }, title: { t: 'words', max: 120 }, rich: { t: 'rich', max: 4000 } },
    feature: {
      pic: { t: 'pic' },
      title: { t: 'words', max: 120 },
      rich: { t: 'rich', max: 2000 },
      price: { t: 'number' },
      was: { t: 'number' },
      button: { t: 'words', max: 40 },
      to: { t: 'link' },
    },
    points: {
      items: {
        t: 'list',
        max: 12,
        req: true,
        each: {
          n: { t: 'words', max: 12 },
          title: { t: 'words', max: 80 },
          words: { t: 'rich', max: 600 },
          pic: { t: 'pic' },
        },
      },
    },
    team: {
      items: {
        t: 'list',
        max: 12,
        req: true,
        each: { pic: { t: 'pic' }, name: { t: 'words', max: 80 }, role: { t: 'words', max: 80 } },
      },
    },
    look: {
      pic: { t: 'pic', req: true },
      spots: {
        t: 'list',
        max: 24,
        each: { x: { t: 'number', min: 0, max: 100 }, y: { t: 'number', min: 0, max: 100 }, id: { t: 'number' } },
      },
    },
    video: { id: { t: 'words', req: true, max: 20 }, pic: { t: 'pic' }, title: { t: 'words', max: 120 } },
    quotes: {
      items: {
        t: 'list',
        max: 12,
        req: true,
        each: { pic: { t: 'pic' }, words: { t: 'rich', max: 600 }, name: { t: 'words', max: 80 } },
      },
    },
    faq: {
      groups: {
        t: 'list',
        max: 6,
        req: true,
        each: {
          tab: { t: 'words', max: 40 },
          items: {
            t: 'list',
            max: 40,
            req: true,
            each: { q: { t: 'words', req: true, max: 200 }, rich: { t: 'rich', max: 2000 } },
          },
        },
      },
    },
    form: { form: { t: 'words', req: true, max: 40 } },
    // SF-023: أكواد الكوبونات اللي عليها `is_public` بس، بنصها، وضغطة = نسخ (23.7)
    coupons: {
      most: { t: 'number', min: 1, max: 12 },
      title: { t: 'words', max: 120 },
      words: { t: 'rich', max: 400 },
    },
    // SF-023: صورة وزرار «ابني أوضتك»
    imagine: { pic: { t: 'pic', req: true }, button: { t: 'words', max: 40 }, to: { t: 'link' } },
  };
  const BLOCK_TYPES = Object.keys(BLOCKS);

  /** One page's blocks: every one an object with a known `type`, and the rest of it against that type's shape. */
  function blocksBad(val, at, most) {
    if (!Array.isArray(val)) return bad(at, 'not-a-list');
    if (most != null && val.length > most) return bad(at, 'too-many');
    for (let i = 0; i < val.length; i++) {
      const one = val[i], where = at + '[' + i + ']';
      if (!isObj(one)) return bad(where, 'not-an-object');
      // a block names its kind (spec-SF-013 §5: «each has a `kind`»), and the rest of it follows that kind's shape
      if (typeof one.kind !== 'string' || !BLOCKS[one.kind]) return bad(path(where, 'kind'), 'unknown-block');
      const rest = {};
      for (const k of Object.keys(one)) if (k !== 'kind') rest[k] = one[k];
      const why = objBad(BLOCKS[one.kind], rest, where);
      if (why) return why;
    }
    return null;
  }

  // The shapes the shop has so far. Every package adds its own kind here and reruns tools/storefront/shapes.mjs;
  // the numbers in front of a kind are the package that owns it.
  // SF-027: «إيميلات الأوردر» — الستة في مستند واحد، وكل نوع ليه موضوعه وجملته وزراره ومفتاحه.
  // الستة **مطلوبة**: مستند ناقص نوع بيترفض باسمه، مش بيبعت خمسة ويسكت (قرار قائد البناء، 1 يناير).
  // SF-030: نتيجة مثبّتة (كلمة ← منتجات) وقسم مشهور، الاتنين لكل لغة، فالنتيجة في العربي مابتخلطش الإنجليزي.
  const PIN_SHAPE = {
    t: 'list',
    max: 10,
    label: 'نتايج مثبّتة',
    each: {
      words: { t: 'words', req: true, max: 100, label: 'الكلمة' },
      ids: { t: 'words', max: 200, label: 'أرقام المنتجات' },
    },
  };
  const POPULAR_SHAPE = {
    t: 'list',
    max: 12,
    label: 'الأقسام الأشهر',
    each: {
      label: { t: 'words', req: true, max: 40, label: 'الاسم' },
      to: { t: 'link', req: true, label: 'الرابط' },
      pic: { t: 'pic', label: 'الصورة' },
    },
  };
  const MAIL_KINDS = ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded'];
  const mailLang = (ar) => {
    const one = {};
    for (const kind of MAIL_KINDS) {
      one[kind + '_subject'] = { t: 'words', label: (ar ? 'الموضوع — ' : 'Subject — ') + kind, max: 150, req: true };
      one[kind + '_lead'] = {
        t: 'words',
        label: (ar ? 'الجملة الأولى — ' : 'First line — ') + kind,
        max: 300,
        req: true,
      };
      one[kind + '_cta'] = { t: 'words', label: (ar ? 'الزرار — ' : 'Button — ') + kind, max: 60, req: true };
      one[kind + '_on'] = { t: 'bool', label: (ar ? 'شغّال — ' : 'Send it — ') + kind, req: true };
    }
    return one;
  };

  const SHAPES = {
    // 022 — «التواصل»: a money document (changing the WhatsApp number turns every customer and guarantor).
    // The four keys of brief-SF-014 §4, without `code_channel`: the number that sends sign-in codes stays off the site.
    // SF-028: التتبّع — رقم كل منصة بشكله (ميتا 10–20 رقم، تيك توك، GA4، الإعلانات، Clarity)، وأسماء التحقق من قايمة.
    // خانة فاضية = المنصة مش شغّالة: مفيش سكريبت ومفيش حدث (28.3).
    tracking: {
      money: false,
      site: false,
      tell: true, // النشر بيطلّع تنبيه للأدمن: رقم بيتغيّر = بيانات بتغيّر وجهتها
      shape: {
        both: {
          meta: { t: 'words', label: 'رقم بكسل ميتا', max: 20, shape: 'meta' },
          tiktok: { t: 'words', label: 'رقم تيك توك', max: 30, shape: 'tiktok' },
          ga4: { t: 'words', label: 'جوجل (GA4)', max: 20, shape: 'ga4' },
          ads: { t: 'words', label: 'تحويلات جوجل', max: 20, shape: 'ads' },
          ads_label: { t: 'words', label: 'اسم التحويل', max: 60 },
          clarity: { t: 'words', label: 'Clarity', max: 14, shape: 'clarity' },
          verify: {
            t: 'list',
            max: 6,
            label: 'كود تأكيد الملكية',
            each: {
              name: {
                t: 'choice',
                req: true,
                of: ['google', 'facebook', 'bing', 'pinterest', 'tiktok'],
                label: 'المنصة',
              },
              content: { t: 'words', req: true, max: 120, label: 'الكود' },
            },
          },
        },
      },
    },
    // SF-029: عناوين جوجل — قالب لكل نوع، والخانة اللي التاجر بيكتبها بتغلب القالب.
    seo: {
      money: false,
      site: true,
      tell: false,
      shape: {
        both: {
          title_template: { t: 'words', label: 'قالب العنوان', max: 120 },
          desc_template: { t: 'words', label: 'قالب الوصف', max: 200 },
        },
      },
    },
    // SF-030: الفورمز — لينك عقد المبتكر (بيتساب على عنوانه)، والفورمز الشغّالة ودور كل واحد.
    // الدور هنا **داخلي**: بيتقرا في اللوحة، ومابيطلعش للموقع (`shop_part_forms` بترجّع الاسم والحالة بس).
    forms: {
      money: false,
      site: true,
      tell: true,
      shape: {
        both: {
          contract: { t: 'link', label: 'لينك عقد المبتكر', max: 300 },
          kinds: {
            t: 'list',
            max: 4,
            label: 'الفورمز',
            each: {
              name: { t: 'choice', req: true, of: ['help', 'short', 'contact', 'vendor'], label: 'الفورم' },
              on: { t: 'bool', label: 'شغّال' },
              role: { t: 'words', label: 'الدور اللي بيستقبل', max: 40 },
            },
          },
        },
      },
    },
    // SF-030: البحث — الكلام المرادف مرة واحدة للغتين، والنتايج المثبّتة والأقسام الأشهر لكل لغة.
    search: {
      money: false,
      site: true,
      tell: true,
      shape: {
        both: {
          groups: {
            t: 'list',
            max: 60,
            label: 'كلام مرادف',
            each: {
              words: { t: 'list', max: 12, label: 'الكلمات', each: { word: { t: 'words', req: true, max: 40 } } },
            },
          },
        },
        en: { pins: PIN_SHAPE, popular: POPULAR_SHAPE },
        ar: { pins: PIN_SHAPE, popular: POPULAR_SHAPE },
      },
    },
    // SF-028: الفيدز — قايمة عناوين قديمة بالحرف، وكل واحد شكله ولغته ومفتاحه.
    feeds: {
      money: false,
      site: true,
      tell: true,
      shape: {
        both: {
          list: {
            t: 'list',
            max: 12,
            label: 'الفيدز',
            each: {
              path: { t: 'words', req: true, max: 200, label: 'المسار' },
              format: { t: 'choice', req: true, of: ['google', 'meta', 'tiktok'], label: 'الشكل' },
              lang: { t: 'choice', req: true, of: ['ar', 'en'], label: 'اللغة' },
              on: { t: 'bool', label: 'شغّال' },
            },
          },
        },
      },
    },
    contact: {
      money: true,
      site: true,
      tell: true,
      shape: {
        // the number and the address are the same in both languages; the opening hours are written twice
        both: {
          whatsapp: { t: 'words', label: 'واتساب', req: true, max: 20 },
          phone: { t: 'words', label: 'تليفون', max: 20 },
          mail: { t: 'words', label: 'إيميل', max: 120 },
        },
        en: { hours: { t: 'rich', label: 'Opening hours', max: 600 } },
        ar: { hours: { t: 'rich', label: 'المواعيد', max: 600 } },
      },
    },

    mails: { shape: { en: mailLang(false), ar: mailLang(true) } },

    // 024 — «الشحن»: المناطق ومحافظاتها وأسعار الكلاس، والشحن المجاني. الأسماء بلغتين، والأرقام مرة واحدة —
    // السعر رقم مش كلام، والفحص اللي فوق الشكل (محافظة في منطقتين، سعر سالب) في `shop_more_shipping`.
    shipping: {
      money: true,
      site: true,
      tell: false,
      shape: {
        both: {
          zones: {
            t: 'list',
            max: 40,
            req: true,
            label: 'مناطق الشحن',
            each: {
              key: { t: 'words', label: 'المفتاح', req: true, max: 40 },
              name: { t: 'words', label: 'الاسم', req: true, max: 80 },
              states: { t: 'list', max: 40, each: { code: { t: 'words', req: true, max: 8 } } },
              cost: { t: 'number', label: 'التكلفة اللي بتتجمع', min: 0 },
              plain: { t: 'number', label: 'من غير كلاس', min: 0 },
              classes: {
                t: 'list',
                max: 12,
                each: {
                  kind: { t: 'words', label: 'الكلاس', req: true, max: 40 },
                  price: { t: 'number', label: 'السعر', req: true, min: 0 },
                },
              },
              sum: { t: 'bool', label: 'بتتجمع' },
            },
          },
          kinds: { t: 'list', max: 12, label: 'أنواع الشحن', each: { kind: { t: 'words', req: true, max: 40 } } },
          free: {
            t: 'list',
            max: 1,
            label: 'الشحن المجاني',
            each: {
              open: { t: 'bool', label: 'الشحن المجاني مفتوح' },
              from: { t: 'number', label: 'من مبلغ', min: 0 },
              or_coupon: { t: 'bool', label: 'أو بكوبون' },
              before_discount: { t: 'bool', label: 'قبل الخصم' },
            },
          },
          prices: {
            t: 'list',
            max: 400,
            label: 'أسعار الشحن',
            each: {
              zone: { t: 'words', label: 'المنطقة', req: true, max: 40 },
              price: { t: 'number', label: 'السعر', req: true, min: 0 },
            },
          },
          count: { t: 'number', label: 'عدد الأسعار', min: 0 },
        },
      },
    },

    // 024 — «الدفع»: الطرق بترتيبها، والعربون، والشروط والضمان والوعد. «عند الاستلام» شغّالة، والباقي بيبان
    // «لسه ماتربطش» — الشكل مابيقولش إن طريقة بتتحصّل، ده في الكود.
    checkout: {
      money: true,
      site: true,
      tell: false,
      shape: {
        both: {
          methods: {
            t: 'list',
            max: 12,
            req: true,
            label: 'طرق الدفع',
            each: {
              key: { t: 'words', label: 'المفتاح', req: true, max: 40 },
              on: { t: 'bool', label: 'شغّالة' },
              note: { t: 'rich', label: 'نصّها', max: 300 },
            },
          },
          deposit: {
            t: 'list',
            max: 1,
            label: 'العربون',
            each: {
              percent: { t: 'number', label: 'نسبة العربون', min: 0, max: 100 },
              custom: { t: 'number', label: 'نسبة المخصص', min: 0, max: 100 },
            },
          },
          kit: { t: 'bool', label: 'مفتاح الأطقم' },
          call: { t: 'words', label: 'هنكلّمك خلال', max: 80 },
        },
        en: {
          terms: { t: 'rich', label: 'Terms', max: 2000 },
          warranty: { t: 'rich', label: 'Warranty', max: 1200 },
          methods: {
            t: 'list',
            max: 12,
            label: 'طرق الدفع',
            each: {
              key: { t: 'words', req: true, max: 40 },
              name: { t: 'words', req: true, max: 60 },
              on: { t: 'bool' },
              note: { t: 'rich', max: 300 },
            },
          },
        },
        ar: {
          terms: { t: 'rich', label: 'الشروط', max: 2000 },
          warranty: { t: 'rich', label: 'الضمان', max: 1200 },
          methods: {
            t: 'list',
            max: 12,
            label: 'طرق الدفع',
            each: {
              key: { t: 'words', req: true, max: 40 },
              name: { t: 'words', req: true, max: 60 },
              on: { t: 'bool' },
              note: { t: 'rich', max: 300 },
            },
          },
        },
      },
    },

    // 038 — «الشكل»: the eight colours by their token names, a corner, a badge. There is no free CSS field: the shape has
    // ten kinds of field and none of them is a stylesheet. The pairs and their numbers live in look-css.js (one table).
    look: {
      money: false,
      site: true,
      tell: false,
      shape: {
        both: {
          brand_default: { t: 'color', label: 'الأخضر الأساسي', req: true },
          brand_hover: { t: 'color', label: 'الأخضر عند اللمس', req: true },
          action_default: { t: 'color', label: 'لون الأزرار', req: true },
          action_hover: { t: 'color', label: 'لون الأزرار عند اللمس', req: true },
          bg_base: { t: 'color', label: 'خلفية الصفحة', req: true },
          bg_tint: { t: 'color', label: 'الخلفية الثانية', req: true },
          text_primary: { t: 'color', label: 'لون الكلام', req: true },
          text_on_brand: { t: 'color', label: 'الكلام فوق الأخضر', req: true },
          radius: { t: 'choice', of: ['sharp', 'soft', 'round', 'pill'], label: 'استدارة الزراير' },
          badge: { t: 'choice', of: ['circle', 'rect', 'none'], label: 'الشارة' },
          logo: { t: 'pic', label: 'اللوجو' },
        },
        en: {},
        ar: {},
      },
    },

    // 038 — «القوايم»: three levels, each row a label and a link picked from the site (never typed), and where it hides.
    // The shape language already nests: a `list` whose `each` map holds another `list` is a level, so three levels are
    // written as three — no new type, one language for every document.
    menus: {
      money: false,
      site: true,
      tell: false,
      shape: {
        both: {},
        en: { items: { ...MENU_LEVEL(3), label: 'عناصر المنيو' } },
        ar: { items: { ...MENU_LEVEL(3), label: 'عناصر المنيو' } },
      },
    },

    // 038 — «النصوص»: only the words that were changed. A key the site does not have is refused, and so is a text that
    // lost a variable the original has (`{n}`) — that check is shop_more_texts, because it needs the site's own list.
    texts: {
      money: false,
      site: true,
      tell: false,
      shape: {
        both: {},
        en: {
          list: {
            t: 'list',
            max: 400,
            label: 'الكلمات',
            each: { key: { t: 'words', req: true, max: 80 }, text: { t: 'rich', max: 600 } },
          },
        },
        ar: {
          list: {
            t: 'list',
            max: 400,
            label: 'الكلمات',
            each: { key: { t: 'words', req: true, max: 80 }, text: { t: 'rich', max: 600 } },
          },
        },
      },
    },
  };

  const path = (base, key) => (base === '' ? key : base + '.' + key);
  const bad = (p, why) => ({ path: p, why: why });

  // One value against one field spec.
  function fieldBad(spec, val, at) {
    const t = (spec && spec.t) || 'words';
    const req = !!(spec && spec.req);
    if (val === undefined || val === null) return req ? bad(at, 'required') : null;
    if (t === 'words' || t === 'rich' || t === 'color' || t === 'link' || t === 'pic') {
      if (typeof val !== 'string') return bad(at, 'not-text');
      if (req && val.trim() === '') return bad(at, 'required');
      if (spec.max != null && val.length > spec.max) return bad(at, 'too-long');
      if (spec.min != null && val.length < spec.min) return bad(at, 'too-short');
      if (t === 'color' && val !== '' && !/^#[0-9a-fA-F]{6}$/.test(val)) return bad(at, 'not-a-color');
      if (t === 'link' && val !== '' && !/^\//.test(val) && !/^https:\/\//i.test(val)) return bad(at, 'not-a-link');
      // SF-023 23.6: a picture is one of ours — a picture from someone else's site is not a picture of this shop
      // `//elsewhere.example/x.webp` starts with a slash and still points at another host, so it is refused with the rest
      if (t === 'pic' && val !== '' && (!/^\//.test(val) || /^\/\//.test(val))) return bad(at, 'not-our-picture');
      return null;
    }
    if (t === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) return bad(at, 'not-a-number');
      if (spec.min != null && val < spec.min) return bad(at, 'too-small');
      if (spec.max != null && val > spec.max) return bad(at, 'too-big');
      return null;
    }
    if (t === 'bool') return typeof val === 'boolean' ? null : bad(at, 'not-a-bool');
    if (t === 'choice') {
      if (typeof val !== 'string') return bad(at, 'not-text');
      return (spec.of || []).includes(val) ? null : bad(at, 'not-a-choice');
    }
    if (t === 'ask') {
      if (!Array.isArray(val)) return bad(at, 'not-a-list');
      for (let i = 0; i < val.length; i++) {
        if (typeof val[i] !== 'number' || !Number.isFinite(val[i])) return bad(at + '[' + i + ']', 'not-a-product');
      }
      return null;
    }
    if (t === 'blocks') return blocksBad(val, at, spec.max);
    if (t === 'list') {
      if (!Array.isArray(val)) return bad(at, 'not-a-list');
      if (spec.max != null && val.length > spec.max) return bad(at, 'too-many');
      if (spec.min != null && val.length < spec.min) return bad(at, 'too-few');
      const each = spec.each || {};
      for (let i = 0; i < val.length; i++) {
        const one = each.t ? fieldBad(each, val[i], at + '[' + i + ']') : objBad(each, val[i], at + '[' + i + ']');
        if (one) return one;
      }
      return null;
    }
    return bad(at, 'not-a-type');
  }

  // One object against a map of fields.
  function objBad(shape, val, at) {
    if (!isObj(val)) return bad(at, 'not-an-object');
    for (const k of Object.keys(val)) {
      if (!(k in shape)) return bad(path(at, k), 'unknown');
    }
    for (const k of Object.keys(shape)) {
      const one = fieldBad(shape[k], val[k], path(at, k));
      if (one) return one;
    }
    return null;
  }

  // The whole document against the kind's shape: null when it is sound.
  function ok(kind, doc) {
    const known = SHAPES[kind];
    if (!known) return bad('', 'unknown-kind');
    if (!isObj(doc)) return bad('', 'not-an-object');
    for (const lang of Object.keys(doc)) {
      if (!LANGS.includes(lang)) return bad(lang, 'unknown');
    }
    for (const lang of LANGS) {
      if (doc[lang] === undefined) continue;
      const one = objBad(known.shape[lang] || {}, doc[lang], lang);
      if (one) return one;
    }
    return null;
  }

  // What the panel draws: the fields of one language, in a stable order, with their labels.
  function fieldsOf(kind, lang) {
    const known = SHAPES[kind];
    if (!known) return [];
    const l = known.shape[lang] || {};
    const b = known.shape.both || {};
    return Object.keys(b).concat(Object.keys(l)).map((k) => ({ key: k, spec: l[k] || b[k] }));
  }

  // An empty document of this kind: every field absent, both languages present.
  const blank = () => ({ both: {}, en: {}, ar: {} });

  // SF-023 — الصفحة والمقال: العنوان هو المفتاح المنشور، والرقم هو مفتاح المستند، والبلوكات لكل لغة.
  // SF-039 §2: مجموعة — عنوانها في اللغتين، صورتا، وكيف بتتملى: بقاعدة (شروط من قايمة مقفولة) أو بالإيد (أرقام منتجات).
  // الشكل بيقبل الشروط كقايمة خانات، واللي بيتحقق منها في الداتابيز (`shop_collection_rule_ok`) بيقرا نفس القايمة.
  // SF-039 §3: شكل القسم والمنتج — مستند واحد للموقع كله، وفيه الاستثناءات. مفيش فيه لغة: الشكل واحد في اللغتين،
  // واللي بيتغيّر باللغة هو الكلام مش الأعمدة.
  SHAPES.template = {
    money: false,
    site: false,
    tell: false,
    shape: {
      both: {
        list_layout: { t: 'choice', of: ['side', 'top', 'tiles'], label: 'شكل القسم' },
        product_layout: { t: 'choice', of: ['side', 'stacked', 'made'], label: 'نسخة المنتج' },
        columns: { t: 'number', label: 'الأعمدة', min: 1, max: 6 },
        count: { t: 'number', label: 'عدد المنتجات في الصفحة', min: 1, max: 96 },
        show_was: { t: 'bool', label: 'السعر القديم' },
        add_button: { t: 'bool', label: 'زرار الإضافة' },
        exceptions: {
          t: 'list',
          label: 'استثناءات',
          max: 40,
          each: {
            scope: { t: 'choice', of: ['category', 'product'], label: 'على إيه' },
            ref: { t: 'words', req: true, max: 200, label: 'القسم أو رقم المنتج' },
            list_layout: { t: 'choice', of: ['side', 'top', 'tiles'], label: 'شكل القسم' },
            product_layout: { t: 'choice', of: ['side', 'stacked', 'made'], label: 'نسخة المنتج' },
            columns: { t: 'number', label: 'الأعمدة', min: 1, max: 6 },
            count: { t: 'number', label: 'العدد', min: 1, max: 96 },
          },
        },
      },
      en: {},
      ar: {},
    },
  };

  SHAPES.collection = {
    money: false,
    site: false,
    tell: false,
    shape: {
      both: {
        slug_en: { t: 'words', label: 'العنوان في اللينك (إنجليزي)', req: true, max: 60 },
        slug_ar: { t: 'words', label: 'العنوان في اللينك (عربي)', req: true, max: 60 },
        picture: { t: 'pic', label: 'الصورة' },
        sort: { t: 'number', label: 'الترتيب' },
      },
      en: {
        name: { t: 'words', label: 'الاسم', req: true, max: 80 },
        words: { t: 'rich', label: 'الكلام', max: 600 },
        kind: { t: 'choice', of: ['rule', 'hand'], label: 'بتتملى إزاي' },
        match: { t: 'choice', of: ['all', 'any'], label: 'كل الشروط / أي شرط' },
        when: {
          t: 'list',
          label: 'الشروط',
          max: 8,
          each: {
            field: {
              t: 'choice',
              of: ['category', 'brand', 'style', 'color', 'material', 'price', 'sale', 'new', 'name'],
              label: 'الشرط',
            },
            value: { t: 'words', max: 80, label: 'القيمة' },
            from: { t: 'number', label: 'من' },
            to: { t: 'number', label: 'لـ' },
            days: { t: 'number', label: 'آخر كام يوم' },
          },
        },
        ids: { t: 'list', label: 'أرقام المنتجات', max: 500, each: { t: 'number' } },
      },
      ar: {
        name: { t: 'words', label: 'الاسم', max: 80 },
        words: { t: 'rich', label: 'الكلام', max: 600 },
      },
    },
  };

  SHAPES.page = {
    money: false,
    site: true,
    tell: false,
    shape: {
      both: {
        path: { t: 'link', label: 'العنوان', req: true },
        image: { t: 'pic', label: 'صورة المشاركة' },
        day: { t: 'words', label: 'اليوم (للمقال)', max: 10 },
        topic: { t: 'words', label: 'الموضوع (للمقال)', max: 40 },
      },
      en: {
        title: { t: 'words', label: 'العنوان في التاب', req: true, max: 120 },
        name: { t: 'words', label: 'الاسم', max: 80 },
        seo_description: { t: 'words', label: 'وصف جوجل', max: 300 },
        blocks: { t: 'blocks', label: 'البلوكات', max: 40 },
      },
      ar: {
        // not required: seven pages in 0453 exist in English only, and their document must open and save without an
        // Arabic title rather than be refused (the list calls them `missing`, which is the truth)
        title: { t: 'words', label: 'العنوان في التاب', max: 120 },
        name: { t: 'words', label: 'الاسم', max: 80 },
        seo_description: { t: 'words', label: 'وصف جوجل', max: 300 },
        blocks: { t: 'blocks', label: 'البلوكات', max: 40 },
      },
    },
  };

  // شكل رقم كل منصة — نفس `shop_pixel_ok` في 0473 بالحرف (الشاشة بتسأل قبله، والداتابيز بتسأل تاني)
  const PIXEL = {
    meta: /^[0-9]{10,20}$/,
    tiktok: /^[A-Z0-9]{15,30}$/,
    ga4: /^G-[A-Z0-9]{6,12}$/,
    ads: /^AW-[0-9]{6,12}$/,
    clarity: /^[a-z0-9]{6,14}$/,
  };
  /** @returns true لو شكل الرقم صح للمنصة دي — و`GTM-` مرفوض في كل الحالات. */
  function pixelOk(which, value) {
    const v = String(value == null ? '' : value).trim();
    if (!v || !PIXEL[which]) return false;
    return PIXEL[which].test(v);
  }

  root.IBDocShapes = {
    SHAPES,
    TYPES,
    LANGS,
    BLOCKS,
    BLOCK_TYPES,
    blocksBad,
    ok,
    fieldsOf,
    blank,
    fieldBad,
    objBad,
    pixelOk,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
