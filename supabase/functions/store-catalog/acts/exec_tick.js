// exec_tick — المهمة المجدولة على منصة `system` (SF-025 §2، 25.12): نفس الرد اللي woo-sync بيرجّعه.
import { catalogTick } from '../../_shared/catalog-run.js';

/** One `exec_tick`: `{ action, result, counts }`. */
export async function execTickAct(request, deps) {
  return await catalogTick({ db: deps.db, now: new Date(deps.now * 1000).toISOString() });
}
