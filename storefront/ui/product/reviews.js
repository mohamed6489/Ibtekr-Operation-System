// SF-011 · the reviews, read only: a line under the title from one review up, and the panel that lists them. No form
// and no invitation to write one; at zero there is nothing at all (§2 rows 10 and 39).
import { esc } from '../escape.js';
import { reviewsSaid } from '../../words/product.js';

/** Five stars, the full ones drawn, and the rating said in words for a screen reader. */
function starsHtml(average, words) {
  const full = Math.max(0, Math.min(5, Math.round(Number(average) || 0)));
  const ones = Array.from(
    { length: 5 },
    (_, i) => `<span class="sf-star${i < full ? ' sf-star-on' : ''}" aria-hidden="true">★</span>`,
  ).join('');
  const starsHtml = ones;
  return `<span class="sf-stars" aria-label="${esc(words.rating(average))}">${starsHtml}</span>`;
}

/** The line under the title: the stars, how many reviews, and a link that opens the panel. */
export function ratingHtml(product, words) {
  const reviews = product.reviews || {};
  const count = Number(reviews.count) || 0;
  if (count < 1) return '';
  const starsDrawnHtml = starsHtml(reviews.average, words);
  const said = reviewsSaid(words, count);
  return `<p class="sf-rating" data-sf-rating>${starsDrawnHtml}<a class="sf-rating-n" href="#sf-reviews">${
    esc(said)
  }</a></p>`;
}

/** One review: its stars, its words, the first name of who wrote it and the day. */
function reviewHtml(review, words) {
  const starsDrawnHtml = starsHtml(review.rating, words);
  const dayHtml = review.day
    ? `<time class="sf-review-day" datetime="${esc(review.day)}">${esc(review.day)}</time>`
    : '';
  return `<li class="sf-review"><p class="sf-review-top">${starsDrawnHtml}<span class="sf-review-name">${
    esc(review.name || '')
  }</span>${dayHtml}</p><p class="sf-review-words">${esc(review.words || '')}</p></li>`;
}

/** The reviews themselves, or nothing when there are none. */
export function reviewsHtml(product, words) {
  const reviews = product.reviews || {};
  const items = (reviews.items || []).filter((one) => one && (one.words || one.rating));
  if (!items.length) return '';
  const itemsHtml = items.map((one) => reviewHtml(one, words)).join('');
  return `<ul class="sf-reviews" data-sf-reviews>${itemsHtml}</ul>`;
}
