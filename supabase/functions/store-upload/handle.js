// store-upload — SF-020 · the door of the photos: three actions, one file each, and the shared runner that checks the
// signature before any of them reads a body (contract §3.2, §11).
import { runActs } from '../_shared/store-act.js';
import { photoStartAct } from './acts/photo-start.js';
import { photoDoneAct } from './acts/photo-done.js';
import { photoDropAct } from './acts/photo-drop.js';

/** The actions this function answers, by the name the request carries. */
export const ACTS = { photo_start: photoStartAct, photo_done: photoDoneAct, photo_drop: photoDropAct };

/** One request in, one answer out: `{ status, body, session, cookie }`. */
export const handle = (request, deps) => runActs(ACTS, request, deps);
