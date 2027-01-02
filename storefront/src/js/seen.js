// SF-011 · the products seen before: the page keeps the last twenty on the device, asks its own address for their
// cards, and swaps them into the empty region the server printed. Nothing seen = no heading and no request (§2 42).
import { swap } from './swap.js';

const region = document.querySelector('[data-sf-seen]');
const KEY = 'sf:seen';
const MOST = 20;

/** What this device kept, newest first, numbers only. */
function keptOf() {
  try {
    const read = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(read) ? read.filter((one) => Number.isFinite(Number(one))).slice(0, MOST) : [];
  } catch (error) {
    return [];
  }
}

/** Keeps one product at the front of the list, once. */
function keep(id) {
  if (!Number.isFinite(Number(id))) return;
  const kept = keptOf().filter((one) => Number(one) !== Number(id));
  try {
    localStorage.setItem(KEY, JSON.stringify([Number(id), ...kept].slice(0, MOST)));
  } catch (error) {
    // a private window keeps nothing: the page is still a page
  }
}

/** The cards of the products seen before, from the same page at its own address. */
async function fill() {
  if (!region) return;
  const main = document.querySelector('[data-sf-product]');
  const here = main ? Number(main.getAttribute('data-sf-product')) : null;
  const ids = keptOf().filter((one) => Number(one) !== here);
  if (!ids.length) return;
  const address = `${location.pathname}?seen=${ids.join(',')}`;
  try {
    // the same part of the same page, from the same address: the server draws it and swap puts it in
    await swap(address, { name: 'seen', origin: location.origin });
  } catch (error) {
    region.hidden = true;
  }
}

if (region) {
  const main = document.querySelector('[data-sf-product]');
  if (main) keep(main.getAttribute('data-sf-product'));
  fill();
}
