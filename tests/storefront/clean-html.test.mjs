// SF-011 · the cleaner: the copy the storefront uses is the copy the functions use, byte for byte, and the 25 attacks
// the old site's descriptions are known to carry come out as words and allowed tags only (11.5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanHtml } from '../../storefront/lib/clean-html.js';

const at = (path) => new URL('../../' + path, import.meta.url);
const ALLOWED = /<\/?(p|br|strong|b|em|i|u|ul|ol|li|h2|h3|h4|h5|span|div|blockquote|table|thead|tbody|tr|td|th|a)\b/;

test('the two copies of the cleaner are the same file', () => {
  const one = readFileSync(at('storefront/lib/clean-html.js'), 'utf8');
  const two = readFileSync(at('supabase/functions/_shared/clean-html.js'), 'utf8');
  assert.equal(one, two, 'the functions and the storefront must clean a description the same way');
});

/** The 25 shapes a hostile or broken description comes in: the attack, and the word its text must keep. */
const ATTACKS = [
  ['<script>alert(1)</script>word', 'word'],
  ['<style>p{color:red}</style>word', 'word'],
  ['<template><p>x</p></template>word', 'word'],
  ['<noscript><img src=x onerror=alert(1)></noscript>word', 'word'],
  ['<iframe src="https://elsewhere.test/"></iframe>word', 'word'],
  ['<object data="x"></object><embed src="x">word', 'word'],
  ['<svg onload=alert(1)><circle/></svg>word', 'word'],
  ['<math><mtext>word</mtext></math>', 'word'],
  ['<img src=x onerror="alert(1)">word', 'word'],
  ['<a href="javascript:alert(1)">word</a>', 'word'],
  ['<a href="data:text/html,<script>alert(1)</script>">word</a>', 'word'],
  ['<a href="https://ok.test/x" target="_blank" rel="opener">word</a>', 'word'],
  ['<p style="background:url(javascript:alert(1))">word</p>', 'word'],
  ['<p class="x" id="y" data-z="1">word</p>', 'word'],
  ['<form action="https://elsewhere.test/"><input name="a"><button>word</button></form>', 'word'],
  ['<meta http-equiv="refresh" content="0;url=https://elsewhere.test/">word', 'word'],
  ['<link rel="stylesheet" href="https://elsewhere.test/x.css">word', 'word'],
  ['<base href="https://elsewhere.test/">word', 'word'],
  ['<video controls><source src="x"></video>word', 'word'],
  ['<details open><summary>word</summary></details>', 'word'],
  ['<my-tag data-x="1">word</my-tag>', 'word'],
  ['<p><strong>word', 'word'],
  ['<a href="https://ok.test/"><p>word</a>', 'word'],
  ['<!--<script>alert(1)</script>-->word', 'word'],
  ['<p dir="x" onclick="alert(1)">word</p>', 'word'],
];

test('every attack comes out as its words and allowed tags only', () => {
  for (const [attack, word] of ATTACKS) {
    const out = cleanHtml(attack);
    assert.ok(out.includes(word), `its words stay: ${attack}`);
    assert.doesNotMatch(out, /on[a-z]+\s*=/i, `no handler stays: ${attack}`);
    assert.doesNotMatch(out, /javascript:/i, `no javascript: stays: ${attack}`);
    assert.doesNotMatch(out, /style=|class=|data-|id=|target=|rel=/i, `no other attribute stays: ${attack}`);
    for (const tag of out.match(/<\/?[a-z][a-z0-9]*/gi) || []) {
      assert.match(tag, ALLOWED, `a tag outside the list: ${tag} of ${attack}`);
    }
    assert.equal(cleanHtml(out), out, `cleaned twice it is the same: ${attack}`);
  }
});

test('a quoted > inside an attribute does not end the tag, and the rest is not swallowed', () => {
  const out = cleanHtml('<a href="https://ok.test/x?y=1" title="a > b">word</a><p>after</p>');
  assert.equal(out, '<a href="https://ok.test/x?y=1">word</a><p>after</p>');
});

test('a run of < is read once and does not take the page with it', () => {
  const out = cleanHtml('<p>' + '<'.repeat(80_000) + 'word</p>');
  assert.ok(out.startsWith('<p>') && out.endsWith('</p>'), 'the paragraph survives');
  assert.equal(out, cleanHtml(out));
});

test('an attribute is not a tag: a script inside one is not run and not lost', () => {
  const out = cleanHtml('<p title="<script>alert(1)</script>">word</p>');
  assert.equal(out, '<p>word</p>');
});
