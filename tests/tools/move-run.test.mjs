import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardOf, REFUSED, runStep, STEPS, summaryOf } from '../../tools/storefront/move/run.mjs';
// 43.3 · `run.mjs` بيرفض: ترتيب غلط · خطوة فحصها وقع · قاعدة من غير اسم.
const okLog = async () => ({ result: 'ok' });
const noLog = async () => ({});

test('43.3أ · قاعدة من غير اسم، أو اسم مش مطابق: مفيش تشغيل', async () => {
  assert.equal(
    (await guardOf({ step: 1, dbName: '', envName: 'live', argv: ['--go'], log: okLog })).why,
    REFUSED.dbName,
  );
  assert.equal(
    (await guardOf({ step: 1, dbName: 'trial', envName: 'live', argv: ['--go'], log: okLog })).why,
    REFUSED.dbName,
  );
  assert.equal(
    (await guardOf({ step: 1, dbName: 'live', envName: '', argv: ['--go'], log: okLog })).why,
    REFUSED.dbName,
  );
});

test('43.3ب · ترتيب غلط: الخطوة اللي قبلها مش «ok» في السجل', async () => {
  assert.equal(
    (await guardOf({ step: 2, dbName: 'live', envName: 'live', argv: ['--go'], log: noLog })).why,
    REFUSED.order,
  );
  assert.equal(
    (await guardOf({
      step: 2,
      dbName: 'live',
      envName: 'live',
      argv: ['--go'],
      log: async () => ({ result: 'failed' }),
    })).why,
    REFUSED.order,
  );
  assert.equal((await guardOf({ step: 2, dbName: 'live', envName: 'live', argv: ['--go'], log: okLog })).ok, true);
  assert.equal(
    (await guardOf({ step: 1, dbName: 'live', envName: 'live', argv: ['--go'], log: noLog })).ok,
    true,
    'الخطوة 1 مش محتاجة سجل قبلها',
  );
});

test('43.3ج · من غير --go: dry، ومابيتسجّلش حاجة', async () => {
  const saved = [];
  const r = await runStep({
    step: 1,
    dbName: 'live',
    envName: 'live',
    argv: [],
    log: okLog,
    act: async () => ({ ok: true }),
    save: async (...a) => saved.push(a),
  });
  assert.equal(r.ran, false);
  assert.equal(r.dry, true);
  assert.equal(saved.length, 0);
});

test('43.3د · الفحص اللي وقع بيسجّل failed وبيمنع التنفيذ', async () => {
  const saved = [];
  let acted = false;
  const r = await runStep({
    step: 1,
    dbName: 'live',
    envName: 'live',
    argv: ['--go'],
    log: okLog,
    check: async () => ({ ok: false, note: 'العدد مش مطابق' }),
    act: async () => {
      acted = true;
      return { ok: true };
    },
    save: async (...a) => saved.push(a),
  });
  assert.equal(r.ok, false);
  assert.equal(acted, false, 'التنفيذ مشي والفحص واقع');
  assert.deepEqual(saved[0].slice(0, 2), [1, 'failed']);
});

test('43.3هـ · الخطوات 12 بالترتيب، والملخّص مافيهوش سر ولا بيان زبون', () => {
  assert.equal(STEPS.length, 12);
  assert.deepEqual(STEPS.map((s) => s.n), Array.from({ length: 12 }, (_, i) => i + 1));
  const out = summaryOf([{ step: 1, ran: true, ok: true }, { step: 2, ran: false, why: 'dry' }]);
  assert.ok(out.includes('1: تم'));
  assert.ok(out.includes('2: ماتنفّذش'));
  assert.ok(!/@|\b\d{7,}\b|secret|key=/i.test(out), 'الملخّص فيه سر أو بيان زبون: ' + out);
});
