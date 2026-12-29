/**
 * Local-time helpers. All storage is UTC epoch ms; "days" are logical days
 * in the viewer's local time that start at `dayStartMin` (default 04:00),
 * so a 1 am study espresso counts toward the evening before it.
 * Date#setHours handles DST transitions for us.
 */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Start (epoch ms) of the logical day containing `t`. */
export function logicalDayStart(t: number, dayStartMin: number): number {
  const d = new Date(t);
  // Compare instants. A spring-forward gap can shift the boundary by an hour.
  d.setHours(Math.floor(dayStartMin / 60), dayStartMin % 60, 0, 0);
  return t < d.getTime() ? shiftLogicalDay(d.getTime(), -1, dayStartMin) : d.getTime();
}

/** Start of the logical day `offset` days from the one containing `t`. */
export function shiftLogicalDay(dayStart: number, offset: number, dayStartMin: number): number {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + offset);
  d.setHours(Math.floor(dayStartMin / 60), dayStartMin % 60, 0, 0);
  return d.getTime();
}

/** Resolve a known calendar date after a change to the tracking boundary.
 * The date is local, so parsing it as a UTC timestamp would move some plans. */
export function dayStartForKey(key: string, dayStartMin: number): number {
  const date = new Date(key + 'T12:00:00');
  return date.setHours(Math.floor(dayStartMin / 60), dayStartMin % 60, 0, 0);
}

/** Stable key like '2026-10-02' for the logical day containing `t`. */
export function logicalDayKey(t: number, dayStartMin: number): string {
  const d = new Date(logicalDayStart(t, dayStartMin));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Bedtime that ends the logical day containing `t`. A bedtime earlier in
 * the clock than the day start (e.g. 00:30 with a 04:00 day start) falls
 * on the following calendar date.
 */
export function bedtimeFor(t: number, bedtimeMin: number, dayStartMin: number): number {
  const d = new Date(logicalDayStart(t, dayStartMin));
  if (bedtimeMin < dayStartMin) d.setDate(d.getDate() + 1);
  d.setHours(Math.floor(bedtimeMin / 60), bedtimeMin % 60, 0, 0);
  return d.getTime();
}

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

const wallClockFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
function localFormatters(timeZone: string) {
  return {
    timeZone,
    time: new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' }),
    hour: new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric' }),
    weekday: new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'short' }),
    date: new Intl.DateTimeFormat(undefined, { timeZone, weekday: 'short', month: 'short', day: 'numeric' }),
  };
}

let local = localFormatters(currentTimeZone());

// Day boundaries follow the device zone. Update labels on each clock tick and resume too.
export function refreshLocalClock(zone = currentTimeZone()) {
  if (local.timeZone !== zone) local = localFormatters(zone);
}

export const formatTime = (t: number) => local.time.format(t);
export const formatHour = (t: number) => local.hour.format(t);
export const formatWeekday = (t: number) => local.weekday.format(t);
export const formatDate = (t: number) => local.date.format(t);

/** Minutes-after-midnight ↔ 'HH:MM' for <input type="time">. */
export const minToHHMM = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
export function hhmmToMin(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}

export function currentTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** Minutes-after-midnight as a locale clock time, e.g. 240 → '4:00 AM'. */
export function formatClockMin(min: number): string {
  // Use a neutral clock. Today's daylight-saving gap may swallow the
  // selected hour even though this is a recurring or another day's setting.
  return wallClockFmt.format(min * MINUTE);
}
