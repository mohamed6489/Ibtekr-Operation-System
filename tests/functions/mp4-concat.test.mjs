import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { concatMp4, mp4Info } from '../../supabase/functions/_shared/mp4-concat.js';
// Safwat 7 Dec («متسخدمش ماجنفيك»): a video of another tool than Magnific is put together on our own server — the clips remuxed one
// after the other. The fixtures (tests/fixtures/mp4, made by ffmpeg — 64×112, 12 fps, 1 s): a · b H.264 High with B-frames + AAC,
// moov first · c another video timescale (15360) and its moov at the end · d H.264 Baseline (another codec setup, no B-frames) ·
// e no sound · f fragmented.
const F = (n) => new Uint8Array(readFileSync(new URL('../fixtures/mp4/' + n + '.mp4', import.meta.url)));

const u32 = (b, o) => b[o] * 16777216 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
const str4 = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
function kids(b, start, end) { const out = []; let o = start; while (o + 8 <= end) { const size = u32(b, o); out.push({ type: str4(b, o + 4), start: o, end: o + size }); o += size; } return out; }
const kid = (b, x, t, skip = 8) => kids(b, x.start + skip, x.end).find((k) => k.type === t);
// every sample of a track as bytes (stsc / stco / stsz), to compare a cut with its clips byte for byte
function samples(b, handler) {
  const moov = kids(b, 0, b.length).find((x) => x.type === 'moov');
  for (const trak of kids(b, moov.start + 8, moov.end).filter((x) => x.type === 'trak')) {
    const mdia = kid(b, trak, 'mdia'); if (str4(b, kid(b, mdia, 'hdlr').start + 16) !== handler) continue;
    const stbl = kid(b, kid(b, mdia, 'minf'), 'stbl');
    const stsz = kid(b, stbl, 'stsz'); const n = u32(b, stsz.start + 16); const sizes = []; for (let i = 0; i < n; i++) sizes.push(u32(b, stsz.start + 20 + 4 * i));
    const stco = kid(b, stbl, 'stco'); const offs = []; for (let i = 0, m = u32(b, stco.start + 12); i < m; i++) offs.push(u32(b, stco.start + 16 + 4 * i));
    const stsc = kid(b, stbl, 'stsc'); const sc = []; for (let i = 0, m = u32(b, stsc.start + 12); i < m; i++) sc.push([u32(b, stsc.start + 16 + 12 * i), u32(b, stsc.start + 20 + 12 * i)]);
    const out = []; let s = 0;
    offs.forEach((off, c) => { let per = 0; for (const [first, p] of sc) if (first <= c + 1) per = p; let o = off; for (let j = 0; j < per; j++, s++) { out.push(b.subarray(o, o + sizes[s])); o += sizes[s]; } });
    return out;
  }
  return null;
}
const eq = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);

test('two clips of one setup: one file, moov before mdat, every sample of both in order byte for byte, the durations added, one sample entry, each clip its own edit', () => {
  const a = F('a'); const b = F('b'); const out = concatMp4([a, b]);
  const top = kids(out, 0, out.length).map((x) => x.type); assert.deepEqual(top, ['ftyp', 'moov', 'mdat']);
  const ia = mp4Info(a); const ib = mp4Info(b); const io = mp4Info(out);
  assert.deepEqual(io.tracks.map((t) => t.handler), ['vide', 'soun']);
  io.tracks.forEach((t, i) => {
    assert.equal(t.samples, ia.tracks[i].samples + ib.tracks[i].samples, t.handler + ' samples');
    assert.equal(t.media, ia.tracks[i].media + ib.tracks[i].media, t.handler + ' media time');
    assert.equal(t.entries, 1, t.handler + ': the bitrate notes are not a second sample entry');
    assert.equal(t.edits, 2, t.handler + ': one edit a clip (the start delay kept)');
  });
  for (const h of ['vide', 'soun']) {
    const got = samples(out, h); const want = [...samples(a, h), ...samples(b, h)];
    assert.equal(got.length, want.length); assert.ok(got.every((s, i) => eq(s, want[i])), h + ' bytes');
  }
});

test('three clips, one of them on another video timescale with its moov at the end: its times rescaled, its samples where they belong', () => {
  const out = concatMp4([F('a'), F('b'), F('c')]); const io = mp4Info(out);
  const v = io.tracks.find((t) => t.handler === 'vide'); const want = [F('a'), F('b'), F('c')].map((x) => mp4Info(x).tracks[0]);
  assert.equal(v.timescale, want[0].timescale);
  assert.equal(v.media, want[0].media + want[1].media + Math.round(want[2].media * want[0].timescale / want[2].timescale));
  // c's SPS carries its own timing (another VUI) — so its parameter sets go in front of its first picture, the rest byte for byte
  const got = samples(out, 'vide'); const ab = [...samples(F('a'), 'vide'), ...samples(F('b'), 'vide')]; const c = samples(F('c'), 'vide');
  assert.ok(ab.every((s, i) => eq(s, got[i])));
  const c0 = got[ab.length]; assert.ok(eq(c0.subarray(c0.length - c[0].length), c[0]));
  assert.ok(c.slice(1).every((s, i) => eq(s, got[ab.length + 1 + i])));
  assert.ok(eq(samples(out, 'soun').slice(-samples(F('c'), 'soun').length).at(-1), samples(F('c'), 'soun').at(-1)), 'the sound of c last');
});

test('a clip with another codec setup (Baseline after High): one sample entry, its SPS / PPS in front of its first picture (in-band), the rest as it was', () => {
  const a = F('a'); const d = F('d'); const out = concatMp4([a, d]);
  assert.equal(mp4Info(out).tracks[0].entries, 1);
  const got = samples(out, 'vide'); const va = samples(a, 'vide'); const vd = samples(d, 'vide');
  assert.ok(va.every((s, i) => eq(s, got[i])), 'the first clip untouched');
  const first = got[va.length]; assert.ok(first.length > vd[0].length, 'parameter sets in front');
  assert.ok(eq(first.subarray(first.length - vd[0].length), vd[0]), 'then the picture itself');
  assert.equal(first[4] & 31, 7, 'an SPS NAL first'); // 4-byte NAL length, then the NAL header (type 7 = SPS)
  assert.ok(vd.slice(1).every((s, i) => eq(s, got[va.length + 1 + i])));
});

test('a clip without sound: the cut keeps the picture only; one clip = that clip as it came; not an MP4 / a fragmented MP4 = an error with its code', () => {
  assert.deepEqual(mp4Info(concatMp4([F('a'), F('e')])).tracks.map((t) => t.handler), ['vide']);
  const a = F('a'); assert.equal(concatMp4([a]), a);
  assert.throws(() => concatMp4([]), /mp4: file/);
  assert.throws(() => concatMp4([a, new Uint8Array([0, 0, 0, 9, 1, 2, 3, 4, 5, 6, 7, 8])]), /mp4: (box|file)/);
  assert.throws(() => concatMp4([a, F('f')]), /mp4: fragmented/);
});

// where ffmpeg is installed (the cloud container — CI may not have it): every cut decodes with no error, at the length of its clips
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('ffmpeg decodes every cut with no error, its duration the sum of its clips', { skip: !ffmpeg && 'no ffmpeg here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4cat-'));
  try {
    for (const set of [['a', 'b'], ['a', 'b', 'c'], ['a', 'd'], ['a', 'e'], ['d', 'a']]) {
      const p = join(dir, set.join('') + '.mp4'); writeFileSync(p, concatMp4(set.map(F)));
      const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', p, '-f', 'null', '-'], { encoding: 'utf8' });
      assert.equal(dec.stderr.trim(), '', set.join('+') + ': ' + dec.stderr);
      const dur = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], { encoding: 'utf8' }).stdout);
      assert.ok(Math.abs(dur - set.length) < 0.05, set.join('+') + ' lasts ' + dur);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
