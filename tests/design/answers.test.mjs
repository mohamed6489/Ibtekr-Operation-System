// «أسئلة»: the answers on what they are printed on (design/js/answers.js) — one under the other, all of them in sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isLong, layAnswers, objOf } from '../../design/js/answers.js';
import { textPlan } from '../../design/js/render.js';
import { cleanDoc } from '../../supabase/functions/_shared/design-doc.js';

const PAGE = { w: 148, h: 210 }, STYLE = { name: 'aref-ruqaa', font: 'cairo', colour: '#005642', safe: 3 };
const name = { key: 'who', kind: 'text', max: 20, t: 'سارة' }, line = (i, t = 'المعادي') => ({ key: 'more_' + i, kind: 'text', max: 20, t }), story = { key: 'say', kind: 'text', max: 60, t: 'بنحبك قد البحر وسمكاته وقد السما ونجومها' }, photo = { key: 'pic', kind: 'photo', p: 'x' };
const spans = (objs) => objs.map((o) => { const h = o.k === 'frame' ? o.h : textPlan(o).lines.length * textPlan(o).lead; return [o.y - h / 2, o.y + h / 2]; });

test('the first name is the big one, in the name’s own font; the rest are smaller and in the product’s', () => {
  const [a, b] = layAnswers([name, line(1)], PAGE, STYLE);
  assert.deepEqual([a.f, b.f, a.c], ['aref-ruqaa', 'cairo', '#005642']); assert.ok(a.z > b.z * 1.5);
  // a sentence is never the big one, wherever it comes
  assert.equal(isLong(story), true); assert.deepEqual(layAnswers([story, name], PAGE, STYLE).map((o) => o.f), ['cairo', 'aref-ruqaa']);
});

test('one to seven answers: in their order, never on each other, and every one of them inside the safe line', () => {
  const rows = [photo, name, line(1), line(2), story, line(3, 'الجيزة شارع الهرم'), line(4)];
  for (const area of [PAGE, { w: 230, h: 110 }, { w: 90, h: 90, shape: 'circle' }]) for (let n = 1; n <= rows.length; n += 1) {
    const l = layAnswers(rows.slice(0, n), area, STYLE), at = spans(l); assert.equal(l.length, n);
    at.forEach(([t, b], i) => { assert.ok(t >= 0 && b <= area.h, `${n} on ${area.w}×${area.h}: ${t}…${b}`); if (i) assert.ok(t >= at[i - 1][1] - 0.02, `${n}: ${i} is under ${i - 1}`); });
    for (const o of l) if (o.k === 'text') assert.ok(textPlan(o).widest <= area.w - STYLE.safe * 2 + 0.1, o.t);
  }
});

test('a long answer takes more lines instead of smaller letters, up to five', () => {
  const [one] = layAnswers([{ ...story, t: 'كل سنة وانتي طيبة يا أحلى أم في الدنيا ربنا يخليكي لينا' }], PAGE, STYLE), n = one.t.split('\n').length;
  assert.ok(n > 1 && n <= 5); assert.equal(one.t.replace(/\n/g, ' '), 'كل سنة وانتي طيبة يا أحلى أم في الدنيا ربنا يخليكي لينا');
});

test('a photo is a circle, a place until it comes; a round product has less room', () => {
  const [empty] = layAnswers([{ ...photo, p: '' }], PAGE, STYLE), [full] = layAnswers([photo], PAGE, STYLE);
  assert.deepEqual([empty.k, empty.sh, empty.w === empty.h, 'p' in empty, full.p], ['frame', 'circle', true, false, 'x']);
  assert.ok(layAnswers([name], { w: 100, h: 100, shape: 'circle' }, STYLE)[0].mw < layAnswers([name], { w: 100, h: 100 }, STYLE)[0].mw);
});

test('the customer’s own size is kept until the answer has no room for it', () => {
  const small = layAnswers([{ ...name, z: 6 }], PAGE, STYLE)[0], huge = layAnswers([{ ...name, z: 400 }], PAGE, STYLE)[0];
  assert.equal(small.z, 6); assert.ok(huge.z < 400 && textPlan(huge).widest <= PAGE.w);
});

test('what is laid is a document the server keeps as it is', () => {
  const objs = layAnswers([name, story, line(1)], PAGE, STYLE), kept = cleanDoc({ v: 1, ...PAGE, bg: null, objs }, { area: PAGE, fonts: ['cairo', 'aref-ruqaa'], assets: [] });
  assert.deepEqual(kept.objs.map(({ id, k, t, f, z, x, y, mw }) => ({ id, k, t, f, z, x, y, mw })), objs.map(({ id, k, t, f, z, x, y, mw }) => ({ id, k, t, f, z, x, y, mw })));
  assert.equal(objOf('a_question_with_a_very_long_key'), 'q-a-question-with-a-very'); assert.match(objOf('who'), /^[a-z0-9-]{1,24}$/);
});
