// exec_resume — «رجّع المنتجات» (SF-025 §2، 25.12): اللي النظام وقّفه ولسه مسودة بيرجع منشور.
import { catalogResume } from '../../_shared/catalog-run.js';

/** One `exec_resume`: `{ action, result, counts, product_ids }`. */
export async function execResumeAct(request, deps) {
  return await catalogResume({
    db: deps.db,
    now: new Date(deps.now * 1000).toISOString(),
    vendor_id: request.body && request.body.vendor_id,
  });
}
