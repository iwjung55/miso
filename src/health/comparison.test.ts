import { expect, it } from 'vitest';
import type { CaffeineEntry } from '../metrics/caffeine';
import { compareSleep, pairNights, type BedtimePair } from './comparison';
import { DAY, HOUR } from '../lib/time';

it('requires three nights in each group from one device and uses the median with ties at the target included', () => {
  const nights: BedtimePair[] = [400, 500, 300, 480, 480, 500, 455].map((asleepMin, i) => ({
    source: 'whoop',
    asleepMin,
    key: String(i),
    mg: i < 4 ? 30 : 31,
  }));
  expect(compareSleep(nights, 'whoop', 30)).toEqual({
    within: 440,
    above: 480,
    withinCount: 4,
    aboveCount: 3,
  });
  nights[6]!.source = 'apple';
  expect(compareSleep(nights, 'whoop', 30)).toBeNull();
  expect(compareSleep(nights, 'apple', 30)).toBeNull();
});
it('excludes unlogged dates, post-bedtime drinks and incomplete nights, keeping carryover for logged dates', () => {
  const start = 10 * DAY,
    bedtime = start + 19 * HOUR;
  const entry = { startAt: bedtime - 4 * HOUR, value: 100 } as CaffeineEntry;
  const yesterday = { ...entry, startAt: entry.startAt - DAY };
  const day = { key: 'night', start, bedtime, entries: [entry], total: 100 };
  const reading = {
    wakeAt: bedtime + 9 * HOUR,
    source: 'apple' as const,
    asleepMin: 440,
    score: 92,
    sleep: 92,
    target: 480,
  };
  const settings = { halfLifeHours: 5 };
  const pair = pairNights([day], [entry, yesterday], { night: reading }, settings);
  expect(pair[0]!.mg).toBeGreaterThan(pairNights([day], [entry], { night: reading }, settings)[0]!.mg);
  expect(pairNights([{ ...day, entries: [] }], [yesterday], { night: reading }, settings)).toEqual([]);
  expect(
    pairNights(
      [{ ...day, entries: [{ ...entry, startAt: bedtime + 1 }] }],
      [entry],
      { night: reading },
      settings,
    ),
  ).toEqual([]);
  expect(pairNights([day], [entry], { night: { ...reading, wakeAt: bedtime } }, settings)).toEqual([]);
});
