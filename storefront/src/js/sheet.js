// SF-010 · the sheets of a page: a `<dialog class="sf-sheet">` opens from the link that names it, and closes by its
// ✕, by Escape, by a press outside it, and by Back — and the focus comes back to the link that opened it
// (spec §2 row 13). One file for every sheet: the filters here, and the product, the cart and the checkout after it.
const sheets = [...document.querySelectorAll('dialog.sf-sheet')];
let opened = null;
let pushed = false;

/** The sheet a link names: its address after the #, when that is one of the page's own sheets. */
function sheetOf(href) {
  const text = String(href || '');
  if (!text.startsWith('#')) return null;
  return sheets.find((one) => `#${one.id}` === text) || null;
}

/** Everything inside a sheet that can be reached by Tab: the focus starts at the first and stays inside. */
const focusableOf = (sheet) =>
  [...sheet.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]')]
    .filter((one) => one.offsetParent !== null || one === document.activeElement);

/** Opens one sheet, remembers what opened it, and puts a Back step behind it so the phone's back closes it. */
export function openSheet(sheet, opener = null) {
  if (!sheet || sheet.open) return;
  opened = { sheet, opener };
  if (typeof sheet.showModal === 'function') sheet.showModal();
  else sheet.setAttribute('open', '');
  const first = focusableOf(sheet)[0];
  if (first) first.focus();
  try {
    history.pushState({ sfSheet: sheet.id }, '');
    pushed = true;
  } catch (e) {
    pushed = false;
  }
}

/** Closes the open sheet, takes its Back step away, and gives the focus back to what opened it. */
export function shutSheet() {
  const here = opened;
  opened = null;
  if (!here) return;
  if (here.sheet.open) here.sheet.close();
  else here.sheet.removeAttribute('open');
  if (pushed) {
    pushed = false;
    history.back();
  }
  if (here.opener && typeof here.opener.focus === 'function') here.opener.focus();
}

for (const sheet of sheets) {
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet || (event.target.closest && event.target.closest('[data-sf-shut]'))) {
      event.preventDefault();
      shutSheet();
    }
  });
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    shutSheet();
  });
}

document.addEventListener('click', (event) => {
  const link = event.target.closest ? event.target.closest('a[href^="#sf-"]') : null;
  const sheet = link ? sheetOf(link.getAttribute('href')) : null;
  if (!sheet) return;
  event.preventDefault();
  openSheet(sheet, link);
});

window.addEventListener('popstate', () => {
  if (!opened) return;
  // the Back is what closed it: closing must not take a second step back, or the page behind would be left too
  pushed = false;
  shutSheet();
});
