(function (root) {
  'use strict';

  const STYLES_MOST = 3;
  const CONFIDENCE = ['high', 'medium', 'low'];
  const AR = { high: 'عالية', medium: 'متوسطة', low: 'ضعيفة' };

  function stylesIn(cell) {
    const out = [];
    for (const one of String(cell == null ? '' : cell).split(/[,،]/)) {
      const name = one.trim();
      if (name && !out.includes(name)) out.push(name);
    }
    return out.slice(0, STYLES_MOST);
  }

  function familyOf(sku) {
    const parts = String(sku == null ? '' : sku).trim().toUpperCase().split('-').filter(Boolean);
    if (parts.length <= 2) return parts.join('-');
    const isCode = (one) => /^[A-Z]{1,3}$/.test(one) || /^[0-9]{1,3}$/.test(one);
    if (isCode(parts[parts.length - 1])) parts.pop();
    if (parts.length > 2 && isCode(parts[parts.length - 1])) parts.pop();
    return parts.join('-');
  }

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

  const byConfidence = (list, level) => list.filter((one) => one.confidence === level);

  function planOf(list) {
    const rows = list.flatMap((one) => one.rows).filter((r) => r.proposed.join(', ') !== r.current.join(', '));
    return { products: rows.length, rows, skus: rows.map((r) => r.sku) };
  }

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

  const batchesOf = (rows, size = 10) => {
    const out = [];
    for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
    return out;
  };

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
