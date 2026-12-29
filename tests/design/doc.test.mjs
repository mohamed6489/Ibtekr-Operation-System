// The customer's document in his browser (design/js/doc.js): what another template brings and what of his comes along, where a picture goes,
// what a size he asks for means, and what is sent to the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../design/js/doc.js';

const AREA = { w: 200, h: 100 };
const frame = (o) => ({ k: 'frame', sh: 'rect', x: 50, y: 50, w: 40, h: 40, a: 0, ...o }), text = (o) => ({ k: 'text', t: 'اسم القالب', f: 'cairo', c: '#005642', z: 10, al: 'center', x: 100, y: 20, a: 0, mw: 100, ...o });
const tpl = (o) => ({ id: 'mug-party', w: 200, h: 100, bg: '#FFF7EF', art: '<rect/>', over: null, objs: [], ...o });
const kinds = (doc) => doc.objs.map((o) => o.k + (o.over ? ':over' : ''));

test('another template: his photos go into its places in their order, and what has no place is off the design', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [frame({ x: 40 }), frame({ x: 160 })] }) }), [a, b] = doc.objs.filter((o) => o.k === 'frame');
  D.setPhoto(doc, a.id, 'one'); D.setPhotoView(doc, a.id, { zm: 2, px: 0.1 }); D.setPhoto(doc, b.id, 'two');
  D.applyTemplate(doc, tpl({ id: 'mug-arch', objs: [frame({ sh: 'arch', x: 100, w: 60, h: 80 })] }));
  const left = doc.objs.filter((o) => o.k === 'frame');
  assert.deepEqual(left.map((o) => [o.p, o.sh, o.zm, o.px, o.py]), [['one', 'arch', 1, 0.5, 0.5]], 'the first photo, seen whole again');
  assert.equal(doc.tpl, 'mug-arch'); assert.equal(doc.objs[0].tpl, 'mug-arch');
});

test('another template: the words he wrote take the place of its own, and the ones the last template brought do not', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [text({ t: 'كل سنة وانت طيب' })] }) });
  const mine = D.addText(doc, { font: 'cairo', text: 'منى' }), second = D.addText(doc, { font: 'cairo', text: 'وكريم' });
  assert.ok(mine && second);
  const own = (o) => o.t !== 'كل سنة وانت طيب';
  D.applyTemplate(doc, tpl({ id: 'mug-name', objs: [text({ t: { ar: 'اسمك', en: 'Your name' }, z: 30, y: 50 })] }), own);
  const said = doc.objs.filter((o) => o.k === 'text');
  assert.deepEqual(said.map((o) => [o.t, o.z]), [['منى', 30], ['وكريم', second.z]], 'the first in the template’s place and size, the second as he left it');
  // without being told which are his, the template's own words are what is there
  assert.deepEqual(D.applyTemplate(D.clone(doc), tpl({ objs: [text({ t: 'صباح الفل' })] })).objs.filter((o) => o.k === 'text').map((o) => o.t), ['صباح الفل']);
});

test('words the team fixed are part of the drawing: his are never written over them, and a line that has no place is his again', () => {
  const doc = D.newDoc({ area: AREA }); D.addText(doc, { font: 'cairo', text: 'منى' }); doc.objs[0].hold = 'pos';
  D.applyTemplate(doc, tpl({ objs: [text({ t: 'مدرسة النور', hold: 'all' })] }), () => true);
  assert.deepEqual(doc.objs.filter((o) => o.k === 'text').map((o) => [o.t, o.hold ?? null]), [['مدرسة النور', 'all'], ['منى', null]]);
});

test('the part of a drawing that is over the photo sits above the places and under the words; the sheet takes its ground', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ over: '<g/>', objs: [frame(), text(), text({ y: 80 })] }) });
  assert.deepEqual(kinds(doc), ['art', 'frame', 'art:over', 'text', 'text']); assert.equal(doc.bg, '#FFF7EF');
  assert.deepEqual(kinds(D.newDoc({ area: AREA, template: tpl({ art: null, over: '<g/>', objs: [frame()] }) })), ['frame', 'art:over']);
});

test('the sheet says which template it was made from, also where the template has no drawing to say it — all the way to the server and back', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ id: 'mug-photo', art: null, objs: [frame()] }) });
  assert.equal(doc.tpl, 'mug-photo'); assert.ok(!doc.objs.some((o) => o.tpl));
  const sent = D.toServer(doc); assert.equal(sent.tpl, 'mug-photo'); assert.equal(D.fromServer(sent, AREA).tpl, 'mug-photo');
  assert.ok(!('tpl' in D.toServer(D.newDoc({ area: AREA })))); assert.ok(!('tpl' in D.applyTemplate(doc, tpl({ id: null }))), 'a drawing with no name takes the last one’s away');
});

test('a template on an area of another size keeps its proportions and sits in the middle', () => {
  const doc = D.newDoc({ area: { w: 100, h: 100 }, template: tpl({ objs: [frame({ x: 0, y: 0, w: 200, h: 100 }), text({ x: 100, y: 50, z: 10, mw: 80 })] }) }), [, f, t] = doc.objs;
  assert.deepEqual([f.x, f.y, f.w, f.h], [0, 25, 100, 50]); assert.deepEqual([t.x, t.y, t.z, t.mw], [50, 50, 5, 40]);
});

test('a start is measured in parts of the place, so one of it is for every size: a circle stays round, and letters never pass the width', () => {
  const start = { id: 'ph-round', part: true, objs: [frame({ sh: 'circle', x: 0.5, y: 0.5, w: 0.78, h: 0.78, square: true }), text({ x: 0.5, y: 0.5, z: 0.4, zw: 0.16, mw: 0.86 })] };
  for (const area of [{ w: 300, h: 100 }, { w: 60, h: 200 }]) {
    const [f, t] = D.newDoc({ area, template: start }).objs, short = Math.min(area.w, area.h);
    assert.deepEqual([f.x, f.y, f.w, f.h], [area.w / 2, area.h / 2, short * 0.78, short * 0.78].map((v) => Math.round(v * 100) / 100));
    assert.equal(t.z, Math.round(Math.min(area.h * 0.4, area.w * 0.16) * 100) / 100); assert.equal(t.mw, Math.round(area.w * 86) / 100);
    assert.ok(!('square' in f) && !('zw' in t), 'how it was measured is not part of the design');
  }
});

test('a picture goes to the place that is picked, else the first empty one, else a place of its own in its own proportions', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [frame({ x: 40 }), frame({ x: 160 }), text()] }) }), [, a, b] = doc.objs;
  assert.equal(D.placePhoto(doc, 'one', { into: b.id }).id, b.id); assert.equal(D.placePhoto(doc, 'two').id, a.id);
  const own = D.placePhoto(doc, 'three', { size: { w: 3000, h: 2000 } });
  assert.deepEqual([own.w, own.h], [72, 48], '36% of the width, in its own proportions'); assert.equal(doc.objs.indexOf(own), 3, 'under the words');
  const tall = D.placePhoto(doc, 'four', { size: { w: 1000, h: 4000 } }); assert.deepEqual([tall.w, tall.h], [17.5, 70], 'and never past 70% of the height');
  // a jigsaw or a memory game has the places it has: a new picture takes the first one's
  const jig = D.newDoc({ area: AREA, template: tpl({ art: null, objs: [frame()] }) }); D.placePhoto(jig, 'one', { fixed: true }); D.placePhoto(jig, 'two', { fixed: true });
  assert.deepEqual(jig.objs.map((o) => o.p), ['two']); assert.equal(D.placePhoto(D.newDoc({ area: AREA }), 'x', { fixed: true }), null);
  // a layer that is hidden is not a place
  doc.objs[1].off = true; assert.notEqual(D.placePhoto(D.clone(doc), 'five', { into: a.id })?.id, a.id);
});

test('a size he asks for is the size it is: the room the template gave the words no longer holds them small — but a name stays in its own place', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [text({ mw: 40 })] }) }), id = doc.objs[1].id, one = () => doc.objs[1];
  D.setText(doc, id, { z: 30, fit: true }); assert.deepEqual([one().z, one().mw], [30, 40]);
  D.setText(doc, id, { t: 'سارة' }); assert.equal(one().mw, 40, 'typing keeps it');
  D.setText(doc, id, { z: 30 }); assert.ok(!('mw' in one()));
  D.setText(doc, id, { mw: 40 }); D.resizeObj(doc, id, 22, 22); assert.deepEqual([one().z, 'mw' in one()], [22, false], 'by its corner too');
  D.setText(doc, id, { z: 5000 }); assert.equal(one().z, 90, 'never past nine tenths of the shorter side');
});

test('words are six lines, each to the product’s own count', () => {
  const doc = D.newDoc({ area: AREA }), o = D.addText(doc, { font: 'cairo' });
  D.setText(doc, o.id, { t: Array.from({ length: 9 }, () => 'x'.repeat(80)).join('\n') }); assert.deepEqual(o.t.split('\n').map((l) => l.length), Array(6).fill(60));
  D.setText(doc, o.id, { t: 'سارة', max: 2 }); assert.equal(o.t, 'سا');
});

test('the same design on other proportions: everything keeps its part of the sheet, and the words their weight on it', () => {
  const doc = { v: 1, w: 300, h: 400, bg: '#FFFFFF', tpl: 'canvas-cv-full', objs: [{ id: 'f1', ...frame({ x: 150, y: 100, w: 300, h: 200 }) }, { id: 't1', ...text({ x: 75, y: 300, z: 30, mw: 150 }) }] }, to = D.scaled(doc, { w: 400, h: 300 });
  assert.deepEqual([to.w, to.h, to.tpl, to.bg], [400, 300, 'canvas-cv-full', '#FFFFFF']);
  const [f, t] = to.objs; assert.deepEqual([f.x, f.y, f.w, f.h], [200, 75, 400, 150]); assert.deepEqual([t.x, t.y, t.z, t.mw], [100, 225, 22.5, 200]);
  assert.equal(doc.objs[0].x, 150, 'the first one is left as it was');
});

test('a copy is the customer’s own, whatever the template says of the first; a picture of the team’s keeps its proportions', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [text({ hold: 'pos' })] }) }), copy = D.duplicateObj(doc, doc.objs[1].id);
  assert.ok(!('hold' in copy)); assert.deepEqual([copy.x, copy.y], [104, 24]); assert.equal(doc.objs[1].hold, 'pos');
  D.resizeObj(doc, doc.objs[0].id, 300, 20, true); assert.deepEqual([doc.objs[0].w, doc.objs[0].h], [300, 150]);
});

test('what the server is sent: what the template keeps, by its two words alone, and never a mark of the page’s own', () => {
  const doc = D.newDoc({ area: AREA, template: tpl({ objs: [frame({ hold: 'pos' }), text({ hold: 'all' }), text({ hold: 'x' }), frame({ hold: 'all' })] }) });
  assert.deepEqual(D.toServer(doc).objs.map((o) => o.hold ?? null), [null, 'pos', 'all', null, null]);
  D.toggleHidden(doc, doc.objs[1].id); assert.equal(D.toServer(doc).objs[1].off, true); D.toggleHidden(doc, doc.objs[1].id); assert.ok(!('off' in D.toServer(doc).objs[1]));
});

test('one edit is one step, and a press that changes nothing is none', () => {
  const h = new D.History({ n: 0 }); h.edit({ n: 1 }); h.edit({ n: 2 }); h.end(); assert.equal(h.push({ n: 2 }), false); assert.equal(h.push({ n: 3 }), true);
  h.undo(); assert.deepEqual(h.doc, { n: 2 }); h.undo(); assert.deepEqual(h.doc, { n: 0 }); assert.equal(h.canUndo, false);
  h.redo(); h.replace({ n: 9 }); assert.deepEqual(h.doc, { n: 9 }); assert.equal(h.canRedo, true, 'a step put back as it was keeps the ones after it');
});
