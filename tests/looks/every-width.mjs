// The screens people really hold, from a small phone to a wide desk, and what is broken on one of them whatever the
// page is: it goes sideways, something lies over a thing to press, words are cut, or the bars that stay leave no room.

/** Every screen a page is opened on, as [name, width, height]. */
export const SCREENS = [
  ['a small phone', 320, 568],
  ['an Android phone', 360, 740],
  ['a phone', 390, 844],
  ['a phone with the browser’s own bars', 390, 664],
  ['a large phone', 430, 932],
  ['a phone on its side', 844, 390],
  ['a phone that unfolds', 673, 841],
  ['a tablet', 768, 1024],
  ['a newer tablet', 820, 1180],
  ['a tablet on its side', 1180, 820],
  ['one step before the desk', 1023, 768],
  ['the first desk', 1024, 768],
  ['a laptop', 1366, 768],
  ['a desk', 1920, 1080],
  ['a wide desk', 2560, 1440],
];

/** A phone as it is turned in the hand, with the page open: on its side, and back. */
export const TURNS = [['a phone turned on its side', 844, 390], ['the phone turned back', 390, 844]];

/* c8 ignore start — this function runs in the page */
/** In the page: everything that is broken whatever the page is for. */
function brokenHere() {
  const root = document.documentElement;
  // «imagine» and the seller draw inside a shadow root: the page is asked, and every open one in it
  const all = (selector, from = document) => [
    ...from.querySelectorAll(selector),
    ...[...from.querySelectorAll('*')].flatMap((el) => (el.shadowRoot ? all(selector, el.shadowRoot) : [])),
  ];
  const at = (left, top, from = document) => {
    const hit = from.elementFromPoint(left, top);
    return hit?.shadowRoot && hit.shadowRoot !== from ? at(left, top, hit.shadowRoot) ?? hit : hit;
  };
  const isSeen = (el) =>
    el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    !el.closest('[aria-hidden=true], [inert]');
  const named = (el) =>
    String(el.getAttribute('aria-label') || el.innerText || el.className).replace(/\s+/g, ' ').trim().slice(0, 40);
  const boxOf = (el) => el.getBoundingClientRect();
  const sideways = () => {
    document.body.style.overflowX = 'visible'; // a hidden overflow would hide the very thing looked for
    const over = root.scrollWidth - root.clientWidth;
    document.body.style.overflowX = ''; // the page is asked again after the phone is turned
    return over > 0 ? [`goes sideways by ${over}`] : [];
  };
  const over = (el) => {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const { left, top, width, height } = boxOf(el);
    const hit = at(left + width / 2, top + height / 2);
    if (!hit || el.contains(hit) || hit.contains(el) || hit.closest('dialog')) return [];
    return [`«${named(hit) || hit.tagName}» lies over «${named(el)}»`];
  };
  const isCut = (el) => {
    const { overflowX, textOverflow, webkitLineClamp } = getComputedStyle(el);
    const meant = textOverflow === 'ellipsis' || webkitLineClamp !== 'none' || overflowX === 'auto' ||
      overflowX === 'scroll';
    return !meant && el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 4;
  };
  const isStaying = (el) =>
    ['fixed', 'sticky'].includes(getComputedStyle(el).position) && boxOf(el).width > innerWidth / 2;
  const bars = () => {
    scrollTo({ top: root.scrollHeight / 2, behavior: 'instant' });
    const high = all('body *, :host *').filter((el) => isSeen(el) && isStaying(el))
      .map(boxOf).filter(({ bottom, top }) => bottom > 0 && top < innerHeight)
      .reduce((sum, { top, bottom }) => sum + Math.min(bottom, innerHeight) - Math.max(top, 0), 0);
    return high > innerHeight * 0.36 ? [`the bars that stay take ${Math.round(high)} of ${innerHeight}`] : [];
  };
  const press = all('a[href], button, input, select, textarea, summary').filter(isSeen);
  const words = all('h1, h2, h3, a, button, label, span, bdi, p').filter(isSeen);
  return [
    ...press.flatMap(over),
    ...words.filter(isCut).map((el) => `the words are cut: «${named(el)}»`),
    ...bars(),
    ...sideways(),
  ];
}
/* c8 ignore stop */

/** What is broken on the page as it is open now: one line for each thing, and none twice. */
export const brokenOn = async (page) => [...new Set(await page.evaluate(brokenHere))];
