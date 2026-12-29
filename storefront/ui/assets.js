// The names of the files the page asks for: `/_sf/<name>.<hash>.<ext>`, made by tools/storefront/assets.mjs (the manifest it writes is the
// only place the hashes live, so the page and the files cannot drift apart).
import manifest from '../public/_sf/manifest.json' with { type: 'json' };
const url = (key) => (manifest[key] ? `/_sf/${manifest[key]}` : null);
export const assets = {
  css: () => [url('storefront.css')].filter(Boolean),
  js: () => [url('shell.js'), url('shop.js')].filter(Boolean),
  logo: (lang) => url(lang === 'ar' ? 'logo-ar.svg' : 'logo-en.svg') || '',
  flag: (lang) => url(lang === 'ar' ? 'flag-ar.svg' : 'flag-en.svg') || '',
};
