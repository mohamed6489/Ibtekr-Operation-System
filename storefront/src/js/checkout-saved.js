// SF-036 · the checkout's two links to the account: the addresses it already holds (the fields filled, and the picker
// that fills them again), and the box that keeps this order's address for the next one — once, never the same twice.
// Brief: brief-SF-036-v1.md §3, 36.7.
import { askFieldsOf } from './checkout-draw.js';
import { ask } from './ask.js';

/** One value into one field, when the field is there and the value is not empty. */
function put(id, value) {
  const el = document.getElementById(id);
  if (el && value != null && value !== '') el.value = String(value);
}

/** The address the account holds, in the fields the order asks for. */
function fillOf(form, one) {
  put('sf-name', one.name);
  put('sf-phone', one.to_phone);
  put('sf-state', one.state);
  put('sf-area', one.area);
  put('sf-street', one.street);
  put('sf-mark', one.mark);
}

/** The picker: one option per saved address, and the fields filled when one is chosen. */
function pickerOf(form, state, list) {
  const box = form.querySelector('[data-sf-co-saved]');
  const pick = form.querySelector('[data-sf-co-saved-pick]');
  const select = form.querySelector('[data-sf-saved]');
  if (box) box.hidden = false;
  if (!list.length || !pick || !select) return;
  pick.hidden = false;
  for (const one of list) {
    const option = document.createElement('option');
    option.value = String(one.id || '');
    option.textContent = [one.name, one.street, one.area].filter(Boolean).join(' · ');
    select.append(option);
  }
  select.addEventListener('change', () => {
    const one = list.find((x) => String(x.id || '') === select.value);
    if (one) fillOf(form, one);
  });
}

/** Signed in: the account's first address in the fields, the picker under them, and the box that keeps this one. */
export async function prefillOf(form, state) {
  const me = await ask('me', {});
  if (!me || !me.ok || !me.me) return;
  const list = Array.isArray(me.me.addresses) ? me.me.addresses : [];
  state.saved = list;
  const first = list.find((one) => one && one.is_first) || list[0];
  if (first) fillOf(form, first);
  pickerOf(form, state, list);
}

/** Whether the shop already holds this address: the same street in the same area is the same address. */
const heldOf = (list, to) =>
  list.some((one) =>
    String(one.street || '').trim() === String(to.street || '').trim() &&
    String(one.area || '').trim() === String(to.areaId || '').trim()
  );

/** The address this order went to, kept for the next one when the visitor asked: one address, never the same twice. */
export async function keepOf(form, state) {
  const box = form.querySelector('[data-sf-keep]');
  if (!box || !box.checked) return;
  const fields = askFieldsOf(form);
  if (heldOf(state.saved || [], fields.to)) return;
  await ask('address_save', {
    address: {
      name: fields.person.name,
      to_phone: fields.person.phone,
      state: fields.to.state,
      area: fields.to.areaId,
      street: fields.to.street,
      mark: fields.to.mark,
    },
  });
}
