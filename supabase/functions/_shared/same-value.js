// Two values equal as the database keeps them (usage plan decisions 19 and 21): a jsonb comes back with its keys in its own order and an
// undefined key as missing, so the comparison sorts the keys and counts undefined as null. Used to write a row only when it changed.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const canonText = (v) => JSON.stringify(v ?? null, (_k, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k] ?? null])) : x === undefined ? null : x));
export const sameValue = (a, b) => canonText(a) === canonText(b);
