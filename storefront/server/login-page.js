// SF-019 · the login screen as the server answers it: the shell around the empty template, no index, nothing kept. The
// ask-us chat's address is the shop's, from settings. Brief: brief-SF-019-v1.md §3.
import { plainOf } from './plain-page.js';
import { draw } from '../pages/login.js';
import { loginWords } from '../words/login.js';

/** The login screen's address, in both languages. */
export const isLogin = (path) => /^\/login\/?$/.test(path) || /^\/ar\/login\/?$/.test(path);

/** The page whole: its words, and the shell drawn around it. */
export async function loginOf({ env, url, head, lang, titleOf }) {
  const pageLang = /^\/ar(\/|$)/.test(url.pathname) ? 'ar' : lang;
  const html = draw({ lang: pageLang, wa: String(env.SHOP_WA || ''), sitekey: String(env.TURNSTILE_SITE_KEY || '') });
  return plainOf({ env, url, head, titleOf, lang: pageLang, kind: 'login', heading: loginWords(pageLang).title, html });
}
