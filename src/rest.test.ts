import { describe, expect, it } from 'vitest';
import type { CaffeineEntry } from './metrics/caffeine';
import { lastDrink, lastNight, morningPrompt, restPatterns, type Rating, type Rest } from './rest';

const start = 4 * 60;
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const now = at(20, 7);

function drink(day: number, hour: number, minute = 0): CaffeineEntry {
  const startAt = at(day, hour, minute);
  return {
    id: String(startAt),
    startAt,
    metric: 'caffeine',
    tz: 'UTC',
    value: 80,
    createdAt: startAt,
    updatedAt: startAt,
    data: { v: 1, label: 'Coffee' },
  };
}
function reports(days: number[], rating: Rating): Record<string, Rest> {
  return Object.fromEntries(
    days.map((d) => {
      const day = '2026-12-' + String(d).padStart(2, '0');
      return [day, { day, rating, updatedAt: now }];
    }),
  );
}

describe('morning prompt', () => {
  it('only appears from the current day boundary until noon', () => {
    expect(morningPrompt(at(20, 3, 59), start)).toBeNull();
    expect(morningPrompt(at(20, 4), start)).toBe('2026-12-19');
    expect(morningPrompt(at(20, 11, 59), start)).toBe('2026-12-19');
    expect(morningPrompt(at(20, 12), start)).toBeNull();
    expect(morningPrompt(at(20, 11), 14 * 60)).toBeNull();
    expect(morningPrompt(at(20, 0), 0)).toBe('2026-12-19');
  });
  it('dismisses only one morning', () => {
    expect(morningPrompt(now, start, '2026-12-19')).toBeNull();
    expect(morningPrompt(at(21, 8), start, '2026-12-19')).toBe('2026-12-20');
  });
  it('steps by calendar dates across the new year and both US clock changes', () => {
    expect(lastNight(at(32, 9), start)).toBe('2026-12-31');
    expect(lastNight(new Date(2026, 2, 8, 6).getTime(), start)).toBe('2026-03-07');
    expect(lastNight(new Date(2026, 10, 1, 6).getTime(), start)).toBe('2026-10-31');
  });
});

describe('last drink timing by next-morning rating', () => {
  it('includes each of the last 14 completed nights, never today or older history', () => {
    const rest = reports([5, 6, 19, 20], 'rested');
    const result = restPatterns([drink(5, 8), drink(6, 8), drink(19, 8), drink(20, 8)], rest, now, start);
    expect(result.nights).toHaveLength(14);
    expect(result.nights[0]).toBe('2026-12-19');
    expect(result.nights.at(-1)).toBe('2026-12-06');
    expect(result.count).toBe(2);
    expect(result.paired).toBe(2);
    expect(result.groups[0]?.median).toBeNull();
  });
  it('keeps ratings without drinks, counts one final drink per day and excludes unknown mornings', () => {
    const rest = { ...reports([19, 18, 17, 16], 'rested'), ...reports([14], 'so-so') };
    const entries = [drink(19, 16), drink(19, 9), drink(18, 13), drink(17, 17), drink(15, 23)];
    const { groups, count, paired } = restPatterns(entries, rest, now, start);
    expect(count).toBe(5);
    expect(paired).toBe(3);
    expect(groups).toEqual([
      { rating: 'rested', count: 4, paired: 3, median: 16 * 60 },
      { rating: 'so-so', count: 1, paired: 0, median: null },
      { rating: 'tired', count: 0, paired: 0, median: null },
    ]);
    expect(lastDrink(entries, '2026-12-19', start)).toBe(at(19, 16));
    expect(lastDrink(entries, '2026-12-16', start)).toBeUndefined();
  });
  it('orders times around midnight relative to day start and recalculates after a drink edit', () => {
    const entries = [drink(20, 1), drink(19, 21), drink(18, 23, 50), drink(18, 0, 10), drink(16, 22)];
    const rest = reports([19, 18, 17, 16], 'tired');
    const result = restPatterns(entries, rest, now, start);
    expect(lastDrink(entries, '2026-12-19', start)).toBe(at(20, 1));
    expect(result.groups[2]?.median).toBe(0);
    const edited = restPatterns(entries.slice(1), rest, now, start);
    expect(edited.groups[2]?.median).toBe(22 * 60 + 55);
  });
});

import { careRun, restWeek } from './rest';
it('scores seven completed nights, leaves missing mornings out and keeps a real zero', () => {
  const now = new Date(2026, 11, 20, 11).getTime();
  const blank = restWeek({}, now, 240);
  expect(blank.score).toBeNull();
  expect(blank.days[0]?.key).toBe('2026-12-13');
  const records = Object.fromEntries(
    ['2026-12-12', '2026-12-19'].map((day) => [day, { day, rating: 'tired' as const, updatedAt: now }]),
  );
  expect(careRun(records, now, 240)).toEqual({ done: true, streak: 1, paused: false });
  expect(careRun(records, now + 86400000, 240)).toEqual({ done: false, streak: 1, paused: false });
  expect(careRun(records, now + 172800000, 240)).toEqual({ done: false, streak: 0, paused: true });
  expect(restWeek(records, now, 240)).toMatchObject({ score: 0, count: 1 });
  expect(
    restWeek({ ...records, '2026-12-18': { day: '2026-12-18', rating: 'rested', updatedAt: now } }, now, 240),
  ).toMatchObject({ score: 50, count: 2 });
});
