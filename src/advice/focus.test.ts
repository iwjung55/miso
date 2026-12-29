import { describe, expect, it } from 'vitest';
import type { Settings } from '../data/types';
import { HOUR, MINUTE } from '../lib/time';
import type { CaffeineEntry } from '../metrics/caffeine';
import { deriveDay } from '../metrics/caffeine/derive';
import { activeAt, type Dose } from '../metrics/caffeine/model';
import { advise, checkLimits, profileFor } from './engine';
import { bestFirstDrinkTime, dayWindows, focusHistory, focusWindows, planFirstDrink, typicalWindow } from './focus';

const params = { halfLifeHours: 5 };
const settings: Settings = {
  v: 1,
  ...params,
  bedtimeMin: 1380,
  dayStartMin: 240,
  dailyLimitMg: 400,
  bedtimeTargetMg: 30,
};
const at = (h: number, m = 0, day = 0) => new Date(2026, 9, 13 + day, h, m).getTime();
const drink = (startAt: number, value: number, label = 'Coffee'): CaffeineEntry => ({
  id: String(startAt),
  metric: 'caffeine',
  startAt,
  value,
  data: { v: 1, label },
  tz: 'UTC',
  createdAt: startAt,
  updatedAt: startAt,
});

describe('modeled windows', () => {
  const windows = (doses: Dose[]) => focusWindows(doses, params, 70, 210, at(4), at(4, 0, 1));

  it('starts on the first in-range sample, marks the high point and stops at the first sample below', () => {
    const doses = [{ at: at(9), mg: 95 }];
    const result = windows(doses);
    expect(result).toHaveLength(1);
    const w = result[0]!;
    const level = (t: number) => activeAt(doses, t, params);
    expect(level(w.start - 5 * MINUTE)).toBeLessThan(70);
    expect(level(w.start)).toBeGreaterThanOrEqual(70);
    expect(w.peakAt).toBe(at(9, 45));
    expect(w.peakMg).toBeCloseTo(level(w.peakAt));
    expect(level(w.end - 5 * MINUTE)).toBeGreaterThanOrEqual(70);
    expect(level(w.end)).toBeLessThan(70);
  });

  it('counts overlapping runs only once, splitting at a peak above the upper bound', () => {
    const first = { at: at(8), mg: 125 };
    expect(windows([first, { at: at(10), mg: 80 }])).toHaveLength(1);
    const split = windows([first, { at: at(10), mg: 200 }]);
    expect(split).toHaveLength(2);
    expect(split[0]!.end).toBeLessThan(split[1]!.start);
    expect(split.every((w) => w.peakMg <= 210)).toBe(true);
  });

  it('handles sub-floor doses, short runs and non-positive steps', () => {
    expect(windows([{ at: at(9), mg: 50 }])).toEqual([]);
    const clip = (minutes: number) =>
      focusWindows([{ at: at(8), mg: 150 }], params, 70, 210, at(9), at(9, minutes));
    expect(clip(14)).toEqual([]);
    expect(clip(15)).toHaveLength(1);
    expect(() => focusWindows([], params, 70, 210, 0, HOUR, 0)).toThrow(RangeError);
  });

  it('keeps Today and archive estimates consistent, including carry-over and ignoring later logs', () => {
    const entries = [drink(at(3), 175), drink(at(8), 95), drink(at(9, 0, 1), 300)];
    const now = at(9);
    const day = deriveDay(entries, settings, now);
    const advice = advise(entries, settings, day, []);
    const days = focusHistory(entries, settings, now);
    expect(days).toHaveLength(14);
    expect(days[0]!.windows).toEqual(advice.windows);
    expect(days[0]!.windows).toEqual(dayWindows(day, advice.profile, settings));
    expect(days[0]!.windows[0]!.start).toBe(at(4));
    expect(days[0]!.total).toBe(95);
    expect(days[1]!.total).toBe(175);
    expect(days[1]!.windows.at(-1)?.end).toBe(at(4));
    expect(days[2]!.windows).toEqual([]);
  });

  it('learns from the longest run after three days with a window, ordered across midnight', () => {
    const window = (start: number, end: number) => ({ start, end, peakAt: start, peakMg: 100 });
    const data = [
      { windows: [window(at(9), at(10)), window(at(23, 30), at(1, 0, 1))] },
      { windows: [] },
      { windows: [window(at(23, 50), at(2, 0, 1))] },
      { windows: [window(at(0), at(4))] },
      { windows: [window(at(0, 10), at(4))] },
    ];
    expect(typicalWindow(data.slice(0, 3), settings)).toEqual({ count: 2, startMin: null, endMin: null });
    expect(typicalWindow(data.slice(0, 4), settings)).toEqual({ count: 3, startMin: 1430, endMin: 120 });
    expect(typicalWindow(data, settings)).toEqual({ count: 4, startMin: 1435, endMin: 180 });
  });
});

describe('first drink planning', () => {
  it('finds the latest eligible drink reaching the range by the start', () => {
    const day = deriveDay([], settings, at(5));
    const p = profileFor([], settings, day);
    const best = bestFirstDrinkTime(95, settings, p, day)!;
    const level = (t: number) => activeAt([{ at: t, mg: 95 }], p.focusStart, day.params);
    expect(level(best)).toBeGreaterThanOrEqual(p.floorMg);
    expect(level(best + 5 * MINUTE)).toBeLessThan(p.floorMg);
    expect(checkLimits(95, best, day, p, settings)).toBeNull();
    expect(planFirstDrink([], settings, p, day)).toMatchObject({ reachesByStart: true, at: best, usualAt: null });
  });

  it('prefers the actual first drink over a more frequent afternoon drink, even with unsorted input', () => {
    const entries = [1, 2, 3, 4].flatMap((i) => [
      drink(at(12, 0, -i), 30, 'Tea'),
      drink(at(10, 10 * i, -i), 95),
      drink(at(14, 0, -i), 30, 'Tea'),
    ]);
    const s = { ...settings, focusStartMin: 9 * 60 };
    const day = deriveDay(entries, s, at(5));
    const advice = advise(entries, s, day, [], true);
    expect(advice.firstDrink).toMatchObject({ label: 'coffee', mg: 95, usualAt: at(10, 25) });
    expect(day.referenceDose.label).toBe('tea');
  });

  it('keeps the fallback honest for a sub-floor drink and a late start', () => {
    const entries = [drink(at(9, 0, -1), 25, 'Tea')];
    const day = deriveDay(entries, settings, at(5));
    const p = profileFor(entries, settings, day);
    expect(planFirstDrink(entries, settings, p, day)).toMatchObject({
      at: at(9),
      reachesByStart: false,
      inRangeAt: null,
    });
    const late = deriveDay([], settings, at(8, 56));
    const plan = planFirstDrink([], settings, p, late)!;
    expect(plan.at).toBeGreaterThanOrEqual(late.now);
    expect(plan.reachesByStart).toBe(false);
    expect(plan.inRangeAt).toBeGreaterThan(p.focusStart);
  });

  it('never overrides limits, plans in the past or duplicates a logged drink', () => {
    const day = deriveDay([], settings, at(5));
    const p = profileFor([], settings, day);
    expect(bestFirstDrinkTime(205, settings, p, day)).toBeNull();
    expect(bestFirstDrinkTime(95, { ...settings, bedtimeTargetMg: 0 }, p, day)).toBeNull();
    expect(bestFirstDrinkTime(95, settings, p, deriveDay([], settings, at(10)))).toBeNull();
    expect(bestFirstDrinkTime(95, settings, p, deriveDay([drink(at(5), 10)], settings, at(7)))).toBeNull();
  });
});
