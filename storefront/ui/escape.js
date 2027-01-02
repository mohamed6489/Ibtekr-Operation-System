// Everything that comes from the data goes through here before it becomes part of a page: a name typed in the
// dashboard, a menu line, an offer. A tag is written as text, an attribute's quote cannot end the attribute, and
// nothing in a JSON-LD block can close its script.
export const esc = (v) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(
    /'/g,
    '&#39;',
  );
export const attr = esc;
// A value that may not be in the page's language: a Latin name, a number with a sign, a sentence that ends in a full
// stop. It carries its own direction and is isolated from the Arabic around it, so «28%-» stays «-28%» and «.A lamp»
// stays «A lamp.». Anything we print from the data goes through here, not only the badge.
export const bdi = (v) => `<bdi dir="auto">${esc(v)}</bdi>`;
// a link typed in the dashboard: a page of the shop, a part of the page, or an address of these four kinds — anything
// else leads nowhere
export const href = (v) => {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, '').trim();
  return esc(/^(?:\/(?![\/\\])|#|https?:\/\/|tel:|mailto:)/i.test(s) ? s.replace(/ /g, '%20') : '#');
};
// a JSON-LD block: the same characters, escaped so that `</script>` inside a value cannot end the block
export const jsonLd = (v) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(
    /\u2028/g,
    '\\u2028',
  ).replace(/\u2029/g, '\\u2029');
