import { medianClock } from './advice/profile';
import { validDay } from './goals';
import { logicalDayKey, logicalDayStart, shiftLogicalDay } from './lib/time';
import type { CaffeineEntry } from './metrics/caffeine';

export const ratings = ['rested', 'so-so', 'tired'] as const;
export type Rating = (typeof ratings)[number];

/** Key the report to the evening it describes. An edit never changes that date. */
export interface Rest {
  day: string;
  rating: Rating;
  updatedAt: number;
}

export function validRest(value: Rest): boolean {
  return Boolean(
    value &&
    validDay(value.day) &&
    ratings.includes(value.rating) &&
    Number.isSafeInteger(value.updatedAt) &&
    value.updatedAt >= 0 &&
    value.updatedAt <= 8.64e15,
  );
}

export function lastNight(now: number, dayStartMin: number) {
  const start = logicalDayStart(now, dayStartMin);
  return logicalDayKey(shiftLogicalDay(start, -1, dayStartMin), dayStartMin);
}

export function morningPrompt(now: number, dayStartMin: number, dismissed?: string) {
  // Before today's boundary (e.g. 1am with a 4am start) it's still the prior
  // evening. Avoid asking about sleep that may not have happened yet.
  if (new Date(now).getHours() >= 12 || logicalDayKey(now, dayStartMin) !== logicalDayKey(now, 0))
    return null;
  const day = lastNight(now, dayStartMin);
  return dismissed === day ? null : day;
}

export function lastDrink(entries: readonly CaffeineEntry[], day: string, dayStartMin: number) {
  let last: number | undefined;
  for (const e of entries) {
    if ((last === undefined || e.startAt > last) && logicalDayKey(e.startAt, dayStartMin) === day)
      last = e.startAt;
  }
  return last;
}

export const MIN_NIGHTS = 3;

/**
 * Compare the last logged drink across self-reported mornings. Only a
 * paired log + rating can inform timing. Unlogged days remain unknown.
 * The median is in local clock minutes relative to the chosen day start.
 */
export function restPatterns(
  entries: readonly CaffeineEntry[],
  rest: Record<string, Rest>,
  now: number,
  dayStartMin: number,
) {
  const start = logicalDayStart(now, dayStartMin);
  const nights = Array.from({ length: 14 }, (_, i) =>
    logicalDayKey(shiftLogicalDay(start, -1 - i, dayStartMin), dayStartMin),
  );
  const lastByDay = new Map<string, number>();
  const earliest = shiftLogicalDay(start, -14, dayStartMin);
  for (const e of entries) {
    if (e.startAt >= start || e.startAt < earliest) continue;
    const day = logicalDayKey(e.startAt, dayStartMin);
    lastByDay.set(day, Math.max(lastByDay.get(day) ?? -Infinity, e.startAt));
  }

  const groups = ratings.map((rating) => {
    const days = nights.filter((day) => rest[day]?.rating === rating);
    const times = days.map((day) => lastByDay.get(day)).filter((time) => time !== undefined);
    return {
      rating,
      count: days.length,
      paired: times.length,
      median: times.length >= MIN_NIGHTS ? medianClock(times, dayStartMin) : null,
    };
  });
  return {
    nights,
    groups,
    count: groups.reduce((sum, g) => sum + g.count, 0),
    paired: groups.reduce((sum, g) => sum + g.paired, 0),
  };
}

export const restPoints: Readonly<Record<Rating, number>> = { rested: 100, 'so-so': 50, tired: 0 };

/** A diary summary, never a physiological measurement. */
export function restWeek(rest: Record<string, Rest>, now: number, reset: number) {
  const start = logicalDayStart(now, reset);
  const days = Array.from({ length: 7 }, (_, i) => {
    const at = shiftLogicalDay(start, i - 7, reset);
    const key = logicalDayKey(at, reset);
    return { key, at, rating: rest[key]?.rating };
  });
  const marks = days.flatMap(({ rating }) => (rating ? [restPoints[rating]] : []));
  const count = marks.length;
  const score = count ? Math.round(marks.reduce((sum, x) => sum + x, 0) / count) : null;
  return { score, count, days };
}

// Keep yesterday's run visible until this tracking day ends.
export function careRun(rest: Record<string, unknown>, now: number, reset: number) {
  const today = logicalDayStart(now, reset);
  const marked = (n: number) => !!rest[logicalDayKey(shiftLogicalDay(today, -n, reset), reset)];
  const done = marked(1);
  let streak = 0;
  while (marked(streak + (done ? 1 : 2))) streak++;
  const paused = !done && !streak && Object.keys(rest).some((k) => k < logicalDayKey(today, reset));
  return { streak, done, paused };
}
