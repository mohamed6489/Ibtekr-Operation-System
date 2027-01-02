// products_batch — التعديل الجماعي (SF-025 §2، و25.9): 100 منتج في الطلب بالكتير، و101 مرفوض قبل أي كتابة.
// SF-031 §3: السطر بيقبل `styles` (1–3 أسماء من ستايلات الموقع، وأي اسم تاني = السطر بيفشل)، أو `styles_back`
// (رقم تشغيلة) اللي بيرجّع الستايلات اللي كانت في التشغيلة دي — والقيم بتتقرا من الصف على السيرفر، مش من الصفحة.
import { fail } from '../fail.js';
import { cleanProduct } from '../../_shared/catalog-product.js';

const BATCH_MAX = 100;
const STYLE_KEY = 'pa_style';

/** أسماء الستايلات من سطر واحد: نص بالفاصلتين أو قايمة — زي `styleNames` في `_shared/ai-content.js`. */
const namesOf = (raw) => {
  const list = Array.isArray(raw) ? raw : String(raw == null ? '' : raw).split(/[,،]/);
  const out = [];
  for (const one of list) {
    const name = String(one == null ? '' : one).trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
};

/** الخصايص وفيها الستايل الجديد مكان القديم (أو من غيره لو المنتج مكنش له ستايل). */
const withStyles = (attrs, terms) => {
  const list = (Array.isArray(attrs) ? attrs : []).filter((one) =>
    !(one && (one.key === STYLE_KEY || one.slug === STYLE_KEY))
  );
  return list.concat([{ key: STYLE_KEY, terms, variation: false }]);
};

/**
 * One `products_batch`: `{ action, result, counts, failed_ids }` — كل سطر بيتكتب لوحده، واللي فشل بيرجع برقمه.
 * السطر اللي فيه `styles` بيحوّل الأسماء لأرقام كلمات على السيرفر (`shop_style_terms`)؛ اسم الموقع مش عارفه
 * أو أكتر من تلاتة = السطر بيفشل ومابيتكتبش، ومفيش تخمين.
 */
export async function productsBatchAct(request, deps) {
  const list = request.body && request.body.update;
  if (!Array.isArray(list) || !list.length) return fail('bad_request');
  if (list.length > BATCH_MAX) return fail('bad_request');
  const failed = [];
  let saved = 0;
  for (const line of list) {
    const one = { ...line };
    if (one.styles !== undefined || one.styles_back !== undefined) {
      const fields = { ...(one.fields || {}) };
      const lang = String(fields.lang || one.lang || 'en') === 'ar' ? 'ar' : 'en';
      let names;
      let runRow = null;
      if (one.styles_back !== undefined) {
        // الرجوع: القيم من صف التشغيلة، واللي كان فاضي بيرجع فاضي والكلمة القديمة بترجع زي ما كانت
        const { data: run, error: runError } = await deps.db.rpc('shop_style_run_of', {
          p_id: Number(one.styles_back),
        });
        if (runError) throw runError;
        const row = run && Array.isArray(run.rows)
          ? run.rows.find((x) => x && x.sku && String(x.sku) === String(fields.sku))
          : null;
        if (!row) {
          failed.push(Number(one && one.id));
          continue;
        }
        runRow = row;
        names = namesOf((row.before || {})[lang]);
      } else {
        names = namesOf(one.styles);
      }
      if (one.styles_back !== undefined) {
        // الرجوع بيكتب **الأسماء** زي ما كانت (فاضية أو كلمة برّه القايمة) — مش أرقام كلمات،
        // فبيمشي على `shop_style_write` مش على `shop_product_write`
        // المنتج وتوأمه العربي: القيمتين من صف التشغيلة، كل واحد بلغته
        const row = runRow;
        const { data: done, error: backError } = await deps.db.rpc('shop_style_write', {
          p_sku: String(fields.sku || ''),
          p_names: names,
          p_names_ar: namesOf((row.before || {}).ar),
        });
        if (backError) throw backError;
        // الرجوع ناجح بس لو الصف اللي مطلوب رجع: صف واحد على الأقل، **وتوأمه لو كان له قيم عربية**
        const back = done || {};
        if (Number(back.rows) > 0 && back.twin !== 'missing') saved += 1;
        else failed.push(Number(one && one.id));
        continue;
      }
      if (!names.length) {
        // ستايل فاضي في سطر عادي = السطر بيفشل
        failed.push(Number(one && one.id));
        continue;
      } else {
        const { data: resolved, error: styleError } = await deps.db.rpc('shop_style_terms', {
          p_names: names,
          p_lang: lang,
        });
        if (styleError) throw styleError;
        if (!resolved || (resolved.unknown || []).length || resolved.over || !(resolved.terms || []).length) {
          failed.push(Number(one && one.id));
          continue;
        }
        fields.attributes = withStyles(fields.attributes, resolved.terms);
      }
      one.fields = fields;
    }
    const { doc, error } = cleanProduct(one);
    if (error) {
      failed.push(Number(one && one.id));
      continue;
    }
    const { data, error: dbError } = await deps.db.rpc('shop_product_write', {
      p: doc,
      p_seen: (one && one.seen) ?? null,
    });
    if (dbError) throw dbError;
    if (!data || data.ok !== true) {
      failed.push(Number(one && one.id));
      continue;
    }
    if (data.wrote) saved += 1;
  }
  return {
    status: 200,
    body: {
      action: 'products_batch',
      result: 'ok',
      counts: { saved, failed: failed.length },
      failed_ids: failed.filter((x) => Number.isInteger(x)),
    },
  };
}
