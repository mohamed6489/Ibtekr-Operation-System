import { ownPath, partOf } from './swap.047698d919.js';
import { openSheet } from './sheet.586eaf94e0.js';
import { bindChoose } from './choose.b3534491cf.js';

function sheetFor() {
  const found = document.querySelector('[data-sf-pick-sheet]');
  if (found) return found;
  const dialog = document.createElement('dialog');
  dialog.className = 'sf-sheet sf-pick-sheet';
  dialog.setAttribute('data-sf-pick-sheet', '');
  document.body.append(dialog);
  return dialog;
}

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

  const to = link.getAttribute('href');
  if (!opened && ownPath(to, location.origin)) location.assign(ownPath(to, location.origin));
});
