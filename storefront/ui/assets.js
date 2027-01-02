// The names of the files the page asks for: `/_sf/<name>.<hash>.<ext>`, made by tools/storefront/assets.mjs (the
// manifest it writes is the only place the hashes live, so the page and the files cannot drift apart).
import manifest from '../public/_sf/manifest.json' with { type: 'json' };
import { allowed } from '../src/js/pixels.js';
const url = (key) => (manifest[key] ? `/_sf/${manifest[key]}` : null);
// the styles every page has, in the order they are read: the tokens, what a page stands on, then the parts of the shell
// search.css rides on every page: the panel under the header's field is the shell's, and a page without it
// would show the answer unstyled
const CSS = ['tokens.css', 'base.css', 'header.css', 'drawer.css', 'footer.css', 'search.css'];
// the kinds that are one screen of the list package, and the one stylesheet they share
const LIST_KINDS = ['shop', 'category', 'brand', 'attribute', 'store', 'wishlist'];
// the blog draws the list's pager and the article's own cards, so both carry the list's stylesheet beside pages.css
const PAGE_KINDS = ['posts', 'post', 'topic'];
// the behaviours the entry imports: the page asks for them first, so they do not arrive one after another
const MODULES = [
  'count.js', 'store.js', 'note.js', 'wish.js', 'cart-add.js',
  'copy.js', 'drawer.js', 'mega.js', 'find.js', 'lift.js', 'row.js', 'tabs.js',
];
export const assets = {
  // SF-028: سكريبت المنصات — بيتحط بس على الصفحات المسموحة (والشكر أول مرة بس)، ومش على الستة الممنوعة
  pixels: (kind, fresh) => (allowed({ page: kind, fresh }) ? [url('pixels.js')].filter(Boolean) : []),
  // a search draws the list's own markup, so it carries the list's stylesheet as well
  css: (kind) => {
    const own = kind === 'search' || LIST_KINDS.includes(kind) ? ['list.css'] : [`${kind}.css`];
    const also = PAGE_KINDS.includes(kind) ? ['pages.css'] : [];
    return [...CSS, ...own, ...also].map(url).filter(Boolean);
  },
  // the blog's pager, the cart's page and the checkout's two modules are their own: only their page carries them
  js: (kind) => [url('shell.js'),
    // SF-030: الفورم — الصفحة اللي ممكن تحمله (أي صفحة)، والبيت ...(kind === 'posts' ? [url('posts.js')] : []),
    ...(kind === 'page' || kind === 'home' ? [url('form.js')] : []),
    ...(kind === 'cart' ? [url('cart-page.js')] : []),
    ...(kind === 'checkout' ? [url('checkout.js'), url('human.js'), url('personal.js')] : []),
    ...(kind === 'thanks' ? [url('thanks.js'), url('personal.js')] : []),
    ...(kind === 'login' ? [url('login.js'), url('human.js')] : []),
    // SF-036: the account carries the login screen in the same page, so it carries the login's script too
    ...(kind === 'account' ? [url('account.js'), url('login.js'), url('human.js'), url('personal.js')] : []),
    ...(kind === 'track' ? [url('track.js'), url('human.js'), url('personal.js')] : []),
    // SF-021: the loader is the page's only script; the store's own build comes when a button is pressed (21.8)
    ...(kind === 'imagine' ? [url('imagine-loader.js')] : []),
    // SF-020: a product carries the fields' own script, and the fields rules and the money rules it stands on
    // SF-021 §3: the seller rides on a product page only, and it waits for the page to settle before it asks anything
    // SF-037 §2: the way back from the design page — the number in the address becomes the cart's lines
    ...(kind === 'product' ? [url('fields.js'), url('fields-live.js'), url('photos.js'), url('design.js'), '/imagine/seller.js'] : [])]
      .filter(Boolean),
  preload: () => MODULES.map(url).filter(Boolean),
  logo: (lang) => url(lang === 'ar' ? 'logo-ar.svg' : 'logo-en.svg') || '',
  flag: (lang) => url(lang === 'ar' ? 'flag-ar.svg' : 'flag-en.svg') || '',
};
