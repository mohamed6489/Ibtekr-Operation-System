// The account function's work, in one file that runs in Deno and in Node the same way (SF-019; contract §11). The door
// and the answer's shape are the shared ones; what this function adds is its four actions and the session header.
import { runActs } from '../_shared/store-act.js';
import { codeSendAct } from './acts/code-send.js';
import { codeCheckAct } from './acts/code-check.js';
import { meAct } from './acts/me.js';
import { logoutAct } from './acts/logout.js';
import { ordersAct } from './acts/orders.js';
import { orderAct } from './acts/order.js';
import { addressSaveAct } from './acts/address-save.js';
import { addressDropAct } from './acts/address-drop.js';
import { trackAct } from './acts/track.js';
import { photosAct } from './acts/photos.js';

/** The actions this function answers, and the file that answers each. */
export const ACTS = {
  code_send: codeSendAct,
  code_check: codeCheckAct,
  me: meAct,
  logout: logoutAct,
  orders: ordersAct,
  order: orderAct,
  address_save: addressSaveAct,
  address_drop: addressDropAct,
  track: trackAct,
  my_photos: photosAct,
};

/** One request in, one answer out: `{ status, body, session, cookie }`. */
export const handle = (request, deps) => runActs(ACTS, request, deps);
