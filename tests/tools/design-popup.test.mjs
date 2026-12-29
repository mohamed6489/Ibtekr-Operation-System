// «اعمل تصميمك» — the popup the store loads and the messages between it and the page (INSTRUCTIONS section 7, P1): one small file in
// design/, the page's own origin in both directions (never '*'), the frame list of the page's policy, and the store's file naming its own
// site in the signed body. What the popup does in a browser is tests/e2e/design-popup.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const popup = read('design/js/popup.js'), frame = read('design/js/frame.js'), config = read('design/js/config.js');
const php = read('tools/wp-snippets/ibtekr-design.php'), quiet = read('tools/wp-snippets/ibtekr-staging-quiet.php');
const files = readdirSync(new URL('../../design/', import.meta.url), { recursive: true }).map(String);

test('the store’s file: one small classic script in design/, deployed with the page, and the page itself does not load it', () => {
  assert.ok(existsSync(new URL('../../design/js/popup.js', import.meta.url)));
  assert.doesNotMatch(popup, /^\s*(import|export)\s/m, 'a classic script: the store’s page is not a module');
  assert.match(popup, /new URL\(me\.getAttribute\('data-page'\) \|\| me\.src\)\.origin/, 'the page’s address: the one the store names, else the one that served the file');
  assert.match(php, /data-page="' \. esc_url\( ibtekr_design_list\(\)\['page'\] \)/, 'the store names it: WP Rocket’s own copy of the file still talks to the design page');
  assert.match(php, /'rocket_exclude_js', 'rocket_minify_excluded_external_js'/, 'and WP Rocket is asked to leave the file alone');
  assert.doesNotMatch(read('design/index.html'), /popup\.js/, 'the page never loads the store’s file on itself');
  assert.deepEqual(files.filter((f) => /popup/.test(f)), ['js/popup.js']);
});

test('the button is a link until the file loads, and the file never takes a click it should not', () => {
  assert.match(php, /<a class="button alt elementor-button ibtekr-design-button" data-ibtekr-design href="%s">/, 'the store draws a link, not a button');
  assert.match(php, /esc_url\( ibtekr_design_list\(\)\['page'\] \. '\/js\/popup\.js' \) \. '" data-page="/, 'the page loads the file from the design page');
  assert.match(popup, /a\.getAttribute\('href'\)/);
  assert.match(popup, /e\.button !== 0 \|\| e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.altKey/, 'a middle click or a modifier is the browser’s');
  assert.match(popup, /e\.preventDefault\(\)/, 'only a plain click is ours');
});

test('the popup: the page’s own origin in both directions, never a wildcard', () => {
  assert.doesNotMatch(popup, /postMessage\([^)]*,\s*['"]\*['"]/, 'no * as a target');
  assert.match(popup, /postMessage\(\{ type: 'ibtekr-design-open' \}, PAGE\)/);
  assert.match(popup, /if \(e\.origin !== PAGE \|\| !open \|\| e\.source !== open\.frame\.contentWindow\) return;/, 'a message from anybody else is ignored');
  assert.doesNotMatch(frame, /postMessage\([^)]*,\s*['"]\*['"]/);
  assert.match(frame, /if \(!framed\(\) \|\| e\.source !== window\.parent \|\| !ALLOWED\.includes\(e\.origin\)\) return;/);
  assert.match(frame, /window\.parent\.postMessage\(\{ type: 'ibtekr-design-ready' \}, parent\)/);
  assert.match(frame, /postMessage\(\{ type: 'ibtekr-design-leave', url: String\(url\) \}, parent\)/);
  assert.match(popup, /if \(target\.origin !== location\.origin\) return;/, 'the store’s page only goes to the store’s own pages');
});

test('the pages that may frame it: Ibtekr’s own addresses, https, and nothing else', () => {
  const list = [...config.matchAll(/PARENTS = \[([^\]]*)\]/g)][0][1].split(',').map((s) => s.trim().replace(/'/g, '')).filter(Boolean);
  assert.ok(list.length >= 2);
  for (const o of list) {
    const u = new URL(o);
    assert.equal(u.protocol, 'https:', o);
    assert.ok(u.host === 'ibtekr.club' || u.host.endsWith('.ibtekr.club'), o + ' is one of ours');
    assert.equal(u.pathname, '/', o + ' is an origin, not a page');
  }
  const csp = /Content-Security-Policy "([^"]+)"/.exec(read('design/.htaccess'))[1];
  const ancestors = csp.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === 'frame-ancestors').slice(1);
  assert.deepEqual(ancestors, ['https://ibtekr.club', 'https://*.ibtekr.club']);
  for (const one of ancestors) assert.match(one, /^https:\/\/(\*\.)?ibtekr\.club$/, one + ' is an Ibtekr address, not everyone');
});

test('closing it: the button, Escape and the phone’s back button — and the focus goes back to the button', () => {
  assert.match(popup, /history\.pushState\(\{ ibtekrDesign: 1 \}/);
  assert.match(popup, /addEventListener\('popstate', function \(\) \{ if \(open\) close\(false\); \}\)/, 'the back button closes the popup, not the product page');
  assert.match(popup, /if \(e\.key === 'Escape' && open\)/);
  assert.match(popup, /o\.button\.focus\(\)/, 'the focus returns to the button that opened it');
  assert.match(popup, /width:44px;height:44px/, 'the close button is a 44px target');
  assert.match(popup, /@media \(max-width:820px\)\{\.over\{padding:0\}/, 'a phone gets the whole page');
  assert.doesNotMatch(popup, /innerHTML/, 'nothing is drawn from a string');
});

test('the store’s file names its own site in the signed body, and the server checks it', () => {
  assert.match(php, /'action' => \$action, 'site' => home_url\( '\/' \)/, 'the site travels in the body that gets signed');
  const shared = read('supabase/functions/_shared/design.js');
  assert.match(shared, /export function boundHost\(/); assert.match(shared, /export function siteOk\(/);
  assert.match(read('supabase/functions/design/index.ts'), /if \(!siteOk\(deps\.env, args\.site\)\) return json\(403, \{ error: 'site' \}\);/);
});

test('the staging copy’s file: refuses the live domain, and stops what it must', () => {
  for (const one of ['ibtekr.club', 'www.ibtekr.club']) assert.ok(quiet.includes("'" + one + "'"), one);
  assert.match(quiet, /if \( ibtekr_quiet_here\(\) \) \{\s*return;/, 'on the live domain it registers nothing');
  for (const hook of ['pre_wp_mail', 'pre_http_request', 'woocommerce_webhook_delivery_url', 'woocommerce_available_payment_gateways', 'wp_robots', 'robots_txt', 'wp_body_open']) {
    assert.ok(quiet.includes("'" + hook + "'"), hook);
  }
  assert.match(quiet, /isset\( \$gateways\['cod'\] \)/, 'cash on delivery alone');
  assert.match(quiet, /نسخة تجريبية/);
  assert.doesNotMatch(quiet, /fsynculhaupcktzkfkdd[^']*'\s*;?\s*\/\/\s*allowed/, 'the live system is never an allowed host');
  assert.ok(!/IBTEKR_QUIET_ALLOWED',\s*'fsynculhaupcktzkfkdd/.test(quiet));
});

test('the review’s eight: the arity, the decision, the banner, the keyboard, the refused copy', () => {
  // 1. the webhook filter takes exactly what WooCommerce passes (two), never three
  assert.match(quiet, /'woocommerce_webhook_delivery_url', 'ibtekr_quiet_webhook', 10, 2\s*\)/);
  assert.match(quiet, /function ibtekr_quiet_webhook\( \$url, \$id \)/);
  assert.match(quiet, /'pre_wp_mail', 'ibtekr_quiet_mail', PHP_INT_MAX, 2\s*\)/, 'nothing gets past the mail filter');
  assert.match(quiet, /'pre_http_request', 'ibtekr_quiet_http', PHP_INT_MAX, 3\s*\)/, 'nothing gets past the HTTP filter');
  // 4. the decision is the site’s own address, and the Host header is not a name we trust
  assert.match(quiet, /function ibtekr_quiet_here\(\)/);
  assert.match(quiet, /ibtekr_quiet_live\( ibtekr_quiet_host\( home_url\( '\/' \) \) \)/);
  assert.doesNotMatch(quiet, /\$_SERVER\['HTTP_HOST'\]/, 'the Host header is not read at all');
  // 5. the banner leaves the popup alone, and it is in the admin too
  assert.match(popup, /getElementById\('ibtekr-quiet'\)/, 'the popup measures the banner and starts under it');
  assert.match(popup, /open\.over\.style\.top = bar \+ 'px'/);
  assert.match(quiet, /'admin_notices'/, 'the banner is in the WordPress admin too');
  // 6. Escape inside the design page asks the store to close, on the store’s own origin
  assert.match(frame, /postMessage\(\{ type: 'ibtekr-design-close' \}, parent\)/);
  assert.match(frame, /e\.key !== 'Escape' \|\| e\.defaultPrevented \|\| !parent/, 'a key a handler of ours used first stays its own');
  assert.match(popup, /if \(d\.type === 'ibtekr-design-close'\) \{ close\(true\); return; \}/);
  // 7. the page behind is inert, and the dialog has a name
  assert.match(popup, /el\.inert = true/);
  assert.match(popup, /behind\(false\)/);
  assert.match(popup, /setAttribute\('aria-label', name\)/);
  // the suggestion: the cart replaces the popup’s step, so one «back» is the product page again
  assert.match(popup, /location\.replace\(target\.href\)/);
  assert.doesNotMatch(popup, /location\.assign\(/);
  // 8. a copy the server refused shows no button at all
  assert.match(read('tools/wp-snippets/ibtekr-design.php'), /elseif \( \$res && 403 === \$res\['code'\] \)/);
  assert.match(read('tools/wp-snippets/ibtekr-design.php'), /'page' => '', 'ids' => array\(\), 'btn' => \$btn, 'at' => time\(\)/);
});
