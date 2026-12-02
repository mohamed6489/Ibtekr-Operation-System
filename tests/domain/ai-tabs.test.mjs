import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';

// the header assistant's tabs (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-ai-tabs.md): the pure rules of app/js/pages/ai-tabs.js
const T = loadUmd(new URL('../../app/js/pages/ai-tabs.js', import.meta.url));

test('the tabs: «المدير العام» first and once, then the member\'s assistants in the page\'s order, each once; a bad id is left out', () => {
  const tabs = T.tabsOf([{ id: 'manager', name: 'المدير العام', icon: 'sliders' }, { id: 'buyer', name: 'الميديا باير الذكي', icon: 'chart' }, { id: 'stock', name: 'التشغيل الذكي', icon: 'truck' },
    { id: 'buyer', name: 'نسخة تانية' }, { id: 'Bad Id', name: 'x' }, { id: 'teacher', name: 'المعلم الذكي' }, null]);
  assert.deepEqual(tabs.map((t) => t.id), ['manager', 'buyer', 'stock', 'teacher']);
  assert.equal(tabs[0].name, 'المدير العام');
  assert.equal(tabs[3].icon, 'sparkle', 'an assistant with no icon of its own');
  assert.deepEqual(T.tabsOf(null).map((t) => t.id), ['manager'], 'the list not read yet: the manager alone');
  assert.equal(T.MANAGER, 'manager'); assert.equal(T.PREF, 'ai.last');
});

test('the tab to open on: the one wanted while the member still has it, else the manager; on «الذكاء الاصطناعي» itself always the manager', () => {
  const tabs = T.tabsOf([{ id: 'dev', name: 'المبرمج الذكي' }]);
  assert.equal(T.pick('dev', tabs, 'orders'), 'dev');
  assert.equal(T.pick('designer', tabs, 'orders'), 'manager', 'not one of his (any more)');
  assert.equal(T.pick('', tabs, 'orders'), 'manager');
  assert.equal(T.pick('dev', tabs, 'ai'), 'manager', 'the page is the chat there');
  assert.equal(T.pick('manager', tabs, 'orders'), 'manager');
});

test('«كبّر بالعرض»: under the top bar and centred over the page\'s own area, never past the window', () => {
  assert.deepEqual(T.wideBox(1440, 900, { left: 0, right: 1232, bottom: 56 }), { left: 26, top: 64, width: 1180, height: 820 });
  assert.deepEqual(T.wideBox(1024, 700, { left: 0, right: 816, bottom: 56 }), { left: 16, top: 64, width: 784, height: 620 });
  const b = T.wideBox(1440, 900); assert.equal(b.top, 16); assert.equal(b.left + b.width <= 1440, true); assert.equal(b.left, 130);
  const tiny = T.wideBox(300, 300, { left: 0, right: 300, bottom: 56 }); assert.equal(tiny.width, 320, 'never under its smallest'); assert.equal(tiny.height, 320);
});

test('the keys along the strip (RTL): the right arrow is the tab before, the left the next — round; Home / End the ends', () => {
  const ids = ['manager', 'buyer', 'designer'];
  assert.equal(T.stepTab(ids, 'manager', 'ArrowLeft'), 'buyer');
  assert.equal(T.stepTab(ids, 'manager', 'ArrowRight'), 'designer');
  assert.equal(T.stepTab(ids, 'designer', 'ArrowLeft'), 'manager');
  assert.equal(T.stepTab(ids, 'buyer', 'Home'), 'manager');
  assert.equal(T.stepTab(ids, 'buyer', 'End'), 'designer');
  assert.equal(T.stepTab(ids, 'gone', 'ArrowLeft'), 'gone');
  assert.equal(T.stepTab(ids, 'buyer', 'Enter'), 'buyer');
});
