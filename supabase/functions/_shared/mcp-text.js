// The text of an MCP tool result as data (phase 5.4 decision 11 — the Magnific MCP server answers its tools as text: sometimes
// JSON, sometimes an indented "key: value" listing like
//   from: project-root
//   items[3]:
//     - identifier: Lwpw4IEswO
//       name: شنطة جلد
//       url: "https://pikaso.cdnpk.net/x.jpg?token=a~b"
//   pagination:
//     currentPage: 1
// ). `parseLoose` reads either into plain objects / arrays / strings / numbers / booleans; it never throws, never evaluates
// anything, and a line it cannot place becomes a string value. Shared by the Edge Function (Deno) and its node tests.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A scalar of the listing: quoted → unquoted; true / false / null; a number; else the text as it is. */
export function scalar(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (s === '') return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.startsWith('"')) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } }
    return s.slice(1, -1);
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s) && s.length < 16) return Number(s);
  return s;
}
const keyOf = (k) => k.replace(/\[\d*\]$/, '').trim();

/** The indented listing → data. Keys lose a trailing "[n]" (a list's count); "- " starts an item of a list. */
export function parseLoose(text) {
  const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
  let i = 0;
  const indentOf = (l) => l.length - l.replace(/^ */, '').length;
  // a block starting at line i with every line indented at least `min`; returns an object, a list or a scalar
  function block(min) {
    if (i >= lines.length) return '';
    const first = lines[i]; const ind = indentOf(first);
    if (ind < min) return '';
    if (first.trim().startsWith('- ')) return list(ind);
    return object(ind);
  }
  function object(ind) {
    const out = {};
    while (i < lines.length) {
      const l = lines[i]; const li = indentOf(l);
      if (li < ind || l.trim().startsWith('- ')) break;
      if (li > ind) { i++; continue; } // a stray deeper line
      const m = /^([^:]+?):(.*)$/.exec(l.trim());
      if (!m) { i++; continue; }
      const key = keyOf(m[1]); const rest = m[2];
      i++;
      if (rest.trim() === '') {
        const next = i < lines.length ? indentOf(lines[i]) : -1;
        out[key] = next > ind ? block(ind + 1) : (/\[\d+\]$/.test(m[1].trim()) ? [] : '');
      } else out[key] = scalar(rest);
    }
    return out;
  }
  function list(ind) {
    const out = [];
    while (i < lines.length) {
      const l = lines[i]; const li = indentOf(l);
      if (li < ind) break;
      if (li > ind) { i++; continue; }
      const t = l.trim();
      if (!t.startsWith('- ')) break;
      const body = t.slice(2);
      const m = /^([^:]+?):(.*)$/.exec(body);
      if (m) {
        // an object item: the first pair on this line, the rest on the following deeper lines (indented past the dash)
        const inner = ind + 2;
        lines[i] = ' '.repeat(inner) + body; // re-read the first pair as a line of the item's object
        out.push(object(inner));
      } else { out.push(scalar(body)); i++; }
    }
    return out;
  }
  const v = block(0);
  // nothing placed (plain words): the text itself
  return isObj(v) && !Object.keys(v).length && lines.length ? lines.join('\n').trim() : v;
}

/**
 * Video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decision 56): the whole TOON listing of a Magnific answer as
 * data — what parseLoose and parseTables read separately, here nested where they stand: `key: scalar` · `key:` + a deeper block (an
 * object) · `key[n]: a,b,c` (an inline list — quoted items are JSON strings) · `key[n]{c1,c2}:` + deeper CSV rows (a table → a list
 * of objects) · `key[n]:` + deeper `- ` items (a list of scalars or objects — an object item's first pair on the dash line, the rest
 * under it). A delimiter in the brackets (`[n|]`, `[n\t]`) is honoured. Never throws, never evaluates anything; a line it cannot
 * place is skipped. (video_models_list's catalog nests tables in its models — parseTables would gather them at the top.)
 */
export function parseToon(text) {
  const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n')
    .map((raw) => ({ ind: raw.length - raw.replace(/^ +/, '').length, t: raw.trim() })).filter((l) => l.t !== '');
  let i = 0;
  // a key (bare or quoted), an optional [n<delimiter>] and {columns}, then ':' and the rest of the line
  const HEAD = /^("(?:[^"\\]|\\.)*"|[^:[{"]+?)\s*(?:\[(\d*)([|\t,]?)\])?\s*(?:\{([^}]*)\})?:(.*)$/;
  const unq = (k) => { const s = k.trim(); if (s.startsWith('"')) { try { return JSON.parse(s); } catch { return s.slice(1, -1); } } return s; };
  const row = (s, d) => (d && d !== ',' ? String(s).split(d).map((x) => scalar(x)) : csvRow(String(s)));
  function block(ind) { // the value of a key with nothing after its ':' — a deeper object, or a list when the next line is an item
    if (i >= lines.length || lines[i].ind <= ind) return {};
    return lines[i].t.startsWith('- ') || lines[i].t === '-' ? list(ind) : object(lines[i].ind);
  }
  function object(ind) {
    const out = {};
    while (i < lines.length && lines[i].ind >= ind) {
      const l = lines[i];
      if (l.ind > ind) { i++; continue; } // a stray deeper line
      if (l.t.startsWith('- ') || l.t === '-') break;
      const m = HEAD.exec(l.t); i++;
      if (!m) continue;
      const key = unq(m[1]); const n = m[2]; const d = m[3] === '\t' ? '\t' : m[3] || ','; const rest = m[5].trim();
      if (n !== undefined) {
        if (m[4] !== undefined) out[key] = table(ind, m[4].split(d === ',' ? ',' : d).map((c) => unq(c)).filter(Boolean), d);
        else out[key] = rest ? row(rest, d) : block(ind);
        if (!Array.isArray(out[key])) out[key] = Object.keys(out[key]).length ? [out[key]] : [];
      } else out[key] = rest ? scalar(rest) : block(ind);
    }
    return out;
  }
  function table(ind, cols, d) {
    const out = [];
    while (i < lines.length && lines[i].ind > ind) {
      const f = row(lines[i].t, d); i++; const o = {};
      cols.forEach((c, k) => { if (k < f.length) o[c] = f[k]; });
      out.push(o);
    }
    return out;
  }
  function list(parentInd) {
    const out = []; const ind = lines[i].ind;
    while (i < lines.length && lines[i].ind > parentInd) {
      const l = lines[i];
      if (l.ind !== ind) { i++; continue; }
      if (!(l.t.startsWith('- ') || l.t === '-')) break;
      const body = l.t === '-' ? '' : l.t.slice(2).trim();
      if (!body) { i++; out.push(block(ind)); continue; }
      const m = HEAD.exec(body);
      if (m && !/^\[/.test(body)) { lines[i] = { ind: ind + 2, t: body }; out.push(object(ind + 2)); continue; }
      const inl = /^\[(\d*)([|\t,]?)\]:(.*)$/.exec(body);
      i++; out.push(inl ? row(inl[3].trim(), inl[2] === '\t' ? '\t' : inl[2] || ',') : scalar(body));
    }
    return out;
  }
  if (!lines.length) return null;
  if (lines[0].t.startsWith('- ')) return list(-1);
  const root = /^\[(\d*)([|\t,]?)\](?:\{([^}]*)\})?:(.*)$/.exec(lines[0].t);
  if (root) { i = 1; const d = root[2] || ','; return root[3] !== undefined ? table(lines[0].ind, root[3].split(d).map((c) => unq(c)), d) : root[4].trim() ? row(root[4].trim(), d) : list(lines[0].ind); }
  return object(lines[0].ind);
}

/**
 * The tables of a Spaces answer (spaces_state / spaces_get_nodes): a header `name[count]{col1,col2,…}:` followed by indented
 * CSV rows, a quoted field being a JSON string (escapes inside) → { name: [{ col: value }] }. Unquoted `null`, numbers and
 * booleans are typed; a row with too few fields keeps what it has. Never throws.
 */
export function parseTables(text) {
  const out = {};
  const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
  let cols = null; let name = null;
  for (const l of lines) {
    const head = /^\s*([A-Za-z][\w-]*)\[\d*\]\{([^}]*)\}:\s*$/.exec(l);
    if (head) { name = head[1]; cols = head[2].split(',').map((c) => c.trim()).filter(Boolean); out[name] = out[name] || []; continue; }
    if (!cols) continue;
    if (!/^\s+\S/.test(l)) { cols = null; name = null; continue; } // the table ended
    const fields = csvRow(l.trim());
    if (!fields.length) continue;
    const row = {};
    cols.forEach((c, i) => { row[c] = i < fields.length ? fields[i] : undefined; });
    out[name].push(row);
  }
  return out;
}
/** One CSV row of the tables above → typed fields (a quoted field is read as a JSON string). */
export function csvRow(line) {
  const out = []; let i = 0; const s = String(line);
  while (i <= s.length) {
    if (s[i] === '"') {
      let j = i + 1; let buf = '"';
      while (j < s.length) { const ch = s[j]; buf += ch; if (ch === '\\' && j + 1 < s.length) { buf += s[j + 1]; j += 2; continue; } if (ch === '"') break; j++; }
      let v; try { v = JSON.parse(buf); } catch { v = buf.slice(1, -1); }
      out.push(v);
      i = j + 1;
      if (s[i] === ',') i++; else if (i >= s.length) break; else { const k = s.indexOf(',', i); if (k < 0) break; i = k + 1; }
      if (i === s.length && s[s.length - 1] === ',') { out.push(''); break; }
      continue;
    }
    const k = s.indexOf(',', i);
    const raw = (k < 0 ? s.slice(i) : s.slice(i, k)).trim();
    out.push(raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : /^-?\d+(\.\d+)?$/.test(raw) && raw.length < 16 ? Number(raw) : raw);
    if (k < 0) break;
    i = k + 1;
    if (i === s.length) { out.push(''); break; }
  }
  return out;
}

/** A tool result's content → data: structuredContent first, else the text as JSON, else the listing. */
export function toolData(result) {
  if (!isObj(result)) return null;
  if (isObj(result.structuredContent)) return result.structuredContent;
  const parts = Array.isArray(result.content) ? result.content : [];
  const text = parts.filter((p) => isObj(p) && p.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('\n').trim();
  if (!text) return null;
  if (text.startsWith('{') || text.startsWith('[')) { try { return JSON.parse(text); } catch { /* the listing below */ } }
  // a Spaces answer carries tables (nodes[n]{…}: rows) beside plain pairs: both are kept
  if (/^\s*[A-Za-z][\w-]*\[\d*\]\{[^}]*\}:\s*$/m.test(text)) {
    const tables = parseTables(text);
    const rest = []; let inTable = false;
    for (const l of text.split('\n')) { if (/^\s*[A-Za-z][\w-]*\[\d*\]\{[^}]*\}:\s*$/.test(l)) { inTable = true; continue; } if (inTable && /^\s+\S/.test(l)) continue; inTable = false; rest.push(l); }
    const plain = parseLoose(rest.join('\n'));
    return Object.assign(isObj(plain) ? plain : {}, tables);
  }
  const v = parseLoose(text);
  return isObj(v) || Array.isArray(v) ? v : { text: v };
}

/** The first value found under any of `keys`, at the top or one level down (a `data` wrapper). */
export function pick(data, ...keys) {
  if (!isObj(data)) return undefined;
  for (const k of keys) if (data[k] !== undefined) return data[k];
  const d = isObj(data.data) ? data.data : null;
  if (d) for (const k of keys) if (d[k] !== undefined) return d[k];
  return undefined;
}
