// The catalogue's tables, its names and the addresses that open: built once for one read of the list, not once for
// every visit (7,178 rows).
import '../lib/route.js'; // registers IBroute
const { tablesOf } = globalThis.IBRoute;

/** An address as the shop writes it: one slash between parts, and no slash at the end. */
export const tidy = (path) =>
  String(path == null ? '/' : path).replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';

const built = new WeakMap();
/** The catalogue's tables, its names and the addresses that open, built once for one read of the list. */
export function tablesFor(links) {
  const rows = Array.isArray(links && links.rows) ? links.rows : [];
  const had = built.get(rows);
  if (had) return had;
  const names = new Map(), opens = new Set(), own = new Map();
  for (const r of rows) {
    if (!r || !r.path) continue;
    const at = tidy(r.path).toLowerCase();
    opens.add(at);
    if (r.name) names.set(at, r.name);
    own.set(`${r.kind} ${r.lang} ${r.id}`, r.path);
  }
  const out = { tables: tablesOf(rows, (links && links.redirects) || []), names, opens, own };
  built.set(rows, out);
  return out;
}
