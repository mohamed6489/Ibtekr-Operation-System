// SF-036 · «تتبع أوردر» as the server answers it: the shell around the empty template, no index, nothing kept, and no
// referrer. The page asks with a number and a phone; the server never sees either. Brief: brief-SF-036-v1.md §3.
import { plainOf } from './plain-page.js';
import { draw } from '../pages/track.js';
import { trackWords } from '../words/track.js';

/** Whether this address is the tracking form, in both languages. */
export const isTrack = (found) => Boolean(found && found.kind === 'track');

/** The page whole: its words, and the shell drawn around it. */
export async function trackOf({ env, url, head, lang, titleOf, found }) {
  const pageLang = (found && found.lang) || lang;
  return plainOf({
    env,
    url,
    head,
    titleOf,
    lang: pageLang,
    kind: 'track',
    heading: trackWords(pageLang).title,
    html: draw({ lang: pageLang }),
  });
}
