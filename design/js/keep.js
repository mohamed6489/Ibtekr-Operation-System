// The designs this browser made: { id, token } by product and option. The token is the customer's key to the design — it lives here only
// (we keep its SHA-256), it never goes in an address, and it leaves the page in the body of a call to our own function alone.
const KEY = 'ibtekr-design';
let memory = {}; // a browser that blocks storage: the design lives as long as the page
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return memory; } };
const write = (all) => { memory = all; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* kept in memory */ } };
const slot = (product, variation) => product + (variation ? '-' + variation : '');

export const kept = (product, variation) => { const d = read()[slot(product, variation)]; return d && typeof d.id === 'string' && typeof d.token === 'string' ? d : null; };
export const keep = (product, variation, { id, token }) => write({ ...read(), [slot(product, variation)]: { id, token } });
export const drop = (product, variation) => { const all = { ...read() }; delete all[slot(product, variation)]; write(all); };
