import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { concatMp4, mp4Info, muxMusic, muteMp4, musicInfo } from '../../supabase/functions/_shared/mp4-concat.js';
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

test('two clips of one setup: one file, moov before mdat, every sample of both in order byte for byte, the durations added, one sample entry, the pictures one edit, each clip\'s sound its own', () => {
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
    // the pictures play straight on from clip to clip: ONE edit from the first picture (Windows plays nothing else right — Safwat 14 Dec);
    // each clip's sound keeps its own edit (its priming skipped at every clip)
    assert.equal(t.edits, t.handler === 'vide' ? 1 : 2, t.handler + ' edits');
  });
  const v = io.tracks[0]; assert.equal(v.elst[0].media, 2048, 'from the first picture (the B-frame delay)');
  assert.equal(v.elst[0].seg, Math.floor(2 * 12288 * io.movieTs / 12288), 'both clips\' pictures, never past the last');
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
    // pictures: one edit from the first picture (the 1024 delay) to the last clip's last picture (12800 units of 12288 a clip), never
    // past it — no 1042 ms rounded up
    assert.equal(v.elst.length, 1, set.join('+') + ': the pictures one edit'); assert.equal(v.elst[0].media, 1024);
    assert.ok(v.elst[0].seg * 12288 / 32000 <= 12800 * set.length, set.join('+') + ': the picture edit past the last picture (' + v.elst[0].seg + ')');
    assert.ok(v.elst[0].seg * 12288 / 32000 > 12800 * set.length - 1, set.join('+') + ': every picture shown');
    // sound: every edit stops on a frame (its start is one), and where the sound got to stays within half a frame of where each
    // clip's pictures stop (12800 units of 12288 a clip, on the movie's 32000)
    let snd = 0;
    s.elst.forEach((e, i) => {
      snd += e.seg; const pics = (i + 1) * 12800 * 32000 / 12288;
      assert.equal((e.media + e.seg) % 1024, 0, set.join('+') + ': sound edit ' + i + ' stops inside a frame');
      assert.ok(Math.abs(snd - pics) <= 512, set.join('+') + ': the sound ' + Math.round(snd - pics) + ' units off the pictures after clip ' + (i + 1));
    });
    assert.equal(s.elst.length, set.length, set.join('+') + ': each clip\'s sound its own edit (its priming skipped)');
    // the silent frames: each clip's own sound samples, then the frames it needed (2 or 3 of 32 ms for its 82 ms) — the same bytes
    const sv = ig.tracks.find((t) => t.handler === 'soun'); const pad = s.samples - set.length * sv.samples;
    assert.ok(pad >= 2 * set.length && pad <= 3 * set.length, set.join('+') + ': ' + pad + ' silent frames for ' + set.length + ' clips');
    const got = samples(out, 'soun'); const own = samples(clips[0], 'soun'); const frame = got[own.length];
    assert.ok(frame.length < 12 && got.slice(own.length, own.length + 2).every((x) => eq(x, frame)), 'one small silent frame repeated');
    assert.equal(frame[0] >> 5, set[0] === 'h' ? 1 : 0, 'a channel pair for stereo, a single channel for mono');
  }
});

// the same MP4 (moov first) with its video track's edit list replaced by `list` ([seg, media] pairs; [] = an empty list, read as no
// edit at all): the boxes around it grown and every chunk offset moved with the mdat — a video as the cut wrote it before 14 Dec
function relist(b, list) {
  const moov = kids(b, 0, b.length).find((x) => x.type === 'moov');
  const vtrak = kids(b, moov.start + 8, moov.end).find((x) => x.type === 'trak' && str4(b, kid(b, kid(b, x, 'mdia'), 'hdlr').start + 16) === 'vide');
  const edts = kid(b, vtrak, 'edts'); const elst = kid(b, edts, 'elst');
  const nb = new Uint8Array(16 + 12 * list.length); const nd = new DataView(nb.buffer);
  nd.setUint32(0, nb.length); nb.set([101, 108, 115, 116], 4); nd.setUint32(12, list.length);
  list.forEach(([seg, media], i) => { nd.setUint32(16 + 12 * i, seg); nd.setInt32(20 + 12 * i, media); nd.setInt16(24 + 12 * i, 1); });
  const delta = nb.length - (elst.end - elst.start); const out = new Uint8Array(b.length + delta);
  out.set(b.subarray(0, elst.start), 0); out.set(nb, elst.start); out.set(b.subarray(elst.end), elst.start + nb.length);
  const dv = new DataView(out.buffer); for (const x of [moov, vtrak, edts]) dv.setUint32(x.start, u32(b, x.start) + delta);
  const m2 = kids(out, 0, out.length).find((x) => x.type === 'moov');
  for (const trak of kids(out, m2.start + 8, m2.end).filter((x) => x.type === 'trak')) {
    const stco = kid(out, kid(out, kid(out, kid(out, trak, 'mdia'), 'minf'), 'stbl'), 'stco');
    for (let i = 0, n = u32(out, stco.start + 12); i < n; i++) dv.setUint32(stco.start + 16 + 4 * i, u32(out, stco.start + 16 + 4 * i) + delta);
  }
  return out;
}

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

// ---- Safwat 14 Dec («عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات سواء فيديو مشاهد منفصلة او متصلة او فيديو كامل»): a joined
// video keeps none of its clips' own sound, and one music file runs under the whole of it (muxMusic — a remux: the video's samples and
// the music's frames copied as they are). The audio fixtures (tests/fixtures/audio, made by ffmpeg): m1 MP3 MPEG-1 44.1 kHz stereo
// 2.53 s (with its Info frame) · m2 AAC LC 44.1 kHz stereo 2.5 s in an M4A · m3 MP3 MPEG-2 22.05 kHz mono 0.76 s
const AU = (n) => new Uint8Array(readFileSync(new URL('../fixtures/audio/' + n, import.meta.url)));
const elstSum = (t) => t.elst.reduce((x, e) => x + e.seg, 0);

test('Windows (Safwat 14 Dec, R3 in Media Player: «بص الفيديو عامل ازاي ف الجزء اللي قبل النقلة»): a joined video\'s pictures are ONE edit from the first picture to the last — Media Foundation skips the next clip\'s first picture past the first entry of a list and paints that clip over the one before', () => {
  // Higgsfield's shape (24 fps on 12288, the B-frame delay 1024 = two pictures), the movie in milliseconds, no sound of their own
  const cut = concatMp4([F('g'), F('h'), F('g')], { sound: false }); const v = mp4Info(cut).tracks[0];
  assert.deepEqual(v.elst, [{ seg: 3124, media: 1024 }], 'one edit: 3 × 12800 units of pictures from the first one (3124.33 ms, floored)');
  // a video joined before (one entry a clip, each a hair short of its clip — R3: (5166, 1024) (5166, 64512) (5166, 128000)): its music
  // laid again (muxMusic) / muted (muteMp4) = one edit, the same pictures byte for byte, the track as long as its edit
  const old = relist(cut, [[1041, 1024], [1041, 13824], [1041, 26624]]); assert.equal(mp4Info(old).tracks[0].edits, 3);
  for (const out of [muxMusic(old, AU('m2.m4a')), muteMp4(old)]) {
    const io = mp4Info(out); const vt = io.tracks.find((t) => t.handler === 'vide');
    assert.deepEqual(vt.elst, [{ seg: 3124, media: 1024 }]);
    assert.ok(eq(samples(out, 'vide').flatMap((x) => [...x]), samples(cut, 'vide').flatMap((x) => [...x])), 'the pictures byte for byte');
    const s = io.tracks.find((t) => t.handler === 'soun'); if (s) assert.equal(elstSum(s), 3124, 'the music as long as the pictures');
  }
  // R3's own list (three 124-picture clips at 24 fps — 63488 units each, each edit a hair short at 5166 ms): one edit of 15499 ms (only
  // the list is read here, not the pictures behind it)
  assert.deepEqual(mp4Info(muteMp4(relist(cut, [[5166, 1024], [5166, 64512], [5166, 128000]]))).tracks[0].elst, [{ seg: 15499, media: 1024 }]);
  // a real gap (400 units — a third of a picture) is no hair: those two stay apart, the two before it join
  const gap = relist(cut, [[1041, 1024], [1041, 13824], [1041, 26624 + 400]]);
  assert.deepEqual(mp4Info(muteMp4(gap)).tracks[0].elst, [{ seg: 2082, media: 1024 }, { seg: 1041, media: 27024 }], 'edits that do not play straight on are not joined');
  // a clip with no edit list but B-frames: it starts at its own first picture (1024), so the clip before it is never shown twice
  const bare = relist(F('g'), []); const two = concatMp4([bare, bare], { sound: false });
  assert.deepEqual(mp4Info(two).tracks[0].elst, [{ seg: 2082, media: 1024 }]); // 2 × 12800 units from 1024 (the last clip's own edit floored)
  // the sound with priming to skip at every clip stays one edit a clip (a cut of a and b: two)
  assert.equal(mp4Info(concatMp4([F('a'), F('b')])).tracks[1].edits, 2);
});

test('concat { sound: false }: the pictures only — the same pictures, no sound track; one clip = its pictures only', () => {
  const out = concatMp4([F('g'), F('h'), F('g')], { sound: false }); const io = mp4Info(out);
  assert.deepEqual(io.tracks.map((t) => t.handler), ['vide']);
  const want = [...samples(F('g'), 'vide'), ...samples(F('h'), 'vide'), ...samples(F('g'), 'vide')]; const got = samples(out, 'vide');
  assert.equal(got.length, want.length); assert.ok(got.every((s, i) => eq(s, want[i])), 'every picture byte for byte');
  const one = concatMp4([F('a')], { sound: false }); assert.deepEqual(mp4Info(one).tracks.map((t) => t.handler), ['vide']);
  assert.ok(eq(samples(one, 'vide').flatMap((x) => [...x]), samples(F('a'), 'vide').flatMap((x) => [...x])));
});

test('muxMusic: the video\'s pictures as they were and ONE sound track — the music (MP3 / AAC) from the first picture to the last, looped when shorter, cut with the pictures when longer', () => {
  const cut = concatMp4([F('g'), F('g'), F('g')], { sound: false }); const vi = mp4Info(cut).tracks[0]; const present = elstSum(vi);
  for (const [name, codec] of [['m1.mp3', 'mp3'], ['m2.m4a', 'mp4'], ['m3.mp3', 'mp3']]) {
    const music = AU(name); const out = muxMusic(cut, music); const io = mp4Info(out);
    assert.deepEqual(kids(out, 0, out.length).map((x) => x.type), ['ftyp', 'moov', 'mdat'], name + ': moov first');
    assert.deepEqual(io.tracks.map((t) => t.handler), ['vide', 'soun'], name);
    assert.ok(eq(samples(out, 'vide').flatMap((x) => [...x]), samples(cut, 'vide').flatMap((x) => [...x])), name + ': the pictures byte for byte');
    const s = io.tracks[1]; assert.equal(s.edits, 1, name + ': one edit');
    assert.equal(elstSum(s), present, name + ': the sound lasts exactly as long as the pictures');
    assert.equal(musicInfo(music).kind, codec);
    // the music's own frames, in order, over and over (looped: its length is shorter than the video's 3 s)
    const frames = samples(out, 'soun'); assert.ok(frames.length > 0);
    assert.ok(s.media * io.movieTs / s.timescale >= present, name + ': enough music under the whole video');
  }
  // a music longer than the video: cut with the pictures (its first frames only)
  const short = F('a'); const o2 = muxMusic(short, AU('m1.mp3')); const s2 = mp4Info(o2).tracks[1];
  assert.equal(elstSum(s2), elstSum(mp4Info(short).tracks.find((t) => t.handler === 'vide')));
  assert.ok(s2.samples < 60, 'a second of music, not all of it: ' + s2.samples);
  // the video's own sound is never kept (a clip with sound → the music only)
  assert.deepEqual(mp4Info(muxMusic(F('h'), AU('m2.m4a'))).tracks.filter((t) => t.handler === 'soun').length, 1);
});

test('muteMp4 / musicInfo: a video with no sound at all; a file that is no music (a WAV, a video with no sound, text) = mp4: music — nothing half-made', () => {
  const m = muteMp4(F('a')); assert.deepEqual(mp4Info(m).tracks.map((t) => t.handler), ['vide']);
  assert.deepEqual(musicInfo(AU('m1.mp3')), { kind: 'mp3', rate: 44100, channels: 2, seconds: 2.53 });
  assert.deepEqual(musicInfo(AU('m3.mp3')), { kind: 'mp3', rate: 22050, channels: 1, seconds: 0.76 });
  assert.equal(musicInfo(AU('m2.m4a')).kind, 'mp4');
  const wav = new Uint8Array(64); wav.set(new TextEncoder().encode('RIFF'), 0); wav.set(new TextEncoder().encode('WAVEfmt '), 8);
  for (const bad of [wav, F('e'), new TextEncoder().encode('not music at all, just some words in a file'), new Uint8Array(4)]) {
    assert.throws(() => musicInfo(bad), /mp4: music/); assert.throws(() => muxMusic(F('a'), bad), /mp4: music/);
  }
});

test('ffmpeg decodes the video with its one music track with no error or warning: the pictures its own, the sound as long as the pictures and the music\'s own (looped)', { skip: !ffmpeg && 'no ffmpeg here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4mux-'));
  try {
    const cut = concatMp4([F('g'), F('h'), F('g')], { sound: false }); writeFileSync(join(dir, 'cut.mp4'), cut);
    const pcmOf = (p, extra = []) => spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', p, ...extra, '-map', '0:a', '-f', 's16le', '-ac', '1', '-ar', '22050', '-'], { maxBuffer: 1 << 26 }).stdout;
    for (const name of ['m1.mp3', 'm2.m4a', 'm3.mp3']) {
      const p = join(dir, 'mux-' + name + '.mp4'); writeFileSync(p, muxMusic(cut, AU(name))); writeFileSync(join(dir, name), AU(name));
      const dec = spawnSync('ffmpeg', ['-nostdin', '-v', 'warning', '-i', p, '-f', 'null', '-'], { encoding: 'utf8' });
      assert.equal(dec.stderr.trim(), '', name + ': ' + dec.stderr);
      assert.deepEqual(md5s(p), md5s(join(dir, 'cut.mp4')), name + ': every picture as the cut decodes it');
      const vdur = Number(probe(p, ['-select_streams', 'v:0', '-show_entries', 'stream=duration'])); const adur = Number(probe(p, ['-select_streams', 'a:0', '-show_entries', 'stream=duration']));
      assert.ok(Math.abs(vdur - adur) < 0.03, name + ': sound ' + adur + ' s, pictures ' + vdur + ' s');
      // the sound is the music itself: its first second the same as the music file's first second (compared as 22.05 kHz mono)
      const a = pcmOf(p); const want = pcmOf(join(dir, name)); const n = Math.min(a.length, want.length, 22050 * 2) & ~1;
      let diff = 0; for (let i = 0; i < n; i += 2) diff += Math.abs(a.readInt16LE(i) - want.readInt16LE(i));
      assert.ok(diff / (n / 2) < 2, name + ': the music\'s own sound, on time (mean difference ' + Math.round(diff / (n / 2)) + ')');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ffmpeg (Safwat 14 Dec, Windows): a video joined before — one edit a clip — with its music laid again, and a cut of clips with no edit list, decode with no warning, every picture once and in order', { skip: !ffmpeg && 'no ffmpeg here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mp4win-'));
  try {
    const cut = concatMp4([F('g'), F('h'), F('g')], { sound: false }); writeFileSync(join(dir, 'cut.mp4'), cut);
    const old = relist(cut, [[1041, 1024], [1041, 13824], [1041, 26624]]); writeFileSync(join(dir, 'old.mp4'), muxMusic(old, AU('m2.m4a')));
    writeFileSync(join(dir, 'g.mp4'), F('g'));
    const bare = relist(F('g'), []); writeFileSync(join(dir, 'bare2.mp4'), concatMp4([bare, bare], { sound: false }));
    for (const [n, want] of [['old.mp4', md5s(join(dir, 'cut.mp4'))], ['bare2.mp4', [...md5s(join(dir, 'g.mp4')), ...md5s(join(dir, 'g.mp4'))]]]) {
      const p = join(dir, n); const dec = spawnSync('ffmpeg', ['-nostdin', '-v', 'warning', '-i', p, '-f', 'null', '-'], { encoding: 'utf8' });
      assert.equal(dec.stderr.trim(), '', n + ': ' + dec.stderr);
      assert.deepEqual(md5s(p), want, n + ': every picture once, in order');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('security review 14 Dec (a member\'s music upload is read here): a crafted file never makes the parser loop on — a table claiming more than its box, a rate that is no audio rate, frames of no length, minutes of priming = an error at once', () => {
  // a box by its path (each box's header 8 bytes; a full box's fields after its version and flags)
  const at = (b, path) => { let box = { start: 0, end: b.length, skip: 0 }; for (const t of path) { const k = kids(b, box.start + box.skip, box.end).find((x) => x.type === t); assert.ok(k, t); box = { ...k, skip: 8 }; } return box; };
  const set32 = (b, o, v) => { b[o] = (v >>> 24) & 255; b[o + 1] = (v >>> 16) & 255; b[o + 2] = (v >>> 8) & 255; b[o + 3] = v & 255; };
  const stbl = ['moov', 'trak', 'mdia', 'minf', 'stbl'];
  const cases = {
    'a rate of four billion': (b) => set32(b, at(b, ['moov', 'trak', 'mdia', 'mdhd']).start + 20, 4_000_000_000),
    'frames one tick long': (b) => set32(b, at(b, [...stbl, 'stts']).start + 20, 1),
    'a fixed size and four billion samples': (b) => { const x = at(b, [...stbl, 'stsz']).start; set32(b, x + 12, 1); set32(b, x + 16, 0xffffffff); },
    'four billion runs of durations': (b) => set32(b, at(b, [...stbl, 'stts']).start + 12, 0xffffffff),
    'a priming of ten seconds': (b) => set32(b, at(b, ['moov', 'trak', 'edts', 'elst']).start + 20, 441000),
    'chunk runs out of order (searched from the start for every chunk before)': (b) => set32(b, at(b, [...stbl, 'stsc']).start + 16, 2),
    'a fixed size the file has no bytes for': (b) => { const x = at(b, [...stbl, 'stsz']).start; set32(b, x + 12, 1000); set32(b, x + 16, 100000); },
  };
  for (const [name, craft] of Object.entries(cases)) {
    const b = AU('m2.m4a').slice(); craft(b); const t0 = Date.now();
    assert.throws(() => musicInfo(b), /mp4: /, name); assert.throws(() => muxMusic(F('a'), b), /mp4: /, name);
    assert.ok(Date.now() - t0 < 1000, name + ': refused at once');
  }
  // seventeen tracks: refused before any is read (at most 16 — and only the pictures' and the sound's are ever read)
  const m = AU('m2.m4a'); const moov = kids(m, 0, m.length).find((x) => x.type === 'moov'); const trak = kids(m, moov.start + 8, moov.end).find((x) => x.type === 'trak');
  const extra = m.slice(trak.start, trak.end); const size = moov.end - moov.start + 16 * extra.length;
  const head = new Uint8Array(8); set32(head, 0, size); head.set([109, 111, 111, 118], 4);
  const parts = [m.slice(0, moov.start), head, m.slice(moov.start + 8, moov.end), ...Array(16).fill(extra), m.slice(moov.end)];
  const many = new Uint8Array(parts.reduce((x, p) => x + p.length, 0)); let o = 0; for (const p of parts) { many.set(p, o); o += p.length; }
  assert.throws(() => musicInfo(many), /mp4: tracks/);
});
