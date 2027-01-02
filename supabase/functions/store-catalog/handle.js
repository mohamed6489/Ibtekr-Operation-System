// The catalog function's work, in one file that runs in Deno and in Node the same way (SF-026; contract §11). It is the
// one store function a member calls with their own JWT rather than the Worker with a signature: the JWT says who they
// are, and every act's first move is the database's own permission check. `social_keep` is the exception — the
// marketing function calls it with the sync secret, and there is no member there.
import { pictureStartAct } from './acts/picture_start.js';
import { pictureDoneAct } from './acts/picture_done.js';
import { socialKeepAct } from './acts/social_keep.js';
import { productGetAct } from './acts/product_get.js';
import { productSaveAct } from './acts/product_save.js';
import { productsBatchAct } from './acts/products_batch.js';
import { categoryCreateAct } from './acts/category_create.js';
import { categoryGetAct } from './acts/category_get.js';
import { categoryUpdateAct } from './acts/category_update.js';
import { categoryDeleteAct } from './acts/category_delete.js';
import { brandDeleteAct } from './acts/brand_delete.js';
import { brandSiteAct } from './acts/brand_site.js';
import { siteBrandsAct } from './acts/site_brands.js';
import { categoryOrderAct } from './acts/category_order.js';
import { pushVendorAct } from './acts/push_vendor.js';
import { vendorPhotoAct } from './acts/vendor_photo.js';
import { vendorStoreAct } from './acts/vendor_store.js';
import { vendorDeleteAct } from './acts/vendor_delete.js';
import { stylesAct } from './acts/styles.js';
import { styleCreateAct } from './acts/style_create.js';
import { styleUpdateAct } from './acts/style_update.js';
import { productsTrashAct } from './acts/products_trash.js';
import { productsRestoreAct } from './acts/products_restore.js';
import { productsVendorAct } from './acts/products_vendor.js';
import { productDuplicateAct } from './acts/product_duplicate.js';
import { productImagesAddAct } from './acts/product_images_add.js';
import { productPhotosAct } from './acts/product_photos.js';
import { productVersionBackAct } from './acts/product_version_back.js';
import { execTickAct } from './acts/exec_tick.js';
import { execResumeAct } from './acts/exec_resume.js';
import { studioUploadAct } from './acts/studio_upload.js';
import { stockPushAct } from './acts/stock_push.js';
import { inventoryPushAct } from './acts/inventory_push.js';
import { bundlePublishAct } from './acts/bundle_publish.js';
import { pictureFromAct } from './acts/picture_from.js';
import { studioSheetAct } from './acts/studio_sheet.js';
import { studioMediaAct } from './acts/studio_media.js';

/** The actions this function answers. */
export const ACTS = {
  picture_start: pictureStartAct,
  picture_done: pictureDoneAct,
  social_keep: socialKeepAct,
  // SF-025: the product actions woo-sync answers today, on the system's own tables
  product_get: productGetAct,
  product_save: productSaveAct,
  products_batch: productsBatchAct,
  products_trash: productsTrashAct,
  products_restore: productsRestoreAct,
  products_vendor: productsVendorAct,
  product_duplicate: productDuplicateAct,
  product_images_add: productImagesAddAct,
  product_photos: productPhotosAct,
  product_version_back: productVersionBackAct,
  exec_tick: execTickAct,
  exec_resume: execResumeAct,
  // SF-040: the terms, the categories and the makers
  category_create: categoryCreateAct,
  category_get: categoryGetAct,
  category_update: categoryUpdateAct,
  category_delete: categoryDeleteAct,
  category_order: categoryOrderAct,
  brand_delete: brandDeleteAct,
  brand_site: brandSiteAct,
  site_brands: siteBrandsAct,
  push_vendor: pushVendorAct,
  vendor_photo: vendorPhotoAct,
  vendor_store: vendorStoreAct,
  vendor_delete: vendorDeleteAct,
  styles: stylesAct,
  style_create: styleCreateAct,
  style_update: styleUpdateAct,
  // SF-041: the batch upload, the stock and the bundle
  studio_upload: studioUploadAct,
  stock_push: stockPushAct,
  inventory_push: inventoryPushAct,
  bundle_publish: bundlePublishAct,
  picture_from: pictureFromAct,
  studio_sheet: studioSheetAct,
  studio_media: studioMediaAct,
};

/** The two the sync secret may call: the marketing function's keep, and the scheduled task's tick (SF-025). */
const SYNC_ACTS = new Set(['social_keep', 'exec_tick']);

/** One request in, one answer out: `{ status, body }`. */
export async function handle(request, deps) {
  const body = request.body || {};
  const action = String(body.action || '');
  const act = ACTS[action];
  if (!act) return { status: 404, body: { error: 'not_found' } };
  if (!deps.member && !(deps.sync && SYNC_ACTS.has(action))) return { status: 401, body: { error: 'unauthorized' } };
  try {
    return await act({ body, member: deps.member, sync: !!deps.sync }, deps);
  } catch (error) {
    // the database's own refusals, said in the contract's words: no permission, a bad ask, or a fault that is ours
    const code = String((error && (error.code || (error.cause && error.cause.code))) || '');
    if (code === '42501') return { status: 403, body: { error: 'no_permission' } };
    if (code === '22023' || code === '23514' || code === '22P02') {
      return { status: 400, body: { error: 'bad_request' } };
    }
    deps.log && deps.log(String((error && error.message) || error));
    return { status: 500, body: { error: 'failed' } };
  }
}
