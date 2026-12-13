export const DAY_ROLLOVER_HOUR = 4;

const HINDI_DAYS_FULL = [
  'रविवार',
  'सोमवार',
  'मंगलवार',
  'बुधवार',
  'गुरुवार',
  'शुक्रवार',
  'शनिवार',
];

const HINDI_DAYS_SHORT = [
  'रवि',
  'सोम',
  'मंगल',
  'बुध',
  'गुरु',
  'शुक्र',
  'शनि',
];

const HINDI_MONTHS_FULL = [
  'जनवरी',
  'फ़रवरी',
  'मार्च',
  'अप्रैल',
  'मई',
  'जून',
  'जुलाई',
  'अगस्त',
  'सितंबर',
  'अक्टूबर',
  'नवंबर',
  'दिसंबर',
];

const HINDI_MONTHS_SHORT = [
  'जन',
  'फ़र',
  'मार्च',
  'अप्रै',
  'मई',
  'जून',
  'जुला',
  'अग',
  'सितं',
  'अक्टू',
  'नवं',
  'दिसं',
];

/**
 * Returns the effective "medicine day" Date object.
 * Between 00:00 and 03:59, doses still count toward the previous day's night slot.
 */
export function getMedicineDayDate(now = new Date()) {
  const d = new Date(now.getTime());
  if (d.getHours() < DAY_ROLLOVER_HOUR) {
    d.setDate(d.getDate() - 1);
  }
  d.setHours(0, 0, 0, 0);
  return d;
}

export function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayKey(now = new Date()) {
  return dateKey(getMedicineDayDate(now));
}

export function formatHindiDate(date) {
  return `${HINDI_DAYS_FULL[date.getDay()]}, ${date.getDate()} ${HINDI_MONTHS_FULL[date.getMonth()]}`;
}

export function formatHindiShortDate(date) {
  return `${HINDI_DAYS_SHORT[date.getDay()]}, ${date.getDate()} ${HINDI_MONTHS_SHORT[date.getMonth()]}`;
}

export function getLastNDays(count = 7, now = new Date()) {
  const base = getMedicineDayDate(now);
  const days = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime());
    d.setDate(base.getDate() - i);
    const label =
      i === 0
        ? `आज (${formatHindiShortDate(d)})`
        : i === 1
          ? `कल (${formatHindiShortDate(d)})`
          : formatHindiShortDate(d);
    days.push({ key: dateKey(d), label, date: d });
  }
  return days;
}

export function getGreeting(now = new Date()) {
  const h = now.getHours();
  if (h >= DAY_ROLLOVER_HOUR && h < 12) return 'शुभ प्रभात';
  if (h >= 12 && h < 17) return 'नमस्ते';
  if (h >= 17 && h < 21) return 'शुभ संध्या';
  return 'शुभ रात्रि';
}

export function getActiveSlotId(now = new Date()) {
  const h = now.getHours();
  if (h >= DAY_ROLLOVER_HOUR && h < 12) return 'morning';
  if (h >= 12 && h < 16) return 'afternoon';
  if (h >= 16 && h < 20) return 'evening';
  return 'night';
}

export function formatHindiTime(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';

  const h24 = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const h12 = h24 % 12 || 12;

  let period = 'रात';
  if (h24 >= DAY_ROLLOVER_HOUR && h24 < 12) period = 'सुबह';
  else if (h24 >= 12 && h24 < 16) period = 'दोपहर';
  else if (h24 >= 16 && h24 < 20) period = 'शाम';

  return `${period} ${h12}:${min} बजे`;
}
