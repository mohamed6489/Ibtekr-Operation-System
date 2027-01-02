// The checkout function's work, in one file that runs in Deno and in Node the same way (SF-017; contract §11). The door
// and the answer's shape are the shared ones (SF-019); what this function adds is its three actions.
import { runActs } from '../_shared/store-act.js';
import { quoteAct } from './acts/quote.js';
import { placeAct } from './acts/place.js';
import { thanksAct } from './acts/thanks.js';
import { photosAct } from './acts/photos.js';
import { designTakeAct } from './acts/design_take.js';

/** The actions this function answers, and the file that answers each. */
export const ACTS = {
  quote: quoteAct,
  place: placeAct,
  thanks: thanksAct,
  photos: photosAct,
  design_take: designTakeAct,
};

/** One request in, one answer out: `{ status, body }`. */
export const handle = (request, deps) => runActs(ACTS, request, deps);
