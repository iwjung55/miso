import { it, expect } from 'vitest';
import type { Settings } from '../data/types';
import { deriveDay } from '../metrics/caffeine/derive';
import { activeAt, timeToPeakMs } from '../metrics/caffeine/model';
import { HOUR, MINUTE } from './time';
import { offerExample, projectHorizon } from './horizon';

const settings: Settings = {
  v: 1,
  halfLifeHours: 5,
  bedtimeMin: 23 * 60,
  dayStartMin: 4 * 60,
  dailyLimitMg: 400,
  bedtimeTargetMg: 30,
};
const now = new Date(2026, 9, 5, 10, 30).getTime();
const day = deriveDay([], settings, now);

it('projects a hypothetical serving without inserting it into the log', () => {
  const all = projectHorizon(day, 30, 64);
  const half = projectHorizon(day, 30, 32);
  expect(half.bedtimeMg * 2).toBeCloseTo(all.bedtimeMg);
  expect(all.peak.mg).toBeCloseTo(half.peak.mg * 2);
  expect(all.series[0]).toEqual({ t: now, mg: 0 });
  expect(day.doses).toEqual([]);
  expect(projectHorizon(day, 30).peak.mg).toBe(0);
  expect(offerExample(day, false)).toBe(true);
  expect(offerExample(day, true)).toBe(false);
});

it('keeps the peak clock fixed between forecast refreshes', () => {
  const doses = [{ at: now, mg: 95 }];
  const expected = now + timeToPeakMs(day.params);
  for (const elapsed of [0, 17, 32]) {
    const log = { ...day, doses, now: now + elapsed * MINUTE };
    expect(projectHorizon(log, 30).peak.t).toBe(expected);
  }
  const later = { ...day, doses, now: now + HOUR };
  expect(projectHorizon(later, 30).peak.t).toBe(later.now);
});

it('finds a combined peak earlier than the last serving alone', () => {
  const doses = [{ at: now - 2 * HOUR, mg: 95 }, { at: now, mg: 32 }];
  const { peak } = projectHorizon({ ...day, doses }, 30);
  expect(peak.t).toBeGreaterThan(now);
  expect(peak.t).toBeLessThan(now + timeToPeakMs(day.params));
  for (const offset of [-MINUTE, MINUTE]) {
    expect(peak.mg).toBeGreaterThan(activeAt(doses, peak.t + offset, day.params));
  }
});

it('rounds the crossing up to the first minute under the target on the declining side', () => {
  const { belowAt, peak } = projectHorizon(day, 30, 95);
  const doses = [{ at: now, mg: 95 }];
  expect(belowAt!).toBeGreaterThan(peak.t);
  expect(activeAt(doses, belowAt!, day.params)).toBeLessThanOrEqual(30);
  expect(activeAt(doses, belowAt! - MINUTE, day.params)).toBeGreaterThan(30);
  expect(projectHorizon(day, 30, 12).belowAt).toBeNull();
  expect(projectHorizon(day, 0, 95).belowAt).toBeNull();
});

it('carries yesterday’s dose, keeps the baseline and does not label it an example', () => {
  const carry = { ...day, doses: [{ at: now, mg: 95 }] };
  expect(offerExample(carry, false)).toBe(false);
  const log = projectHorizon(carry, 30);
  const withEspresso = projectHorizon(carry, 30, 64);
  expect(withEspresso.baseline).toEqual(log.series);
  expect(withEspresso.peak.mg).toBeGreaterThan(log.peak.mg);
  expect(withEspresso.belowAt!).toBeGreaterThan(log.belowAt!);
  expect(projectHorizon({ ...day, bedtime: now - HOUR }, 30).hours).toBe(8);
});
