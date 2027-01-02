// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/e2e/storefront-card.mjs
// What a product's card is looked at with, on every screen that shows cards: where its discount and heart stand, how
// its price is written, and how the buttons of a row line up.
import { expect } from '@playwright/test';
import { boxOf } from './storefront-look.mjs';

// the discount's own patch of colour, not just its words
const patchOf = (words) =>
  words.evaluate((element) => {
    let painted = element;
    while (getComputedStyle(painted).backgroundColor === 'rgba(0, 0, 0, 0)') painted = painted.parentElement;
    const { left, right } = painted.getBoundingClientRect();
    return { left, right };
  });

/** The discount is in the corner the language starts from and the heart in the other, one not over the other. */
export async function assertCorners(card, discount, rtl) {
  const frame = await boxOf(card);
  const heart = await boxOf(card.locator('[data-sf-wish]'));
  const badge = await patchOf(card.getByText(`-${discount}%`).last());
  expect(rtl ? frame.right - badge.right : badge.left - frame.left).toBeLessThanOrEqual(14);
  expect(rtl ? heart.left - frame.left : frame.right - heart.right).toBeLessThanOrEqual(14);
  expect(rtl ? heart.right <= badge.left : badge.right <= heart.left, 'one over the other').toBe(true);
}

/**
 * Runs in the page, on a card: where the number and «EGP» are drawn and whether they share a line, or null when the
 * number is not seen.
 */
export function priceAsDrawn(card, number) {
  const texts = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    const start = text.data.indexOf(number);
    if (start < 0 || !text.parentElement.checkVisibility()) continue;
    const rectOf = (from, to) => {
      const range = document.createRange();
      range.setStart(text, from);
      range.setEnd(text, to);
      return range.getBoundingClientRect();
    };
    const sign = text.data.indexOf('EGP');
    return {
      number: rectOf(start, start + number.length).left,
      sign: rectOf(sign, sign + 3).left,
      one: Math.abs(rectOf(start, start + 1).top - rectOf(sign, sign + 1).top) < 3,
    };
  }
  return null;
}

/** In every row in sight, the buttons of all its cards end on one line. */
export async function assertButtonsInLine(page) {
  const rows = await page.locator('[data-sf-run] >> visible=true').evaluateAll((runs) => {
    const bottomOf = (card) => Math.round(card.lastElementChild.getBoundingClientRect().bottom);
    return runs.map((run) => [...run.querySelectorAll('[data-sf-card]')].map(bottomOf));
  });
  const lines = rows.map((row) => new Set(row).size);
  expect(lines, 'the buttons of a row stand on one line, a long name or a short one').toEqual(rows.map(() => 1));
}
