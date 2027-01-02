const sheets = [...document.querySelectorAll('dialog.sf-sheet')];
let opened = null;
let pushed = false;

function sheetOf(href) {
  const text = String(href || '');
  if (!text.startsWith('#')) return null;
  return sheets.find((one) => `#${one.id}` === text) || null;
}

const focusableOf = (sheet) =>
  [...sheet.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]')]
    .filter((one) => one.offsetParent !== null || one === document.activeElement);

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

  pushed = false;
  shutSheet();
});
