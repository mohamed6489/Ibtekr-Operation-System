// الصور عندنا (SF-026 §3): المتصفح بيصغّر وبيحوّل، والسيرفر بيدّي المسار والتوقيع، والـWorker بيستقبل.
//   · planOf(w, h) ‏— المقاسات اللي بتتعمل: 320 · 640 · 960 · 1,280 · 1,920 اللي أصغر من الأصل بس، والأصل معاهم.
//   · fitOf(tryQuality) ‏— الأساسية ≤ 120 كيلو: الجودة بتنزل درجة درجة من 0.82 لحد 0.7، واللي بيقيس هو اللي بيعيد الترميز.
//   · hashOf(bytes) ‏— SHA-256 للملف الأصلي، وهو اللي بيسمّي الصورة عند السيرفر.
//   · upload(file, { site, alt_ar, alt_en, set }) ‏— الترتيب: picture_start ← PUT لكل مقاس على `<site>/media-up/…` ← picture_done.
// عنوان الموقع بييجي من اللي بينادي (الصفحة عارفة موقعها)، مش من هنا: اللوحة والموقع أصلين مختلفين، والـOrigin اللي
// الـWorker بيقبله هو أصل اللوحة.
// كل دالة بترجّع { ok, … } ومابترميش؛ والسبب واحد من: forbidden · invalid (+ field) · missing · not_configured · busy · network.
(function () {
  'use strict';
  const SIZES = [320, 640, 960, 1280, 1920];
  const BASE_MOST = 120 * 1024;
  const STEPS = [0.82, 0.78, 0.74, 0.7];
  const FULL = 'full';
  const quiet = (fn) => {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  };
  const client = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const perm = (key) => (window.IBDirectory && window.IBDirectory.perm ? window.IBDirectory.perm(key) : 'N');
  const can = () => perm('store.edit') === 'F' || perm('products.edit') === 'F';

  /** المقاسات اللي بتتعمل لصورة عرضها w: الأصغر من الأصل بس، وكلها، والأصل. */
  function planOf(w, h) {
    const width = Number(w), height = Number(h);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [];
    const out = SIZES.filter((one) => one < width).map((one) => ({
      size: one,
      w: one,
      h: Math.max(1, Math.round((height * one) / width)),
    }));
    return out.concat([{ size: FULL, w: width, h: height }]);
  }

  /** الأساسية: أول جودة تحت 120 كيلو، وإلا آخر واحدة (والسيرفر بيعرف الحجم من التوقيع). */
  async function fitOf(tryQuality, most) {
    const cap = Number(most) > 0 ? Number(most) : BASE_MOST;
    let last = null;
    for (const quality of STEPS) {
      last = await tryQuality(quality);
      if (last && last.length && last.length <= cap) return { bytes: last, quality, under: true };
    }
    return { bytes: last, quality: STEPS[STEPS.length - 1], under: !!(last && last.length && last.length <= cap) };
  }

  /** SHA-256 للملف، بالهيكس: اللي بيسمّي الصورة عند السيرفر. */
  async function hashOf(bytes) {
    const sum = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(sum)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  /** الرفع كله. `site` عنوان الموقع، و`picture_start` بيرجّع مسار وتوقيع لكل مقاس. */
  async function upload(file, { site, alt_ar = '', alt_en = '', set = null } = {}) {
    if (!can()) return { ok: false, reason: 'forbidden' };
    if (!file || !file.size) return { ok: false, reason: 'missing', field: 'file' };
    const base = String(site || '').replace(/\/+$/, '');
    if (!/^https:\/\/[^\s]+$/.test(base)) return { ok: false, reason: 'not_configured', field: 'site' };
    const c = client();
    if (!c) return { ok: false, reason: 'not_configured' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const plan = await makeAll(file, bytes);
    if (!plan.ok) return plan;
    const started = await c.functions.invoke('store-catalog', {
      body: {
        action: 'picture_start',
        name: file.name,
        hash: plan.hash,
        type: plan.type,
        // each size says what it is: the derived ones are WebP and the original keeps its own type, and the Worker checks
        // the bytes against exactly this line
        sizes: Object.fromEntries(plan.files.map((one) => [one.size, { bytes: one.bytes.length, type: one.type }])),
      },
    });
    if (started.error) return { ok: false, reason: 'network', field: 'start' };
    if (!started.data || !started.data.ok) {
      return {
        ok: false,
        reason: started.data && started.data.error === 'no_permission' ? 'forbidden' : 'invalid',
        field: 'start',
      };
    }
    const signed = started.data.picture.sizes;
    for (const one of plan.files) {
      const line = signed.find((x) => String(x.size) === String(one.size));
      if (!line) return { ok: false, reason: 'invalid', field: 'sizes' };
      const put = await quiet(() =>
        fetch(base + '/media-up' + line.path, {
          method: 'PUT',
          headers: { 'content-type': one.type, 'x-media-until': String(line.until), 'x-media-sign': line.sign },
          body: one.bytes,
        })
      );
      if (!put || !put.ok) return { ok: false, reason: 'network', field: 'put' };
    }
    const main = plan.files.find((one) => one.size !== FULL) || plan.files[0];
    const done = await c.functions.invoke('store-catalog', {
      body: {
        action: 'picture_done',
        path: main.path || signed.find((x) => String(x.size) === String(main.size)).path,
        bytes: main.bytes.length,
        w: plan.files.find((one) => one.size === main.size).w || null,
        h: plan.files.find((one) => one.size === main.size).h || null,
        alt_ar,
        alt_en,
        set_name: set,
      },
    });
    if (done.error || !done.data || !done.data.ok) return { ok: false, reason: 'network', field: 'done' };
    return { ok: true, picture: done.data.picture, sizes: plan.files.map((one) => one.size) };
  }

  /** المقاسات كلها من ملف واحد: canvas واحد بيعيد الترميز لكل مقاس، وWebP، والأساسية بحدها. */
  async function makeAll(file, bytes) {
    const type = 'image/webp';
    const map = await quiet(() => createImageBitmap(file));
    if (!map) return { ok: false, reason: 'invalid', field: 'file' };
    const plan = planOf(map.width, map.height);
    const files = [];
    for (const one of plan) {
      const encode = (quality) => encodeAt(map, one, quality, type);
      const made = one.size === FULL
        ? { bytes: bytes, type: file.type || type }
        : await fitOf(encode, one.size <= 640 ? BASE_MOST : undefined);
      if (!made || !made.bytes || !made.bytes.length) return { ok: false, reason: 'invalid', field: 'encode' };
      files.push({
        size: one.size,
        w: one.w,
        h: one.h,
        bytes: made.bytes instanceof Uint8Array ? made.bytes : new Uint8Array(made.bytes),
        type: one.size === FULL ? (file.type || type) : type,
      });
    }
    return { ok: true, hash: await hashOf(bytes), type: file.type || type, files };
  }

  /** مقاس واحد بـWebP بجودة معيّنة. */
  async function encodeAt(map, one, quality, type) {
    const canvas = new OffscreenCanvas(one.w, one.h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(map, 0, 0, one.w, one.h);
    const blob = await canvas.convertToBlob({ type, quality });
    return new Uint8Array(await blob.arrayBuffer());
  }

  window.IBMedia = { SIZES, BASE_MOST, STEPS, FULL, can, planOf, fitOf, hashOf, upload, makeAll };
})();
