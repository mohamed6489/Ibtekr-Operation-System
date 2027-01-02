// address.js — SF-018 · one rule for the checkout's fields, used by the page and by the server (brief §2).
// No DOM and no clock: it answers `{ ok, errors, ask }`, and `store-shape` takes `ask` as the ask of a `place`.
const AR = /[٠-٩۰-۹]/g;
const EN = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/** The phone as one key: Arabic digits to Latin, digits only, 0020… / 20… to local, a 10-digit 1… gets its 0. */
export function normPhone(raw) {
  let local = String(raw == null ? '' : raw).replace(AR, (d) => EN[d]).replace(/\D/g, '');
  if (local.startsWith('0020')) local = local.slice(4);
  else if (local.startsWith('20') && local.length === 12) local = local.slice(2);
  if (local.length === 10 && local.startsWith('1')) local = '0' + local;
  return local;
}

/** The Egyptian mobile the shop takes: 010, 011, 012 or 015, then eight digits. */
export const phoneOk = (raw) => /^01[0125]\d{8}$/.test(normPhone(raw));

/** A name is letters, spaces, ' and - ; a dot only before a space, so a link is never a name. 2–80. */
export function nameOk(raw) {
  const name = String(raw == null ? '' : raw).trim();
  if (name.length < 2 || name.length > 80) return false;
  if (!/^[\p{L}\s'’.-]+$/u.test(name)) return false;
  return !/\.\S/.test(name);
}

/** An email, or nothing at all: empty is allowed and empty is not wrong. */
export const emailOk = (raw) => {
  const one = String(raw == null ? '' : raw).trim();
  return one === '' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(one);
};

/** The street: 10 to 200 characters, and not only spaces. */
export const streetOk = (raw) => {
  const one = String(raw == null ? '' : raw).trim();
  return one.length >= 10 && one.length <= 200;
};

/** The governorate: from the shop's list when there is one, else the shape of a code. */
const stateOk = (state, states) => {
  const one = typeof state === 'string' ? state : '';
  if (Array.isArray(states) && states.length) return states.includes(one);
  return /^[A-Z]{2}-[0-9]{2}$/.test(one);
};

/** The area: from its governorate's list when there is one; a governorate with no areas takes an empty area. */
const areaOk = (areaId, areas) => {
  if (!Array.isArray(areas) || !areas.length) return true;
  const one = areaId == null ? '' : String(areaId);
  return areas.some((a) => String(a && a.id != null ? a.id : a) === one);
};

/** One field's word in the errors, when it is wrong. */
const note = (errors, field, ok) => {
  if (!ok) errors[field] = field;
  return errors;
};

/** The person's own fields. */
function personErrors(person) {
  const errors = {};
  note(errors, 'name', nameOk(person.name));
  note(errors, 'phone', phoneOk(person.phone));
  return note(errors, 'email', emailOk(person.email));
}

/** The delivery's own fields. */
function toErrors(to, lists) {
  const errors = {};
  note(errors, 'state', stateOk(to.state, lists.states));
  note(errors, 'area', areaOk(to.areaId, lists.areas));
  note(errors, 'street', streetOk(to.street));
  return note(errors, 'mark', String(to.mark == null ? '' : to.mark).length <= 120);
}

/** A text, trimmed; an empty one is null. */
const orNull = (value) => String(value == null ? '' : value).trim() || null;

/** The ask of a `place`, from the same fields the checks read. */
function askOf(one, person, to) {
  const state = typeof to.state === 'string' ? to.state : '';
  return {
    person: { name: String(person.name ?? '').trim(), phone: normPhone(person.phone), email: orNull(person.email) },
    to: { state, areaId: orNull(to.areaId), street: String(to.street ?? '').trim(), mark: orNull(to.mark) },
    note: orNull(one.note),
    terms: true,
  };
}

/** Everything the checkout asks for: `{ ok, errors, ask }`. `lists` = the shop's governorates and areas. */
export function addressOf(body, lists = {}) {
  const one = body && typeof body === 'object' ? body : {};
  const person = one.person && typeof one.person === 'object' ? one.person : {};
  const to = one.to && typeof one.to === 'object' ? one.to : {};
  const errors = { ...personErrors(person), ...toErrors(to, lists) };
  note(errors, 'note', String(one.note == null ? '' : one.note).length <= 500);
  note(errors, 'terms', one.terms === true);
  const ask = askOf(one, person, to);
  return { ok: Object.keys(errors).length === 0, errors, ask };
}
