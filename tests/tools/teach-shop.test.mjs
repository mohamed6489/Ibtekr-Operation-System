// «المعلم الذكي» knows the shop (rules T1–T4): every job a member can do on the site has a lesson, the lesson is found
// by the words people say, and every card of the panel is explained in the words of who uses it. The jobs are
// tests/fixtures/shop-lessons.json, the cards tests/fixtures/shop-panel.json; the walk of every lesson on the screen is
// tests/e2e/teacher-tours.spec.mjs, and what the teacher knew before stays in tests/tools/teach-map.test.mjs.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadUmd } from '../helpers/load-umd.mjs';

const page = (name) => loadUmd(new URL(`../../app/js/pages/${name}.js`, import.meta.url));
const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'));

globalThis.IBHowTo = page('how-to');
globalThis.IBTourSteps = page('tour-steps');
globalThis.IBTeachData = page('teach-map-data');
const { IBTourSteps: tours } = globalThis;
const map = page('teach-map');

const LESSONS = fixture('shop-lessons');
const PANEL = fixture('shop-panel');
const LEAST_STEPS = 3; // the page, the place, the thing
/** Words of who wrote the panel: a member who reads one learns nothing. */
const BUILDERS = /SF-\d|\bshop_|\bsf_|noindex|توكن|بصمة|transaction|document|مستند|اللي حزمته|حزمة/i;

test('T2 · every job has a lesson: a name, its steps one by one, and what has happened at the end', () => {
  const poor = Object.keys(LESSONS).filter((id) => {
    const lesson = tours.get(id);
    return !lesson || !lesson.title.startsWith('إزاي') || !lesson.done || lesson.steps.length < LEAST_STEPS;
  });
  assert.deepEqual(poor, []);
});

test('T3 · a lesson is found by the words people say, whichever of them they choose', () => {
  const lost = Object.entries(LESSONS).flatMap(([id, said]) =>
    said.filter((words) => tours.detect(words) !== id).map((words) => `${words} → ${tours.detect(words)}, not ${id}`)
  );
  assert.deepEqual(lost, []);
});

test('T1 · every card of the panel is in the map by its name, in the words of who uses it', () => {
  const cards = PANEL.tabs.flatMap(({ name: tab, cards: all }) => all.map(({ name }) => [PANEL.page, tab, name]));
  const known = new Set(map.entries().map(({ path }) => path.join(' › ')));
  assert.deepEqual(cards.map((path) => path.join(' › ')).filter((path) => !known.has(path)), []);
  const ours = map.entries().filter(({ page: where }) => where === 'shop');
  assert.deepEqual(
    ours.filter(({ text }) => BUILDERS.test(text)).map(({ path, text }) => `${path.join(' › ')}: ${text}`),
    [],
  );
});
