/**
 * Store opening-hours logic. The weekly schedule below is the code default;
 * the admin page can override it (and pause ordering) via `SCHEDULE`, which
 * src/admin/state.ts updates in place on both the browser and the server.
 *
 * Default rules:
 *  - Sunday–Thursday: 11:00–23:00
 *  - Friday: closed all day
 *  - Saturday: opens ~30 min after Shabbat ends, until 23:00
 *
 * Shabbat's end time shifts throughout the year with sunset, so it isn't a
 * fixed hour — it's approximated here as sunset (computed astronomically for
 * Nahariya) plus ~40 min for tzeit hakochavim, plus the business's own 30 min
 * buffer. This is an approximation (typically accurate to within a few
 * minutes), not a halachic authority, which is an accepted trade-off for
 * gating an "open for orders" banner.
 *
 * All comparisons use Israel local time, whatever timezone the code runs in:
 * the same function gates the browser UI and the order API, and the API's host
 * may run in UTC.
 */

import { interpolate, type Translation } from '../i18n/format';

const NAHARIYA_LAT = 33.0095;
const NAHARIYA_LON = 35.0925;

/** tzeit hakochavim (~40 min after sunset) + the business's own 30-minute buffer. */
const HAVDALAH_BUFFER_MINUTES = 70;

/** `open` is "HH:MM", or "shabbat" for "half an hour after Shabbat ends". `close` is "HH:MM" on the same day. */
export type DayHours = { closed: boolean; open: string; close: string };

/** Index 0 = Sunday … 6 = Saturday. */
export const DEFAULT_WEEK: DayHours[] = [
  ...Array.from({ length: 5 }, () => ({ closed: false, open: '11:00', close: '23:00' })),
  { closed: true, open: '11:00', close: '14:00' },
  { closed: false, open: 'shabbat', close: '23:00' },
];

export const SCHEDULE: { week: DayHours[]; ordersPaused: boolean; closedMessage: string } = {
  week: DEFAULT_WEEK.map((day) => ({ ...day })),
  ordersPaused: false,
  closedMessage: '',
};

export type StoreStatus = { open: true } | { open: false; reopensLabel: string; paused?: boolean };

const HEBREW_DAY_NAMES = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'יום שבת'];
const SHORT_DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];

const ISRAEL_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jerusalem',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/** A Date whose local fields (getHours, getDay…) read what a clock in Israel shows at `instant`. */
function inIsrael(instant: Date): Date {
  const parts: Record<string, number> = {};
  for (const { type, value } of ISRAEL_CLOCK.formatToParts(instant)) parts[type] = Number(value);
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function sunsetUtc(date: Date, lat: number, lon: number): Date {
  const rad = Math.PI / 180;

  const utcMidnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.round((utcMidnight - Date.UTC(date.getFullYear(), 0, 1)) / 86400000) + 1;

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  const eqTimeMin =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = lat * rad;
  const zenithRad = 90.833 * rad; // 90° + atmospheric refraction + solar disk radius

  const cosHourAngle =
    (Math.cos(zenithRad) - Math.sin(latRad) * Math.sin(declRad)) / (Math.cos(latRad) * Math.cos(declRad));
  const hourAngleDeg = Math.acos(Math.min(1, Math.max(-1, cosHourAngle))) / rad;

  const sunsetMinutesUtc = 720 - 4 * (lon - hourAngleDeg) - eqTimeMin;

  return new Date(utcMidnight + sunsetMinutesUtc * 60000);
}

function atLocalTime(date: Date, hours: number, minutes = 0): Date {
  const d = new Date(date);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function getSaturdayOpeningTime(saturday: Date): Date {
  const sunset = sunsetUtc(saturday, NAHARIYA_LAT, NAHARIYA_LON);
  return inIsrael(new Date(sunset.getTime() + HAVDALAH_BUFFER_MINUTES * 60000));
}

function formatHM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatOpeningLabel(opens: Date, addDays: number, t: Translation): string {
  const time = formatHM(opens);
  if (addDays === 0) return t('היום ב-{0}', time);
  if (addDays === 1) return t('מחר ב-{0}', time);
  return t('ב{0} ב-{1}', t(HEBREW_DAY_NAMES[opens.getDay()]), time);
}

function parseHM(value: string): [number, number] {
  const [h, m] = value.split(':').map(Number);
  return [h, m];
}

/** Opening and closing instants for a calendar day (Israel local fields), or null when closed. */
function dayWindow(day: Date): { opens: Date; closes: Date } | null {
  const hours = SCHEDULE.week[day.getDay()];
  if (!hours || hours.closed) return null;
  const opens = hours.open === 'shabbat' ? getSaturdayOpeningTime(day) : atLocalTime(day, ...parseHM(hours.open));
  const closes = atLocalTime(day, ...parseHM(hours.close));
  return opens < closes ? { opens, closes } : null;
}

function nextOpeningLabel(now: Date, t: Translation): string {
  for (let addDays = 0; addDays <= 8; addDays += 1) {
    const window = dayWindow(new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays));
    if (window && window.opens > now) return formatOpeningLabel(window.opens, addDays, t);
  }
  return '';
}

export function getStoreStatus(instant: Date = new Date(), t: Translation = interpolate): StoreStatus {
  if (SCHEDULE.ordersPaused) return { open: false, reopensLabel: '', paused: true };
  const now = inIsrael(instant);
  const window = dayWindow(now);
  if (window && now >= window.opens && now < window.closes) return { open: true };
  return { open: false, reopensLabel: nextOpeningLabel(now, t) };
}

function dayLabel(hours: DayHours, t: Translation): string {
  return hours.open === 'shabbat' ? t('חצי שעה לאחר צאת השבת ועד {0}', hours.close) : `${hours.open}–${hours.close}`;
}

/** Human-readable weekly hours, grouping consecutive days with the same hours; closed days are omitted. */
export function formatWeeklyHours(week: DayHours[] = SCHEDULE.week, t: Translation = interpolate): string {
  const groups: { from: number; to: number; label: string }[] = [];
  week.forEach((hours, index) => {
    if (hours.closed) return;
    const label = dayLabel(hours, t);
    const last = groups[groups.length - 1];
    if (last && last.to === index - 1 && last.label === label) last.to = index;
    else groups.push({ from: index, to: index, label });
  });
  const shortDay = (index: number) => t(SHORT_DAY_NAMES[index]);
  return groups.map(({ from, to, label }) => {
    const days = from === to ? shortDay(from) : `${shortDay(from)}–${shortDay(to)}`;
    return `${days}: ${label}`;
  }).join(' · ');
}
