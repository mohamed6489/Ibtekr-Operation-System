// A price as the shop writes it: thousands apart, the piasters kept when there are any, and the currency after it.
import { esc } from './escape.js';

/** 2650 → "2,650", 1234567.5 → "1,234,567.5". */
export const money = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  const [whole, part] = amount.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1').split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? `.${part}` : '');
};

/** A price with its currency: `2,650 EGP`. */
export const priceOf = (value, currency) => `${money(value)} ${esc(currency)}`;
