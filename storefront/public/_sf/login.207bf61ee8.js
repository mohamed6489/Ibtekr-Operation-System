import { ask, sayOf } from './ask.1d08b03fa7.js';

const PASS = 'sf:login-phone';

function sentenceOf(answers, answer) {
  if (answer && answer.say && answers[answer.say]) return answers[answer.say];
  if (answer && answer.error && answers[answer.error]) return answers[answer.error];
  return answers.failed || '';
}

function countdownOf(node, words, until) {
  const tick = () => {
    const left = Math.max(0, Math.round((until - Date.now()) / 1000));
    if (!left) {
      node.hidden = true;
      return;
    }
    const minutes = Math.floor(left / 60);
    const seconds = String(left % 60).padStart(2, '0');
    node.textContent = words.againIn.replace('{time}', minutes + ':' + seconds);
    node.hidden = false;
    setTimeout(tick, 1000);
  };
  tick();
}

function askLineOf(region, word) {
  const base = region.dataset.sfWa || '';
  const link = region.querySelector('[data-sf-login-word]');
  if (!link || !word || !base) return false;
  link.textContent = word;
  link.href = base + '?text=' + encodeURIComponent(word);
  return true;
}

function partsOf(region) {
  return {
    region,
    phoneForm: region.querySelector('[data-sf-login-phone]'),
    phoneInput: region.querySelector('[data-sf-login-phone-input]'),
    codeForm: region.querySelector('[data-sf-login-code]'),
    codeInput: region.querySelector('[data-sf-login-code-input]'),
    sayNode: region.querySelector('[data-sf-login-say]'),
    againNode: region.querySelector('[data-sf-login-again]'),
    askBox: region.querySelector('[data-sf-login-ask]'),
    meBox: region.querySelector('[data-sf-login-me]'),
    mine: region.querySelector('[data-sf-login-mine]'),
  };
}

function humanOf(where) {
  const box = where.parts.phoneForm?.querySelector('[data-sf-human-box]');
  const api = globalThis.IBHuman;
  if (!box || !api) return;
  box.hidden = false;
  box.setAttribute('data-sf-sitekey', String(where.region.getAttribute('data-sf-sitekey') || ''));
  where.tell(where.answers.human || '');
  api.ask(box, (token) => onPhone(where, null, token));
}

async function askCode(where, phone, human) {
  const answer = await ask('code_send', { phone, lang: where.region.dataset.sfLang || 'en', human });
  if (answer && answer.error === 'human') {
    humanOf(where);
    return;
  }
  if (!answer || !answer.ok || !answer.ticket) {
    where.askUs(answer && answer.say ? answer.say : 'failed');
    return;
  }
  sentNow(where, answer, phone);
}

async function onPhone(where, event, human = null) {
  if (event) event.preventDefault();
  const phone = String(where.parts.phoneInput?.value || '').trim();
  if (!phone) {
    where.tell(where.say.missing);
    return;
  }
  where.tell(where.say.sending);
  await askCode(where, phone, human);
}

function sentNow(where, answer, phone) {
  const { parts, say, state } = where;
  state.ticket = answer.ticket;
  state.word = answer.word || '';
  try {
    sessionStorage.setItem(PASS, phone);
  } catch (error) { /* a tab that keeps nothing */ }
  if (parts.codeForm) parts.codeForm.hidden = false;
  parts.codeInput?.focus();
  where.tell('');
  if (parts.againNode && answer.wait) countdownOf(parts.againNode, say, Date.now() + answer.wait * 1000);
}

async function onCode(where, event) {
  event.preventDefault();
  const { parts, say, answers, state } = where;
  const code = String(parts.codeInput?.value || '').trim();
  if (!state.ticket || code.length !== 6) {
    where.tell(say.missing);
    return;
  }
  where.tell(say.checking);
  const answer = await ask('code_check', { ticket: state.ticket, code });
  if (answer && answer.ok && answer.me) {
    where.signedIn(answer.me);
    where.tell('');
    return;
  }
  if (answer && answer.error === 'human') where.askUs('human');
  else where.tell(sentenceOf(answers, answer));
}

async function onOut(where) {
  await ask('logout', {});
  where.state.ticket = '';
  where.state.word = '';
  where.signedIn(null);
  if (where.parts.phoneForm) where.parts.phoneForm.hidden = false;
  where.tell('');
}

export function wireLogin(region) {
  if (!region || region.dataset.sfWired) return;
  region.dataset.sfWired = '1';
  const { say, answers } = sayOf(region);
  const parts = partsOf(region);
  const state = { ticket: '', word: '' };
  const where = { region, parts, say, answers, state, tell: () => {}, signedIn: () => {}, askUs: () => {} };

  where.tell = (sentence) => {
    if (!parts.sayNode) return;
    parts.sayNode.textContent = sentence || '';
    parts.sayNode.hidden = !sentence;
  };
  where.signedIn = (me) => {
    if (!parts.meBox) return;
    parts.meBox.hidden = !me;
    if (parts.phoneForm) parts.phoneForm.hidden = Boolean(me);
    if (parts.codeForm) parts.codeForm.hidden = true;
    if (parts.mine) parts.mine.textContent = me ? String(me.phone || '') : '';
  };
  where.askUs = (sayWord) => {
    const known = askLineOf(region, state.word);
    if (parts.askBox) parts.askBox.hidden = !known;
    where.tell(sayWord ? (answers[sayWord] || '') : '');
  };

  parts.phoneForm?.addEventListener('submit', (event) => onPhone(where, event));
  parts.codeForm?.addEventListener('submit', (event) => onCode(where, event));
  parts.againNode?.addEventListener('click', () => {
    parts.againNode.hidden = true;
    parts.phoneForm?.requestSubmit();
  });
  region.querySelector('[data-sf-login-out]')?.addEventListener('click', () => onOut(where));
  ask('me', {}).then((answer) => {
    if (answer && answer.ok && answer.me) where.signedIn(answer.me);
  }).catch(() => {});
}

wireLogin(document.querySelector('[data-sf-login]'));
