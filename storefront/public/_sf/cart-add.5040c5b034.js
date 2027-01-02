import { addToCart, announce, idOf } from './store.bf69c89f0b.js';
import { tell } from './note.dfc7a8567e.js';

function lineOf(button) {
  const buy = button.closest('[data-sf-buy]');
  if (!buy) return {};
  const picked = {};
  for (const input of buy.parentElement.querySelectorAll('[data-sf-choose] input[type=radio]:checked')) {
    picked[String(input.name).replace(/^attribute_/, '')] = input.value;
  }
  const qty = buy.querySelector('.sf-qty-in');
  const sku = buy.querySelector('[data-sf-sku]');
  const options = Object.keys(picked).length ? picked : null;
  return { variation: sku ? sku.textContent : null, options, qty: qty ? Number(qty.value) : 1 };
}

function unchosenOf(button) {
  const buy = button.closest('[data-sf-buy]');
  const form = buy ? buy.parentElement.querySelector('[data-sf-choose]') : null;
  if (!form) return null;
  for (const group of form.querySelectorAll('[data-sf-opt]')) {
    if (!group.querySelector('input[type=radio]:checked')) return group;
  }
  return null;
}

function missing(button, group) {
  const buy = button.closest('[data-sf-buy]');
  const form = group.closest('[data-sf-choose]');
  const said = (form && form.getAttribute('data-sf-say-first')) || '';
  const message = buy ? buy.querySelector('[data-sf-buy-msg]') : null;
  if (message) message.textContent = said;
  const inside = group.querySelector('input[type=radio]');
  if (inside) inside.focus();
}

function unready(button) {
  const said = typeof window.IBFieldAnswers === 'function' ? window.IBFieldAnswers() : { wrong: null };
  if (!said.wrong) return false;
  const buy = button.closest('[data-sf-buy]');
  const message = buy ? buy.querySelector('[data-sf-buy-msg]') : null;
  if (message) message.textContent = message.getAttribute('data-sf-say-unready') || '';
  return true;
}

async function fieldsOf(button) {
  if (typeof window.IBFieldLine !== 'function') return {};
  const said = await window.IBFieldLine();
  if (said.wrong) return null;
  return { answers: said.answers || [], photos: said.photos || [] };
}

for (const button of document.querySelectorAll('[data-sf-add]')) {
  button.addEventListener('click', async () => {
    if (unready(button)) return;
    const made = await fieldsOf(button);
    if (made === null) return;
    const group = unchosenOf(button);
    if (group) {
      missing(button, group);
      return;
    }
    addToCart(idOf(button.getAttribute('data-sf-add')), { ...lineOf(button), ...made });
    announce();
    tell(button.getAttribute('data-sf-say'));
  });
}

announce();
