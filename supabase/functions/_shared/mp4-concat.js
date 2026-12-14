// The clips of a video put one after the other on our own server — no Magnific (Safwat 7 Dec: «متسخدمش ماجنفيك»; the campaign's
// Higgsfield video was assembled on Magnific before). A remux, not an encode: every clip's samples are copied as they are into one
// MP4 (moov first, so it plays while it downloads), each track's sample tables joined, and each clip's own edit (the encoder's
// start delay — B-frames, AAC priming) kept, so every clip plays exactly as it did on its own: its pictures never past its last one,
// its sound stopping with its pictures on one of its own frames (silent AAC frames after it where it is shorter) — no clip's sound
// drifts ahead of its pictures. Edits that play straight on (the next clip's pictures starting where the last one's stop) are written
// as ONE entry, as any single video has it: Windows' players (Media Foundation) read an edit list of one entry a clip wrongly — past
// the first entry they skip the next clip's first picture and paint its pictures over the clip before (Safwat 14 Dec, R3 in Windows
// Media Player: «بص الفيديو عامل ازاي ف الجزء اللي قبل النقلة»). Clips of one model at one quality share their codec setup; one
// that differs plays on the first clip's sample entry with its own parameter sets in front of its first picture (in-band).
// Only the tracks every clip has (video, and sound when they all have it) are kept; anything this cannot read = an Error with a
// short code (mp4: …), and nothing half-made comes out. Pure JS — the Edge Function (Deno) and the tests (node) use the same file.

const HANDLERS = ['vide', 'soun'];
const MAX_U32 = 0xffffffff;
// a track's samples at most (two hours of 120 fps pictures, or of 48 kHz AAC frames — far past any clip or music here): a file whose tables
// claim more is refused before anything is read, so no file — a member's music upload among them — makes the parser loop on and on
const MAX_SAMPLES = 1_000_000;

const fail = (what) => { const e = new Error('mp4: ' + what); e.code = what; return e; };
const u16 = (b, o) => (b[o] << 8) | b[o + 1];
const u32 = (b, o) => b[o] * 16777216 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
const i32 = (b, o) => (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
const i64 = (b, o) => { const hi = i32(b, o); return hi * 4294967296 + u32(b, o + 4); };
const str4 = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

/** The boxes between two offsets → [{ type, start, hdr, end }]. */
function boxes(b, start, end) {
  const out = []; let o = start;
  while (o + 8 <= end) {
    let size = u32(b, o); const type = str4(b, o + 4); let hdr = 8;
    if (size === 1) { if (o + 16 > end) throw fail('box'); size = u64(b, o + 8); hdr = 16; }
    else if (size === 0) size = end - o;
    if (size < hdr || o + size > end) throw fail('box');
    out.push({ type, start: o, hdr, end: o + size });
    o += size;
  }
  return out;
}
const kid = (b, box, type) => boxes(b, box.start + box.hdr, box.end).find((x) => x.type === type) || null;
// a sample table's count, read at `at` inside its box, checked against the box (count × width bytes after it) and MAX_SAMPLES
const count = (b, x, at, width, what) => { const n = u32(b, at); if (n > MAX_SAMPLES || at + 4 + n * width > x.end) throw fail(what); return n; };
const need = (x, what) => { if (!x) throw fail(what); return x; };
const body = (box) => box.start + box.hdr; // where a box's payload starts (a full box: its version byte)

/** One track of one clip: its handler, timescale, sample entries, and every sample (size, duration, composition offset, sync) and chunk.
 *  budget: { left } — the samples the whole file may still have (MAX_SAMPLES across its tracks, not each). */
function readTrack(b, trak, budget = { left: MAX_SAMPLES }) {
  const tkhd = need(kid(b, trak, 'tkhd'), 'tkhd');
  const mdia = need(kid(b, trak, 'mdia'), 'mdia');
  const mdhd = need(kid(b, mdia, 'mdhd'), 'mdhd');
  const hdlr = need(kid(b, mdia, 'hdlr'), 'hdlr');
  const minf = need(kid(b, mdia, 'minf'), 'minf');
  const stbl = need(kid(b, minf, 'stbl'), 'stbl');
  const handler = str4(b, body(hdlr) + 8);
  const mv = b[body(mdhd)];
  const timescale = mv === 1 ? u32(b, body(mdhd) + 20) : u32(b, body(mdhd) + 12);
  if (!timescale) throw fail('timescale');
  const trackId = b[body(tkhd)] === 1 ? u32(b, body(tkhd) + 20) : u32(b, body(tkhd) + 12);
  // the sample entries (avc1 / hvc1 / mp4a …) as bytes — compared whole between clips
  const stsd = need(kid(b, stbl, 'stsd'), 'stsd');
  const nEntries = u32(b, body(stsd) + 4);
  const entries = boxes(b, body(stsd) + 8, stsd.end).slice(0, nEntries).map((e) => b.subarray(e.start, e.end));
  if (!entries.length) throw fail('stsd');
  // the samples' sizes
  const stsz = kid(b, stbl, 'stsz');
  let sizes;
  if (stsz) {
    const fixed = u32(b, body(stsz) + 4); const n = count(b, stsz, body(stsz) + 8, fixed ? 0 : 4, 'stsz');
    if (fixed && n * fixed > b.length) throw fail('stsz'); // every sample has its bytes in the file
    sizes = new Array(n);
    for (let i = 0; i < n; i++) sizes[i] = fixed || u32(b, body(stsz) + 12 + 4 * i);
  } else {
    const z2 = need(kid(b, stbl, 'stz2'), 'stsz'); const field = b[body(z2) + 7]; const n = count(b, z2, body(z2) + 8, 0, 'stsz');
    if (![4, 8, 16].includes(field) || body(z2) + 12 + Math.ceil(n * field / 8) > z2.end) throw fail('stsz');
    sizes = new Array(n); const at = body(z2) + 12;
    for (let i = 0; i < n; i++) sizes[i] = field === 16 ? u16(b, at + 2 * i) : field === 8 ? b[at + i] : (i % 2 ? b[at + (i >> 1)] & 15 : b[at + (i >> 1)] >> 4);
  }
  const n = sizes.length;
  if (n > budget.left) throw fail('samples'); budget.left -= n;
  // their durations (stts runs) and composition offsets (ctts runs)
  const stts = need(kid(b, stbl, 'stts'), 'stts');
  const deltas = new Array(n); let k = 0;
  for (let i = 0, runs = count(b, stts, body(stts) + 4, 8, 'stts'); i < runs && k < n; i++) {
    const many = u32(b, body(stts) + 8 + 8 * i); const delta = u32(b, body(stts) + 12 + 8 * i);
    for (let j = 0; j < many && k < n; j++) deltas[k++] = delta;
  }
  if (k !== n) throw fail('stts');
  const ctts = kid(b, stbl, 'ctts'); let cts = null;
  if (ctts) {
    const signed = b[body(ctts)] === 1; cts = new Array(n); k = 0;
    for (let i = 0, runs = count(b, ctts, body(ctts) + 4, 8, 'ctts'); i < runs && k < n; i++) {
      const many = u32(b, body(ctts) + 8 + 8 * i); const off = signed ? i32(b, body(ctts) + 12 + 8 * i) : u32(b, body(ctts) + 12 + 8 * i);
      for (let j = 0; j < many && k < n; j++) cts[k++] = off;
    }
    if (k !== n) throw fail('ctts');
  }
  // the sync samples (none listed = all of them)
  const stss = kid(b, stbl, 'stss'); let sync = null;
  if (stss) { const m = count(b, stss, body(stss) + 4, 4, 'stss'); sync = new Set(); for (let i = 0; i < m; i++) sync.add(u32(b, body(stss) + 8 + 4 * i)); }
  // the chunks: offset, samples, sample entry
  const stco = kid(b, stbl, 'stco'); const co64 = kid(b, stbl, 'co64');
  const offsets = [];
  if (stco) for (let i = 0, m = count(b, stco, body(stco) + 4, 4, 'stco'); i < m; i++) offsets.push(u32(b, body(stco) + 8 + 4 * i));
  else if (co64) for (let i = 0, m = count(b, co64, body(co64) + 4, 8, 'stco'); i < m; i++) offsets.push(u64(b, body(co64) + 8 + 8 * i));
  else throw fail('stco');
  const stsc = need(kid(b, stbl, 'stsc'), 'stsc'); const runs = count(b, stsc, body(stsc) + 4, 12, 'stsc'); const sc = [];
  for (let i = 0; i < runs; i++) sc.push({ first: u32(b, body(stsc) + 8 + 12 * i), per: u32(b, body(stsc) + 12 + 12 * i), sdi: u32(b, body(stsc) + 16 + 12 * i) });
  // the runs' first chunks from 1, each after the one before and within the chunks — walked with the chunks in one pass (a security
  // review, 14 Dec: a run searched from the start for every chunk made a crafted file chunks × runs long)
  if (sc.length && sc[0].first !== 1) throw fail('stsc');
  for (let i = 1; i < sc.length; i++) if (!(sc[i].first > sc[i - 1].first && sc[i].first <= offsets.length)) throw fail('stsc');
  const chunks = []; let sample = 0; let ri = 0;
  for (let c = 0; c < offsets.length; c++) {
    while (ri + 1 < sc.length && sc[ri + 1].first <= c + 1) ri += 1;
    const r = sc.length ? sc[ri] : null;
    if (!r || !r.per || r.sdi < 1 || r.sdi > entries.length) throw fail('stsc');
    let bytes = 0; for (let j = 0; j < r.per; j++) { if (sample + j >= n) throw fail('stsc'); bytes += sizes[sample + j]; }
    chunks.push({ offset: offsets[c], samples: r.per, first: sample, bytes, sdi: r.sdi });
    sample += r.per;
  }
  if (sample !== n) throw fail('stsc');
  for (const c of chunks) if (c.offset + c.bytes > b.length) throw fail('chunk');
  // the edit list (in the movie's timescale; media time in the track's)
  let edits = null; const edts = kid(b, trak, 'edts');
  if (edts) {
    const elst = kid(b, edts, 'elst');
    if (elst) {
      const v = b[body(elst)]; const m = count(b, elst, body(elst) + 4, v === 1 ? 20 : 12, 'elst'); edits = []; let p = body(elst) + 8;
      for (let i = 0; i < m; i++) {
        const seg = v === 1 ? u64(b, p) : u32(b, p); const media = v === 1 ? i64(b, p + 8) : i32(b, p + 4); p += v === 1 ? 20 : 12;
        edits.push({ seg, media });
      }
    }
  }
  return { handler, timescale, trackId, entries, sizes, deltas, cts, sync, chunks, edits, raw: { trak, tkhd, mdia, mdhd, hdlr, minf, stbl } };
}

/** A whole clip: its movie timescale and its video / sound tracks (one of each kept). */
function readClip(b) {
  if (!(b instanceof Uint8Array) || b.length < 16) throw fail('file');
  const top = boxes(b, 0, b.length);
  const ftyp = top.find((x) => x.type === 'ftyp'); const moov = need(top.find((x) => x.type === 'moov'), 'moov');
  if (boxes(b, body(moov), moov.end).some((x) => x.type === 'mvex')) throw fail('fragmented');
  const mvhd = need(kid(b, moov, 'mvhd'), 'mvhd');
  const movieTs = b[body(mvhd)] === 1 ? u32(b, body(mvhd) + 20) : u32(b, body(mvhd) + 12);
  if (!movieTs) throw fail('timescale');
  // at most 16 tracks; only the pictures' and the sound's read (each by its handler first), all of them on one sample budget
  const traks = boxes(b, body(moov), moov.end).filter((x) => x.type === 'trak'); if (traks.length > 16) throw fail('tracks');
  const budget = { left: MAX_SAMPLES };
  const handlerOf = (t) => { const mdia = kid(b, t, 'mdia'); const hdlr = mdia && kid(b, mdia, 'hdlr'); return hdlr && body(hdlr) + 12 <= hdlr.end ? str4(b, body(hdlr) + 8) : null; };
  const tracks = traks.filter((t) => HANDLERS.includes(handlerOf(t))).map((t) => readTrack(b, t, budget));
  return { b, ftyp, moov, mvhd, movieTs, tracks };
}

// a sample entry's codec setup, for telling two clips' entries apart: its own fields and child boxes without the bitrate notes
// (btrt, and the bitrates of an esds) — clips of one model differ only there, and one entry serves them all
const VISUAL = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'vp08', 'vp09', 'av01', 'mp4v']);
function varint(b, o) { let n = 0; let i = 0; for (; i < 4; i++) { const x = b[o + i]; n = (n << 7) | (x & 127); if (!(x & 128)) break; } return { n, len: i + 1 }; }
function entryKey(e) {
  const type = str4(e, 4); const fixed = VISUAL.has(type) ? 86 : type === 'mp4a' ? 36 : 0;
  if (!fixed || e.length < fixed) return Array.from(e).join(',');
  const head = Array.from(e.subarray(8 + 8, fixed)); // past the size, type, reserved and data reference index
  const kids = boxes(e, fixed, e.length).filter((x) => x.type !== 'btrt').map((x) => {
    const c = e.slice(x.start, x.end);
    if (x.type === 'esds') { // ES_Descriptor › DecoderConfigDescriptor: bufferSizeDB, maxBitrate and avgBitrate zeroed
      let o = 8 + 4; if (c[o] === 3) { const s = varint(c, o + 1); o += 1 + s.len; const fl = c[o + 2]; o += 3; if (fl & 128) o += 2; if (fl & 64) o += 1 + c[o]; if (fl & 32) o += 2;
        if (c[o] === 4) { const d = varint(c, o + 1); o += 1 + d.len + 2; for (let i = 0; i < 11 && o + i < c.length; i++) c[o + i] = 0; } }
    }
    return Array.from(c).join(',');
  });
  return type + '|' + head.join(',') + '|' + kids.join('|');
}

// a video clip whose codec setup differs from the first clip's (another level, another profile): its parameter sets (SPS / PPS,
// and VPS for HEVC) go in front of its first picture — in-band — and it plays on the first clip's sample entry; every decoder
// takes parameter sets from the stream, while a second sample entry is not followed by all of them
function paramSets(e) {
  const type = str4(e, 4); if (!VISUAL.has(type) || e.length < 86) return null;
  const cfg = boxes(e, 86, e.length).find((x) => x.type === 'avcC' || x.type === 'hvcC'); if (!cfg) return null;
  const c = e.subarray(cfg.start + cfg.hdr, cfg.end); const nals = [];
  try {
    if (cfg.type === 'avcC') {
      const size = (c[4] & 3) + 1; let p = 6;
      for (let i = 0, n = c[5] & 31; i < n; i++) { const len = u16(c, p); nals.push(c.subarray(p + 2, p + 2 + len)); p += 2 + len; }
      for (let i = 0, n = c[p++]; i < n; i++) { const len = u16(c, p); nals.push(c.subarray(p + 2, p + 2 + len)); p += 2 + len; }
      return nals.length && p <= c.length ? { size, nals } : null;
    }
    const size = (c[21] & 3) + 1; let p = 23;
    for (let a = 0, arrays = c[22]; a < arrays; a++) { p += 1; const n = u16(c, p); p += 2; for (let i = 0; i < n; i++) { const len = u16(c, p); nals.push(c.subarray(p + 2, p + 2 + len)); p += 2 + len; } }
    return nals.length && p <= c.length ? { size, nals } : null;
  } catch { return null; }
}
function inband(ps) { // the parameter sets as NAL units with their length in front (the stream's own length size)
  const parts = []; for (const n of ps.nals) { const len = new Uint8Array(ps.size); let v = n.length; for (let i = ps.size - 1; i >= 0; i--) { len[i] = v & 255; v = Math.floor(v / 256); } parts.push(len, n); }
  return cat(parts);
}

// one silent AAC-LC frame (raw, as an MP4 holds it): a single-channel element (mono) or a channel pair (stereo) with one band on the
// zero codebook, then END — it decodes to silence at any sample rate. A clip's sound shorter than its pictures is filled up with
// them; any other sound (another AAC profile, another codec, an explicit rate) = null, and its clip keeps the sound it has
const SILENT_AAC = { 1: Uint8Array.of(0x00, 0xc8, 0x00, 0x80, 0x23, 0x80), 2: Uint8Array.of(0x21, 0x00, 0x49, 0x90, 0x02, 0x19, 0x00, 0x23, 0x80) };
function silentFrame(e) {
  if (!e || e.length < 36 || str4(e, 4) !== 'mp4a' || u16(e, 16) !== 0) return null; // an ISO sound entry (not QuickTime v1 / v2)
  const esds = boxes(e, 36, e.length).find((x) => x.type === 'esds'); if (!esds) return null;
  const c = e.subarray(esds.start, esds.end); let o = 12;
  try {
    if (c[o] !== 3) return null; const s = varint(c, o + 1); o += 1 + s.len; const fl = c[o + 2]; o += 3; if (fl & 128) o += 2; if (fl & 64) o += 1 + c[o]; if (fl & 32) o += 2;
    if (c[o] !== 4) return null; const d = varint(c, o + 1); o += 1 + d.len; if (c[o] !== 0x40) return null; o += 13; // MPEG-4 audio
    if (c[o] !== 5) return null; const a = varint(c, o + 1); o += 1 + a.len; if (o + 2 > c.length) return null;
    const aot = c[o] >> 3; const rate = ((c[o] & 7) << 1) | (c[o + 1] >> 7); const ch = (c[o + 1] >> 3) & 15;
    return aot === 2 && rate !== 15 ? SILENT_AAC[ch] || null : null; // AAC LC, a listed rate, mono / stereo
  } catch { return null; }
}

// ---- writing
const cat = (parts) => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
function box(type, ...parts) {
  const inner = cat(parts.filter(Boolean)); const size = 8 + inner.length;
  if (size > MAX_U32) throw fail('size');
  const out = new Uint8Array(size); const dv = new DataView(out.buffer);
  dv.setUint32(0, size); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(inner, 8); return out;
}
const full = (type, version, flags, ...parts) => { const vf = new Uint8Array(4); vf[0] = version; vf[1] = (flags >> 16) & 255; vf[2] = (flags >> 8) & 255; vf[3] = flags & 255; return box(type, vf, ...parts); };
function table(count, width, fill) { // [count u32][entries]
  const out = new Uint8Array(4 + count * width); const dv = new DataView(out.buffer); dv.setUint32(0, count); fill(dv, 4); return out;
}
const setU64 = (dv, o, v) => { dv.setUint32(o, Math.floor(v / 4294967296)); dv.setUint32(o + 4, v >>> 0); };
// a box copied from a clip with one field changed (its duration) — the version decides where the field is
function patched(b, x, at, value) {
  const out = b.slice(x.start, x.end); const dv = new DataView(out.buffer, out.byteOffset, out.byteLength); const v = out[x.hdr];
  const o = x.hdr + (v === 1 ? at[1] : at[0]);
  if (v === 1) setU64(dv, o, value); else { if (value > MAX_U32) throw fail('duration'); dv.setUint32(o, value); }
  return out;
}
const runs = (vals) => { const out = []; for (const v of vals) { const last = out[out.length - 1]; if (last && last[1] === v) last[0] += 1; else out.push([1, v]); } return out; };
// an edit list from { seg (the movie's timescale), media (the track's; −1 = an empty edit) } — version 1 only where a field needs it
function elstBox(edits) {
  const v1 = edits.some((e) => e.seg > MAX_U32 || e.media > 0x7fffffff); const w = v1 ? 20 : 12;
  return full('elst', v1 ? 1 : 0, 0, table(edits.length, w, (dv, o) => edits.forEach((e, i) => {
    const p = o + i * w;
    if (v1) { setU64(dv, p, e.seg); if (e.media < 0) { dv.setUint32(p + 8, MAX_U32); dv.setUint32(p + 12, MAX_U32); } else setU64(dv, p + 8, e.media); dv.setInt16(p + 16, 1); dv.setInt16(p + 18, 0); }
    else { dv.setUint32(p, e.seg); dv.setInt32(p + 4, e.media); dv.setInt16(p + 8, 1); dv.setInt16(p + 10, 0); }
  })));
}
// edits that play straight on as one: an edit whose media starts where the one before stops (short of it only by its duration floored
// to the movie's timescale — less than one tick of the movie) joins it, so clips laid one after the other are ONE edit, as a single
// video has it — Windows' players (Media Foundation) skip the next clip's first picture past the first entry of a list and paint its
// pictures over the clip before (Safwat 14 Dec, R3). Anything else stays as it was: an empty edit (a pause), the sound of a clip cut
// short or with priming to skip (at least a frame missing between two edits), two edits that overlap
function joinEdits(edits, ts, movieTs) {
  const out = []; const tick = ts / movieTs;
  for (const e of edits) {
    const end = e.media >= 0 ? e.media + e.seg * tick : null; const last = out[out.length - 1];
    if (last && last.media >= 0 && e.media >= 0) {
      const gap = e.media - last.end;
      if (gap > -1e-6 && gap < tick) { last.seg = Math.floor((end - last.media) / tick + 1e-9); last.end = end; continue; }
    }
    out.push({ seg: e.seg, media: e.media, end });
  }
  return out.map(({ seg, media }) => ({ seg, media }));
}
// where a track's first picture shows on its own media timeline (its decode time plus composition offset, the earliest of all) — a
// clip with no edit list starts there in a cut, so its B-frame delay never shows the clip before it a second time
function firstShown(t) {
  if (!t.cts) return 0;
  let d = 0; let m = Infinity;
  for (let i = 0; i < t.deltas.length; i++) { m = Math.min(m, d + t.cts[i]); d += t.deltas[i]; }
  return Number.isFinite(m) ? Math.max(0, m) : 0;
}

/**
 * The clips (MP4 bytes, in order) as one MP4 → Uint8Array. One clip = that clip as it came. { sound: false } = their pictures only.
 * Throws Error('mp4: <code>') — file · box · moov · fragmented · tracks · stsd · stts · stsc · stco · chunk · timescale · duration · size.
 */
export function concatMp4(files, { sound: keep = true } = {}) {
  if (!Array.isArray(files) || !files.length) throw fail('file');
  if (files.length === 1) return keep ? files[0] : withSound(files[0], null);
  const clips = files.map(readClip);
  // the kinds of track every clip has once (a clip without sound = the video goes out silent); sound: false = the pictures only (Safwat
  // 14 Dec: a video of several clips never keeps their own sound — one music under it all, or none)
  const kinds = HANDLERS.filter((h) => (h !== 'soun' || keep) && clips.every((c) => c.tracks.filter((t) => t.handler === h).length === 1));
  if (!kinds.includes('vide')) throw fail('tracks');
  const first = clips[0];
  // the movie's timescale: the sound's own rate when there is sound — each clip's sound then stops exactly on one of its frames
  // (a player built on ffmpeg, Chrome among them, plays a sound frame an edit cuts whole, so a cut frame = the next clip's sound
  // that much later, clip after clip); with no sound, the first clip's
  const sound = kinds.includes('soun') ? first.tracks.find((t) => t.handler === 'soun') : null;
  const movieTs = sound && sound.timescale >= 1000 && sound.timescale <= 192000 ? sound.timescale : first.movieTs;
  const ends = []; let heard = 0; // where each clip's pictures stop on the movie's timeline · where the sound got to so far
  const outTracks = kinds.map((h) => {
    const ref = first.tracks.find((t) => t.handler === h); const ts = ref.timescale;
    const entries = []; const keys = []; const sizes = []; const deltas = []; const cts = []; const syncs = []; const chunks = []; const edits = [];
    // each clip's start delay on this track (its edit's media start — B-frames, AAC priming — in this track's timescale): every clip
    // is given the longest one, so one clip's last pictures never fall inside the next clip's edit (mixed B-frame / no B-frame clips)
    const delayOf = (t) => { const e = t.edits && t.edits.find((x) => x.media >= 0); return Math.round((e ? e.media : firstShown(t)) * ts / t.timescale); };
    const delays = clips.map((c) => delayOf(c.tracks.find((t) => t.handler === h))); const maxDelay = Math.max(...delays);
    const anyCts = clips.some((c) => c.tracks.find((t) => t.handler === h).cts) || delays.some((d) => d !== maxDelay);
    const anySync = clips.some((c) => c.tracks.find((t) => t.handler === h).sync);
    let base = 0; // where each clip's media starts on the joined track (its timescale)
    clips.forEach((c, ci) => {
      const t = c.tracks.find((x) => x.handler === h);
      let pre = null; // this clip's parameter sets in-band (a video whose setup differs from the first clip's)
      if (h === 'vide' && ci > 0 && t.entries.length === 1 && entries.length && !keys.includes(entryKey(t.entries[0]))) {
        const mine = paramSets(t.entries[0]); const base0 = paramSets(entries[0]);
        if (mine && base0 && mine.size === base0.size && str4(t.entries[0], 4) === str4(entries[0], 4)) pre = inband(mine);
      }
      const map = pre ? [1] : t.entries.map((e) => { const key = entryKey(e); let i = keys.indexOf(key); if (i < 0) { entries.push(e); keys.push(key); i = entries.length - 1; } return i + 1; });
      const ratio = ts / t.timescale; const shift = maxDelay - delays[ci];
      let cumIn = 0; let prevOut = 0; let end = 0; // end: where the clip's last picture / sound stops showing (its composition end)
      const bounds = []; // where each of its samples ends (sound: the only places an edit may stop)
      for (let i = 0; i < t.sizes.length; i++) {
        sizes.push(t.sizes[i] + (pre && i === 0 ? pre.length : 0));
        cumIn += t.deltas[i]; const out = Math.round(cumIn * ratio); deltas.push(out - prevOut); prevOut = out; bounds.push(out);
        const off = t.cts ? Math.round(t.cts[i] * ratio) : 0; cts.push(off + shift);
        end = Math.max(end, out + off);
        syncs.push(!t.sync || t.sync.has(i + 1));
      }
      let media = prevOut;
      t.chunks.forEach((ch, k) => chunks.push({ clip: ci, src: ch.offset, bytes: ch.bytes, samples: ch.samples, sdi: map[ch.sdi - 1], pre: pre && k === 0 && ch.first === 0 ? pre : null }));
      // the clip's own edit (its start delay / priming) as entries of the joined list — else the whole clip from its first picture; never
      // past the clip's own last picture / sound: an edit rounded up to the movie's milliseconds (Seedance: 5042 ms on 5041.67 ms of
      // pictures) reaches into the next clip and shows its first picture twice
      const own = t.edits && t.edits.length ? t.edits : [{ seg: 0, media: firstShown(t) }]; const mine = [];
      for (const e of own) {
        if (e.media < 0) { const seg = Math.round(e.seg * movieTs / c.movieTs); if (seg > 0) mine.push({ seg, media: -1 }); continue; } // an empty edit (a pause)
        const start = Math.round(e.media * ratio); const room = Math.floor(Math.max(0, end - start) * movieTs / ts);
        const seg = e.seg > 0 ? Math.min(room, Math.round(e.seg * movieTs / c.movieTs)) : room;
        if (seg > 0) mine.push({ seg, start });
      }
      if (h === 'vide') ends.push((ends.length ? ends[ends.length - 1] : 0) + mine.reduce((x, e) => x + e.seg, 0));
      else {
        // the sound stops where the clip's pictures stop, to the nearest of its own frames: cut where it runs longer, silent frames
        // after it where it is shorter (Seedance: ~82 ms short a clip) — counted from where the sound got to, so the next clip's
        // sound starts with its own pictures (at most half a frame off) and nothing drifts from clip to clip
        const one = own.length === 1 && mine.length === 1 && mine[0].media !== -1 && !t.cts ? mine[0] : null;
        if (one) {
          const lastCh = t.chunks[t.chunks.length - 1]; const dur = t.deltas.length ? Math.round(t.deltas[0] * ratio) : 0;
          const frame = lastCh && dur > 0 ? silentFrame(t.entries[lastCh.sdi - 1]) : null; // AAC LC: every frame plays `dur` long
          const short = frame && bounds.length > 1 ? dur - (bounds[bounds.length - 1] - bounds[bounds.length - 2]) : 0;
          if (short > 0) { deltas[deltas.length - 1] += short; media += short; bounds[bounds.length - 1] += short; } // a last frame listed short (an encoder's remainder) plays whole
          const target = one.start + (ends[ci] - heard) * ts / movieTs; let stop = one.start;
          for (const x of bounds) if (x > one.start && Math.abs(x - target) < Math.abs(stop - target)) stop = x;
          // never more silence than the clip's own pictures last, nor 10 s (a file claiming an hour of pictures = no silence at all)
          const pics = Math.min((ends[ci] - (ci ? ends[ci - 1] : 0)) * ts / movieTs, 10 * ts);
          const k = frame && target > media ? Math.round((target - media) / dur) : 0;
          if (k > 0 && k * dur <= pics + dur && Math.abs(media + k * dur - target) < Math.abs(stop - target)) {
            for (let j = 0; j < k; j++) { sizes.push(frame.length); deltas.push(dur); cts.push(shift); syncs.push(true); }
            chunks.push({ clip: ci, src: Number.MAX_SAFE_INTEGER, bytes: frame.length * k, samples: k, sdi: map[lastCh.sdi - 1], pre: null, fill: frame });
            media += k * dur; stop = media;
          }
          one.seg = Math.round((stop - one.start) * movieTs / ts); if (!one.seg) mine.pop();
        }
        heard += mine.reduce((x, e) => x + e.seg, 0);
      }
      for (const e of mine) edits.push(e.media === -1 ? e : { seg: e.seg, media: base + e.start + shift });
      base += media;
    });
    // the clips' edits that play straight on as one (the pictures: the whole video one edit — Windows plays nothing else right)
    const list = joinEdits(edits, ts, movieTs); const present = list.reduce((x, e) => x + e.seg, 0);
    return { h, ref, ts, entries, sizes, deltas, cts: anyCts ? cts : null, syncs: anySync ? syncs : null, chunks, edits: list, media: base, present };
  });
  // the mdat: each clip's chunks of the kept tracks, in the order they sat in that clip (sound and picture stay interleaved)
  const order = [];
  clips.forEach((c, ci) => {
    const list = [];
    outTracks.forEach((T, ti) => T.chunks.forEach((ch, k) => { if (ch.clip === ci) list.push({ ti, k, ch }); }));
    list.sort((a, b) => a.ch.src - b.ch.src); order.push(...list);
  });
  let dataLen = 0; const at = outTracks.map((T) => new Array(T.chunks.length));
  for (const x of order) { at[x.ti][x.k] = dataLen; dataLen += x.ch.bytes + (x.ch.pre ? x.ch.pre.length : 0); }
  const wide = dataLen + 1048576 > MAX_U32; // co64 and a 64-bit mdat
  const b0 = first.b;
  const build = (base) => {
    const traks = outTracks.map((T, ti) => {
      const raw = T.ref.raw;
      const tkhd = patched(b0, raw.tkhd, [20, 28], T.present);
      const elst = elstBox(T.edits);
      const mdhd = patched(b0, raw.mdhd, [16, 24], T.media);
      const hdlr = b0.slice(raw.hdlr.start, raw.hdlr.end);
      const minfKids = boxes(b0, body(raw.minf), raw.minf.end).filter((x) => x.type !== 'stbl').map((x) => b0.slice(x.start, x.end));
      const stsd = full('stsd', 0, 0, table(T.entries.length, 0, () => {}), ...T.entries);
      const tr = runs(T.deltas);
      const stts = full('stts', 0, 0, table(tr.length, 8, (dv, o) => tr.forEach(([n, d], i) => { dv.setUint32(o + 8 * i, n); dv.setUint32(o + 8 * i + 4, d); })));
      let ctts = null;
      if (T.cts) {
        const cr = runs(T.cts); const neg = cr.some(([, v]) => v < 0);
        ctts = full('ctts', neg ? 1 : 0, 0, table(cr.length, 8, (dv, o) => cr.forEach(([n, v], i) => { dv.setUint32(o + 8 * i, n); if (neg) dv.setInt32(o + 8 * i + 4, v); else dv.setUint32(o + 8 * i + 4, v); })));
      }
      let stss = null;
      if (T.syncs && T.syncs.some((s) => !s)) { const list = []; T.syncs.forEach((s, i) => { if (s) list.push(i + 1); }); stss = full('stss', 0, 0, table(list.length, 4, (dv, o) => list.forEach((v, i) => dv.setUint32(o + 4 * i, v)))); }
      const sc = []; T.chunks.forEach((ch, i) => { const last = sc[sc.length - 1]; if (!last || last.per !== ch.samples || last.sdi !== ch.sdi) sc.push({ first: i + 1, per: ch.samples, sdi: ch.sdi }); });
      const stsc = full('stsc', 0, 0, table(sc.length, 12, (dv, o) => sc.forEach((x, i) => { dv.setUint32(o + 12 * i, x.first); dv.setUint32(o + 12 * i + 4, x.per); dv.setUint32(o + 12 * i + 8, x.sdi); })));
      const stsz = full('stsz', 0, 0, new Uint8Array(4), table(T.sizes.length, 4, (dv, o) => T.sizes.forEach((s, i) => dv.setUint32(o + 4 * i, s))));
      const offs = at[ti].map((v) => base + v);
      const stco = wide ? full('co64', 0, 0, table(offs.length, 8, (dv, o) => offs.forEach((v, i) => setU64(dv, o + 8 * i, v))))
        : full('stco', 0, 0, table(offs.length, 4, (dv, o) => offs.forEach((v, i) => dv.setUint32(o + 4 * i, v))));
      return box('trak', tkhd, box('edts', elst), box('mdia', mdhd, hdlr, box('minf', ...minfKids, box('stbl', stsd, stts, ctts, stss, stsc, stsz, stco))));
    });
    const mvhd = patched(b0, first.mvhd, [16, 24], Math.max(...outTracks.map((T) => T.present)));
    new DataView(mvhd.buffer, mvhd.byteOffset, mvhd.byteLength).setUint32(first.mvhd.hdr + (mvhd[first.mvhd.hdr] === 1 ? 20 : 12), movieTs); // its timescale
    // the next track id: past the kept tracks' ids (the last field of the mvhd)
    new DataView(mvhd.buffer, mvhd.byteOffset, mvhd.byteLength).setUint32(mvhd.length - 4, Math.max(...outTracks.map((T) => T.ref.trackId)) + 1);
    return box('moov', mvhd, ...traks);
  };
  const enc = new TextEncoder();
  const ftyp = first.ftyp ? b0.slice(first.ftyp.start, first.ftyp.end) : box('ftyp', enc.encode('isom'), new Uint8Array([0, 0, 2, 0]), enc.encode('isomiso2avc1mp41'));
  const mdatHdr = wide ? 16 : 8;
  const size = build(0).length; // the offsets do not change the moov's size
  const dataStart = ftyp.length + size + mdatHdr;
  const moov = build(dataStart);
  if (moov.length !== size) throw fail('size');
  const out = new Uint8Array(dataStart + dataLen);
  out.set(ftyp, 0); out.set(moov, ftyp.length);
  const dv = new DataView(out.buffer); const m = ftyp.length + moov.length;
  if (wide) { dv.setUint32(m, 1); out.set([109, 100, 97, 116], m + 4); setU64(dv, m + 8, 16 + dataLen); }
  else { dv.setUint32(m, 8 + dataLen); out.set([109, 100, 97, 116], m + 4); }
  for (const x of order) {
    let o = dataStart + at[x.ti][x.k];
    if (x.ch.pre) { out.set(x.ch.pre, o); o += x.ch.pre.length; }
    if (x.ch.fill) for (let j = 0; j < x.ch.samples; j++) { out.set(x.ch.fill, o); o += x.ch.fill.length; }
    else out.set(clips[x.ch.clip].b.subarray(x.ch.src, x.ch.src + x.ch.bytes), o);
  }
  return out;
}

/** What a clip holds, for a check: its tracks (handler, timescale, samples, media duration) and the movie timescale. */
export function mp4Info(b) {
  const c = readClip(b);
  return { movieTs: c.movieTs, tracks: c.tracks.map((t) => ({ handler: t.handler, timescale: t.timescale, samples: t.sizes.length, media: t.deltas.reduce((x, y) => x + y, 0), entries: t.entries.length, edits: t.edits ? t.edits.length : 0, elst: t.edits || [] })) };
}

// ---- one music track under the whole video (Safwat 14 Dec: «عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات سواء فيديو مشاهد
// منفصلة او متصلة او فيديو كامل»): the video's own sound (each clip's) is dropped and one music file runs from its first picture to its
// last — looped when shorter, stopped with the pictures. A remux too: the video's samples and the music's frames are copied as they are.

// an MP3's layer III frames (an ID3v2 tag first and an ID3v1 tag last are skipped) → { fmt: { rate, ch, spf, oti, kbps }, frames: [{ off, len }] } | null
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }; // by the version bits: 3 MPEG-1 · 2 MPEG-2 · 0 MPEG-2.5
const MP3_KBPS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
function mp3Head(b, o) { // one frame header at o → { rate, kbps, spf, len, ch, ver } | null (layer III, no free format)
  if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
  const ver = (b[o + 1] >> 3) & 3; const layer = (b[o + 1] >> 1) & 3; const bri = b[o + 2] >> 4; const sri = (b[o + 2] >> 2) & 3;
  if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) return null;
  const rate = MP3_RATES[ver][sri]; const kbps = MP3_KBPS[ver === 3 ? 1 : 2][bri]; const spf = ver === 3 ? 1152 : 576;
  const len = Math.floor((spf / 8) * kbps * 1000 / rate) + ((b[o + 2] >> 1) & 1);
  return len >= 4 ? { rate, kbps, spf, len, ch: (b[o + 3] >> 6) === 3 ? 1 : 2, ver } : null;
}
function mp3Frames(b) {
  let o = 0;
  if (b.length > 10 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) o = 10 + (((b[6] & 127) << 21) | ((b[7] & 127) << 14) | ((b[8] & 127) << 7) | (b[9] & 127)) + (b[5] & 16 ? 10 : 0);
  // the first frame: a header whose next frame starts right after it (a stray 0xFF in junk is not a frame)
  for (; o + 4 <= b.length; o++) { const x = mp3Head(b, o); if (x && o + x.len <= b.length && (o + x.len === b.length || mp3Head(b, o + x.len))) break; }
  const frames = []; let fmt = null;
  while (o + 4 <= b.length) {
    const x = mp3Head(b, o); if (!x || o + x.len > b.length) break; // anything else = the end (an ID3v1 tag, junk)
    if (!fmt) fmt = { rate: x.rate, ch: x.ch, spf: x.spf, oti: x.ver === 3 ? 0x6b : 0x69, kbps: x.kbps };
    else if (x.rate !== fmt.rate || x.spf !== fmt.spf) break;
    fmt.kbps = Math.max(fmt.kbps, x.kbps); frames.push({ off: o, len: x.len }); o += x.len;
  }
  // the first frame of a LAME / ffmpeg MP3 is its Xing / Info (or Fraunhofer VBRI) header — a frame with no sound in it; its LAME tag
  // says the encoder's delay, skipped at the start as a player does (ffmpeg: the delay + 529 decoder samples) so the music starts on time
  let delay = 0;
  if (frames.length > 1) {
    const f = frames[0]; const head = String.fromCharCode(...b.subarray(f.off, f.off + Math.min(f.len, 64))); const x = head.search(/Xing|Info/);
    if (x >= 0 || head.includes('VBRI')) {
      frames.shift();
      if (x >= 0) {
        const at = f.off + x; const flags = u32(b, at + 4); let q = at + 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
        const vendor = q + 24 <= f.off + f.len ? str4(b, q) : '';
        if (vendor === 'LAME' || vendor === 'Lavf' || vendor === 'Lavc') { q += 21; delay = (b[q] << 4) | (b[q + 1] >> 4); delay = delay ? delay + 529 : 0; }
      }
    }
  }
  return frames.length ? { fmt, frames, delay } : null;
}
// the MP4 sound sample entry of an MP3 stream: mp4a with an esds of object type MPEG-1 audio (0x6B) / MPEG-2 audio (0x69)
function mp3Entry(fmt) {
  const br = fmt.kbps * 1000; const be = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const dcd = [0x04, 13, fmt.oti, 0x15, 0, 0, 0, ...be(br), ...be(br)]; const sl = [0x06, 1, 0x02];
  const esds = full('esds', 0, 0, Uint8Array.from([0x03, 3 + dcd.length + sl.length, 0, 0, 0, ...dcd, ...sl]));
  const head = new Uint8Array(28); const dv = new DataView(head.buffer);
  dv.setUint16(6, 1); dv.setUint16(16, fmt.ch); dv.setUint16(18, 16); dv.setUint32(24, (fmt.rate * 65536) >>> 0);
  return box('mp4a', head, esds);
}
// the music as samples: an MP4 / M4A = its sound track (AAC as it is, its priming kept as the edit's start); an MP3 = its frames
function musicOf(b) {
  if (!(b instanceof Uint8Array) || b.length < 16) throw fail('music');
  const isMp4 = str4(b, 4) === 'ftyp' || (() => { try { return boxes(b, 0, b.length).some((x) => x.type === 'moov'); } catch { return false; } })();
  if (isMp4) {
    const c = readClip(b); const t = c.tracks.find((x) => x.handler === 'soun'); if (!t) throw fail('music');
    if (str4(t.entries[0], 4) !== 'mp4a') throw fail('music'); // AAC (or MP3) in MP4 — ALAC / AC-3 / PCM do not play everywhere
    const samples = []; for (const ch of t.chunks) { let o = ch.offset; for (let j = 0; j < ch.samples; j++) { const s = ch.first + j; samples.push({ off: o, len: t.sizes[s], dur: t.deltas[s] }); o += t.sizes[s]; } }
    const e = t.edits && t.edits.find((x) => x.media >= 0); const prime = e ? e.media : 0;
    if (t.entries.length !== 1 || t.chunks.some((ch) => ch.sdi !== 1)) throw fail('music');
    return saneMusic({ b, kind: 'mp4', ts: t.timescale, entry: t.entries[0], samples, prime });
  }
  const m = mp3Frames(b); if (!m) throw fail('music');
  return saneMusic({ b, kind: 'mp3', ts: m.fmt.rate, entry: mp3Entry(m.fmt), samples: m.frames.map((f) => ({ off: f.off, len: f.len, dur: m.fmt.spf })), prime: m.delay });
}
// a music file as sound plays it (a security review, 14 Dec — a member's upload is read here): its rate an audio rate (1–192 kHz), every
// frame between 5 ms and a second, its priming at most two seconds, its frames at most MAX_SAMPLES — else mp4: music; so the loop that
// lays it under a video (at most ten minutes) stays a few hundred thousand frames at the very most
function saneMusic(M) {
  if (!(M.ts >= 1000 && M.ts <= 192000) || !M.samples.length || M.samples.length > MAX_SAMPLES) throw fail('music');
  if (M.samples.some((x) => !(x.dur * 200 >= M.ts && x.dur <= M.ts && x.len > 0))) throw fail('music');
  if (!(M.prime >= 0 && M.prime <= M.ts * 2)) throw fail('music');
  return M;
}
// the video's pictures (its one video track, as it is — chunks, timing, edit list) with `music` under them, or with no sound at all
function withSound(video, music) {
  const v = readClip(video); const vt = v.tracks.find((t) => t.handler === 'vide'); if (!vt) throw fail('tracks');
  const b0 = v.b; const movieTs = v.movieTs;
  // the pictures' edit list with the edits that play straight on as one (a video joined before 14 Dec had one entry a clip — Windows
  // played it wrong past the first clip); how long they show, on the movie's timeline: that list, else all their media
  const vEdits = vt.edits && vt.edits.length ? joinEdits(vt.edits, vt.timescale, movieTs) : null;
  const rewrite = !!vEdits && vEdits.length < vt.edits.length;
  const present = vEdits ? vEdits.reduce((x, e) => x + e.seg, 0) : Math.round(vt.deltas.reduce((x, d) => x + d, 0) * movieTs / vt.timescale);
  if (!present) throw fail('duration');
  // the sound: the music's samples over and over until they cover the pictures (from its priming on), at most ten minutes
  let a = null;
  if (music) {
    const M = musicOf(music); const want = M.prime + Math.ceil(present * M.ts / movieTs); const list = []; let got = 0;
    if (want > M.ts * 600) throw fail('duration'); // ten minutes of video at most — and its frames at least 5 ms each (saneMusic)
    for (let i = 0; got < want; i = (i + 1) % M.samples.length) { list.push(M.samples[i]); got += M.samples[i].dur; }
    a = { M, list, media: got };
  }
  // the data: each video chunk, then the music up to where that chunk's pictures end (sound and pictures interleaved)
  const vChunks = vt.chunks.map((ch) => ({ src: ch.offset, bytes: ch.bytes }));
  const aChunks = []; // { from, to } sample ranges of a.list
  const order = []; // { t: 'v' | 'a', k }
  let ai = 0; let at = 0; let tv = 0;
  vt.chunks.forEach((ch, k) => {
    order.push({ t: 'v', k });
    for (let j = 0; j < ch.samples; j++) tv += vt.deltas[ch.first + j];
    if (!a) return;
    const until = tv / vt.timescale; const from = ai;
    while (ai < a.list.length && at / a.M.ts < until) { at += a.list[ai].dur; ai++; }
    if (ai > from) { aChunks.push({ from, to: ai }); order.push({ t: 'a', k: aChunks.length - 1 }); }
  });
  if (a && ai < a.list.length) { aChunks.push({ from: ai, to: a.list.length }); order.push({ t: 'a', k: aChunks.length - 1 }); }
  const aBytes = (c) => { let n = 0; for (let i = c.from; i < c.to; i++) n += a.list[i].len; return n; };
  let dataLen = 0; const vAt = new Array(vChunks.length); const aAt = new Array(aChunks.length);
  for (const x of order) { if (x.t === 'v') { vAt[x.k] = dataLen; dataLen += vChunks[x.k].bytes; } else { aAt[x.k] = dataLen; dataLen += aBytes(aChunks[x.k]); } }
  const wide = dataLen + 1048576 > MAX_U32;
  const offsetsBox = (list) => (wide ? full('co64', 0, 0, table(list.length, 8, (dv, o) => list.forEach((x, i) => setU64(dv, o + 8 * i, x))))
    : full('stco', 0, 0, table(list.length, 4, (dv, o) => list.forEach((x, i) => dv.setUint32(o + 4 * i, x)))));
  const aId = vt.trackId + 1;
  const build = (base) => {
    const raw = vt.raw;
    const stblKids = boxes(b0, body(raw.stbl), raw.stbl.end).filter((x) => x.type !== 'stco' && x.type !== 'co64').map((x) => b0.slice(x.start, x.end));
    const minfKids = boxes(b0, body(raw.minf), raw.minf.end).filter((x) => x.type !== 'stbl').map((x) => b0.slice(x.start, x.end));
    const mdiaKids = boxes(b0, body(raw.mdia), raw.mdia.end).filter((x) => x.type !== 'minf').map((x) => b0.slice(x.start, x.end));
    // the track's own boxes as they were — but for an edit list joined into one entry (written anew, the track's duration with it)
    const trakKids = boxes(b0, body(raw.trak), raw.trak.end).filter((x) => x.type !== 'mdia').map((x) => {
      if (rewrite && x.type === 'edts') return box('edts', elstBox(vEdits));
      if (rewrite && x.type === 'tkhd') return patched(b0, x, [20, 28], present);
      return b0.slice(x.start, x.end);
    });
    const vtrak = box('trak', ...trakKids, box('mdia', ...mdiaKids, box('minf', ...minfKids, box('stbl', ...stblKids, offsetsBox(vAt.map((x) => base + x))))));
    let atrak = null;
    if (a) {
      const M = a.M; const tk = new Uint8Array(80); const tdv = new DataView(tk.buffer);
      tdv.setUint32(8, aId); tdv.setUint32(16, present); tdv.setInt16(32, 0x0100); // track id · duration (movie timescale) · volume 1.0
      [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].forEach((m, i) => tdv.setUint32(36 + 4 * i, m)); // the unit matrix
      const tkhd = full('tkhd', 0, 3, tk); // enabled · in the movie
      const elst = full('elst', 0, 0, table(1, 12, (dv, o) => { dv.setUint32(o, present); dv.setInt32(o + 4, M.prime); dv.setInt16(o + 8, 1); dv.setInt16(o + 10, 0); }));
      const md = new Uint8Array(20); const mdv = new DataView(md.buffer); mdv.setUint32(8, M.ts); mdv.setUint32(12, a.media); mdv.setUint16(16, 0x55c4); // und
      const hdlr = full('hdlr', 0, 0, new Uint8Array(4), new TextEncoder().encode('soun'), new Uint8Array(12), new TextEncoder().encode('SoundHandler\0'));
      const smhd = full('smhd', 0, 0, new Uint8Array(4));
      const dinf = box('dinf', full('dref', 0, 0, table(1, 0, () => {}), full('url ', 0, 1)));
      const tr = runs(a.list.map((s) => s.dur));
      const stts = full('stts', 0, 0, table(tr.length, 8, (dv, o) => tr.forEach(([n, d], i) => { dv.setUint32(o + 8 * i, n); dv.setUint32(o + 8 * i + 4, d); })));
      const sc = []; aChunks.forEach((c, i) => { const n = c.to - c.from; const last = sc[sc.length - 1]; if (!last || last.per !== n) sc.push({ first: i + 1, per: n }); });
      const stsc = full('stsc', 0, 0, table(sc.length, 12, (dv, o) => sc.forEach((x, i) => { dv.setUint32(o + 12 * i, x.first); dv.setUint32(o + 12 * i + 4, x.per); dv.setUint32(o + 12 * i + 8, 1); })));
      const stsz = full('stsz', 0, 0, new Uint8Array(4), table(a.list.length, 4, (dv, o) => a.list.forEach((s, i) => dv.setUint32(o + 4 * i, s.len))));
      const stsd = full('stsd', 0, 0, table(1, 0, () => {}), M.entry);
      atrak = box('trak', tkhd, box('edts', elst), box('mdia', full('mdhd', 0, 0, md), hdlr, box('minf', smhd, dinf, box('stbl', stsd, stts, stsc, stsz, offsetsBox(aAt.map((x) => base + x))))));
    }
    const mvhd = patched(b0, v.mvhd, [16, 24], present);
    new DataView(mvhd.buffer, mvhd.byteOffset, mvhd.byteLength).setUint32(mvhd.length - 4, a ? aId + 1 : vt.trackId + 1); // the next track id
    // what else the movie box holds (udta …) stays; only the kept tracks are written
    const rest = boxes(b0, body(v.moov), v.moov.end).filter((x) => x.type !== 'mvhd' && x.type !== 'trak' && x.type !== 'iods').map((x) => b0.slice(x.start, x.end));
    return box('moov', mvhd, vtrak, atrak, ...rest);
  };
  const enc = new TextEncoder();
  const ftyp = v.ftyp ? b0.slice(v.ftyp.start, v.ftyp.end) : box('ftyp', enc.encode('isom'), new Uint8Array([0, 0, 2, 0]), enc.encode('isomiso2avc1mp41'));
  const mdatHdr = wide ? 16 : 8; const size = build(0).length; const dataStart = ftyp.length + size + mdatHdr;
  const moov = build(dataStart); if (moov.length !== size) throw fail('size');
  const out = new Uint8Array(dataStart + dataLen); out.set(ftyp, 0); out.set(moov, ftyp.length);
  const dv = new DataView(out.buffer); const m = ftyp.length + moov.length;
  if (wide) { dv.setUint32(m, 1); out.set([109, 100, 97, 116], m + 4); setU64(dv, m + 8, 16 + dataLen); }
  else { dv.setUint32(m, 8 + dataLen); out.set([109, 100, 97, 116], m + 4); }
  for (const x of order) {
    if (x.t === 'v') { const c = vChunks[x.k]; out.set(b0.subarray(c.src, c.src + c.bytes), dataStart + vAt[x.k]); continue; }
    let o = dataStart + aAt[x.k]; const c = aChunks[x.k];
    for (let i = c.from; i < c.to; i++) { const s = a.list[i]; out.set(a.M.b.subarray(s.off, s.off + s.len), o); o += s.len; }
  }
  return out;
}
/**
 * The video (MP4 bytes) with one music file (MP3, or an MP4 / M4A with AAC sound) under the whole of it, the video's own sound dropped
 * → Uint8Array. Throws Error('mp4: <code>') — the concat's codes, and music (a file this cannot read as music).
 */
export function muxMusic(video, music) { return withSound(video, music); }
/** The video with no sound at all (a joined video with no music — its clips' own sounds are never its music). */
export function muteMp4(video) { return withSound(video, null); }
/** What a music file is, for a check before it is kept (an upload): { kind: 'mp3' | 'aac', rate, channels, seconds } — throws mp4: music. */
export function musicInfo(b) {
  const M = musicOf(b); const secs = M.samples.reduce((x, s) => x + s.dur, 0) / M.ts;
  return { kind: M.kind, rate: M.ts, channels: u16(M.entry, 24), seconds: Math.round(secs * 100) / 100 }; // the sample entry's channel count (8 + 16)
}
