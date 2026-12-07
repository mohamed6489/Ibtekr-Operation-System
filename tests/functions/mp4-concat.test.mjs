import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { concatMp4, mp4Info } from '../../supabase/functions/_shared/mp4-concat.js';
// Safwat 7 Dec («متسخدمش ماجنفيك»): a video of another tool than Magnific is put together on our own server — the clips remuxed one
// after the other. The fixtures (tests/fixtures/mp4, made by ffmpeg — 64×112, 12 fps, 1 s): a · b H.264 High with B-frames + AAC,
// moov first · c another video timescale (15360) and its moov at the end · d H.264 Baseline (another codec setup, no B-frames) ·
// e no sound · f fragmented · g / h Seedance's shape (24 fps on a 12288 timescale with an edit 0.33 ms past the last picture, 32 kHz
// AAC LC 82 ms shorter than the pictures — g mono, h stereo; ffmpeg: testsrc2 64×112 24 fps 25 frames + a 0.96 s sine, libx264 High
// -bf 2, aac -ac 1 / 2).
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
    // the sound's last frame is listed shorter than it plays (546 of 1024 — ffmpeg's remainder): in a cut it is as long as it plays
    const whole = (x) => (t.handler === 'soun' ? Math.ceil(x.media / 1024) * 1024 : x.media);
    assert.equal(t.media, whole(ia.tracks[i]) + whole(ib.tracks[i]), t.handler + ' media time');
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

test("Seedance's shape: no picture edit past its clip's last picture, the sound to the pictures' end on its own frames (silent frames where short), nothing drifting", () => {
  for (const set of [['g', 'g'], ['h', 'h', 'h'], ['g', 'g', 'g', 'g']]) {
    const clips = set.map(F); const out = concatMp4(clips); const io = mp4Info(out); const ig = mp4Info(clips[0]);
    const v = io.tracks.find((t) => t.handler === 'vide'); const s = io.tracks.find((t) => t.handler === 'soun');
    assert.equal(io.movieTs, 32000, 'the movie on the sound\'s own rate');
    // pictures: each clip's edit ends on its last picture (12800 units of 12288 after its 1024 delay), never 1042 ms rounded up
    v.elst.forEach((e) => assert.ok(e.seg * 12288 / 32000 <= 12800, set.join('+') + ': a picture edit past its clip (' + e.seg + ')'));
    // sound: every edit stops on a frame (its start is one), and where the sound got to stays within half a frame of the pictures
    let pics = 0; let snd = 0;
    v.elst.forEach((e, i) => {
      pics += e.seg; snd += s.elst[i].seg;
      assert.equal((s.elst[i].media + s.elst[i].seg) % 1024, 0, set.join('+') + ': sound edit ' + i + ' stops inside a frame');
      assert.ok(Math.abs(snd - pics) <= 512, set.join('+') + ': the sound ' + (snd - pics) + ' units off the pictures after clip ' + (i + 1));
    });
    // the silent frames: each clip's own sound samples, then the frames it needed (2 or 3 of 32 ms for its 82 ms) — the same bytes
    const sv = ig.tracks.find((t) => t.handler === 'soun'); const pad = s.samples - set.length * sv.samples;
    assert.ok(pad >= 2 * set.length && pad <= 3 * set.length, set.join('+') + ': ' + pad + ' silent frames for ' + set.length + ' clips');
    const got = samples(out, 'soun'); const own = samples(clips[0], 'soun'); const frame = got[own.length];
    assert.ok(frame.length < 12 && got.slice(own.length, own.length + 2).every((x) => eq(x, frame)), 'one small silent frame repeated');
    assert.equal(frame[0] >> 5, set[0] === 'h' ? 1 : 0, 'a channel pair for stereo, a single channel for mono');
  }
});

test('a clip claiming pictures far longer than its sound gets no silence (at most its own pictures and 10 s) — no file makes the cut grow', () => {
  // g with its 25 pictures 512000 units each and its picture edit 0x7fffffff: 1041 s of «pictures» over 0.96 s of sound
  const g = F('g'); const big = g.slice(); const dv = new DataView(big.buffer);
  const moov = kids(big, 0, big.length).find((x) => x.type === 'moov');
  const vtrak = kids(big, moov.start + 8, moov.end).find((x) => x.type === 'trak' && str4(big, kid(big, kid(big, x, 'mdia'), 'hdlr').start + 16) === 'vide');
  const stts = kid(big, kid(big, kid(big, kid(big, vtrak, 'mdia'), 'minf'), 'stbl'), 'stts'); dv.setUint32(stts.start + 20, 512000);
  const elst = kid(big, kid(big, vtrak, 'edts'), 'elst'); dv.setUint32(elst.start + 16, 0x7fffffff);
  const own = mp4Info(g).tracks.find((t) => t.handler === 'soun').samples;
  const out = concatMp4([big, g]); const s = mp4Info(out).tracks.find((t) => t.handler === 'soun');
  assert.ok(s.samples <= 2 * own + 3, s.samples + ' sound samples for two clips of ' + own);
  assert.ok(out.length < 2 * g.length + 4096, 'the cut stays the size of its clips');
});

// where ffmpeg is installed (the cloud container — CI may not have it): every cut decodes with no error and no warning, at the length
// of its clips, every picture as its clip's own, and the sound exactly as long as its edits say (no frame an edit cut played whole)
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const probe = (p, what) => spawnSync('ffprobe', ['-v', 'error', ...what, '-of', 'csv=p=0', p], { encoding: 'utf8' }).stdout.trim();
const md5s = (p) => spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', p, '-map', '0:v', '-f', 'framemd5', '-'], { encoding: 'utf8' }).stdout.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').pop().trim());
test('ffmpeg decodes every cut with no error or warning, its duration the sum of its clips, its pictures theirs, its sound as long as its edits', { skip: !ffmpeg && 'no ffmpeg here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4cat-'));
  try {
    for (const n of 'abcdegh') writeFileSync(join(dir, n + '.mp4'), F(n));
    for (const set of [['a', 'b'], ['a', 'b', 'c'], ['a', 'd'], ['a', 'e'], ['d', 'a'], ['g', 'g'], ['h', 'h', 'g'], ['g', 'g', 'g', 'g']]) {
      const p = join(dir, 'cut-' + set.join('') + '.mp4'); const out = concatMp4(set.map(F)); writeFileSync(p, out);
      const dec = spawnSync('ffmpeg', ['-nostdin', '-v', 'warning', '-i', p, '-f', 'null', '-'], { encoding: 'utf8' });
      assert.equal(dec.stderr.trim(), '', set.join('+') + ': ' + dec.stderr);
      const dur = Number(probe(p, ['-show_entries', 'format=duration'])); const want = set.reduce((x, n) => x + Number(probe(join(dir, n + '.mp4'), ['-show_entries', 'format=duration'])), 0);
      assert.ok(Math.abs(dur - want) < 0.05, set.join('+') + ' lasts ' + dur + ', its clips ' + want);
      assert.deepEqual(md5s(p), set.flatMap((n) => md5s(join(dir, n + '.mp4'))), set.join('+') + ': every picture as its clip decodes it');
      const s = mp4Info(out).tracks.find((t) => t.handler === 'soun');
      if (s) {
        const pcm = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', p, '-map', '0:a', '-f', 's16le', '-ac', '1', '-'], { maxBuffer: 1 << 26 }).stdout;
        const heard = s.elst.reduce((x, e) => x + e.seg, 0) * s.timescale / mp4Info(out).movieTs;
        assert.ok(Math.abs(pcm.length / 2 - heard) < 2, set.join('+') + ': ' + pcm.length / 2 + ' sound samples decoded, the edits say ' + heard);
      }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
