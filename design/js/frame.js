// «اعمل تصميمك» inside the store's popup (design/js/popup.js): the messages between this page and the store's own pages.
// The page speaks only to the address that framed it, and only when that address is one of ours (config.js PARENTS); it reads messages
// from the same address alone. Nothing here uses '*' in either direction.
import { PARENTS } from './config.js';

const ALLOWED = PARENTS.map((o) => String(o).trim().replace(/\/+$/, '')).filter(Boolean);
const framed = () => window.parent !== window;
let parent = null; // the origin of the store's page, once it has said hello

// Leaving the design: the popup closes and the store's own page goes there. On its own page (no popup) it is a plain visit.
export function leave(url) {
  if (parent) window.parent.postMessage({ type: 'ibtekr-design-leave', url: String(url) }, parent);
  else location.assign(String(url));
}

/** Say one thing to the page that framed us (the review's popup in the system waits for «ibtekr-design-saved»); no frame = nothing said. */
export const tell = (type) => { if (parent) window.parent.postMessage({ type }, parent); return !!parent; };

/** The system's own editor (js/studio.js): what it sends us after hello, and an answer with more than a name. */
let studio = null;
export const onStudio = (fn) => { studio = fn; };
export const answer = (type, data = {}) => { if (parent) window.parent.postMessage({ ...data, type }, parent); };

addEventListener('message', (e) => {
  if (!framed() || e.source !== window.parent || !ALLOWED.includes(e.origin)) return;
  if (!e.data || typeof e.data !== 'object' || !['ibtekr-design-open', 'ibtekr-design-studio'].includes(e.data.type)) return;
  if (e.data.type === 'ibtekr-design-studio') { if (parent === e.origin && studio) studio(e.data); return; }
  parent = e.origin;
  window.parent.postMessage({ type: 'ibtekr-design-ready' }, parent);
});

// The page's own links to the store (its product, its front page) leave the popup; they never load the store inside the frame.
document.addEventListener('click', (e) => {
  if (!parent || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a) return;
  let url; try { url = new URL(a.href); } catch (err) { return; }
  if (url.origin !== parent) return;
  e.preventDefault();
  leave(url.href);
});

// Escape while the keyboard is inside the page: the popup closes. A handler of ours that already used the key wins (defaultPrevented),
// and on its own page — no popup — Escape is the browser's. The message goes to the store's own origin, never '*'.
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !parent) return;
  e.preventDefault();
  window.parent.postMessage({ type: 'ibtekr-design-close' }, parent);
});
