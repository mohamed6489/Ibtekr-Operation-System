// The shop's look as CSS (brief-SF-038-v1 §2): eight colours, a corner, a badge and a logo — never a free CSS box.
// This file is also supabase/functions/_shared/look-css.js and app/js/pages/store-lib-look-css.js: the same bytes
// (tests/domain/look-css.test.mjs compares all three). The page draws the preview with it, the Worker builds /_sf/look-<hash>.css
// with it, and the SQL side's shop_more_look judges the same colours by the same pairs — a colour that cannot be read is
// refused before it can be published.
(function (root) {
  'use strict';
  // the eight, by the token names the site's CSS already uses (storefront/public/_sf/tokens.<hash>.css)
  const TOKENS = [
    '--color-brand-default',
    '--color-brand-hover',
    '--color-action-default',
    '--color-action-hover',
    '--color-bg-base',
    '--color-bg-tint',
    '--color-text-primary',
    '--color-text-on-brand',
  ];
  // ONE TABLE, ONE PLACE: every pair that is written on what, the number it needs, and whether a look that misses it is
  // refused or only warned about. The day the owner says «خليها 4.5 على الكل», the two `refuse: false` lines below become
  // `true` and every test says what changed. `least` is WCAG AA for body text.
  //   refuse: true  → the look cannot be saved or published (badOf names the field)
  //   refuse: false → the number is measured and shown to the member beside the colour he is setting (warnOf)
  const PAIR_RULES = [
    { on: '--color-text-primary', under: '--color-bg-base', least: 4.5, refuse: true },
    { on: '--color-text-primary', under: '--color-bg-tint', least: 4.5, refuse: true },
    { on: '--color-text-on-brand', under: '--color-brand-default', least: 4.5, refuse: true },
    { on: '--color-text-on-brand', under: '--color-brand-hover', least: 4.5, refuse: true },
    // the gold: the shop ships 2.37 today (off-white words on #c39e57). Refusing it would refuse the owner's own palette,
    // so it is warned about with its number and the decision to move those words to the dark ink stays his.
    { on: '--color-text-on-brand', under: '--color-action-default', least: 4.5, refuse: false },
    { on: '--color-text-on-brand', under: '--color-action-hover', least: 4.5, refuse: false },
  ];
  const PAIRS = PAIR_RULES.filter((r) => r.refuse).map((r) => [r.on, r.under]);
  const RADII = ['sharp', 'soft', 'round', 'pill']; // 0 · 6 · 12 · 999
  const RADIUS_PX = { sharp: 0, soft: 6, round: 12, pill: 999 };
  const BADGES = ['circle', 'rect', 'none'];
  const HEX = /^#[0-9a-fA-F]{6}$/;

  const fieldOf = (token) => token.replace(/^--color-/, '').replace(/-/g, '_'); // --color-bg-base → bg_base

  /** One colour of the look by its token, or '' when the look has not set it. */
  const colorOf = (look, token) => {
    const key = fieldOf(token); // --color-bg-base → bg_base
    // a look reaches here in two shapes: the site's own (flat: sf_site.look) and the panel's document ({ both: {...} })
    const src = look && look.both ? look.both : look;
    const v = src ? (src.colors && src.colors[key] != null ? src.colors[key] : src[key]) : '';
    return typeof v === 'string' ? v : '';
  };

  /** sRGB → relative luminance, the way WCAG means it. */
  function luminance(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    const part = (x) => {
      const c = x / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * part((n >> 16) & 255) + 0.7152 * part((n >> 8) & 255) + 0.0722 * part(n & 255);
  }
  /** How far apart two colours are to read on: 1 (same) to 21 (black on white). */
  function ratio(a, b) {
    if (!HEX.test(String(a)) || !HEX.test(String(b))) return 0;
    const one = luminance(a);
    const two = luminance(b);
    return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
  }

  /** The first thing wrong with a look, by its field: { path, why } or null — the same shape the document's check gives. */
  function badOf(look) {
    const src = look && look.both ? look.both : (look || {});
    const colors = src.colors || src;
    for (const token of TOKENS) {
      const key = fieldOf(token);
      const v = colors[key];
      if (v == null || v === '') return { path: 'colors.' + key, why: 'required' };
      if (!HEX.test(String(v))) return { path: 'colors.' + key, why: 'not-a-color' };
    }
    if (src.radius != null && !RADII.includes(src.radius)) return { path: 'radius', why: 'not-a-choice' };
    if (src.badge != null && !BADGES.includes(src.badge)) return { path: 'badge', why: 'not-a-choice' };
    for (const rule of PAIR_RULES) {
      if (!rule.refuse) continue;
      if (ratio(colorOf(look, rule.on), colorOf(look, rule.under)) < rule.least) {
        return { path: 'colors.' + fieldOf(rule.on), why: 'contrast' };
      }
    }
    return null;
  }

  /** The pairs that are measured but not refused, with their number: [{ on, under, ratio }]. */
  function warnOf(look) {
    return PAIR_RULES.map((rule) => {
      const r = ratio(colorOf(look, rule.on), colorOf(look, rule.under));
      return {
        on: fieldOf(rule.on),
        under: fieldOf(rule.under),
        ratio: Math.round(r * 100) / 100,
        least: rule.least,
        refuse: rule.refuse,
        short: r < rule.least,
      };
    });
  }

  /** The CSS of a look: the eight tokens, the corner, the badge. Built from a list — a value that is not one of ours
   *  cannot reach the file, because only these lines are ever written. */
  function cssOf(look) {
    const radius = RADIUS_PX[look && look.radius] != null ? RADIUS_PX[look.radius] : RADIUS_PX.soft;
    const badge = look && BADGES.includes(look.badge) ? look.badge : 'circle';
    const vars = TOKENS.map((token) =>
      `  ${token}: ${HEX.test(String(colorOf(look, token))) ? colorOf(look, token) : '#000000'};`
    );
    return [
      ':root {',
      ...vars,
      `  --sf-radius: ${radius}px;`,
      '}',
      badge === 'none'
        ? '.sf-badge { display: none; }'
        : `.sf-badge { border-radius: ${badge === 'circle' ? '999px' : '4px'}; }`,
      '',
    ].join('\n');
  }

  /** The file's name: the first twelve of the SHA-256 of the CSS itself, never a counter (brief §2). */
  async function hashOf(css) {
    const bytes = new TextEncoder().encode(String(css));
    const sum = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(sum)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
  }

  root.IBLookCss = {
    TOKENS,
    PAIR_RULES,
    PAIRS,
    RADII,
    RADIUS_PX,
    BADGES,
    HEX,
    fieldOf,
    colorOf,
    ratio,
    badOf,
    warnOf,
    cssOf,
    hashOf,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
