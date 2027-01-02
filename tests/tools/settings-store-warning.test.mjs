// SF-025 · rule 1-و: reading the store's platform before `ensure()` answers the default `woo` — and that used to pick the wrong
// function silently (the product page called woo-sync on a platform with no WooCommerce). Now it says so, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** The settings adapter in a bare window: enough of one for the platform read, and nothing else. */
function settingsInWindow() {
  const warnings = [];
  const win = {
    console: { warn: (m) => warnings.push(String(m)) },
    addEventListener: () => {},
    dispatchEvent: () => {},
  };
  const ctx = vm.createContext({
    window: win,
    document: { addEventListener: () => {}, dispatchEvent: () => {} },
    console: { warn: (m) => warnings.push(String(m)) },
    setTimeout,
    Promise,
    JSON,
    Date,
    Math,
    Number,
    String,
    Object,
    Array,
    Set,
    Map,
    Intl,
    Error,
    RegExp,
  });
  vm.runInContext(readFileSync(new URL('../../app/js/adapter/settings.js', import.meta.url), 'utf8'), ctx);
  return { IB: win.IBSettings, warnings };
}

test('1-و the platform read before the settings are loaded says so, once, and answers the default', () => {
  const { IB, warnings } = settingsInWindow();
  assert.equal(IB.store().platform, 'woo', 'before the read, the platform is the default');
  assert.equal(warnings.length, 1, 'the read is loud the first time');
  assert.match(warnings[0], /before ensure\(\)/);
  IB.store();
  IB.store();
  assert.equal(warnings.length, 1, 'and quiet afterwards: one line per session, not one per call');
});

test('1-و after the read the platform is the row’s, and nothing is said', () => {
  const { IB, warnings } = settingsInWindow();
  IB.data.loaded = true;
  IB.data.sections = { store: { platform: 'system' } };
  assert.equal(IB.store().platform, 'system');
  assert.deepEqual(warnings, []);
});

test('1-و the menu flag is not loud: the shell renders before the settings land', () => {
  // 28-app.js reads IBSettings.single() at boot (accTabs / reportTabs / mlogTabs), before ensure() resolves. The makers' tabs
  // appear for a moment and the ib:settings event takes them away — a warning on every boot would be noise, not a guard.
  const { IB, warnings } = settingsInWindow();
  assert.equal(IB.single(), false, 'before the read, single-seller mode is off');
  assert.deepEqual(warnings, []);
  IB.data.loaded = true;
  IB.data.sections = { store: { mode: 'single' } };
  assert.equal(IB.single(), true);
  assert.deepEqual(warnings, []);
});
