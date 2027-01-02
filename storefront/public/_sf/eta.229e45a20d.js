const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function dayOf(text) {
  const found = DAY.exec(String(text == null ? '' : text).trim());
  if (!found) return null;
  const date = new Date(Date.UTC(Number(found[1]), Number(found[2]) - 1, Number(found[3])));
  const back = date.getUTCMonth() === Number(found[2]) - 1 && date.getUTCDate() === Number(found[3]);
  return Number.isFinite(date.getTime()) && back ? date : null;
}

export const dayText = (date) => {
  if (!date) return '';
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const within = (value, fallback, most) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number >= 0 && number <= most ? number : fallback;
};

function closedDays(cfg) {
  const off = Array.isArray(cfg.off)
    ? [...new Set(cfg.off.map((one) => Math.round(Number(one))).filter((one) => one >= 1 && one <= 7))].sort()
    : [];
  const holidays = Array.isArray(cfg.holidays)
    ? [...new Set(cfg.holidays.map((one) => dayText(dayOf(one))).filter(Boolean))].sort()
    : [];
  return { off: off.length < 7 ? off : [], holidays };
}

export function etaAdd(day, count, cfg = {}) {
  const date = dayOf(day);
  if (!date) return null;
  const { off, holidays } = closedDays(cfg);
  let left = Math.max(0, Math.round(Number(count) || 0));
  let guard = 0;
  while (left > 0 && guard < 3000) {
    guard += 1;
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay();
    if (!off.includes(weekday) && !holidays.includes(dayText(date))) left -= 1;
  }
  return date;
}

export function etaOf(days, cfg, today) {
  const settings = cfg && typeof cfg === 'object' ? cfg : {};
  const making = Math.round(Number(days));
  if (!Number.isFinite(making) || making <= 0) return null;
  const ship = within(settings.ship, 3, 60);
  const span = within(settings.span, 5, 60);
  const from = etaAdd(today, making + ship, settings);
  if (!from) return null;
  const to = span > 0 ? etaAdd(dayText(from), span, settings) : null;
  return { from: dayText(from), to: dayText(to || from) };
}
