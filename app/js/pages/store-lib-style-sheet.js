// style-sheet — the styles sheet the review screen reads (SF-031 §2 و§4), as pure functions so the parsing and the
(function (root) {
  'use strict';
  // counting can be tested without a browser. The sheet is the one صفوت asked for: SKU · the name · what the product has
  // now · the one to three styles proposed (the strongest first) · how sure · a line of why. The family (the same product
  // in other colours or sizes) is one row on the screen, so the file groups rows by the SKU's base.
  //
  // Nothing here writes: `planOf` says what a run would change, and the screen is what asks for the yes.
  const STYLES_MOST = 3;
  const CONFIDENCE = ['high', 'medium', 'low'];
  const AR = { high: 'عالية', medium: 'متوسطة', low: 'ضعيفة' };

  /** A cell → its styles: the two commas, trimmed, once each, three at most. */
  function stylesIn(cell) {
    const out = [];
    for (const one of String(cell == null ? '' : cell).split(/[,،]/)) {
      const name = one.trim();
      if (name && !out.includes(name)) out.push(name);
    }
    return out.slice(0, STYLES_MOST);
  }

  /**
   * The SKU's base: the family is the same product in another colour or size («IBT-LMP-BLK-L» and «IBT-LMP-RED-M» are
   * one product). The last segment goes (a size), and one more when it is a short code (a colour) — never below two
   * segments, so «IBT-CHR-01» keeps its model.
   */
  function familyOf(sku) {
    const parts = String(sku == null ? '' : sku).trim().toUpperCase().split('-').filter(Boolean);
    if (parts.length <= 2) return parts.join('-');
    const isCode = (one) => /^[A-Z]{1,3}$/.test(one) || /^[0-9]{1,3}$/.test(one);
    if (isCode(parts[parts.length - 1])) parts.pop();
    if (parts.length > 2 && isCode(parts[parts.length - 1])) parts.pop();
    return parts.join('-');
  }

  /** One line of the sheet (an object keyed by its header) → a row, or null when the line carries no SKU. */
  function rowOf(one) {
    const sku = String((one && (one.sku ?? one.SKU)) ?? '').trim();
    if (!sku) return null;
    const confidence = String((one.confidence ?? one['الثقة']) ?? '').trim().toLowerCase();
    return {
      sku,
      name: String((one.name ?? one['الاسم']) ?? '').trim(),
      current: stylesIn(one.current ?? one['الحالي']),
      proposed: stylesIn(one.proposed ?? one['المقترح']),
      confidence: CONFIDENCE.includes(confidence) ? confidence : 'low',
      reason: String((one.reason ?? one['السبب']) ?? '').trim(),
      family: familyOf(sku),
    };
  }

  /**
   * A CSV → rows. The first line is the header; a quoted cell may hold a comma (the two-commas rule is for the styles,
   * and a reason is prose). A row without a SKU is skipped — it is not a product.
   */
  function parseSheet(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) return [];
    const head = splitLine(lines[0]).map((h) => h.trim().toLowerCase().replace(/^\uFEFF/, ''));
    const rows = [];
    for (const line of lines.slice(1)) {
      const cells = splitLine(line);
      const one = {};
      head.forEach((h, i) => {
        one[h] = cells[i] == null ? '' : cells[i];
      });
      const row = rowOf(one);
      if (row) rows.push(row);
    }
    return rows;
  }

  /** One CSV line → its cells: a cell in quotes may carry commas and doubled quotes. */
  function splitLine(line) {
    const out = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') {
        out.push(cell);
        cell = '';
      } else cell += c;
    }
    out.push(cell);
    return out;
  }

  /** The screen's rows: the family is one row — its members, and the styles they all share (the proposal is the same). */
  function families(rows) {
    const byFamily = new Map();
    for (const row of rows) {
      const one = byFamily.get(row.family) || { family: row.family, rows: [] };
      one.rows.push(row);
      byFamily.set(row.family, one);
    }
    return [...byFamily.values()].map((one) => ({
      ...one,
      name: one.rows[0].name,
      proposed: one.rows[0].proposed,
      current: one.rows[0].current,
      confidence: one.rows[0].confidence,
      reason: one.rows[0].reason,
      changed: one.rows.some((r) => r.proposed.join(', ') !== r.current.join(', ')),
    }));
  }

  /** The families of one confidence, in the sheet's order. */
  const byConfidence = (list, level) => list.filter((one) => one.confidence === level);

  /** What a run would change: the products whose styles differ, and the count the screen says out loud before the yes. */
  function planOf(list) {
    const rows = list.flatMap((one) => one.rows).filter((r) => r.proposed.join(', ') !== r.current.join(', '));
    return { products: rows.length, rows, skus: rows.map((r) => r.sku) };
  }

  /**
   * What a run would actually do, before anything is written: the products it would change, the SKUs the site does not
   * have, and the SKUs the sheet carries twice. The count the screen says out loud is `change.length` — a count of the
   * sheet's lines would be a lie the moment one SKU is missing or repeated.
   * `known` is the set of SKUs the site really has (or a Map of them); a SKU outside it, or one that appears twice, is
   * refused rather than skipped in silence.
   * @returns {{ change: string[], missing: string[], duplicate: string[] }}
   */
  function auditOf(rows, known) {
    const has = known instanceof Map
      ? (sku) => known.has(sku)
      : (sku) => (known instanceof Set ? known.has(sku) : Array.isArray(known) ? known.includes(sku) : true);
    const seen = new Map();
    for (const row of rows) seen.set(row.sku, (seen.get(row.sku) || 0) + 1);
    const duplicate = [...seen].filter(([, n]) => n > 1).map(([sku]) => sku);
    const missing = [...seen.keys()].filter((sku) => !has(sku));
    const change = [];
    for (const row of rows) {
      if (seen.get(row.sku) > 1) continue;
      if (missing.includes(row.sku)) continue;
      if (row.proposed.join(', ') === row.current.join(', ')) continue;
      if (!change.includes(row.sku)) change.push(row.sku);
    }
    return { change, missing, duplicate };
  }

  /** The run in batches: the screen applies ten, shows where it got to, and can stop. */
  const batchesOf = (rows, size = 10) => {
    const out = [];
    for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
    return out;
  };

  /** The confidence's Arabic name, for the screen's own words. */
  const confidenceAr = (level) => AR[level] || AR.low;

  root.IBStyleSheet = {
    STYLES_MOST,
    CONFIDENCE,
    stylesIn,
    familyOf,
    rowOf,
    parseSheet,
    families,
    byConfidence,
    planOf,
    auditOf,
    batchesOf,
    confidenceAr,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
