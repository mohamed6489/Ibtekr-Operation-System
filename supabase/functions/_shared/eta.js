// The day the shop promises a thing: the making days plus shipping, counted in working days, then the span. The same
// arithmetic as the notification catalogue's own (_shared/notif-catalog.js, mode «تاريخين»), kept in one small file so
// a page can say the date without the function — and a test holds the two together case by case.
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The day a «YYYY-MM-DD» names, at midnight UTC, or null when the text is not a day. */
export function dayOf(text) {
  const found = DAY.exec(String(text == null ? '' : text).trim());
  if (!found) return null;
  const date = new Date(Date.UTC(Number(found[1]), Number(found[2]) - 1, Number(found[3])));
  const back = date.getUTCMonth() === Number(found[2]) - 1 && date.getUTCDate() === Number(found[3]);
  return Number.isFinite(date.getTime()) && back ? date : null;
}

/** A day written the way the pages and the notification catalogue both write it: «YYYY-MM-DD». */
export const dayText = (date) => {
  if (!date) return '';
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

/** The number as the settings hold it: a whole number inside its bounds, or the default. */
const within = (value, fallback, most) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number >= 0 && number <= most ? number : fallback;
};

/** The days the shop does not work: the weekday numbers (1 = Monday … 7 = Sunday), and the single days it closes. */
function closedDays(cfg) {
  const off = Array.isArray(cfg.off)
    ? [...new Set(cfg.off.map((one) => Math.round(Number(one))).filter((one) => one >= 1 && one <= 7))].sort()
    : [];
  const holidays = Array.isArray(cfg.holidays)
    ? [...new Set(cfg.holidays.map((one) => dayText(dayOf(one))).filter(Boolean))].sort()
    : [];
  return { off: off.length < 7 ? off : [], holidays };
}

/** A day as «YYYY-MM-DD» → the day `count` working days after it, the closed days passed over. */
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

/**
 * The days the shop promises for a thing that takes `days` to make: `{ from, to }` as «YYYY-MM-DD», or null when the
 * making days are not a number above zero (the shop then says its own sentence instead of a date).
 * @param {number} days the longest making days of the thing
 * @param {{ ship?: number, span?: number, off?: number[], holidays?: string[] }} cfg the shop's own settings
 * @param {string} today the day it is in Cairo, as «YYYY-MM-DD»
 */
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
