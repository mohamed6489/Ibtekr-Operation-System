// SF-011 · the choices of a product, taken on the list: a card whose product has options opens the buy part of its
// page in a sheet, and the choosing and the adding happen there. Without a script the same link walks to the product.
import { ownPath, partOf } from './swap.js';
import { openSheet } from './sheet.js';
import { bindChoose } from './choose.js';

/** The sheet the choices open in: made once, and filled with the part of the product page each time. */
function sheetFor() {
  const found = document.querySelector('[data-sf-pick-sheet]');
  if (found) return found;
  const dialog = document.createElement('dialog');
  dialog.className = 'sf-sheet sf-pick-sheet';
  dialog.setAttribute('data-sf-pick-sheet', '');
  document.body.append(dialog);
  return dialog;
}

/** Empties the sheet and puts the product's own buy part in it, then lets the choice script take it over. */
function fill(sheet, part, label) {
  sheet.replaceChildren(part);
  sheet.setAttribute('aria-label', label || '');
  const form = sheet.querySelector('[data-sf-choose]');
  if (form) bindChoose(form);
  sheet.querySelector('[data-sf-close-pick]')?.remove();
  const shut = document.createElement('button');
  shut.type = 'button';
  shut.className = 'sf-sheet-shut';
  shut.setAttribute('data-sf-shut', '');
  shut.setAttribute('data-sf-close-pick', '');
  shut.textContent = '×';
  sheet.prepend(shut);
}

/** Asks the product's page for its buy part; anything else leaves the link to walk as it always would. */
async function openPick(link) {
  const address = link.getAttribute('href');
  try {
    const answer = await fetch(address, { headers: { accept: 'text/html' } });
    if (!answer.ok) return false;
    const html = await answer.text();
    const buy = partOf(html, 'buy');
    const choose = partOf(html, 'choose');
    if (!buy) return false;
    const sheet = sheetFor();
    const holder = document.createElement('div');
    holder.className = 'sf-pick-in';
    holder.append(buy);
    if (choose) holder.append(choose);
    fill(sheet, holder, link.getAttribute('aria-label') || link.textContent);
    openSheet(sheet, link);
    return true;
  } catch (error) {
    return false;
  }
}

document.addEventListener('click', async (event) => {
  const link = event.target.closest ? event.target.closest('a[data-sf-pick]') : null;
  if (!link) return;
  event.preventDefault();
  const opened = await openPick(link);
  // nothing to open: the link walks to its own page, and only to one of ours
  const to = link.getAttribute('href');
  if (!opened && ownPath(to, location.origin)) location.assign(ownPath(to, location.origin));
});
