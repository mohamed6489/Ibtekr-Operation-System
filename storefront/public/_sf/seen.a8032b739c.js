import { swap } from './swap.047698d919.js';

const region = document.querySelector('[data-sf-seen]');
const KEY = 'sf:seen';
const MOST = 20;

function keptOf() {
  try {
    const read = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(read) ? read.filter((one) => Number.isFinite(Number(one))).slice(0, MOST) : [];
  } catch (error) {
    return [];
  }
}

function keep(id) {
  if (!Number.isFinite(Number(id))) return;
  const kept = keptOf().filter((one) => Number(one) !== Number(id));
  try {
    localStorage.setItem(KEY, JSON.stringify([Number(id), ...kept].slice(0, MOST)));
  } catch (error) {

  }
}

async function fill() {
  if (!region) return;
  const main = document.querySelector('[data-sf-product]');
  const here = main ? Number(main.getAttribute('data-sf-product')) : null;
  const ids = keptOf().filter((one) => Number(one) !== here);
  if (!ids.length) return;
  const address = `${location.pathname}?seen=${ids.join(',')}`;
  try {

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
