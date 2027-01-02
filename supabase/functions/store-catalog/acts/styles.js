// styles — ستايلات الموقع للشاشة (SF-040 §2): نفس رد woo-sync `{attribute, styles: [{id, en, ar}]}`.
/** One `styles`: `{ action, result, attribute, styles }`. */
export async function stylesAct(request, deps) {
  const { data, error } = await deps.db.rpc('shop_styles_list', {});
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'styles', result: 'ok', attribute: true, styles: Array.isArray(data) ? data : [] },
  };
}
