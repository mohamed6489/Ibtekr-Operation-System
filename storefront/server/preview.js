// The preview a panel user opens the shop with (brief-SF-022-v1 §4, contract §9): a 30-minute key in `?preview=`.
// The pages themselves are unchanged — the key rides along in `env.previewToken`, the door reads `sf_preview` instead
// of the ordinary read (so every page shows the drafts), and the answer comes back with the preview's own headers:
// nothing kept, no index, no referrer, and a frame allowed only for the system's own address.
import { sec } from './respond.js';

export const KEY = 'preview';
/** The key this address carries, when it is the shape a key has: 32 bytes as 64 hex characters. */
export const tokenOf = (url) => {
  const token = url.searchParams.get(KEY);
  return token && /^[0-9a-f]{64}$/.test(token) ? token : null;
};

/** The env a preview reads with: the same env, and the key the door looks for. */
export const previewEnv = (env, token) => ({ ...env, previewToken: token });

/** The policy with the frame opened for the system's own address, and for nothing else. */
export function previewPolicy(policy, env) {
  const ops = String((env && env.OPS) || '').trim().replace(/\/$/, '');
  const rest = String(policy || '').replace(/;\s*frame-ancestors[^;]*/i, '');
  return `${rest}; frame-ancestors 'self'${ops ? ` ${ops}` : ''}`;
}

/** A link inside a preview keeps the key, so the next page is a preview too; a file is left alone. */
export function keepLinks(html, token) {
  const FILE = /\.(css|js|mjs|png|jpe?g|webp|avif|svg|ico|gif|woff2?|ttf|txt|xml|json|pdf)$/i;
  return String(html).replace(/href="(\/(?!\/)[^"#]*)"/g, (all, href) => {
    if (FILE.test(href.split('?')[0])) return all;
    return `href="${href}${href.includes('?') ? '&' : '?'}${KEY}=${token}"`;
  });
}

/** The bar that says this is not the shop yet: drawn with data-sf-css, because the policy allows no inline style. */
const BAR = '<div class="sf-preview" data-sf-css="position:fixed;inset:auto 0 0 0;z-index:2147483647;' +
  'background:#141414;color:#fff;font:14px/1.5 system-ui,sans-serif;padding:10px 14px;text-align:center">' +
  'معاينة · Preview</div>';

/** The answer as a preview: its own headers, its links keeping the key, and the bar on top of it. */
export async function previewResponse(response, token, env) {
  const html = keepLinks(await response.text(), token);
  const headers = new Headers(response.headers);
  headers.delete('x-frame-options');
  headers.set('cache-control', 'no-store');
  headers.set('referrer-policy', 'no-referrer');
  headers.set('x-robots-tag', 'noindex');
  headers.set('content-security-policy', previewPolicy(headers.get('content-security-policy'), env));
  const body = html.replace(/<body([^>]*)>/i, (all, attrs) => `<body${attrs}>${BAR}`);
  return new Response(body, { status: response.status, headers });
}

/** What an ordinary answer looks like, for the test that says a wrong key changes nothing. */
export const ordinary = (given) => sec(given);
