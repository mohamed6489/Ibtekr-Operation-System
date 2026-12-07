// The clips of a video put one after the other on our own server — no Magnific (Safwat 7 Dec: «متسخدمش ماجنفيك»; the campaign's
// Higgsfield video was assembled on Magnific before). A remux, not an encode: every clip's samples are copied as they are into one
// MP4 (moov first, so it plays while it downloads), each track's sample tables joined, and each clip's own edit (the encoder's
// start delay — B-frames, AAC priming) kept as one entry of the joined track's edit list, so every clip plays exactly as it did on
// its own: its pictures never past its last one, its sound stopping with its pictures on one of its own frames (silent AAC frames
// after it where it is shorter) — no clip's sound drifts ahead of its pictures. Clips of one model at one quality share their codec
// setup; ones that differ get a sample description each (stsc).
// Only the tracks every clip has (video, and sound when they all have it) are kept; anything this cannot read = an Error with a
// short code (mp4: …), and nothing half-made comes out. Pure JS — the Edge Function (Deno) and the tests (node) use the same file.

const HANDLERS = ['vide', 'soun'];
const MAX_U32 = 0xffffffff;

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
const need = (x, what) => { if (!x) throw fail(what); return x; };
const body = (box) => box.start + box.hdr; // where a box's payload starts (a full box: its version byte)

/** One track of one clip: its handler, timescale, sample entries, and every sample (size, duration, composition offset, sync) and chunk. */
function readTrack(b, trak) {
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
    const fixed = u32(b, body(stsz) + 4); const n = u32(b, body(stsz) + 8);
    sizes = new Array(n);
    for (let i = 0; i < n; i++) sizes[i] = fixed || u32(b, body(stsz) + 12 + 4 * i);
  } else {
    const z2 = need(kid(b, stbl, 'stz2'), 'stsz'); const field = b[body(z2) + 7]; const n = u32(b, body(z2) + 8);
    sizes = new Array(n); const at = body(z2) + 12;
    for (let i = 0; i < n; i++) sizes[i] = field === 16 ? u16(b, at + 2 * i) : field === 8 ? b[at + i] : (i % 2 ? b[at + (i >> 1)] & 15 : b[at + (i >> 1)] >> 4);
  }
  const n = sizes.length;
  // their durations (stts runs) and composition offsets (ctts runs)
  const stts = need(kid(b, stbl, 'stts'), 'stts');
  const deltas = new Array(n); let k = 0;
  for (let i = 0, runs = u32(b, body(stts) + 4); i < runs; i++) {
    const count = u32(b, body(stts) + 8 + 8 * i); const delta = u32(b, body(stts) + 12 + 8 * i);
    for (let j = 0; j < count && k < n; j++) deltas[k++] = delta;
  }
  if (k !== n) throw fail('stts');
  const ctts = kid(b, stbl, 'ctts'); let cts = null;
  if (ctts) {
    const signed = b[body(ctts)] === 1; cts = new Array(n); k = 0;
    for (let i = 0, runs = u32(b, body(ctts) + 4); i < runs; i++) {
      const count = u32(b, body(ctts) + 8 + 8 * i); const off = signed ? i32(b, body(ctts) + 12 + 8 * i) : u32(b, body(ctts) + 12 + 8 * i);
      for (let j = 0; j < count && k < n; j++) cts[k++] = off;
    }
    if (k !== n) throw fail('ctts');
  }
  // the sync samples (none listed = all of them)
  const stss = kid(b, stbl, 'stss'); let sync = null;
  if (stss) { const m = u32(b, body(stss) + 4); sync = new Set(); for (let i = 0; i < m; i++) sync.add(u32(b, body(stss) + 8 + 4 * i)); }
  // the chunks: offset, samples, sample entry
  const stco = kid(b, stbl, 'stco'); const co64 = kid(b, stbl, 'co64');
  const offsets = [];
  if (stco) for (let i = 0, m = u32(b, body(stco) + 4); i < m; i++) offsets.push(u32(b, body(stco) + 8 + 4 * i));
  else if (co64) for (let i = 0, m = u32(b, body(co64) + 4); i < m; i++) offsets.push(u64(b, body(co64) + 8 + 8 * i));
  else throw fail('stco');
  const stsc = need(kid(b, stbl, 'stsc'), 'stsc'); const runs = u32(b, body(stsc) + 4); const sc = [];
  for (let i = 0; i < runs; i++) sc.push({ first: u32(b, body(stsc) + 8 + 12 * i), per: u32(b, body(stsc) + 12 + 12 * i), sdi: u32(b, body(stsc) + 16 + 12 * i) });
  const chunks = []; let sample = 0;
  for (let c = 0; c < offsets.length; c++) {
    let r = null; for (const x of sc) if (x.first <= c + 1) r = x; else break;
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
      const v = b[body(elst)]; const m = u32(b, body(elst) + 4); edits = []; let p = body(elst) + 8;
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
  const tracks = boxes(b, body(moov), moov.end).filter((x) => x.type === 'trak').map((t) => readTrack(b, t)).filter((t) => HANDLERS.includes(t.handler));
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

/**
 * The clips (MP4 bytes, in order) as one MP4 → Uint8Array. One clip = that clip as it came. Throws Error('mp4: <code>') — file · box ·
 * moov · fragmented · tracks · stsd · stts · stsc · stco · chunk · timescale · duration · size.
 */
export function concatMp4(files) {
  if (!Array.isArray(files) || !files.length) throw fail('file');
  if (files.length === 1) return files[0];
  const clips = files.map(readClip);
  // the kinds of track every clip has once (a clip without sound = the video goes out silent)
  const kinds = HANDLERS.filter((h) => clips.every((c) => c.tracks.filter((t) => t.handler === h).length === 1));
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
    const delayOf = (t) => { const e = t.edits && t.edits.find((x) => x.media >= 0); return e ? Math.round(e.media * ts / t.timescale) : t.cts ? Math.max(0, Math.min(...t.cts.map((v) => Math.round(v * ts / t.timescale)))) : 0; };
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
      // the clip's own edit (its start delay / priming) as entries of the joined list — else the whole clip from its start; never
      // past the clip's own last picture / sound: an edit rounded up to the movie's milliseconds (Seedance: 5042 ms on 5041.67 ms of
      // pictures) reaches into the next clip and shows its first picture twice
      const own = t.edits && t.edits.length ? t.edits : [{ seg: 0, media: 0 }]; const mine = [];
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
    const present = edits.reduce((x, e) => x + e.seg, 0);
    return { h, ref, ts, entries, sizes, deltas, cts: anyCts ? cts : null, syncs: anySync ? syncs : null, chunks, edits, media: base, present };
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
      const v1 = T.edits.some((e) => e.seg > MAX_U32 || e.media > 0x7fffffff);
      const elst = full('elst', v1 ? 1 : 0, 0, table(T.edits.length, v1 ? 20 : 12, (dv, o) => T.edits.forEach((e, i) => {
        const p = o + i * (v1 ? 20 : 12);
        if (v1) { setU64(dv, p, e.seg); if (e.media < 0) { dv.setUint32(p + 8, MAX_U32); dv.setUint32(p + 12, MAX_U32); } else setU64(dv, p + 8, e.media); dv.setInt16(p + 16, 1); dv.setInt16(p + 18, 0); }
        else { dv.setUint32(p, e.seg); dv.setInt32(p + 4, e.media); dv.setInt16(p + 8, 1); dv.setInt16(p + 10, 0); }
      })));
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
