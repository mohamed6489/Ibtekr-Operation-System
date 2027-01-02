// site_brands — براندات الموقع للشاشة (SF-040 §3): نفس رد woo-sync، من `woo_brands` نفسها.
/** One `site_brands`: `{ action, result, plugin, brands }`. */
export async function siteBrandsAct(request, deps) {
  const { data, error } = await deps.db.rpc('shop_brands_list', {});
  if (error) throw error;
  return {
    status: 200,
    body: { action: 'site_brands', result: 'ok', plugin: true, brands: Array.isArray(data) ? data : [] },
  };
}
