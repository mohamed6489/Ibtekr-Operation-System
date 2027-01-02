// Walking through the pages of the system the way a member does: a page is opened by its address and waited for until
// it has stopped asking, and a page that has screens inside it gives them from its own links.

/**
 * Waits until the page has asked nothing for a moment, and gives what it never stops asking: a screen that loads again
 * every time it is drawn asks for ever once an answer fails.
 */
export function quietOf(page) {
  const SHORT = 350; // ms without a question: the page has what it came for
  const MOST = 40; // questions for one thing while one page opens
  let last = Date.now();
  let times = new Map();
  page.on('request', (ask) => {
    last = Date.now();
    const what = new URL(ask.url()).pathname;
    times.set(what, (times.get(what) ?? 0) + 1);
  });
  page.on('requestfinished', () => {
    last = Date.now();
  });
  const endless = () => [...times].find(([, n]) => n > MOST);
  return async () => {
    times = new Map();
    last = Date.now();
    while (Date.now() - last <= SHORT && !endless()) await new Promise((go) => setTimeout(go, 50));
    return endless() ? `asks for ${endless()[0]} without an end` : null;
  };
}

/** Opens a page of the system and waits until it has stopped asking. */
export async function enter(page, name, quiet) {
  await page.evaluate((to) => {
    location.hash = to;
  }, `#${name}`);
  return quiet();
}

/** The screens a page opens from its own links, tab after tab: '#shop-sell-coupons' under «البيع». */
export async function roomsOf(page, name, quiet) {
  const found = new Set();
  const tabs = page.locator('main:visible [role="tab"]');
  for (let i = 0; i < await tabs.count(); i += 1) {
    await tabs.nth(i).click();
    await quiet();
    const links = await page.evaluate((of) =>
      [...document.querySelectorAll(`main a[href^="#${of}-"]`)]
        .filter((el) => el.checkVisibility()).map((el) => el.getAttribute('href').slice(1)), name);
    links.forEach((one) => found.add(one));
  }
  return [...found];
}
