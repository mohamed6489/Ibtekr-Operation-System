// The drawings of the shell: one line each, no icon font and no other host. `fill` ones are the social glyphs.
const svg = (paths, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;
const stroke = (paths, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
const solid = (paths, cls = 'ic fill') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor" stroke="none">${paths}</svg>`;

export const I = {
  search: stroke('<circle cx="11" cy="11" r="7"/><path d="M16.2 16.2 21 21"/>'),
  heart: stroke(
    '<path d="M12 20.3c-1.2-.9-8-6-8-10.4C4 6.8 6.1 4.8 8.7 4.8c1.5 0 2.7.7 3.3 1.8.6-1.1 1.8-1.8 3.3-1.8 2.6 0 4.7 2 4.7 5.1 0 4.4-6.8 9.5-8 10.4z"/>',
  ),
  bag: stroke('<path d="M6.2 8h11.6l-1 12.2H7.2L6.2 8z"/><path d="M9.2 8V6.2a2.8 2.8 0 0 1 5.6 0V8"/>'),
  user: stroke('<circle cx="12" cy="8.2" r="3.4"/><path d="M4.8 20c.6-3.4 3.6-5.2 7.2-5.2s6.6 1.8 7.2 5.2"/>'),
  globe: stroke(
    '<circle cx="12" cy="12" r="8.4"/><path d="M3.6 12h16.8"/><path d="M12 3.6c2.3 2.3 3.5 5.3 3.5 8.4S14.3 18.1 12 20.4c-2.3-2.3-3.5-5.3-3.5-8.4S9.7 5.9 12 3.6z"/>',
  ),
  chevD: stroke('<path d="M6 9.5 12 15l6-5.5"/>'),
  chev: stroke('<path d="M9.5 6 15 12l-5.5 6"/>', 'ic flip'),
  menu: stroke('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: stroke('<path d="M6 6l12 12M18 6 6 18"/>'),
  home: stroke('<path d="M4 10.6 12 4l8 6.6V20H4z"/><path d="M9.8 20v-5.4h4.4V20"/>'),
  store: stroke('<path d="M4 10.4h16V20H4z"/><path d="M4 10.4 5.6 4.6h12.8L20 10.4"/><path d="M9.6 20v-5.2h4.8V20"/>'),
  facebook: solid(
    '<path d="M13.6 21v-7.1h2.4l.4-2.8h-2.8V9.3c0-.8.2-1.4 1.4-1.4h1.5V5.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2H8.2v2.8h2.4V21h3z"/>',
  ),
  instagram: stroke(
    '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17" cy="7" r="1" fill="currentColor" stroke="none"/>',
  ),
  youtube: stroke(
    '<rect x="3" y="6" width="18" height="12" rx="3.4"/><path d="M10.6 9.6 15.4 12l-4.8 2.4z" fill="currentColor" stroke="none"/>',
  ),
  linkedin: stroke(
    '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.2 10.4v6.2"/><circle cx="8.2" cy="8" r=".9" fill="currentColor" stroke="none"/><path d="M11.6 16.6v-6.2M11.6 12.6c0-1.2.9-2.2 2.1-2.2s2.1 1 2.1 2.2v4"/>',
  ),
  tiktok: solid(
    '<path d="M14 4c.5 2.1 1.9 3.4 4 3.6v2.5c-1.5.1-2.9-.4-4-1.3v6c0 3-2.3 5.2-5.1 5.2S3.7 17.8 3.7 14.9c0-2.9 2.3-5.1 5.2-5.1.4 0 .8 0 1.2.1v2.6c-.4-.1-.8-.2-1.2-.2-1.5 0-2.6 1.1-2.6 2.6s1.1 2.6 2.6 2.6 2.6-1.1 2.6-2.6V4H14z"/>',
  ),
  eye: stroke('<path d="M2.5 12s3.6-6.4 9.5-6.4S21.5 12 21.5 12s-3.6 6.4-9.5 6.4S2.5 12 2.5 12z"/>'
    + '<circle cx="12" cy="12" r="2.8"/>'),
  badge: stroke('<circle cx="12" cy="9.4" r="5.2"/><path d="M8.6 13.6 7.2 20l4.8-2.6L16.8 20l-1.4-6.4"/>'),
  hand: stroke('<path d="M8.2 13V6.4a1.6 1.6 0 0 1 3.2 0V12"/><path d="M11.4 11.6V5.6a1.6 1.6 0 0 1 3.2 0'
    + 'v6"/><path d="M14.6 11.8V7.2a1.6 1.6 0 0 1 3.2 0v7.2c0 3.4-2.4 6-6 6-3.2 0-5.6-1.8-6.6-4.6L4 12.6a1.7 1.7 0 0 1'
    + ' 2.9-1.7l1.3 2.1"/>'),
};
/** A social page's drawing, by the name the old site gives it; a globe when the name is new. */
export const socialIcon = (label) => I[String(label || '').toLowerCase().replace(/[^a-z]/g, '')] || I.globe;
