import { askFieldsOf } from './checkout-draw.60be8f78a5.js';
import { ask } from './ask.1d08b03fa7.js';

function put(id, value) {
  const el = document.getElementById(id);
  if (el && value != null && value !== '') el.value = String(value);
}

function fillOf(form, one) {
  put('sf-name', one.name);
  put('sf-phone', one.to_phone);
  put('sf-state', one.state);
  put('sf-area', one.area);
  put('sf-street', one.street);
  put('sf-mark', one.mark);
}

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

export async function prefillOf(form, state) {
  const me = await ask('me', {});
  if (!me || !me.ok || !me.me) return;
  const list = Array.isArray(me.me.addresses) ? me.me.addresses : [];
  state.saved = list;
  const first = list.find((one) => one && one.is_first) || list[0];
  if (first) fillOf(form, first);
  pickerOf(form, state, list);
}

const heldOf = (list, to) =>
  list.some((one) =>
    String(one.street || '').trim() === String(to.street || '').trim() &&
    String(one.area || '').trim() === String(to.areaId || '').trim()
  );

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
