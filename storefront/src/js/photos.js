// SF-020 · the photos: read on the device with createImageBitmap, redrawn on a canvas so no side is longer than 3,000
// pixels (the redraw is what drops the camera's place and time), previewed as a data URL — no blob: in the CSP —
// uploaded straight to the shop's own one-time link with a percentage, and claimed by the server before it counts.
import { ask } from './ask.js';

const photoBox = document.querySelector('[data-sf-photos]');
const photoInput = photoBox && photoBox.querySelector('[data-sf-photo-input]');
const photoList = photoBox && photoBox.querySelector('[data-sf-photo-list]');
const photoCount = photoBox && photoBox.querySelector('[data-sf-photo-count]');
const photoMessage = photoBox && photoBox.querySelector('[data-sf-msg]');
const photoSay = photoBox ? JSON.parse(photoBox.getAttribute('data-sf-say') || '{}') : {};
const photoField = photoBox ? photoBox.getAttribute('data-sf-key') || '' : '';
const photoHolder = document.querySelector('[data-sf-product]');
const photoProduct = photoHolder ? photoHolder.getAttribute('data-sf-product') || '' : '';
const photoMost = photoBox ? Number(photoBox.getAttribute('data-sf-most')) || 5 : 5;

const LONG_SIDE = 3000;
const SHORT_SIDE = 800;
const QUALITY = 0.9;
const photos = [];

/** A word out of the JSON templates the page carries: `<n>` and `<most>` stand where the numbers go. */
const sayOf = (key, count, most) =>
  String(photoSay[key] || '')
    .replace('<n>', String(count == null ? '' : count)).replace('<most>', String(most == null ? '' : most));

/** The canvas the picture is redrawn on, its long side at most 3,000 pixels. */
function canvasOf(bitmap) {
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The canvas as the bytes that are sent: JPEG, and the preview as a data URL the page may show. */
const blobOf = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));

/** The count under the picker, and the sentence that says what went wrong. */
function paint() {
  const ready = photos.filter((one) => one.state === 'ready').length;
  if (photoCount) photoCount.textContent = sayOf('count', ready, photoMost);
  if (!photoMessage) return;
  const failed = photos.filter((one) => one.state === 'failed').length;
  photoMessage.textContent = failed ? sayOf('failed') : '';
}

/** The button on a tile: try again when the upload failed, take it off when it did not. */
function buttonOf(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sf-photo-btn';
  button.textContent = item.state === 'failed' ? sayOf('retry') : sayOf('remove');
  button.addEventListener('click', () => (item.state === 'failed' ? send(item) : drop(item)));
  return button;
}

/** One tile: the preview, the state it is in, and its button. */
function tileOf(item) {
  const tile = document.createElement('li');
  tile.className = 'sf-photo-one';
  tile.setAttribute('data-state', 'reading');
  const image = document.createElement('img');
  image.alt = '';
  tile.append(image, buttonOf(item));
  photoList.append(tile);
  return tile;
}

/** The picture read, redrawn and ready to send; a small one says so and is still sent. */
async function read(item) {
  const bitmap = await createImageBitmap(item.file);
  const small = Math.min(bitmap.width, bitmap.height) < SHORT_SIDE;
  const canvas = canvasOf(bitmap);
  item.preview = canvas.toDataURL('image/jpeg', QUALITY);
  item.blob = await blobOf(canvas);
  item.small = small;
  return item.blob;
}

/** The upload itself, with a percentage: a plain PUT to the shop's own link, which accepts one file once. */
function upload(url, blob, item) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url, true);
    request.setRequestHeader('content-type', 'image/jpeg');
    request.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable) return;
      const done = Math.round((event.loaded / event.total) * 100);
      item.tile.setAttribute('data-done', String(done));
    });
    request.addEventListener(
      'load',
      () => (request.status < 300 ? resolve() : reject(new Error(String(request.status)))),
    );
    request.addEventListener('error', () => reject(new Error('network')));
    request.send(blob);
  });
}

/** The photo on the server: its link, its id and its token, and the bytes that are about to be sent to it. */
async function begin(item) {
  const blob = item.blob || await read(item);
  const started = await ask('photo_start', {
    product: photoProduct,
    field: photoField,
    type: 'image/jpeg',
    bytes: blob.size,
  });
  if (!started || !started.ok) throw new Error('start');
  item.id = started.id;
  item.token = started.token;
  return { url: started.url, blob };
}

/** The photo is the shop's: its tile says ready and carries the name the cart sends. */
function keep(item) {
  item.state = 'ready';
  item.tile.setAttribute('data-state', 'ready');
  item.tile.setAttribute('data-token', `${item.id}.${item.token}`);
  if (item.small) item.tile.setAttribute('data-small', '');
}

/** The photo did not make it: the tile says so and its button offers the try again. */
function fail(item) {
  item.state = 'failed';
  item.tile.setAttribute('data-state', 'failed');
}

/** One photo end to end: read on the device, started on the server, uploaded, then claimed. */
async function send(item) {
  item.state = 'sending';
  item.tile.setAttribute('data-state', 'sending');
  try {
    const { url, blob } = await begin(item);
    await upload(url, blob, item);
    const done = await ask('photo_done', { id: item.id, token: item.token });
    if (!done || !done.ok) throw new Error('done');
    keep(item);
  } catch (error) {
    fail(item);
  }
  paint();
}

/** A photo taken off: the shop is told, so its file and its row go now rather than at the sweep. */
async function drop(item) {
  if (item.id && item.token) await ask('photo_drop', { id: item.id, token: item.token });
  const at = photos.indexOf(item);
  if (at >= 0) photos.splice(at, 1);
  item.tile.remove();
  paint();
}

/** The files that were just picked: as many as the field allows, each one read and sent on its own. */
function take(files) {
  for (const file of [...files]) {
    if (photos.length >= photoMost) break;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) continue;
    const item = { file, state: 'reading' };
    item.tile = tileOf(item);
    photos.push(item);
    send(item);
  }
  paint();
}

if (photoBox && photoInput) photoInput.addEventListener('change', () => take(photoInput.files || []));
