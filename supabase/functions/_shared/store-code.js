// Store code — the sign-in code's own rules, pure and without a database (SF-019; contract §3.2 and §3.3). What is
// made here is never what is stored: the code lives as an HMAC of the row's id and the code, the ticket and the word as
// hashes, and the code itself is sealed so the bridge can read it once and nothing keeps it after.
const enc = new TextEncoder();

/** The letters a word is made of: no I, O, 0 or 1, so a word read off a screen is a word typed right. */
export const WORD_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** How long a code lives, in minutes. */
export const CODE_MINUTES = 10;
/** How many tries one ticket has before its code is old. */
export const MOST_TRIES = 5;
/** How long a session lasts, and how long its last day can be pushed from the day it was made. */
export const SESSION_DAYS = 60;
/** The hard end of a session: no use pushes it past this many days from the day it was made. */
export const SESSION_LAST_DAYS = 180;

/** Bytes as the lowercase hex the database keeps. */
const hexOf = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((one) => one.toString(16).padStart(2, '0')).join('');

/** Bytes as base64url without padding: what a ticket and a token look like in a link or a cookie. */
const b64Of = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The random bytes this file needs: the browser's own, never `Math.random`. */
const bytesOf = (count) => crypto.getRandomValues(new Uint8Array(count));

/** SHA-256 of a text, as hex: the ticket and the session token are stored only as this. */
export const hashOf = async (text) =>
  hexOf(
    await crypto.subtle.digest('SHA-256', enc.encode(text == null ? '' : String(text))),
  );

/** One HMAC-SHA-256 with a named secret, as hex. */
async function hmacOf(secret, text) {
  const raw = enc.encode(String(secret || ''));
  if (!raw.length) throw new Error('store-code: a secret is needed');
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hexOf(await crypto.subtle.sign('HMAC', key, enc.encode(String(text))));
}

/** A six-digit code, every one of the million equally likely: bytes that would bias the last digits are thrown away. */
export function codeOf(random = bytesOf) {
  for (;;) {
    const one = random(3);
    const value = (one[0] << 16) | (one[1] << 8) | one[2];
    if (value < 1000000) return String(value).padStart(6, '0');
  }
}

/** A word of eight letters from the shop's own alphabet. */
export function wordOf(random = bytesOf) {
  return Array.from(random(8)).map((byte) => WORD_LETTERS[byte % WORD_LETTERS.length]).join('');
}

/** The ticket a device keeps: 32 bytes, and the database keeps its hash. */
export const ticketOf = (random = bytesOf) => b64Of(random(32));

/** The session's token, in the cookie: 32 bytes, and the database keeps its hash. */
export const tokenOf = (random = bytesOf) => b64Of(random(32));

/** The code as the database keeps it: an HMAC of the row's id and the code, so the row alone tells nobody the code. */
export const codeHashOf = (secret, id, code) => hmacOf(secret, String(id) + ':' + String(code));

/** The phone's own tag: an HMAC with a named secret, so the number itself is not written where a tag will do. */
export const tagOf = (secret, text) => hmacOf(secret, String(text));

/** The word as the database keeps it. */
export const wordHashOf = (secret, word) => hmacOf(secret, String(word).toUpperCase());

/** The sealed code and its iv, as one base64url text: AES-256-GCM with a fresh 12-byte iv, and the row's id as the
 * additional data, so a sealed value moved onto another row does not open. */
export async function sealOf(secret, id, code) {
  const key = await aesKey(secret);
  const iv = bytesOf(12);
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(String(id)) },
    key,
    enc.encode(String(code)),
  );
  return b64Of(iv) + '.' + b64Of(sealed);
}

/** The code back out of its seal, or null when the value is not this row's or not this secret's. */
export async function openOf(secret, id, sealed) {
  const [ivPart, bodyPart] = String(sealed || '').split('.');
  if (!ivPart || !bodyPart) return null;
  try {
    const key = await aesKey(secret);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unB64(ivPart), additionalData: enc.encode(String(id)) },
      key,
      unB64(bodyPart),
    );
    return new TextDecoder().decode(plain);
  } catch (error) {
    return null; // another row's seal, another secret, or a value that was tampered with
  }
}

/** The AES key of the seal: the secret stretched to the 32 bytes AES-256 takes, by SHA-256. */
const aesKey = async (secret) =>
  crypto.subtle.importKey(
    'raw',
    await crypto.subtle.digest('SHA-256', enc.encode(String(secret || ''))),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );

/** base64url back to bytes. */
const unB64 = (text) =>
  Uint8Array.from(atob(String(text).replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0));

/** The message a code travels in, in the shop's two languages: the code, its ten minutes, and the warning. */
export const CODE_HEAD = { ar: 'كود الدخول لابتكر', en: 'Your ibtekr sign-in code' };

/** The code's whole message, in the language the person asked with. */
export function messageOf(lang, code) {
  return lang === 'ar'
    ? CODE_HEAD.ar + ': ' + code + ' · بيخلص بعد 10 دقايق. محدش من فريقنا هيطلبه منك، ' +
      'ولو مش إنت اللي بتدخل ماتديهوش لحد.'
    : CODE_HEAD.en + ': ' + code + ' · it ends in 10 minutes. Nobody on our team will ask you for it, and if you are ' +
      'not signing in, do not give it to anyone.';
}

/** The line a customer sends back to ask for a code: «دخول <الكلمة>», in either language. */
export const askLineOf = (word) => 'دخول ' + String(word).toUpperCase();

/** Whether a text is the ask line, and the word in it: the one message the shop answers by itself. */
export function askWordIn(text) {
  const line = String(text == null ? '' : text);
  const found = /^\s*(?:دخول|login)\s+([A-HJ-NP-Z2-9]{8})\s*$/i.exec(line);
  return found ? found[1].toUpperCase() : null;
}
