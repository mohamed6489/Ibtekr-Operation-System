// Questions and their answers: a tab of the old page is a heading here, and every answer opens without a script.
import { esc } from '../escape.js';
import { onAttr } from './on.js';
import { marksHtml } from './marks.js';

/** One question: its words, and the answer the old page gave. */
const questionHtml = (item) =>
  `<details class="sf-q">
<summary class="sf-q-s">${esc(item.q || '')}</summary>
<div class="sf-rich">${marksHtml(item.rich || '', item.pictures, '(max-width:1023px) 90vw, 720px')}</div></details>`;

/** One tab of questions: its name, then its questions. */
const groupHtml = (group) => {
  const items = (group.items || []).filter((one) => one && one.q);
  if (!items.length) return '';
  return `<div class="sf-faq-g">${group.tab ? `<h3 class="sf-faq-h">${esc(group.tab)}</h3>` : ''}
${items.map(questionHtml).join('')}</div>`;
};

/** Every question of the page, every tab stacked: the tabs work with no script. */
export const faq = (block) => {
  const groups = (block.groups || []).map(groupHtml).filter(Boolean);
  if (!groups.length) return '';
  return `<section class="sf-faq" data-sf-block="faq"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
${groups.join('')}</div></section>`;
};
