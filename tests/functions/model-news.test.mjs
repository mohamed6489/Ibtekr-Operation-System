import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seenWith, newsOf, OLD, NEW_DAYS } from '../../supabase/functions/_shared/model-news.js';

// docs/superpowers/plans/2026-12-23-ai-models-live.md decision 1: a model is «جديد» a week from the day its platform's list first had it.
test('the first reading of a platform marks nothing new; a later one marks what it had not seen, the rest keep their day', () => {
  const a = seenWith(null, ['m1', 'm2'], '2026-12-23T10:00:00.000Z');
  assert.deepEqual(a, { m1: OLD, m2: OLD });
  const b = seenWith(a, ['m1', 'm2', 'm3'], '2026-12-24T10:00:00.000Z');
  assert.deepEqual(b, { m1: OLD, m2: OLD, m3: '2026-12-24T10:00:00.000Z' });
  // a model gone from the list leaves the map
  assert.deepEqual(seenWith(b, ['m1', 'm3'], '2026-12-25T10:00:00.000Z'), { m1: OLD, m3: '2026-12-24T10:00:00.000Z' });
  assert.deepEqual(seenWith(b, ['', 7, null], 'x'), {});
});

test('new for a week from the day it was first seen', () => {
  const first = { m1: OLD, m3: '2026-12-24T10:00:00.000Z' };
  assert.equal(NEW_DAYS, 7);
  assert.deepEqual(newsOf(first, '2026-12-24T10:00:00.000Z'), ['m3']);
  assert.deepEqual(newsOf(first, '2026-12-31T09:59:59.000Z'), ['m3']);
  assert.deepEqual(newsOf(first, '2026-12-31T10:00:00.000Z'), []);
  assert.deepEqual(newsOf(null, '2026-12-24T10:00:00.000Z'), []);
  assert.deepEqual(newsOf(first, 'not a date'), []);
});
