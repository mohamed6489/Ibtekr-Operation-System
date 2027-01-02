import { ask } from './ask.1d08b03fa7.js';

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

const sayOf = (key, count, most) =>
  String(photoSay[key] || '')
    .replace('<n>', String(count == null ? '' : count)).replace('<most>', String(most == null ? '' : most));

function canvasOf(bitmap) {
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const blobOf = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));

function paint() {
  const ready = photos.filter((one) => one.state === 'ready').length;
  if (photoCount) photoCount.textContent = sayOf('count', ready, photoMost);
  if (!photoMessage) return;
  const failed = photos.filter((one) => one.state === 'failed').length;
  photoMessage.textContent = failed ? sayOf('failed') : '';
}

function buttonOf(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sf-photo-btn';
  button.textContent = item.state === 'failed' ? sayOf('retry') : sayOf('remove');
  button.addEventListener('click', () => (item.state === 'failed' ? send(item) : drop(item)));
  return button;
}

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

async function read(item) {
  const bitmap = await createImageBitmap(item.file);
  const small = Math.min(bitmap.width, bitmap.height) < SHORT_SIDE;
  const canvas = canvasOf(bitmap);
  item.preview = canvas.toDataURL('image/jpeg', QUALITY);
  item.blob = await blobOf(canvas);
  item.small = small;
  return item.blob;
}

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

function keep(item) {
  item.state = 'ready';
  item.tile.setAttribute('data-state', 'ready');
  item.tile.setAttribute('data-token', `${item.id}.${item.token}`);
  if (item.small) item.tile.setAttribute('data-small', '');
}

function fail(item) {
  item.state = 'failed';
  item.tile.setAttribute('data-state', 'failed');
}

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

async function drop(item) {
  if (item.id && item.token) await ask('photo_drop', { id: item.id, token: item.token });
  const at = photos.indexOf(item);
  if (at >= 0) photos.splice(at, 1);
  item.tile.remove();
  paint();
}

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
