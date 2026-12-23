/* «تخيّل مع ابتكر» — the starting looks (decision 18 in docs/superpowers/plans/2026-12-23-imagine.md — صفوت «موافق انشر وولّد»).
   The prototype's 12 rooms (the Artifact «تخيّل مع ابتكر», data.json) on pieces the site sells today: on 23 Dec 15 of the prototype's
   pieces were gone from the site (9 of them a room's main piece) — each swapped for a live piece of the same kind (the Zana sofas, beds
   and armchairs, the rattan coffee tables, the dining table, the outdoor sets, the crib, the swing), and the descriptions with it; one
   draft frame was left out. The items are in order: the first five are the ones the room picture is made from (the hero first).
   The panel's overview offers them while the library has no looks (IBImagineAdmin.seed — panel.js): saved as drafts, their pictures
   priced once by the system's tool, then made one by one and each look published when its picture is in. */
(function () {
  'use strict';
  const look = (key, room, styles, colors, light, hero, items, title, desc) => Object.freeze({
    key, room, styles: Object.freeze(styles), colors: Object.freeze(colors), light, hero,
    items: Object.freeze(items.map(([id, qty]) => Object.freeze({ id, qty: qty || 1 }))), title: Object.freeze(title), desc: Object.freeze(desc),
  });
  const LOOKS = Object.freeze([
    look('r-living-boho', 'living', ['boho', 'natural'], ['warm'], 'macrame', 160246,
      [[160246], [170491], [132414], [181877], [133025], [179215], [132124, 2], [125090]],
      { ar: 'صالة بوهو دافية', en: 'Warm boho living room' },
      { ar: 'صالة مريحة متبنية حوالين كنبة خشب بظهر قش مجدول، قدامها طاولة قهوة خيزران دايرية وسجادة حلفا دائرية. النجفة المكرمية بالشراشيب بتدي ضوء دافي، والمكرمية على الحيطة وعلاقات النباتات بيكمّلوا إحساس الشغل اليدوي.',
        en: 'A cosy living room built around a wooden sofa with woven cane panels, a round rattan coffee table and a round halfa rug. The tasselled macrame chandelier casts warm light, while wall macrame and plant hangers complete the handmade feel.' }),
    look('r-living-minimal', 'living', ['modern', 'minimal'], ['light'], 'floor', 165226,
      [[165226], [160203], [170496], [128678], [142050], [131779], [138298, 2]],
      { ar: 'صالة فاتحة وبسيطة', en: 'Light minimal living room' },
      { ar: 'ألوان فاتحة وخطوط هادية: كنبة سرير خشب بجوانب قش ومرتبة زيتوني، وحدة تلفزيون خشب وراتان، وأباجورة أرضية مكرمية بتنوّر الركن. طقم حائط بوهو بسيط بيدي لمسة من غير زحمة.',
        en: 'Light tones and calm lines: a wooden daybed sofa with cane sides and an olive cushion, a wood-and-rattan TV unit and a macrame floor lamp lighting the corner. A simple boho wall set adds texture without clutter.' }),
    look('r-living-heritage', 'living', ['rustic', 'heritage'], ['warm'], 'wood', 160238,
      [[160238, 2], [170488], [179213], [137010], [180533], [143715], [151101], [167206, 2]],
      { ar: 'صالة مصرية تراثية', en: 'Egyptian heritage living room' },
      { ar: 'روح مصرية بخامات طبيعية: كرسيين خشب بظهر قش ومساند، طاولة قهوة خيزران، طاولة جانبية نحتية من الخشب، ونجفة خشب زيتون. برواز البردي ومراية الكف التراثية بيحكوا حكاية المكان.',
        en: 'An Egyptian spirit in natural materials: a pair of wooden armchairs with cane backs and bolsters, a rattan coffee table, a sculptural wooden side table and an olive-wood chandelier. A papyrus frame and a heritage hand mirror tell the story of the place.' }),
    look('r-bed-natural', 'bedroom', ['natural', 'boho'], ['light'], 'wall', 164477,
      [[164477], [164465, 2], [160215], [160255], [136154], [179986]],
      { ar: 'أوضة نوم خيزران هادية', en: 'Calm rattan bedroom' },
      { ar: 'سرير خشب بظهر قش مقوّس مع كومودينو خيزران على الجنبين، وأبليكات فايبرجلاس بضوء ناعم. المراية الأرضية المقوسة والتسريحة بمرايتها الدايرة بيخلّوا الأوضة متكاملة.',
        en: 'A wooden bed with an arched cane headboard flanked by rattan nightstands, with soft fibreglass wall lights. An arched floor mirror and a vanity with a round mirror complete the room.' }),
    look('r-bed-classic', 'bedroom', ['classic', 'boho'], ['warm'], 'macrame', 164479,
      [[164479], [164482], [133564], [181877], [142569]],
      { ar: 'أوضة نوم خيزران دافية', en: 'Warm rattan bedroom' },
      { ar: 'سرير خيزران بظهر صدفة كبير في نص الأوضة، وجنبه كومودينو خشب بدرج. نجفة مكرمية بالشراشيب فوق السرير، وسجادة صوف ملونة على الأرض، وطقم حائط بوهو على الحيطة الجانبية بيكمّل الدفا.',
        en: 'A large shell-back rattan bed at the centre of the room with a wooden nightstand beside it. A tasselled macrame chandelier hangs above the bed, a colourful wool rug warms the floor, and a boho wall set completes the side wall.' }),
    look('r-dining-boho', 'dining', ['boho', 'natural'], ['warm'], 'macrame', 179126,
      [[179126], [173594, 4], [181883], [176920], [142569], [136509], [127184]],
      { ar: 'سفرة بوهو للعزومات', en: 'Boho dining for gatherings' },
      { ar: 'سفرة خيزران لـ٤ أشخاص: ترابيزة دايرية برجل خيزران و٤ كراسي خيزران تحت نجفة مكرمية شبكية، رانر مكرمية على الترابيزة وصينية خشب للتقديم. طقم الحيطة بيكمّل الركن.',
        en: 'A rattan dining corner for four: a round table on a woven rattan base and four rattan chairs under a lattice macrame chandelier, with a macrame runner and a wooden serving tray. A boho wall set completes the corner.' }),
    look('r-dining-modern', 'dining', ['modern', 'minimal'], ['light'], 'wood', 171233,
      [[171233, 4], [179126], [180534], [126590], [177210], [136533]],
      { ar: 'سفرة حديثة فاتحة', en: 'Light modern dining' },
      { ar: 'سفرة بخطوط بسيطة: ترابيزة دايرية خشب برجل خيزران و٤ كراسي مجدولة برجل معدن سودا، دلاية خشب بيضاوية، ورانر مكرمية أبيض. مراية خيزران بتوسّع المكان.',
        en: 'A dining corner with clean lines: a round wooden table on a rattan base and four woven chairs on black metal legs, an oval wooden pendant and a white macrame runner. A rattan mirror opens up the space.' }),
    look('r-outdoor-garden', 'outdoor', ['boho', 'natural'], ['light'], 'natural', 146928,
      [[146928], [158396], [136152], [131033], [88770]],
      { ar: 'جنينة للاسترخاء', en: 'Relaxed garden corner' },
      { ar: 'طقم آوت دور كامل (كنبة وكرسيين وترابيزة) مع كرسي هاموك مكرمية للقراية، وسجادة صوف وعلاقة نباتات. فانوس المكرمية بينوّر بالليل.',
        en: 'A full outdoor set (a sofa, two chairs and a table) with a macrame hammock chair for reading, a wool rug and a plant hanger. The macrame lantern lights it up at night.' }),
    look('r-outdoor-terrace', 'outdoor', ['modern'], ['warm'], 'natural', 175798,
      [[175798], [146842], [128688], [147946]],
      { ar: 'تراس بمرجيحة', en: 'Terrace with a swing' },
      { ar: 'تراس دافي فيه طقم ٤ كراسي وترابيزة، ومرجيحة خشب بحبال مكرمية، وحامل نباتات خشب وأباجورة أرضية.',
        en: 'A warm terrace with a set of four chairs and a table, a wooden swing on macrame ropes, a wooden plant stand and a floor lamp.' }),
    look('r-kids', 'kids', ['natural', 'boho'], ['light'], 'natural', 170458,
      [[170458], [170423], [132665], [149455], [126520], [149449], [131039]],
      { ar: 'أوضة بيبي ناعمة', en: 'Soft nursery' },
      { ar: 'سرير أطفال خيزران وحصان هزاز، دبدوب وأرنوبة كروشيه معمولين بالإيد، ورف مكرمية للحاجات الصغيرة وصائد أحلام فوق السرير.',
        en: 'A rattan crib and rocking horse, a hand-crocheted bear and bunny, a macrame shelf for small things and a dream catcher above the crib.' }),
    look('r-entry-boho', 'entry', ['boho', 'rustic'], ['warm'], 'wall', 179214,
      [[179214], [148118], [179992], [133574], [94116], [97418]],
      { ar: 'مدخل بوهو مرحّب', en: 'Welcoming boho entryway' },
      { ar: 'كونسول خشب ومراية خشب طبيعي بوهو، أبليك دائري، ودواسة صوف على الباب. علاقة النباتات بتدي أول انطباع أخضر.',
        en: 'A wooden console with a natural boho mirror, a round wall light and a wool doormat. A plant hanger gives a green first impression.' }),
    look('r-entry-modern', 'entry', ['modern', 'minimal'], ['light'], 'wall', 160272,
      [[160272], [133268], [137660], [131773]],
      { ar: 'مدخل حديث بسيط', en: 'Simple modern entryway' },
      { ar: 'كونسول برفوف، مراية أرضية بيضا مموجة، ودواسة صوف فاتحة مع طقم حائط بسيط.',
        en: 'A shelved console, a wavy white floor mirror, a light wool doormat and a simple wall set.' }),
  ]);
  /** every product id the looks use (the panel asks the site for the ones its shelf does not have) */
  const ids = () => [...new Set(LOOKS.flatMap((L) => L.items.map((i) => i.id)))];
  window.IBImagineSeed = Object.freeze({ LOOKS, ids });
})();
