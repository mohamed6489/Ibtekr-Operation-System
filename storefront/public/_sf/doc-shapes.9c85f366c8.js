(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const LANGS = ['both', 'en', 'ar'];
  const TYPES = ['words', 'rich', 'number', 'bool', 'choice', 'color', 'link', 'pic', 'ask', 'list', 'blocks'];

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

    coupons: {
      most: { t: 'number', min: 1, max: 12 },
      title: { t: 'words', max: 120 },
      words: { t: 'rich', max: 400 },
    },

    imagine: { pic: { t: 'pic', req: true }, button: { t: 'words', max: 40 }, to: { t: 'link' } },
  };
  const BLOCK_TYPES = Object.keys(BLOCKS);

  function blocksBad(val, at, most) {
    if (!Array.isArray(val)) return bad(at, 'not-a-list');
    if (most != null && val.length > most) return bad(at, 'too-many');
    for (let i = 0; i < val.length; i++) {
      const one = val[i], where = at + '[' + i + ']';
      if (!isObj(one)) return bad(where, 'not-an-object');

      if (typeof one.kind !== 'string' || !BLOCKS[one.kind]) return bad(path(where, 'kind'), 'unknown-block');
      const rest = {};
      for (const k of Object.keys(one)) if (k !== 'kind') rest[k] = one[k];
      const why = objBad(BLOCKS[one.kind], rest, where);
      if (why) return why;
    }
    return null;
  }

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

  function fieldsOf(kind, lang) {
    const known = SHAPES[kind];
    if (!known) return [];
    const l = known.shape[lang] || {};
    const b = known.shape.both || {};
    return Object.keys(b).concat(Object.keys(l)).map((k) => ({ key: k, spec: l[k] || b[k] }));
  }

  const blank = () => ({ both: {}, en: {}, ar: {} });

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

        title: { t: 'words', label: 'العنوان في التاب', max: 120 },
        name: { t: 'words', label: 'الاسم', max: 80 },
        seo_description: { t: 'words', label: 'وصف جوجل', max: 300 },
        blocks: { t: 'blocks', label: 'البلوكات', max: 40 },
      },
    },
  };

  const PIXEL = {
    meta: /^[0-9]{10,20}$/,
    tiktok: /^[A-Z0-9]{15,30}$/,
    ga4: /^G-[A-Z0-9]{6,12}$/,
    ads: /^AW-[0-9]{6,12}$/,
    clarity: /^[a-z0-9]{6,14}$/,
  };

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
