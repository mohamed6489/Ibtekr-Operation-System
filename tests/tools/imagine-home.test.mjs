import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// The first page's model (app/js/pages/imagine/home.js — what the panel writes and the page draws) against what the server takes
// (imagine_home_ok in 0303): the same sections, the same longest texts, the same number of banners and of designs put first, the same colours.
const win = {}; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/home.js', import.meta.url), 'utf8'), { window: win });
const H = win.IBImagineHome; const plain = (o) => JSON.parse(JSON.stringify(o));
const sql = readFileSync(new URL('../../supabase/migrations/0303_imagine_home.sql', import.meta.url), 'utf8');
const fn = sql.slice(sql.indexOf('function public.imagine_home_ok'), sql.indexOf('function public.imagine_site_ok'));
const max = (path) => Number((fn.match(new RegExp("imagine_text_ok\\(" + path + ", (\\d+)\\)")) || [])[1]);

test('the sections, the banners and the designs put first are the server\'s', () => {
  assert.deepEqual(plain(H.KEYS), ['hero', 'tiers', 'how', 'rooms', 'designs']);
  assert.ok(fn.includes("in ('hero', 'tiers', 'how', 'rooms', 'designs')"));
  assert.equal(H.BANNERS_MAX, Number(fn.match(/'banners'\) > (\d+)/)[1]));
  assert.equal(H.FIRST_MAX, Number(fn.match(/'first'\) > (\d+)/)[1]));
  assert.deepEqual(plain(H.TONES), [...fn.match(/'tone', 'green'\) not in \(([^)]*)\)/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
  assert.equal(H.HOME0.how.steps.length, Number(fn.match(/'steps'\) <> (\d+)/)[1]));
});

test('no text the panel lets in is longer than the server takes', () => {
  const M = H.MAX;
  for (const k of ['eyebrow', 'title', 'title2', 'lead']) assert.equal(M.hero[k], max("s -> '" + k + "'") && Number(fn.match(new RegExp("s \\? '" + k + "' and not public\\.imagine_text_ok\\(s -> '" + k + "', (\\d+)\\)"))[1]), 'hero.' + k);
  assert.equal(M.hero.cta, Number(sql.match(/imagine_text_ok\(p -> 'text', (\d+)\)/)[1]));
  const steps = fn.match(/'title', (\d+)\)\) or \(x \? 'text' and not public\.imagine_text_ok\(x -> 'text', (\d+)\)\) then return false; end if;\s+end loop;\s+end if;\s+if p \? 'rooms'/);
  assert.deepEqual([M.how.title, M.how.text], [Number(steps[1]), Number(steps[2])]);
  assert.equal(M.rooms.name, Number(fn.match(/x -> 'name', (\d+)/)[1]));
  const ban = fn.slice(0, fn.indexOf('-- the order and the hidden ones'));
  for (const k of ['title', 'text', 'cta']) assert.equal(M.banner[k], Number(ban.match(new RegExp("x -> '" + k + "', (\\d+)"))[1]), 'banner.' + k);
  for (const sec of ['tiers', 'rooms', 'designs']) {
    const part = fn.slice(fn.indexOf("if p ? '" + sec + "' then")); assert.equal(M[sec].title, Number(part.match(/s -> 'title', (\d+)/)[1]), sec + '.title');
    if (sec !== 'tiers') assert.equal(M[sec].sub, Number(part.match(/s -> 'sub', (\d+)/)[1]), sec + '.sub');
  }
  // and the original's own words fit too
  const D = H.HOME0; for (const l of ['ar', 'en']) {
    for (const k of ['eyebrow', 'title2', 'lead']) assert.ok(D.hero[k][l].length <= M.hero[k]);
    for (const c of ['cta1', 'cta2']) assert.ok(D.hero[c].text[l].length <= M.hero.cta);
    for (const s of D.how.steps) assert.ok(s.title[l].length <= M.how.title && s.text[l].length <= M.how.text);
  }
});

test('only what the team changed is kept, and it comes back as it was', () => {
  assert.deepEqual(plain(H.diff(H.of({}))), {});
  const full = H.of({}); full.hero.title2.ar = 'أوضتك في دقيقة'; full.hero.cta2.on = false; full.order = ['designs', ...full.order.filter((k) => k !== 'designs')]; full.off = ['how'];
  full.banners.push({ id: 'b1', title: { ar: 'بانر ', en: '' }, text: { ar: '', en: '' }, cta: { ar: 'روح', en: '' }, to: 'designs', img: null, tone: 'gold' }); full.order.push('banner:b1');
  const kept = plain(H.diff(full));
  assert.deepEqual(kept, { order: ['designs', 'hero', 'tiers', 'how', 'rooms', 'banner:b1'], off: ['how'], hero: { title2: { ar: 'أوضتك في دقيقة' }, cta2: { on: false } }, banners: [{ id: 'b1', title: { ar: 'بانر', en: '' }, cta: { ar: 'روح', en: '' }, to: 'designs', tone: 'gold' }] });
  const back = H.of(kept); assert.equal(back.hero.title2.en, H.HOME0.hero.title2.en); assert.deepEqual(plain(back.order), plain(full.order)); assert.deepEqual(plain(H.diff(back)), kept);
});
