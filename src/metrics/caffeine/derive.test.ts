import { describe, expect, it } from 'vitest';
import type { CaffeineEntry } from '.';
import { archive, deriveDay, quickDrinks } from './derive';
import { DRINKS } from './drinks';

const at = (h: number, m = 0, dayOffset = 0) => {
  const d = new Date(2026, 9, 2 + dayOffset, h, m);
  return d.getTime();
};
const entry = (t: number, mg: number, label = 'Drip coffee', drinkId = 'drip-coffee'): CaffeineEntry => ({
  id: `${t}-${mg}`,
  metric: 'caffeine',
  startAt: t,
  tz: 'UTC',
  value: mg,
  data: { v: 1, label, drinkId },
  createdAt: t,
  updatedAt: t,
});

describe('quickDrinks', () => {
  it('keeps today’s logging from reshuffling the keys', () => {
    const history = [entry(at(9, 0, -1), 64, 'Espresso', 'espresso')];
    const before = quickDrinks(history, [], at(4)).map((d) => d.id);
    const today = [
      ...history,
      ...Array.from({ length: 5 }, (_, i) => entry(at(9 + i), 47, 'Black tea', 'black-tea')),
    ];
    expect(quickDrinks(today, [], at(4)).map((d) => d.id)).toEqual(before);
    expect(DRINKS.length).toBeGreaterThan(10);
  });
});

describe('calendar-day boundaries', () => {
  const settings = {
    v: 1,
    halfLifeHours: 5,
    bedtimeMin: 1380,
    dayStartMin: 240,
    dailyLimitMg: 400,
    bedtimeTargetMg: 30,
  } as const;
  // These include both US clock transitions and run in any local time zone.
  // In America/Los_Angeles the corresponding days are 23 and 25 hours long.
  it.each([
    [2, 8],
    [10, 1],
  ])('keeps the final minute of %i/%i in the correct logical day', (month, day) => {
    const time = (delta: number, h: number, m = 0) => new Date(2026, month, day + delta, h, m).getTime();
    const first = entry(time(-1, 4), 60);
    const last = entry(time(0, 3, 59), 90);
    const next = entry(time(0, 4), 120);
    const entries = [first, last, next];
    const now = time(0, 3, 59);
    const today = deriveDay(entries, settings, now);
    expect(today.todayTotal).toBe(150);
    expect(today.todayEntries).toEqual([first, last]);
    expect(today.doses.map((d) => d.mg)).toEqual([60, 90]);
    expect(archive(entries, settings, now)[0]?.total).toBe(today.todayTotal);
    expect(deriveDay(entries, settings, time(0, 4)).todayTotal).toBe(120);
  });

  it('does not learn from future entries', () => {
    const future = [entry(at(16), 200, 'Cold brew')];
    const today = deriveDay(future, settings, at(8));
    expect(today.referenceDose.mg).toBe(95);
    expect(today.todayEntries).toHaveLength(0);
    expect(archive(future, settings, at(8))[0]?.entries).toHaveLength(0);
  });
});
