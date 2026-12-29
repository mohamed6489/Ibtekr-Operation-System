import { test } from 'node:test';
// the module runs in its own context (runInNewContext), so its arrays and objects are from another realm: deepEqual, not deepStrictEqual
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Safwat 29 Dec — PW-001 v1 (docs/superpowers/plans/2026-12-29-portal-welcome.md): the makers' portal welcome message. One file
// for the page and the server (the same bytes), the two default texts of §3.3, the substitution, the worst case that must still
// fit cs_messages.text, every way a text can be wrong, and the drawer's line and its closed button.
const page = new URL('../../app/js/pages/portal-welcome.js', import.meta.url);
const server = new URL('../../supabase/functions/_shared/portal-welcome.js', import.meta.url);
const src = readFileSync(page, 'utf8');
const G = {}; G.globalThis = G; runInNewContext(src, G); const W = G.IBPortalWelcome;

test('the page\'s file and the server\'s are the same file, byte for byte', () => {
  assert.equal(src, readFileSync(server, 'utf8'));
  assert.ok(Object.isFrozen(W), 'the api is frozen');
});

test('the two default texts are valid, carry the password and the link, and never name the company (C6)', () => {
  for (const k of ['new', 'reset']) {
    const t = W.DEFAULTS[k];
    assert.ok(W.valid(t), k + ' is valid');
    assert.deepEqual(W.missing(t), [], k + ' has the password and the link');
    for (const word of ['ابتكر', 'إبتكر', 'ibtekr', 'Ibtekr']) assert.ok(!t.includes(word), k + ' names no company: ' + word);
  }
  assert.deepEqual(W.KINDS, ['new', 'reset']);
  assert.deepEqual(W.KIND_LABEL, { new: 'حساب جديد', reset: 'باسورد جديد' });
  assert.equal(W.MAX, 500);
  assert.equal(W.REPEAT, 2);
  assert.deepEqual(W.VARS.map((v) => v.key), ['المبتكر', 'اسم_الشركة', 'لينك_البوابة', 'اسم_المستخدم', 'الإيميل', 'الباسورد']);
});

test('render: every variable filled, a line whose variables are all empty gone, a line with no variable kept, tags out', () => {
  const text = 'أهلًا {المبتكر}\nالإيميل: {الإيميل}\nاللينك: {لينك_البوابة}\nكلام ثابت';
  const out = W.render(text, { 'المبتكر': '<b>محمد</b>', 'الإيميل': '', 'لينك_البوابة': 'https://portal.test' });
  assert.equal(out, 'أهلًا bمحمد/b\nاللينك: https://portal.test\nكلام ثابت');
  assert.equal(W.render('اسم: {المبتكر}', { 'المبتكر': '  سارة  ' }), 'اسم: سارة', 'values are trimmed');
  assert.equal(W.render('أ\n\n\n\nب', {}), 'أ\n\nب', 'three blank lines become two');
});

test('the worst case the server can receive still fits cs_messages.text (4000)', () => {
  const long = {
    'المبتكر': 'م'.repeat(120), 'اسم_الشركة': 'ش'.repeat(80), 'لينك_البوابة': 'https://p.test/' + 'x'.repeat(84),
    'اسم_المستخدم': 'u'.repeat(30), 'الإيميل': 'e'.repeat(112) + '@x.co', 'الباسورد': 'P'.repeat(128),
  };
  const text = ('{المبتكر}{اسم_الشركة}{لينك_البوابة}{اسم_المستخدم}{الإيميل}{الباسورد}\n').repeat(2).padEnd(500, 'ك').slice(0, 500);
  assert.equal(text.length, 500);
  assert.ok(W.valid(text), 'the worst case is a valid text');
  assert.ok(W.render(text, long).length < 4000, 'still inside the column');
});

test('problems: each way a text can be wrong, and a brace left on its own', () => {
  const p = (t) => W.problems(t);
  assert.equal(p('').empty, true);
  assert.equal(p('   ').empty, true);
  assert.equal(p('x'.repeat(501)).long, true);
  assert.equal(p('a <b>').angle, true);
  assert.deepEqual(p('{غلط}').unknown, ['غلط']);
  assert.deepEqual(p('{المبتكر} {غلط} {غلط٢}').unknown, ['غلط', 'غلط٢'], 'each unknown name once');
  assert.equal(p('{المبتكر').brace, true, 'a brace alone');
  assert.equal(p('المبتكر}').brace, true);
  assert.deepEqual(p('{الباسورد}{الباسورد}{الباسورد}').repeated, ['الباسورد'], 'three times is too many');
  assert.deepEqual(p('{الباسورد}{الباسورد}').repeated, [], 'twice is allowed');
  assert.equal(W.valid('{المبتكر}{الباسورد}{الباسورد}'), true);
  assert.equal(W.valid('{الباسورد}{الباسورد}{الباسورد}'), false);
  assert.deepEqual(W.missing('أهلًا {المبتكر}'), ['الباسورد', 'لينك_البوابة']);
  assert.deepEqual(W.missing('{لينك_البوابة} {الباسورد}'), []);
});

test('config: the stored text over the default, the switch on unless it was turned off, custom when a text is stored', () => {
  const c = W.config({ reset: { on: false, text: 'نص' } });
  assert.deepEqual(c.new, { on: true, text: W.DEFAULTS.new, custom: false });
  assert.deepEqual(c.reset, { on: false, text: 'نص', custom: true });
  assert.deepEqual(W.config(null).new, { on: true, text: W.DEFAULTS.new, custom: false });
  assert.equal(W.config({ new: { on: true, text: null } }).new.custom, false, 'a null text is the default');
});

test('kindFor, stateOf, marked, blockOf: every state the drawer and the button can be in', () => {
  assert.equal(W.kindFor(null), 'new');
  assert.equal(W.kindFor('2026-12-01T10:00:00Z'), 'reset');
  assert.deepEqual(W.stateOf({ due: 'new' }), { code: 'due', kind: 'new' });
  assert.deepEqual(W.stateOf({ due: 'reset', result: 'capped' }), { code: 'capped', kind: 'reset' });
  assert.deepEqual(W.stateOf({ result: 'sent', kind: 'new' }), { code: 'sent', kind: 'new' });
  assert.deepEqual(W.stateOf({}), { code: 'none', kind: null });
  assert.deepEqual(W.stateOf({ result: 'weird' }), { code: 'weird', kind: null }, 'an unknown code is said, not swallowed');
  assert.equal(W.marked({ due: 'new' }), true);
  assert.equal(W.marked({ at: '2026-12-29T10:00:00Z', result: 'sent', passwordSetAt: '2026-12-29T09:00:00Z' }), true);
  assert.equal(W.marked({ at: '2026-12-29T08:00:00Z', result: 'sent', passwordSetAt: '2026-12-29T09:00:00Z' }), false, 'an older message is not this password');
  assert.equal(W.marked({}), false);
  assert.equal(W.blockOf({ hasPassword: true, phone: '01001234567' }), null, 'a password and a phone and nothing else = the button is open');
  assert.equal(W.blockOf({ hasPassword: true }), 'no_phone', 'a password but no phone is blocked');
  assert.equal(W.blockOf({}), 'no_password', 'no password yet is the first thing said');
  assert.equal(W.blockOf({ ownPassword: true }), 'own');
  assert.equal(W.blockOf({ status: 'disabled' }), 'disabled');
  assert.equal(W.blockOf({ hasPassword: false }), 'no_password');
  assert.equal(W.blockOf({ hasPassword: true, phone: '  ' }), 'no_phone');
  assert.equal(W.blockOf({ hasPassword: true, phone: '0100', due: 'new' }), 'pending');
  assert.equal(W.blockOf({ ownPassword: true, status: 'disabled' }), 'own', 'the first reason is the one said');
  for (const code of ['own', 'disabled', 'no_password', 'no_phone', 'pending', 'too_soon']) assert.ok(W.BLOCK[code], code + ' has its words');
  for (const code of ['due', 'capped', 'queued', 'sent', 'failed', 'no_phone', 'not_linked', 'no_password', 'disabled', 'none']) assert.ok(W.labelOf(code, 'new'), code + ' has its words');
  assert.match(W.labelOf('sent', 'reset'), /الباسورد الجديد/);
  assert.match(W.labelOf('sent', 'new'), /الحساب الجديد/);
});
