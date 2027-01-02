// SF-018 · the thanks page as the server answers it: the shell around the empty template, no index, nothing kept, and
// no referrer so the address of one order never travels to another site. Brief: §3 and 18.7.
import { plainOf } from './plain-page.js';
import { draw } from '../pages/thanks.js';
import { thanksWords } from '../words/thanks.js';

const NUMBER = /\/(\d+)\/$/;
/** The thanks page of one order, in both languages. The old site answered this address and a redirect stands in the
 * table for it; ours answers it, so the redirect is not walked (SF-018). */
export const isThanks = (path) =>
  /^\/ar\/checkout\/order-received\/\d+\/$/.test(path) ||
  /^\/checkout\/order-received\/\d+\/$/.test(path);

/** The page whole: its number, its words, and the shell drawn around it. */
export async function thanksOf({ env, url, head, lang, titleOf }) {
  const pageLang = /^\/ar(\/|$)/.test(url.pathname) ? 'ar' : lang;
  const number = (url.pathname.match(NUMBER) || [])[1] || '';
  // the page's own words are this file's, not the old site's row: the thanks page is drawn, never copied
  const html = draw({ lang: pageLang, number });
  return plainOf({
    env,
    url,
    head,
    titleOf,
    lang: pageLang,
    kind: 'thanks',
    heading: thanksWords(pageLang).title,
    html,
  });
}
